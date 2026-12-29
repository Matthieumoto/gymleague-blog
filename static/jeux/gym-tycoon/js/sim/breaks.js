// Pauses des clients : un verre d'eau après un exercice, une douche avant de repartir, et le casier choisi dans le vestiaire. Aucun tirage : la même salle donne
// les mêmes pauses. Sans fontaine, ni vestiaire fermé par des murs, rien ne change. Une pause ne prend jamais le temps d'un exercice ni l'heure du départ.
// Aucun champ nouveau : l'objet visé est v.stationId (il ne se déplace donc pas sous les pieds du client), la pause faite se lit dans la chronologie de la visite.
import { DEFS } from '../data/catalog.js';
import { accessPoint, findPath, pathLength } from './geometry.js';
import { gridFor, walkSpeed } from './stations.js';
import { changingRoom } from './rooms.js';

export const BREAKS = Object.freeze({ drinkSec: 24, showerSec: 60, room: 0.05, shower: 0.05, keepSec: 150 });      // room, shower : ajoutés au service (0 à 1), qui vaut 10 points sur 100
export const ON_BREAK = Object.freeze(['to_water', 'drinking', 'to_shower', 'showering']);
const KINDS = Object.freeze({ water: Object.freeze({ walk: 'to_water', stay: 'drinking', sec: BREAKS.drinkSec }), shower: Object.freeze({ walk: 'to_shower', stay: 'showering', sec: BREAKS.showerSec }) });
const freeLocker = (i) => !i.stored && i.def === 'lockers' && (i.slots ??= []).length < 4;
const taken = (state, id) => Object.values(state.visitors).some((o) => o.stationId === id);
const better = (v, by) => { v.service = Math.min(1, v.service + by); };

// Une place libre : dans le vestiaire d'abord, sinon les premiers casiers posés.
export function lockerFor(state) { const room = changingRoom(state); return (room && state.items.find((i) => room.ids.has(i.id) && freeLocker(i))) || state.items.find(freeLocker); }
// Se changer à l'abri des regards : l'accueil compte un peu plus.
export function changedInRoom(state, v) { if (changingRoom(state)?.ids.has(v.lockerId)) better(v, BREAKS.room); }

// L'objet libre le plus proche à pied, s'il reste assez de temps (secondes) pour y aller et s'en servir.
function nearest(state, v, items, spare) {
  const speed = walkSpeed(state); let best = null;
  for (const it of items) {
    if (taken(state, it.id)) continue; const target = accessPoint(DEFS[it.def], it.x, it.z, it.rot); const path = findPath(gridFor(state), { x: v.x, z: v.z }, target); if (!path) continue;
    const travel = pathLength(v, path) / speed; if (travel <= spare && (!best || travel < best.travel)) best = { it, path, travel };
  }
  return best;
}
function go(v, kind, { it, path }) { v.stationId = it.id; v.path = path; v.pathI = 0; v.state = KINDS[kind].walk; return true; }
const had = (v, kind) => v.timeline.some((e) => e.ev === kind);
const worked = (v) => v.steps.some((s) => s.status === 'done' || s.status === 'alt');

// Avant de choisir la suite : boire une fois par visite, après un premier exercice. L'aller compte double, il faudra revenir.
export function goDrink(state, v) {
  if (v.decision || v.askPlayer || !worked(v) || had(v, 'water')) return false; const all = state.items.filter((i) => i.def === 'water_fountain' && !i.stored); if (!all.length) return false;
  const left = v.steps.reduce((sum, s) => sum + (s.status === 'todo' ? s.min * 60 : 0), 0); const spare = v.leaveBy - state.t - BREAKS.keepSec - BREAKS.drinkSec - left; const to = nearest(state, v, all, spare / 2); return to ? go(v, 'water', to) : false;
}
// Séance finie : une douche du vestiaire, une fois, pour qui a laissé ses affaires dans un casier.
export function goShower(state, v) {
  if (!v.lockerId || !worked(v) || had(v, 'shower')) return false; const room = changingRoom(state); if (!room?.shower) return false;
  const to = nearest(state, v, state.items.filter((i) => i.def === 'shower' && room.ids.has(i.id)), v.leaveBy - state.t - BREAKS.showerSec); return to ? go(v, 'shower', to) : false;
}
// Un pas de pause. tools : { walk, log } de sim/visits.js. L'objet rangé ou vendu entre-temps, le client reprend sa visite.
export function stepBreak(state, v, dt, { walk, log }) {
  const kind = v.state === 'to_water' || v.state === 'drinking' ? 'water' : 'shower'; const k = KINDS[kind]; const done = () => { v.stationId = null; v.path = null; v.state = 'choose'; };
  if (!state.items.some((i) => i.id === v.stationId && !i.stored)) { done(); return; }
  if (v.state === k.walk) { if (walk(state, v, dt)) { v.state = k.stay; v.timer = k.sec; v.path = null; log(state, v, kind, { station: v.stationId }); } return; }
  v.timer -= dt; if (v.timer > 0) return; if (kind === 'shower') better(v, BREAKS.shower); done();
}
