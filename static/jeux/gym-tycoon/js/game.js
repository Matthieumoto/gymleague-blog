// Façade du jeu : une seule porte d'entrée pour l'interface (3D, panneaux, tests). Rien ici ne touche au DOM ni à Three.js.
import { CFG, at } from './data/config.js';
import { DEFS } from './data/catalog.js';
import { createState, loadState, buyOffer, placeItem, pickUpItem, sellItem, repairItem, repairWithoutBreakdowns, normalizeDemo, drainEvents, emit, cashFromLedger } from './sim/state.js';
import { migrate } from './sim/migrate.js';
import { beginDay, tick, closeDay, nextDay, proposeTrial, compareVisits } from './sim/day.js';
import { serve, intervene, counterInfo } from './sim/counter.js';
import { visitorsAtCounter, resetPathCache } from './sim/visits.js';
import { initQuests, updateQuests, answerCall, ignoreCall, callView, objectiveOf } from './sim/quests.js';
import { interact, paintClub, scriptedEvents, availableInteractions } from './sim/interactions.js';
import { refreshAggregates, resolveRenewal, normalizeContracts, answerByDay } from './sim/contracts.js';

const LEAK_STEPS = Object.freeze(['leak_close', 'leak_clean', 'leak_open']);   // politique de test : la fuite du premier soir est réglée

const SPEEDS = { normal: CFG.speeds.normal, fast: CFG.speeds.fast, calm: CFG.speeds.calm };

export class Game {
  constructor(state, { dev = false } = {}) {
    this.state = state; this.dev = dev; this.speed = 'normal'; this.pauses = new Set(); this.acc = 0; this.listeners = new Set(); this.dirty = false;
    this.state.flags ??= {}; normalizeContracts(this.state); normalizeDemo(this.state); repairWithoutBreakdowns(this.state); initQuests(this.state); refreshAggregates(this.state);
    if (this.state.quests.flags.clockRunning && !this.state.schedule) beginDay(this.state);
  }
  static fresh({ seed = 1812, clubName = 'Les Forges', dev = false } = {}) { return new Game(createState({ seed, clubName }), { dev }); }
  // Toute sauvegarde passe par migrate() (v1 → v2, version inconnue ou trop récente : erreur explicite) avant d'être chargée.
  static restore(json, opts) { resetPathCache(); return new Game(loadState(migrate(json)), opts); }
  // La file d'évènements à afficher est transitoire : jamais écrite dans la sauvegarde.
  serialize() { const { pendingEvents: _transitoire, ...saved } = this.state; return JSON.stringify(saved); }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  notify(kind = 'change') { this.dirty = true; for (const fn of this.listeners) fn(kind, this); }
  pause(reason) { this.pauses.add(reason); }
  resume(reason) { this.pauses.delete(reason); }
  get paused() { return this.pauses.size > 0; }
  get running() { return Boolean(this.state.quests.flags.clockRunning) || this.state.day > 1; }
  setSpeed(s) { if (SPEEDS[s]) this.speed = s; this.notify('speed'); }

  // Avance le temps de jeu : realDt en secondes réelles. Le temps ne court pas pendant un dialogue, une pause ou le tutoriel d'avant ouverture.
  advance(realDt) {
    if (this.paused || !this.running || this.state.phase === 'closed') return 0;
    const st = this.state;
    const pending = Object.values(st.visitors).some((v) => v.state === 'wait_decision' && v.askPlayer);
    if (pending) return 0;
    this.acc += Math.min(realDt, 0.25) * (this.speed === 'calm' && !this.calmAllowed() ? SPEEDS.normal : SPEEDS[this.speed]);
    let n = 0;
    while (this.acc >= 1 && n < 90) {
      this.acc -= 1; n += 1; tick(st, 1); scriptedEvents(st);
      if (Object.values(st.visitors).some((v) => v.state === 'wait_decision' && v.askPlayer)) break;
    }
    if (n) { updateQuests(st); this.notify('tick'); }
    return n;
  }
  // Les périodes calmes sont accélérées, les pointes reviennent à vitesse normale.
  calmAllowed() { const vs = Object.values(this.state.visitors); return vs.length === 0 && (this.state.schedule?.[0]?.t ?? 1e9) - this.state.t > 120; }

  // --- Commandes (toutes renvoient { ok, message }) ---
  run(fn) { const r = fn(); updateQuests(this.state); this.notify('cmd'); return r; }
  interact(id) { return this.run(() => interact(this.state, id)); }
  interactions() { return availableInteractions(this.state); }
  paint(color, name) { return this.run(() => paintClub(this.state, { color, name })); }
  buy(offerId, requestId) { return this.run(() => buyOffer(this.state, offerId, { requestId })); }
  place(arg) {
    return this.run(() => {
      const st = this.state;
      const it = arg.itemId ? st.items.find((i) => i.id === arg.itemId) : null;
      if (it && it.def === 'bench' && it.id === 'i1' && !st.quests.flags.chassisOut) return { ok: false, message: 'Sors d’abord le châssis de la réserve avec le chariot.' };
      return placeItem(st, arg);
    });
  }
  pickUp(itemId) { return this.run(() => pickUpItem(this.state, itemId)); }
  sell(itemId) { return this.run(() => sellItem(this.state, itemId)); }
  repair(itemId) { return this.run(() => repairItem(this.state, itemId)); }
  answerRenewal(contractId, answer) { return this.run(() => resolveRenewal(this.state, contractId, answer)); }
  // Membres qui hésitent à renouveler (statut « ask ») : le joueur répond au PC avant la fin du jour lastDay, sinon ils partent.
  pendingRenewals() {
    const st = this.state;
    return Object.values(st.contracts).filter((c) => c.status === 'ask')
      .map((c) => ({ contractId: c.id, personId: c.personId, name: st.people[c.personId]?.name ?? c.personId, lastDay: answerByDay(c) }))
      .sort((a, b) => a.lastDay - b.lastDay || a.contractId.localeCompare(b.contractId));
  }
  serve(visitId, action) { return this.run(() => serve(this.state, visitId, action)); }
  counterInfo(visitId) { return counterInfo(this.state, visitId); }
  atCounter() { return visitorsAtCounter(this.state); }
  intervene(visitId, choice) { return this.run(() => intervene(this.state, visitId, choice)); }
  waitingDecision() { return Object.values(this.state.visitors).find((v) => v.state === 'wait_decision' && v.askPlayer) ?? null; }
  answerCall(id, answer) { return this.run(() => answerCall(this.state, id, answer)); }
  ignoreCall(id) { return this.run(() => ignoreCall(this.state, id)); }
  ringing() { return this.state.calls.find((c) => c.status === 'ringing') ?? null; }
  callView(c) { return callView(this.state, c); }
  objective() { return objectiveOf(this.state); }

  closeCash() { return this.run(() => { const r = closeDay(this.state); if (r.ok) { this.state.quests.flags.ticketFound = true; } return r; }); }
  nextDay() {
    return this.run(() => { const r = nextDay(this.state); if (r.ok) { this.acc = 0; resetPathCache(); } return r; });
  }
  readReview(id) { return this.run(() => { const r = this.state.reviews.find((x) => x.id === id); if (!r) return { ok: false }; r.read = true; this.state.quests.flags.reviewRead = true; return { ok: true, review: r }; }); }
  proposeTrial(reviewId) { return this.run(() => proposeTrial(this.state, reviewId)); }
  // Q08 : compare la première visite et le retour à partir du journal. N'ouvre la récompense que si l'amélioration est mesurée.
  compare(reviewId) {
    return this.run(() => {
      const st = this.state; const r = st.reviews.find((x) => x.id === reviewId);
      const first = r?.visitId && st.visits[r.visitId];
      const back = first && Object.values(st.visits).find((v) => v.retryOf === first.id && v.closed);
      if (!first || !back) return { ok: false, message: 'Le retour n’a pas encore eu lieu.' };
      const cmp = compareVisits(st, first.id, back.id);
      cmp.intent = st.people[first.personId].lastIntent ?? null;
      if (cmp.improved && cmp.back.done >= cmp.first.done) { st.quests.flags.firstRecovery = true; st.people[first.personId].fixedVerified = true; emit(st, 'FirstRecovery', { person: first.personId }); }
      else { st.quests.flags.recoveryFailed = true; cmp.diagnosis = back.steps.find((s) => s.cause)?.cause ?? 'NONE'; }
      return { ok: true, comparison: cmp };
    });
  }
  events() { return drainEvents(this.state); }
  cashCheck() { return cashFromLedger(this.state) === this.state.cashCents; }

  // Avance de test déterministe : réservée au développement (jamais proposée sans le drapeau dev). onSync : voir devFastForward.
  devSkipTo(day, { onSync = null } = {}) {
    if (!this.dev) return { ok: false, message: 'Réservé au développement.' };
    return this.run(() => devFastForward(this.state, day, { onSync }));
  }
}

// Politique de test : répare au matin ce qui est en panne, accueille tout le monde, vend à qui accepte, règle la fuite des WC,
// clôture, passe au jour suivant. Même graine, même résultat.
// onSync(state, moment) : appelé là où une synchronisation peut partir ('pas' après chaque seconde de jeu et ses décisions,
// 'cloture' après la clôture, 'jour' après le passage au jour suivant). Réservé aux tests des règles serveur 13 à 15.
export function devFastForward(state, targetDay, { purge = true, onSync = null } = {}) {
  const sync = (moment) => onSync?.(state, moment);
  let guard = 0;
  state.quests.flags.clockRunning = true;
  if (!state.schedule && state.day === 1) beginDay(state);
  while (state.day < targetDay && guard++ < 400) {
    let g2 = 0;
    for (const it of state.items) if (it.status === 'broken') repairItem(state, it.id);
    while (state.phase !== 'closed' && g2++ < 40000) {
      tick(state, 1); scriptedEvents(state);
      if (state.quests.flags.leakStarted && !state.quests.flags.leakFixed) for (const id of LEAK_STEPS) interact(state, id);
      for (const v of visitorsAtCounter(state)) serve(state, v.id, v.state === 'counter_return' ? { type: 'sell', payment: 'card' } : { type: 'sell', payment: 'card' }).ok || serve(state, v.id, { type: 'trial' });
      const w = Object.values(state.visitors).find((x) => x.state === 'wait_decision'); if (w) intervene(state, w.id, w.decisionInfo?.canRotate ? 'rotate' : 'wait');
      sync('pas');
    }
    closeDay(state); sync('cloture');
    nextDay(state, { purge }); sync('jour');
  }
  updateQuests(state);
  return { ok: true, day: state.day };
}
export { DEFS, at };
