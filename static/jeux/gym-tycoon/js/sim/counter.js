// Interactions au comptoir : vente, essai, promesse, intervention. Aucun gain sans action du joueur ; tout est rejouable sans double effet.
import { CFG, at } from '../data/config.js';
import { NEED_LABEL } from '../data/texts.js';
import { reasonOf, askLine, counterLine } from './reasons.js';
import { DEFS } from '../data/catalog.js';
import { emit } from './state.js';
import { signContract, canSign } from './contracts.js';
import { visitorsAtCounter } from './visits.js';
import { nextId } from './ids.js';

const stationCount = (state, tag) => state.items.filter((i) => !i.stored && DEFS[i.def]?.provides?.[tag]).length;

// Couverture du programme par le matériel installé (1 par poste exact, 0,75 par alternative permise).
export function coverage(state, person) {
  let w = 0; let sum = 0; const lines = [];
  for (const s of person.steps) {
    const weight = s.required ? 2 : 1; w += weight;
    let val = 0; let how = 'missing';
    if (stationCount(state, s.need) > 0) { val = 1; how = 'exact'; } else {
      for (const [tag, aw] of Object.entries(s.alts ?? {})) if (stationCount(state, tag) > 0 && person.acceptAlt !== undefined) { if (aw > val) { val = aw; how = `alt:${tag}`; } }
    }
    sum += weight * val; lines.push({ need: s.need, how, label: NEED_LABEL[s.need] ?? s.need, required: Boolean(s.required) });
  }
  return { value: w ? sum / w : 0, lines };
}

// Offre possible au comptoir : 'direct' (premier soir : vendre ou faire essayer), 'try_first' (dès le jour 2, une première rencontre
// ne signe jamais : elle essaie d'abord), 'sign' (de retour après une bonne séance).
export function offerAt(state, v) {
  if (v.state === 'counter_return') return 'sign';
  return state.day > 1 ? 'try_first' : 'direct';
}
// Ce que dit le client : il demande à essayer, ou il dit pourquoi il signe. Rien de neuf le premier soir.
function lineOf(v, p, offer, reason) {
  if (offer === 'try_first') return askLine(v, p);
  return offer === 'sign' ? reason?.text ?? null : null;
}

// Lecture pour le panneau du comptoir. offer : voir offerAt ; line : ce que dit le client ; reason : pourquoi il signe
// (sim/reasons.js) ; missing : [{ need, label, required }] ce qui manque pour sa séance, à lui dire honnêtement.
export function counterInfo(state, visitId) {
  const v = state.visits[visitId]; const p = state.people[v.personId];
  const cov = coverage(state, p); const returning = v.state === 'counter_return';
  const offer = offerAt(state, v); const reason = returning ? reasonOf(state, visitId) : null;
  return { visit: v, person: p, coverage: cov, free: state.queue.length, returning, formula: CFG.formulas.libre, nextDueDay: state.day + CFG.periodDays,
    trialPossible: !returning, wouldSign: willSign(state, v, p, cov),   // un client qui revient a déjà essayé : serve() refuserait l'essai
    offer, reason, line: lineOf(v, p, offer, reason), missing: missingLines(cov) };
}
const missingLines = (cov) => cov.lines.filter((l) => l.how === 'missing').map(({ need, label, required }) => ({ need, label, required }));

function willSign(state, v, p, cov) {
  if (offerAt(state, v) === 'sign') return true;      // il a essayé et veut s'inscrire
  if (offerAt(state, v) === 'try_first') return false;
  if (state.flags.guided && state.day === 1) return p.budgetCents >= CFG.formulas.libre.priceCents; // mode guidé : première offre de base acceptée si l'installation obligatoire est prête
  return cov.value >= 0.6 && p.budgetCents >= CFG.formulas.libre.priceCents;
}

function release(state, v, nextState) {
  state.queue = state.queue.filter((id) => id !== v.id);
  v.state = nextState; v.path = null; v.counterWait = 0;
}

function applyPromise(state, v, p, kind) {
  if (!kind) return { ok: true };
  if (kind === 'show') { v.showWait = true; v.promiseId = null; return { ok: true, promiseId: null }; }
  const id = nextId(state, 'promise');
  if (kind === 'reserve') {
    const bench = state.items.find((i) => !i.stored && DEFS[i.def]?.provides?.bench);
    if (!bench) return { ok: false, message: 'Aucun banc à réserver.' };
    if (state.reservations.some((r) => r.itemId === bench.id && r.until > state.t)) return { ok: false, message: 'Le banc est déjà réservé sur ce créneau : le planning refuse une double promesse.' };
    state.reservations.push({ itemId: bench.id, personId: p.id, from: state.t, until: state.t + CFG.reserveMinutes * 60, promiseId: id });
    state.promises[id] = { id, personId: p.id, need: 'bench', text: 'Un banc sous cinq minutes', thresholdSec: 300, day: state.day + 1, slotStart: at(18, 12), status: 'open', kind };
    v.reserved = true; emit(state, 'PromiseMade', { promise: id, person: p.id });
  } else if (kind === 'alt') {
    p.acceptAlt = true;
    const st = v.steps.find((s) => s.need === 'bench'); if (st) st.alts = { dumbbells: 0.75, kettlebells: 0.75 };
    state.promises[id] = { id, personId: p.id, need: 'bench', text: 'Un passage au banc avant 18 h 40', thresholdSec: 99999, deadlineT: at(18, 40), day: state.day, status: 'open', kind };
    emit(state, 'PromiseMade', { promise: id, person: p.id });
  }
  v.promiseId = id;
  return { ok: true, promiseId: id };
}

// Le laisser partir. Dès le jour 2, il remercie quand la salle n'a pas le poste pour lequel il vient : le lui dire est un choix honnête.
// Un poste facultatif absent n'en est pas un : neuf fois sur dix, il aurait signé après sa séance.
function dismiss(state, v, p) {
  const offer = offerAt(state, v); const honest = missingLines(coverage(state, p)).some((m) => m.required);
  release(state, v, 'leaving'); v.left = offer === 'sign' ? 'no_sale' : 'before_badge'; emit(state, 'VisitorDismissed', { visit: v.id });
  return offer === 'try_first' ? { ok: true, message: `${p.name} : « ${counterLine(honest ? 'HONEST' : 'BYE', v)} »` } : { ok: true };
}

// action : { type:'sell'|'trial'|'dismiss', payment:'card'|'cash', givenCents, changeCents, promise }
export function serve(state, visitId, action) {
  const v = state.visits[visitId];
  if (!v || !['counter_wait', 'counter_return'].includes(v.state)) return { ok: false, message: 'Personne à servir.' };
  const p = state.people[v.personId]; const returning = v.state === 'counter_return';
  const price = CFG.formulas.libre.priceCents;
  if (action.type === 'dismiss') return dismiss(state, v, p);
  if (action.type === 'trial') {
    if (returning) return { ok: false, message: 'Il a déjà essayé.' };
    const pr = applyPromise(state, v, p, action.promise); if (!pr.ok) return pr;
    v.trial = true; p.status = 'trial'; release(state, v, 'to_locker'); emit(state, 'TrialStarted', { visit: v.id, person: p.id });
    return { ok: true, trial: true };
  }
  if (action.type === 'sell') {
    if (offerAt(state, v) === 'try_first') return { ok: false, refused: true, code: 'try_first', message: `${p.name} : « ${counterLine('TRY_FIRST', v)} »` };
    const allowed = canSign(state, action.payment ?? 'card'); if (!allowed.ok) return allowed;
    const cov = coverage(state, p);
    if (!willSign(state, v, p, cov)) {
      const miss = cov.lines.find((l) => l.how === 'missing' && l.required);
      return { ok: false, refused: true, message: miss ? `${p.name} : « Je ne signe pas sans ${miss.label}. »` : `${p.name} préfère d’abord essayer.`, coverage: cov };
    }
    if (action.payment === 'cash') {
      if (!Number.isInteger(action.givenCents) || action.givenCents < price) return { ok: false, message: 'Le client n’a pas donné assez.' };
      if (action.changeCents !== action.givenCents - price) return { ok: false, message: `Rendu de monnaie incorrect : il faut rendre ${(action.givenCents - price) / 100} €.` };
    }
    if (p.declineCard && action.payment !== 'cash') { p.declineCard = false; return { ok: false, declined: true, message: 'Paiement refusé. Aucun contrat n’est actif.' }; }
    const pr = applyPromise(state, v, p, action.promise); if (!pr.ok) return pr;
    const res = signContract(state, p, 'libre', { payment: action.payment ?? 'card' });
    if (!res.ok) return res;
    v.contractSigned = true; v.badge = true; emit(state, 'BadgeIssued', { visit: v.id, person: p.id });
    release(state, v, returning ? 'leaving' : 'to_locker');
    return { ok: true, contract: res.contract, nextDueDay: res.nextDueDay };
  }
  return { ok: false, message: 'Action inconnue.' };
}

// Intervention auprès d'un visiteur qui attend un poste : rotation, attente chiffrée ou report. Sans réponse, le profil décide.
export function intervene(state, visitId, choice) {
  const v = state.visits[visitId];
  if (!v || v.state !== 'wait_decision') return { ok: false, message: 'Rien à décider pour cette personne.' };
  if (!['rotate', 'wait', 'defer'].includes(choice)) return { ok: false, message: 'Choix inconnu.' };
  if (choice === 'rotate' && !v.decisionInfo?.canRotate) return { ok: false, message: 'Aucun autre exercice possible en attendant.' };
  v.decision = choice; v.askPlayer = false; v.state = 'choose';
  emit(state, 'InterventionChosen', { visit: v.id, choice });
  return { ok: true };
}
export const waitingAtCounter = (state) => visitorsAtCounter(state);
