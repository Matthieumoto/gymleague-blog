// Ce qui attend le joueur en première personne (lectures pures, aucune mutation de l'état) : appel qui sonne, décisions posées
// (main levée), clients arrivés au comptoir, clients mécontents dans une file de poste. Chaque entrée porte la position de
// simulation (x, z) pour les indicateurs en bord d'écran. Aussi : la vue d'une décision (choix en cercle) et le flux des pensées.
import { CFG } from '../data/config.js';
import { CALLS } from '../data/calls.js';
import { NEED_LABEL, SIGNAL_TEXT, DECISION_CHOICES, DECISION_BLOCKED, fmt } from '../data/texts.js';
import { PHONE_POINT, isDecision, arrivedAtCounter } from './places.js';
import { curtainView } from './evening.js';
import { covered } from './duty.js';
import { waitOutlook } from './stations.js';

const CHOICE_ORDER = Object.freeze(['rotate', 'wait', 'defer']);
const minutes = (sec) => Math.round(Math.max(0, sec) / 6) / 10;          // en minutes, au dixième
const secondsLeft = (v) => Math.max(0, Math.ceil(v.timer ?? 0));
// Secondes RÉELLES restantes : une décision posée au joueur force la vitesse ×1 (Game.effectiveSpeed), soit CFG.speeds.normal
// secondes de jeu par seconde réelle. C'est ce que le joueur doit lire : 120 s de jeu, c'est 20 s pour aller répondre.
const realSecondsLeft = (v) => Math.max(0, Math.ceil((v.timer ?? 0) / CFG.speeds.normal));
const nameOf = (state, personId) => state.people[personId]?.name || SIGNAL_TEXT.unknownName;
const needLabel = (need) => (need ? NEED_LABEL[need] ?? need : '');
const firstName = (full) => String(full ?? '').trim().split(/\s+/)[0];
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
const visitorsOf = (state) => Object.values(state.visitors);

// Qui appelle : rien tant qu'il n'a pas dit son nom, l'affichage écrit alors « Le téléphone sonne au bureau ».
const callerName = (callId) => (CALLS[callId]?.stranger ? '' : firstName(CALLS[callId]?.from));
function callSignals(state) {
  return state.calls.filter((c) => c.status === 'ringing').map((c) => ({
    kind: 'call', id: c.id, callId: c.callId, name: callerName(c.callId), label: SIGNAL_TEXT.call,
    minutes: c.day === state.day ? minutes(state.t - c.t) : 0, x: PHONE_POINT.x, z: PHONE_POINT.z,
  }));
}
function decisionSignals(state) {
  return visitorsOf(state).filter(isDecision).map((v) => {
    const need = v.decisionInfo?.need ?? null;
    return { kind: 'decision', id: v.id, personId: v.personId, name: nameOf(state, v.personId), need, label: needLabel(need), secondsLeft: secondsLeft(v), realSecondsLeft: realSecondsLeft(v), x: v.x, z: v.z };
  }).sort((a, b) => a.secondsLeft - b.secondsLeft || byId(a, b));
}
function counterSignals(state) {
  return state.queue.map((id) => state.visitors[id]).filter((v) => arrivedAtCounter(v) && !covered(state, v)).map((v) => {
    const returning = v.state === 'counter_return';
    return { kind: 'counter', id: v.id, personId: v.personId, name: nameOf(state, v.personId), returning, label: returning ? SIGNAL_TEXT.counterBack : SIGNAL_TEXT.counter, minutes: minutes(v.counterWait), x: v.x, z: v.z };
  });
}
function unhappySignals(state) {
  return visitorsOf(state).filter((v) => v.state === 'queued' && (v.steps?.[v.stepIdx]?.waitSec ?? 0) > CFG.unhappyWaitSec).map((v) => {
    const step = v.steps[v.stepIdx]; const need = step.chosen ?? step.need;      // le poste devant lequel il fait la file, parfois un remplacement
    return { kind: 'unhappy', id: v.id, personId: v.personId, name: nameOf(state, v.personId), need, label: needLabel(need), minutes: minutes(step.waitSec), x: v.x, z: v.z };
  }).sort((a, b) => b.minutes - a.minutes || byId(a, b));
}

// Plus personne n'est attendu et la salle est vide : le joueur peut baisser le rideau.
function curtainSignals(state) {
  const { ready, message, target } = curtainView(state);
  return ready ? [{ kind: 'curtain', id: target.id, label: message, x: target.x, z: target.z }] : [];
}

// Liste ordonnée : appel, décisions (les plus pressées d'abord), comptoir (ordre de la file), mécontents (les plus longs d'abord), rideau.
// call { id, callId, name, label, minutes } ; decision { personId, name, need, label, secondsLeft (de jeu), realSecondsLeft } ;
// counter { personId, name, returning, label, minutes } ; unhappy { personId, name, need, label, minutes } ; curtain { label } ; toutes { kind, id, x, z }.
export function signalsOf(state) {
  return Object.freeze([...callSignals(state), ...decisionSignals(state), ...counterSignals(state), ...unhappySignals(state), ...curtainSignals(state)].map(Object.freeze));
}

// Ce que donnerait chaque réponse, relu quand le temps ou la partie avance (la vue est lue à chaque image, les chemins coûtent).
const outlooks = new WeakMap();
function outlookOf(state, v) {
  const at = `${state.t}:${state.eventSeq}`; const known = outlooks.get(v);
  if (known?.at === at) return known.value;
  const value = waitOutlook(state, v); outlooks.set(v, { at, value });
  return value;
}

// Choix en cercle d'une décision posée au joueur, ou null dès que le client n'attend plus (le cercle se ferme alors). choices : ce que
// la personne fera vraiment si on le lui demande maintenant ; blocked : choix impossibles, à montrer grisés, hint dit pourquoi.
// need : ce qu'elle venait faire ; label : le poste attendu, parfois un remplacement.
export function decisionView(state, visitId) {
  const v = state.visitors[visitId];
  if (!isDecision(v)) return null;
  const now = outlookOf(state, v); const need = v.decisionInfo?.need ?? null; const equip = needLabel(now?.tag ?? need);
  const canRotate = Boolean(v.decisionInfo?.canRotate) && (now?.canRotate ?? true); const canWait = now?.canWait ?? true;
  const choice = (id, hint) => Object.freeze({ id, label: DECISION_CHOICES[id].label, hint });
  const choices = CHOICE_ORDER.filter((id) => (id === 'rotate' ? canRotate : id !== 'wait' || canWait))
    .map((id) => choice(id, fmt(DECISION_CHOICES[id].hint, { equip: id === 'defer' ? needLabel(need) : equip })));
  const blocked = canWait ? [] : [choice('wait', fmt(DECISION_BLOCKED.wait, { min: Math.max(1, Math.round(now.wait / 60)) }))];
  return Object.freeze({ id: v.id, personId: v.personId, name: nameOf(state, v.personId), need, label: equip, secondsLeft: secondsLeft(v),
    realSecondsLeft: realSecondsLeft(v), waitMinutes: minutes(v.decisionInfo?.wait ?? 0), choices: Object.freeze(choices), blocked: Object.freeze(blocked) });
}

// Numéro d'une pensée (« th42 » → 42) : les numéros croissent avec l'émission, ils servent de curseur.
const thoughtSeq = (th) => { const m = /^th(\d+)$/.exec(th?.id ?? ''); return m ? Number(m[1]) : 0; };
// Pensées des clients émises après le curseur `after` (0 : toutes celles du journal), dans l'ordre d'émission.
// { seq, id, personId, visitId, name, text, cause, need, day, t, x, z } ; x et z valent null si le client est parti.
export function thoughtsSince(state, after = 0) {
  const from = Number.isFinite(after) ? after : 0;
  return Object.freeze(state.thoughts.filter((th) => thoughtSeq(th) > from).map((th) => {
    const v = state.visitors[th.visitId];
    return Object.freeze({ seq: thoughtSeq(th), id: th.id, personId: th.personId, visitId: th.visitId, name: nameOf(state, th.personId), text: th.text,
      cause: th.cause, need: th.need ?? null, day: th.day, t: th.t, x: v ? v.x : null, z: v ? v.z : null });
  }));
}
