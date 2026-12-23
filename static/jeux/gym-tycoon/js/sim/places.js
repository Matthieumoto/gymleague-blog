// Lieux de la première personne (module pur, aucun DOM) : ce qu'ouvre la touche E sur une cible à portée (comptoir, téléphone,
// PC, carnet, bonnet, décision, fiche) et la touche T du téléphone. On ne sert que depuis l'arrière du comptoir (passage ou portillon).
// Chaque résultat suit la façade : { ok, message } avec open (et id) quand un écran s'ouvre, code quand c'est refusé.
import { CFG } from '../data/config.js';
import { SIGNAL_TEXT } from '../data/texts.js';
import { PHONE, queueSpot, roomAt, behindCounterAt } from './geometry.js';

const UNIQUE = Object.freeze(['notebook', 'cap', 'bell']);      // un seul exemplaire : le nom de l'écran suffit, sans identifiant
const COUNTER_STATES = Object.freeze(['counter_wait', 'counter_return']);
// Point du téléphone au sol (centre du combiné) : sonnerie positionnelle, indicateur et distance de la touche T.
export const PHONE_POINT = Object.freeze({ x: (PHONE.x0 + PHONE.x1) / 2, z: (PHONE.z0 + PHONE.z1) / 2 });

const finitePos = (p) => Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
const fail = (code, message) => ({ ok: false, code, message });
const opened = (open, id) => (id === undefined ? { ok: true, message: '', open } : { ok: true, message: '', open, id });
export const badPosition = () => fail('bad_position', 'Position du joueur inconnue.');

// Décision posée au joueur : le client lève la main (D7).
export const isDecision = (v) => Boolean(v) && v.state === 'wait_decision' && Boolean(v.askPlayer);
// Client qui attend d'être servi au comptoir (dans la file, première venue ou retour pour s'inscrire).
export const waitsAtCounter = (state, id) => state.queue.includes(id) && COUNTER_STATES.includes(state.visitors[id]?.state);
// Client arrivé à sa place : un client qui revient s'inscrire et marche encore vers la file n'y est pas encore.
export const arrivedAtCounter = (v) => Boolean(v) && (v.state === 'counter_wait' || (v.state === 'counter_return' && v.counterWait > 0));
// Premier arrivé de la file : c'est lui qu'on sert. Quelqu'un qui revient de sa séance et traverse encore la salle ne fait attendre personne.
export const firstArrived = (state) => state.queue.map((id) => state.visitors[id]).find(arrivedAtCounter) ?? null;
// Le même, une fois à sa place : la personne que le joueur a en face de lui. Tant qu'elle avance dans la file, null. Arrêtée ailleurs (place
// inaccessible, partie rechargée), elle compte aussi : elle ne viendra pas plus près.
const AT_PLACE = 0.3;                // m
const standing = (v) => v.px === undefined || (v.px === v.x && v.pz === v.z);
export function deskClient(state) {
  const v = firstArrived(state); if (!v) return null;
  const spot = queueSpot(state.queue.indexOf(v.id));
  return standing(v) || Math.hypot(v.x - spot.x, v.z - spot.z) <= AT_PLACE ? v : null;
}
export const ringingCall = (state) => state.calls.find((c) => c.status === 'ringing') ?? null;

// Le PC s'allume avec le courant : même réponse pour la touche E et pour le bouton de la vue plan.
export const pcAccess = (state) => (state.quests.flags.power ? opened('pc') : fail('no_power', SIGNAL_TEXT.noPower));

function phoneResult(state) {
  const call = ringingCall(state);
  return call ? opened('call', call.id) : fail('silent', SIGNAL_TEXT.phoneSilent);
}

// Cible à portée (hors action du tutoriel) → ce que E ouvre. t : cible de sim/reach.js ; pos : position du joueur { x, z }.
export function openTarget(state, t, pos) {
  const atCounter = t.kind === 'counter' || (t.kind === 'person' && waitsAtCounter(state, t.id));
  if (atCounter && !behindCounterAt(pos)) return fail('wrong_side', SIGNAL_TEXT.wrongSide);
  if (t.kind === 'counter') return opened('counter');
  if (atCounter) return opened('counter', t.id);
  if (t.kind === 'phone') return phoneResult(state);
  if (t.kind === 'pc') return pcAccess(state);
  if (UNIQUE.includes(t.kind)) return opened(t.kind);
  // Carton de la réserve, ou banc du chariot : il passe en main (la pose, dans la salle, est une autre commande).
  if (t.kind === 'parcel') return { ...opened('take', t.id), take: { uid: t.uid, def: t.def } };
  if (t.kind === 'stored') return t.ready ? { ...opened('take', t.id), take: { itemId: t.id, def: t.def, rot: 0 } } : fail('no_kit', SIGNAL_TEXT.noKit);
  if (t.kind === 'person' && isDecision(state.visitors[t.id])) return opened('decision', t.id);
  return opened(t.kind, t.id);
}

// Touche T : possible depuis le bureau ou à moins de CFG.phoneReach du téléphone.
export function canPickUpPhone(pos) {
  if (!finitePos(pos)) return false;
  return roomAt(pos) === 'office' || Math.hypot(pos.x - PHONE_POINT.x, pos.z - PHONE_POINT.z) <= CFG.phoneReach;
}
// Décroche avec T : ouvre l'appel qui sonne si le joueur est assez près, sinon dit où il sonne.
export function pickUpPhone(state, pos) {
  if (!finitePos(pos)) return badPosition();
  if (!ringingCall(state)) return fail('silent', SIGNAL_TEXT.phoneSilent);
  return canPickUpPhone(pos) ? phoneResult(state) : fail('not_here', SIGNAL_TEXT.phoneElsewhere);
}
