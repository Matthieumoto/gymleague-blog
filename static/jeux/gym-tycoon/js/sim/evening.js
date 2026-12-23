// La soirée : heures d'ouverture, courbe d'arrivée, retour promis le lendemain et rideau que le joueur baisse.
// « Rideau baissé » se lit dans la phase (closed) : aucun champ nouveau dans la sauvegarde.
import { CFG, clockStr } from '../data/config.js';
import { CURTAIN_TEXT, fmt } from '../data/texts.js';
import { hotspotOf } from '../data/hotspots.js';
import { emit } from './state.js';

const CURTAIN_ID = 'curtain_down';

export const dayWindow = (day) => (day === 1 ? { start: CFG.open.preopenStart, end: CFG.open.preopenEnd } : { start: CFG.open.dayStart, end: CFG.open.dayEnd });

// Heure d'arrivée pour un nombre aléatoire u de [0, 1] : droites entre les points de CFG.arrivalCurve.
export function arrivalTime(u) {
  const curve = CFG.arrivalCurve;
  const i = Math.max(1, curve.findIndex(([k]) => u <= k));
  const [u0, t0] = curve[i - 1]; const [u1, t1] = curve[i];
  return Math.floor(t0 + (t1 - t0) * (u - u0) / (u1 - u0));
}
// Heure promise (rappel, nouvel essai) : gardée, ramenée dans l'ouverture si elle en sort (anciennes parties : dès 17 h).
export function promisedTime(day, t) {
  const { start, end } = dayWindow(day);
  return Math.min(end, Math.max(start, t));
}

// « Reporter » : la personne revient le lendemain à la même heure, une seule fois. Un essai déjà prévu ce jour-là suffit.
export function comeBackTomorrow(state, visit, need) {
  const day = state.day + 1;
  if ((state.callbacks ?? []).some((c) => c.personId === visit.personId && c.day === day)) return;
  state.callbacks = [...(state.callbacks ?? []), { personId: visit.personId, day, t: visit.t0, free: false, need }];
}

// --- Première nuit et lendemain ----------------------------------------------------------
// Se déduisent de la partie : aucun champ sauvegardé, et la simulation n'en sait rien (jour 1, 17 h 30, horloge arrêtée).
const flag = (state, k) => Boolean(state.quests.flags[k]);
// L'horloge du jeu a démarré : soirée du premier jour lancée, ou jours suivants.
export const clockStarted = (state) => state.day > 1 || flag(state, 'clockRunning');
// Du début à la fin de Q01, dans une partie qui a une salle à nettoyer.
export const firstNight = (state) => state.day === 1 && Boolean(state.renov) && !state.quests.done?.Q01;
// Le bonnet est revenu sur le paillasson : du lendemain à l'ouverture.
export const capOnMat = (state) => state.day === 1 && Boolean(state.renov) && Boolean(state.quests.done?.Q01) && !clockStarted(state);

// --- Rideau ---------------------------------------------------------------------------
const presentCount = (state) => Object.values(state.visitors).filter((v) => v.state !== 'gone').length;
const expectedCount = (state) => (state.schedule ?? []).filter((a) => state.people[a.personId]).length;
// Horloge lancée et rideau levé.
export const eveningRunning = (state) => clockStarted(state) && state.phase !== 'closed';
// Salle vide (comptoir compris) et plus personne à venir.
export const emptyForGood = (state) => Array.isArray(state.schedule) && expectedCount(state) === 0 && presentCount(state) === 0;
// La fuite du premier soir retient le rideau tant qu'elle n'est pas réglée, même avant de couler. Sans cabine WC, elle n'aura pas lieu.
const leakLeft = (state) => state.day === 1 && !flag(state, 'leakFixed') && (flag(state, 'leakStarted') || state.items.some((i) => i.def === 'wc' && !i.stored));
// Premier soir, tout est montré : les quatre personnes ont eu leur réponse au comptoir, la fuite est réglée. Il ne reste que des séances à finir.
const UNSERVED = Object.freeze(['approach', 'counter_wait']);
export const firstEveningShown = (state) => state.day === 1 && Array.isArray(state.schedule) && expectedCount(state) === 0 && !leakLeft(state) && !Object.values(state.visitors).some((v) => UNSERVED.includes(v.state));

// Heure du premier client du jour, venu ou attendu ; null si personne.
export function firstArrival(state) {
  const came = Object.values(state.visits).filter((v) => v.day === state.day).map((v) => v.t0); const due = (state.schedule ?? []).filter((a) => state.people[a.personId]).map((a) => a.t);
  return came.length + due.length ? Math.min(...came, ...due) : null;
}
// Heure la plus tôt pour baisser le rideau (durée réelle minimale d'une journée, voir CFG.open).
export const curtainFrom = (state) => (state.day === 1 ? CFG.open.preopenCurtain : Math.max(CFG.open.dayCurtain, (firstArrival(state) ?? 0) + CFG.open.afterFirst));

// Ce qui empêche de baisser le rideau maintenant : { code, message }, ou null si rien.
export function curtainBlock(state) {
  const block = (code, message) => ({ code, message });
  if (state.phase === 'closed') return block('closed', CURTAIN_TEXT.closed);
  if (!eveningRunning(state)) return block('waiting', CURTAIN_TEXT.waiting);
  const n = presentCount(state);
  if (n > 0) return block('present', n === 1 ? CURTAIN_TEXT.present : fmt(CURTAIN_TEXT.presentMany, { n }));
  if (expectedCount(state) > 0) return block('expected', CURTAIN_TEXT.expected);
  if (leakLeft(state)) return block('leak', CURTAIN_TEXT.leak);
  const from = curtainFrom(state);
  return state.t < from ? block('early', fmt(CURTAIN_TEXT.early, { heure: clockStr(from) })) : null;
}

// Baisse le rideau : la soirée se termine tout de suite. Refusé avec sa raison tant que quelque chose l'empêche.
export function lowerCurtain(state) {
  const block = curtainBlock(state);
  if (block) return { ok: false, ...block };
  state.phase = 'closed';
  emit(state, 'DoorsClosed', {}); emit(state, 'ReadyToClose', {});
  return { ok: true, message: CURTAIN_TEXT.done };
}

// Lecture pour l'interface : { ready, down, code, message, present, expected, target: { id, x, y, z, stand } }.
export function curtainView(state) {
  const block = curtainBlock(state); const p = hotspotOf(CURTAIN_ID);
  return Object.freeze({ ready: !block, down: state.phase === 'closed', code: block?.code ?? null, message: block?.message ?? CURTAIN_TEXT.ready,
    present: presentCount(state), expected: expectedCount(state), target: Object.freeze({ id: CURTAIN_ID, x: p.x, y: p.y, z: p.z, stand: p.stand }) });
}
