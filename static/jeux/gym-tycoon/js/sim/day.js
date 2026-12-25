// Journée : horloge, arrivées, fermeture, clôture de caisse (une seule fois), journée suivante, avis du lendemain.
import { CFG, at } from '../data/config.js';
import { SCRIPTED, ARCHETYPES, ARCH_ORDER, FIRST_NAMES } from '../data/people.js';
import { stepsFor } from './wishes.js';
import { REVIEWS, NEED_SHORT, phrase } from '../data/texts.js';
import { nextFloat, nextInt, pick } from './rng.js';
import { doneReview, WAIT_NOTICED } from './reasons.js';
import { addEntry, announce, emit, deliverOrders, returnDemo } from './state.js';
import { makePerson, spawnVisit, stepAll, thought } from './visits.js';
import { dayWindow, arrivalTime, promisedTime } from './evening.js';
import { processDue, hasAccess, refreshAggregates } from './contracts.js';
import { nextId } from './ids.js';
import { purgeState } from './purge.js';
import { trialTime } from './retry.js';
import { curiousArrivals } from './curious.js';
import { isComfort, vendingIncome } from './comfort.js';
import { eveningClosed, morning } from './reputation.js';
import { payStaff, staffMorning, staffTick } from './staff.js';

// Les personnes scénarisées n'arrivent qu'au premier soir : une purge qui viderait `people` plus tard ne doit pas les recréer.
export function ensurePeople(state) {
  if (state.day !== 1 || Object.keys(state.people).length) return;
  for (const s of SCRIPTED) state.people[s.id] = makePerson(s);
}

// Abonnés qui viennent ce soir (deux tirages au plus chacun) ; Nora, le jour 2, à l'heure du vieux ticket.
function memberArrivals(state) {
  const out = [];
  for (const p of Object.values(state.people)) {
    if (hasAccess(state, p.id) && p.freq > 0 && nextFloat(state) < p.freq / 30 * 1.2) out.push({ t: arrivalTime(nextFloat(state)), personId: p.id });
    if (state.day === 2 && p.id === 'nora') out.push({ t: at(18, 12), personId: p.id, fixed: true });
  }
  return out;
}
// Retours promis (report, essai gratuit demandé) : consommés le jour dit.
function promisedArrivals(state) {
  const due = (state.callbacks ?? []).filter((c) => c.day === state.day);
  state.callbacks = (state.callbacks ?? []).filter((c) => c.day !== state.day);
  return due.map((cb) => ({ t: promisedTime(state.day, cb.t), personId: cb.personId, callback: cb }));
}
// Prénom d'un inconnu : un seul tirage, puis le prénom suivant de la liste tant qu'un abonné, un visiteur récent ou quelqu'un attendu ce
// soir (tonight) le porte : deux clients du même prénom deux soirs de suite passeraient pour le même. Plus d'abonnés que de prénoms : on
// évite au moins ceux d'hier et de ce soir. Ne regarde que des personnes que la purge garde : elle ne change pas la suite de la partie.
const NAME_DAYS = Object.freeze({ wide: 14, narrow: 2 });
const freshName = (state, tonight = []) => nameFrom(state, FIRST_NAMES.indexOf(pick(state, FIRST_NAMES)), tonight);
// La même règle à partir d'un rang donné, sans tirage : les curieux tirent le leur à part.
function nameFrom(state, from, tonight) {
  const people = Object.values(state.people); const here = new Set(tonight);
  const seen = (p, days) => here.has(p.id) || state.day - (p.lastVisitDay ?? -Infinity) < days;
  const borne = (known) => new Set(people.filter(known).map((p) => p.name));
  const free = (taken) => FIRST_NAMES.map((_, k) => FIRST_NAMES[(from + k) % FIRST_NAMES.length]).find((name) => !taken.has(name));
  return free(borne((p) => hasAccess(state, p.id) || seen(p, NAME_DAYS.wide))) ?? free(borne((p) => seen(p, NAME_DAYS.narrow))) ?? FIRST_NAMES[from];
}
function newArrivals(state, expected) {
  const out = []; const tonight = expected.map((a) => a.personId);
  const n = nextInt(state, 3, 5) + Math.min(4, Math.floor(state.day / 8));
  for (let i = 0; i < n; i += 1) {
    const key = pick(state, ARCH_ORDER); const a = ARCHETYPES[key];
    const id = nextId(state, 'person');
    state.people[id] = makePerson({ id, name: freshName(state, [...tonight, ...out.map((o) => o.personId)]), limitMin: a.limitMin, patienceMin: a.patienceMin, refMin: 12, acceptAlt: key !== 'runner_strict' && key !== 'upper', rotate: key === 'upper' || key === 'hybrid',
      budgetCents: 4500, fidelity: nextFloat(state) < 0.4 ? 'fidele' : 'moyen', writes: nextFloat(state) < 0.35, steps: stepsFor(state, id, key), archetype: key, freq: nextInt(state, 6, 12) });
    out.push({ t: arrivalTime(nextFloat(state)), personId: id });
  }
  return out;
}
// Une seule venue par personne et par soir : l'essai offert passe avant un autre rappel, puis l'heure fixe, puis l'heure tirée.
const priority = (a) => (a.callback?.free ? 3 : a.callback ? 2 : a.fixed ? 1 : 0);
function onePerEvening(arrivals) {
  const best = new Map();
  for (const a of arrivals) { const b = best.get(a.personId); if (!b || priority(a) > priority(b)) best.set(a.personId, a); }
  return arrivals.filter((a) => best.get(a.personId) === a);
}

// L'ordre des appels est celui des tirages : ne pas le changer. Les curieux que la réputation amène viennent en plus, tirés à part.
function drawnArrivals(state) {
  const expected = [...memberArrivals(state), ...promisedArrivals(state)];
  const usual = onePerEvening([...expected, ...newArrivals(state, expected)]);
  return [...usual, ...curiousArrivals(state, usual, { make: makePerson, arrivalAt: arrivalTime, nameFrom: (from, tonight) => nameFrom(state, from, tonight) })];
}

// Les arrivées d'une journée sont tirées au début, une fois, avec l'aléa sauvegardé : recharger ne change rien.
export function scheduleDay(state) {
  state.schedule = (state.day === 1 ? SCRIPTED.map((s) => ({ t: s.arrive, personId: s.id })) : drawnArrivals(state)).sort((a, b) => a.t - b.t);
}

export function beginDay(state) {
  ensurePeople(state);
  state.phase = state.day === 1 ? 'preopen' : 'open';
  state.t = dayWindow(state.day).start;
  state.dayStats[state.day] = { visits: 0, entered: 0, before_badge: 0, sales: 0, trials: 0 };
  deliverOrders(state);
  scheduleDay(state);
  emit(state, 'DayStarted', { day: state.day });
}

// Avance d'un pas de dt secondes de jeu (dt entier de 1 s). Aucun rendu, aucun DOM.
// held : objets que le joueur a en main, essuie ou utilise ; les employés n'y touchent pas.
export function tick(state, dt = 1, { held = [] } = {}) {
  state.t += dt;
  if (state.phase === 'preopen' || state.phase === 'open') {
    while (state.schedule?.length && state.schedule[0].t <= state.t) {
      const a = state.schedule.shift(); const p = state.people[a.personId];
      if (!p) continue;
      const v = spawnVisit(state, p, { callback: Boolean(a.callback) });
      if (a.callback?.free) { v.trial = true; v.badge = true; v.state = 'approach'; v.member = true; v.retryOf = a.callback.retryOf; }
      if (state.flags.guided && state.day === 1) v.askPlayer = true;
    }
    if (state.t >= dayWindow(state.day).end) { state.phase = 'closing'; emit(state, 'DoorsClosed', {}); }
  }
  // Promesse « avant 18 h 40 » (même soir) : échec si l'heure passe sans passage réalisé.
  for (const pr of Object.values(state.promises)) {
    if (pr.status === 'open' && pr.deadlineT && state.t > pr.deadlineT) {
      const v = Object.values(state.visits).find((x) => x.personId === pr.personId && x.day === state.day);
      const st = v?.steps.find((s) => s.need === pr.need);
      pr.status = st && (st.status === 'done') ? 'kept' : (v ? 'broken' : 'void');
      if (pr.status === 'void') continue;
      emit(state, 'PromiseResolved', { promise: pr.id, person: pr.personId, result: pr.status });
      if (v) v.promiseResult = pr.status;
    }
  }
  stepAll(state, dt); staffTick(state, { held });
  if (state.phase === 'closing') {
    const stillIn = Object.values(state.visitors).some((v) => !['gone'].includes(v.state));
    if (!stillIn) { state.phase = 'closed'; emit(state, 'ReadyToClose', {}); }
  }
}

export function advanceSeconds(state, seconds) { for (let i = 0; i < seconds; i += 1) tick(state, 1); }

// Clôture : une seule fois par journée, frais fixes et consommables, rapport séparé caisse / achats / encaissements.
export function closeDay(state) {
  if (state.closedDays.includes(state.day)) return { ok: false, message: 'Journée déjà clôturée.', report: state.report?.[state.day] };
  if (state.phase !== 'closed') return { ok: false, message: 'Des visiteurs sont encore dans le club.' };
  const stats = state.dayStats[state.day];
  addEntry(state, { type: 'fixed_costs', cents: -CFG.fixedCostPerDay, ref: 'club', note: 'Frais fixes de la journée' });
  const visits = stats.entered;
  if (visits > 0) addEntry(state, { type: 'consumables', cents: -visits * CFG.visitCost, ref: 'visits', note: `${visits} visite${visits > 1 ? 's' : ''} à 0,50\u00a0€` });
  const sold = vendingIncome(state, visits); if (sold > 0) addEntry(state, { type: 'vending', cents: sold, ref: 'bar', note: 'Distributeur' });
  const salaries = payStaff(state);
  state.closedDays.push(state.day); eveningClosed(state);
  const e = state.ledger.filter((x) => x.day === state.day);
  const sum = (f) => e.filter(f).reduce((a, b) => a + b.cents, 0);
  const report = { day: state.day, visits, enteredNames: Object.values(state.visits).filter((v) => v.day === state.day && v.score !== null).map((v) => v.personId),
    opening: state.cashCents - sum(() => true), purchases: sum((x) => x.type === 'purchase'), collected: sum((x) => x.type === 'subscription'), fixed: sum((x) => x.type === 'fixed_costs'),
    ...(sold > 0 ? { vending: sold } : {}), ...(salaries < 0 ? { salaries } : {}), consumables: sum((x) => x.type === 'consumables'), closing: state.cashCents, activeMembers: state.activeMembers, nextDueDay: state.nextDueDay, leftBeforeBadge: stats.before_badge };
  (state.report ??= {})[state.day] = report;
  emit(state, 'ShiftClosed', { day: state.day, cash: state.cashCents });
  return { ok: true, report };
}

// Journée suivante : livraisons, échéances, avis (jamais avant la visite), nouvelles arrivées.
// purge: false ne sert qu'aux tests de déterminisme (la purge ne doit rien changer à la suite de la partie).
export function nextDay(state, { purge = true } = {}) {
  if (!state.closedDays.includes(state.day)) return { ok: false, message: 'Clôture la caisse d’abord.' };
  const prev = state.day;
  const returned = returnDemo(state); if (returned) announce(state, 'DemoReturned');   // la démonstration fournisseur est reprise (drapeau demo ou offre treadmill_demo)
  state.day += 1; state.visitors = {}; state.queue = []; state.reservations = []; state.phase = 'open';
  state.dayStats[state.day] = { visits: 0, entered: 0, before_badge: 0, sales: 0, trials: 0 };
  for (const it of state.items) { it.occ = null; it.until = 0; it.queue = []; it.slots = it.def === 'lockers' ? [] : it.slots; it.dirt = isComfort(it.def) ? 0 : Math.min(1, it.dirt + 0.02); }
  const due = processDue(state); staffMorning(state);
  generateReviews(state, prev); morning(state, prev);
  if (purge) purgeState(state);
  beginDay(state);
  refreshAggregates(state);
  return { ok: true, day: state.day, due, returned };
}

const missedKey = (s) => (['FULL', 'RESERVATION'].includes(s.cause) || (s.cause === 'TIME' && (s.waitSec ?? 0) >= WAIT_NOTICED) ? 'FULL' : ['BROKEN', 'BLOCKED', 'TIME'].includes(s.cause) ? s.cause : 'MISSING');
// Avis du lendemain, générés par ce qui s'est produit la veille. Un avis est une publication fictive volontaire.
export function generateReviews(state, day) {
  const visits = Object.values(state.visits).filter((v) => v.day === day && v.score !== null);
  let negative = 0;
  for (const v of visits) {
    const p = state.people[v.personId];
    const missed = v.steps.find((s) => s.status === 'missed' && s.cause);
    const alt = v.steps.find((s) => s.status === 'alt');
    const wrote = missed || (alt && p.writes) || (p.writes && v.score < 75) || (v.waitSec > 240 && p.writes);
    if (!wrote) continue;
    const said = missed || alt ? null : doneReview(state, v);      // tout fait : la vraie raison d'une note moyenne
    const need = (missed ?? alt ?? said).need;
    const cause = missed?.cause ?? (alt ? 'ALT' : said.cause);
    const key = missed ? missedKey(missed) : alt ? 'ALT' : said.key;
    const tpl = (REVIEWS[key] ?? REVIEWS.OK)[state.eventSeq % (REVIEWS[key] ?? REVIEWS.OK).length];
    const dur = (missed ?? alt)?.min ?? 20;
    const text = phrase(tpl, { need, min: Math.round((missed?.waitSec ?? v.waitSec) / 60) || Math.round(v.waitSec / 60), dur });
    const r = { id: nextId(state, 'review'), day: day + 1, forDay: day, personId: p.id, visitId: v.id, rating: Math.max(1, Math.min(5, Math.round(v.score / 20))), text, need, cause, requested: key === 'ALT' ? need === 'run' || (alt?.chosen === 'bike') ? 'run' : null : null };
    if (v.score < 60 || key === 'ALT') negative += 1;
    state.reviews.push(r); emit(state, 'ReviewPosted', { review: r.id, person: p.id, visit: v.id });
  }
  if (negative === 0 && visits.length) {
    const best = visits.sort((a, b) => b.score - a.score)[0];
    state.reviews.push({ id: nextId(state, 'review'), day: day + 1, forDay: day, personId: best.personId, visitId: best.id, rating: 5, text: pick(state, REVIEWS.COMPLIMENT), need: null, cause: 'OK' });
    const id = nextId(state, 'person');
    state.people[id] = makePerson({ id, name: freshName(state), limitMin: 45, patienceMin: 8, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: ARCHETYPES.runner.steps, archetype: 'runner' });
    (state.callbacks ??= []).push({ personId: id, day: day + 1, t: at(17, 40), free: false, request: true });
    state.reviews.push({ id: nextId(state, 'review'), day: day + 1, forDay: day, personId: id, visitId: null, rating: null, text: 'Demande d’essai d’un prospect identifié.', need: 'run', cause: 'REQUEST', request: true });
  }
}

// Un essai gratuit attend déjà cette personne : une seule venue par soir, un second serait perdu (onePerEvening).
export const trialPlanned = (state, personId) => (state.callbacks ?? []).some((c) => c.free && c.personId === personId);

// Q08 : proposer un nouvel essai gratuit à une personne, au créneau comparable à celui du problème, puis à l'ouverture (sim/retry.js).
// { ok, day, early } : early, elle vient dès l'ouverture.
export function proposeTrial(state, reviewId) {
  const r = state.reviews.find((x) => x.id === reviewId);
  if (!r || !r.visitId) return { ok: false, message: 'Cet avis ne vient pas d’une visite identifiée.' };
  const first = state.visits[r.visitId]; const p = state.people[r.personId];
  if (!first || !p) return { ok: false, message: 'La visite de cet avis n’est plus dans le journal.' };
  if (trialPlanned(state, p.id)) return { ok: false, message: `Un essai est déjà prévu pour ${p.name}.` };
  const { t, early } = trialTime(state, first); (state.callbacks ??= []).push({ personId: p.id, day: state.day + 1, t, free: true, retryOf: r.visitId, need: r.need });
  if (state.quests.flags.recoveryFailed) state.quests.flags.recoveryFailed = false;      // nouvel essai : l'ancien retour ne compte plus
  p.fixedVerified = false; emit(state, 'TrialProposed', { person: p.id, retryOf: r.visitId });
  return { ok: true, day: state.day + 1, early };
}

// Comparaison « première visite / retour » à partir du journal.
export function compareVisits(state, firstId, backId) {
  const col = (v) => ({ visit: v.id, day: v.day, programme: v.steps.map((s) => `${NEED_SHORT[s.need] ?? s.need}`).join(' + '), done: v.steps.filter((s) => s.status !== 'missed').length, total: v.steps.length,
    waitSec: Math.round(v.waitSec), substitution: v.steps.find((s) => s.status === 'alt')?.alt ?? null, score: Math.round(v.score ?? 0), cause: v.steps.find((s) => s.cause)?.cause ?? null, intent: null });
  const a = state.visits[firstId]; const b = state.visits[backId];
  const first = col(a); const back = col(b);
  const p = state.people[a.personId];
  return { first, back, improved: back.score > first.score || back.done > first.done || back.waitSec < first.waitSec, memory: p.memory };
}
export { thought };

// Q08 : compare la première visite et le dernier retour d'après le journal. La mission n'est réussie que si l'amélioration est mesurée.
export function compareReturn(state, reviewId) {
  const r = state.reviews.find((x) => x.id === reviewId); const first = r?.visitId && state.visits[r.visitId];
  const back = first && Object.values(state.visits).findLast((v) => v.retryOf === first.id && v.closed);
  if (!first || !back) return { ok: false, message: 'Le retour n’a pas encore eu lieu.' };
  const cmp = compareVisits(state, first.id, back.id); const person = state.people[first.personId]; cmp.intent = person.lastIntent ?? null;
  if (cmp.improved && cmp.back.done >= cmp.first.done) { state.quests.flags.firstRecovery = true; person.fixedVerified = true; emit(state, 'FirstRecovery', { person: first.personId }); }
  else { state.quests.flags.recoveryFailed = true; cmp.diagnosis = back.steps.find((s) => s.cause)?.cause ?? 'NONE'; }
  return { ok: true, comparison: cmp };
}
