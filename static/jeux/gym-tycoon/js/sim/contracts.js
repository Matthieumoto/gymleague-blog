// Contrats mensuels : signature, paiement unique par période, résiliation en fin de période, renouvellement.
import { CFG } from '../data/config.js';
import { addEntry, emit } from './state.js';
import { renewalIntent, renewalDecision } from './satisfaction.js';
import { nextId } from './ids.js';

export const paidThrough = (c) => c.startDay + CFG.periodDays * c.paidPeriods.length - 1;
export const hasAccess = (state, personId) => {
  const c = state.contracts[state.people[personId]?.contractId];
  return Boolean(c) && c.status !== 'ended' && state.day <= paidThrough(c);
};

export function signContract(state, person, formulaId = 'libre', { payment = 'card' } = {}) {
  const f = CFG.formulas[formulaId];
  if (!f) return { ok: false, message: 'Formule inconnue.' };
  if (person.contractId && state.contracts[person.contractId]?.status !== 'ended') return { ok: false, message: 'Déjà abonné.' };
  const c = { id: nextId(state, 'contract'), personId: person.id, formula: formulaId, priceCents: f.priceCents, startDay: state.day, paidPeriods: [state.day], status: 'active', cancelAt: null, payment };
  const entry = addEntry(state, { type: 'subscription', cents: f.priceCents, ref: c.id, period: 0, note: `Abonnement ${f.name} · ${person.name}` });
  if (!entry) return { ok: false, message: 'Paiement déjà enregistré.' };
  state.contracts[c.id] = c;
  person.contractId = c.id;
  person.status = 'member';
  emit(state, 'ContractSigned', { contract: c.id, person: person.id });
  emit(state, 'PaymentCaptured', { contract: c.id, cents: f.priceCents, method: payment });
  refreshAggregates(state);
  return { ok: true, contract: c, nextDueDay: c.startDay + CFG.periodDays };
}

export function requestCancellation(state, personId, reason = 'other') {
  const p = state.people[personId]; const c = state.contracts[p?.contractId];
  if (!c || c.status !== 'active') return { ok: false };
  c.status = 'cancelling'; c.cancelAt = paidThrough(c) + 1; c.reason = reason; p.status = 'cancelling';
  emit(state, 'SubscriptionCancelRequested', { contract: c.id, person: personId, reason });
  refreshAggregates(state);
  return { ok: true, endsAfterDay: paidThrough(c) };
}

function endContract(state, c, p, reason) {
  c.status = 'ended'; if (p) p.status = 'former';
  emit(state, 'SubscriptionCancelled', { contract: c.id, person: c.personId, reason });
}
function renew(state, c, p, note) {
  const period = c.paidPeriods.length;
  const e = addEntry(state, { type: 'subscription', cents: c.priceCents, ref: c.id, period, note: `${note} ${p?.name ?? ''}`.trim() });
  if (!e) return null;
  c.paidPeriods.push(state.day); c.status = 'active'; delete c.askedDay; if (p) p.status = 'member';
  emit(state, 'SubscriptionRenewed', { contract: c.id, person: c.personId, period });
  return period;
}

// Au début de la journée `state.day` : échéances. Une échéance = (contrat, période) unique, jamais débitée deux fois.
// « À demander » (intention entre askAt et keepAt, fidélité moyenne) : ni débit ni départ. Le membre attend qu'on lui parle
// pendant CFG.graceDays jours (sans accès, rien n'est payé) ; sans réponse du joueur, il part à l'issue du délai.
export function processDue(state, { rivalCheaper = false } = {}) {
  const out = [];
  for (const c of Object.values(state.contracts)) {
    const due = c.startDay + CFG.periodDays * c.paidPeriods.length;
    if (state.day < due || c.status === 'ended') continue;
    const p = state.people[c.personId];
    if (c.status === 'cancelling') {            // d'abord les résiliations demandées : accès jusqu'à la fin de la période payée, aucun nouveau débit
      endContract(state, c, p, c.reason ?? 'requested');
      out.push({ contract: c.id, result: 'cancelled' }); continue;
    }
    if (c.status === 'ask') {
      if (state.day > c.askedDay + CFG.graceDays) { endContract(state, c, p, 'no_answer'); out.push({ contract: c.id, result: 'left', reason: 'no_answer' }); }
      continue;
    }
    const intent = renewalIntent(p.memory, { motiveOpen: Boolean(p.motiveOpen), rivalCheaper, fixedVerified: Boolean(p.fixedVerified) });
    const decision = renewalDecision(intent, p.fidelity);
    p.lastIntent = intent;
    if (decision === 'renew') {
      const period = renew(state, c, p, 'Renouvellement');
      if (period !== null) out.push({ contract: c.id, result: 'renewed', period });
    } else if (decision === 'ask') {
      c.status = 'ask'; c.askedDay = state.day; p.status = 'hesitant';
      emit(state, 'SubscriptionRenewalAsked', { contract: c.id, person: p.id, intent });
      out.push({ contract: c.id, result: 'ask', intent });
    } else {
      endContract(state, c, p, p.motiveOpen ?? 'intent');
      out.push({ contract: c.id, result: 'left', intent });
    }
  }
  refreshAggregates(state);
  return out;
}

// Réponse du joueur à un membre qui hésite : 'renew' (il reprend, une période débitée) ou 'release' (départ accepté).
export function resolveRenewal(state, contractId, answer) {
  const c = state.contracts[contractId];
  if (!c || c.status !== 'ask') return { ok: false, message: 'Aucun renouvellement en attente pour ce contrat.' };
  if (!['renew', 'release'].includes(answer)) return { ok: false, message: 'Réponse inconnue.' };
  const p = state.people[c.personId];
  if (answer === 'release') { endContract(state, c, p, 'accepted'); refreshAggregates(state); return { ok: true, result: 'left' }; }
  const period = renew(state, c, p, 'Renouvellement après échange');
  refreshAggregates(state);
  return period === null ? { ok: false, message: 'Période déjà payée.' } : { ok: true, result: 'renewed', period };
}

// Indicateurs : revenu mensuel récurrent (tarifs actifs, hors frais ponctuels). Jamais ajouté une seconde fois à la trésorerie.
export function refreshAggregates(state) {
  const active = Object.values(state.contracts).filter((c) => c.status === 'active' || c.status === 'cancelling');
  state.activeMembers = active.filter((c) => state.day <= paidThrough(c)).length;
  const dues = active.map((c) => c.startDay + CFG.periodDays * c.paidPeriods.length).sort((a, b) => a - b);
  state.nextDueDay = dues.length ? dues[0] : null;
}
export const monthlyRecurring = (state) => Object.values(state.contracts).filter((c) => c.status === 'active').reduce((a, c) => a + c.priceCents, 0);
export const atRiskAmount = (state) => Object.values(state.contracts).filter((c) => c.status === 'active' && state.people[c.personId].memory < 70).reduce((a, c) => a + c.priceCents, 0);
