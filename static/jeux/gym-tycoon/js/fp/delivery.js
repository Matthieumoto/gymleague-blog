// Livraison des achats, partie pure : ce que fait la camionnette, où marche le livreur, quand les cartons sont posés. La partie possède l'article
// dès l'achat (sim/state.js) : rien ici n'est sauvegardé, et rien ne se perd si la page se ferme au milieu. Temps réel, en secondes.
// Une tournée : la camionnette arrive, le livreur sort son diable, va jusqu'à la réserve, pose tout, revient, et elle repart.
import { pathTrack, smoothCorners } from './guide.js';
import { circleHitsBox } from '../sim/geometry.js';
import { WAIT_SPOTS } from '../sim/plan.js';

export const DELIVERY = Object.freeze({
  pause: 0.6, seated: 8,             // s : départ quand le joueur a quitté le PC, ou après ce temps s'il y reste ; chaque achat le relance
  street: 8,                         // s : patience pour une voiture qui passe
  arrive: 3.3, open: 0.3, drop: 0.7, landed: 0.35, shut: 0.2, leave: 3,
  loaded: 2.2, light: 2.9,           // m/s : à l'aller, puis au retour, diable vide
  polite: 2,                         // s : il s'arrête devant le joueur, puis passe : personne ne bloque personne
  still: 6,                          // s : animations réduites, rien ne bouge dehors, les cartons sont là après ce temps
});
// Camionnette, repère de la rue (origine au pied de la porte, x comme la salle, d vers les façades d'en face) : arrêtée le long du trottoir.
export const VAN = Object.freeze({ x: 0.3, d: 4.66, from: 28, brake: 12, pull: 4 });      // m ; m parcourus avant l'arrêt, dont le freinage ; m/s² au départ
// À pied : derrière la camionnette, le passage piéton (bordure basse), puis la porte. Rideau baissé, il passe par la cour, au bout de la façade.
const KERB = Object.freeze([[-1.5, 5.75], [-2.3, 5.5], [-2.65, 4.9], [-2.65, 3], [-2.2, 1.7]]);
const DOORWAY = Object.freeze([[-0.6, 0.8], [-0.55, -0.45]]); const YARD = Object.freeze([[-3.4, 1.35], [-9.4, 1.35]]);
const middle = (plan) => (plan.door.x0 + plan.door.x1) / 2;
const out = (plan) => ([x, d]) => ({ x: middle(plan) + x, z: -d });
const DOORSTEP = 0.35;                                                      // m : derrière le rideau
const EDGE = Object.freeze({ low: 3.72, high: 3.3, drop: -0.115 });      // m : bordure du trottoir, hauteur de la voie

// Dans la salle il passe au large du comptoir, derrière ceux qui attendent, puis prend le portillon de face.
const WIDE = 0.58;                   // m entre son axe et les places d'attente
const HALL = Object.freeze([[WIDE, -0.5], [WIDE, 0.55], [-0.6, 0.85]].map(([dx, dz], i) => { const p = WAIT_SPOTS[i ? WAIT_SPOTS.length - 1 : 0]; return Object.freeze({ x: p.x + dx, z: p.z + dz }); }));
// Chemin par ces points ; une machine barre le passage : le plus court.
function indoors(walk, from, to) { const path = []; let at = from; for (const p of [...HALL, to]) { const leg = walk(at, p); if (!leg) return walk(from, to); path.push(...leg); at = leg.at(-1) ?? p; } return path; }

// Il s'arrête un peu avant le bout : son diable est devant lui.
const STOP = 0.4;
function short(path) { const [a, b] = path.slice(-2); const l = Math.hypot(b.x - a.x, b.z - a.z); return l > STOP * 2 ? [...path.slice(0, -1), { x: b.x + ((a.x - b.x) * STOP) / l, z: b.z + ((a.z - b.z) * STOP) / l }] : path; }

// Trajet du livreur : { track, inside }. walk(from, to) : Game.playerPath ; open : la porte se passe. Sans chemin jusqu'à la réserve : par la cour.
export function deliveryRoute(plan, { walk = () => null, open = true } = {}) {
  const at = out(plan); const door = DOORWAY.map(at); const path = open ? indoors(walk, door.at(-1), plan.access.find((a) => a.id === 'reserve')) : null;
  const points = path ? [...KERB.map(at), ...door, ...short(path)] : [...KERB, ...YARD].map(at); return Object.freeze({ track: pathTrack(smoothCorners(points)), inside: Boolean(path) });
}
// Point du trajet à s mètres : { x, z, ux, uz, y } ; y : le trottoir est plus haut que la voie.
export function pointAt(track, s) {
  const d = Math.min(track.total, Math.max(0, s)); const g = track.segs.findLast((x) => d >= x.d) ?? track.segs[0]; const t = d - g.d; const z = g.z + g.uz * t;
  const k = Math.min(1, Math.max(0, (-z - EDGE.high) / (EDGE.low - EDGE.high))); return { x: g.x + g.ux * t, z, ux: g.ux, uz: g.uz, y: EDGE.drop * k };
}
// Pas de côté du livreur devant quelqu'un : écart à prendre depuis son tracé (m, + à sa droite), le plus près de celui qu'il a déjà ; 0 : la voie est
// libre ; null : aucune place, il attend son tour. steps : tracé autour de lui, dans son sens de marche (ahead) ; people : [{ x, z }] ; solids : murs et machines.
export const DODGE = Object.freeze({ room: 0.62, near: 1.9, behind: 0.6, step: 0.1, most: 1.1, body: 0.27, rate: 1.4 });      // m : entre les deux corps ; devant, derrière ; écart permis ; m/s
export const beside = (w, off) => ({ ...w, x: w.x + w.uz * off, z: w.z - w.ux * off });
export function dodge(steps, people, solids = [], was = 0) {
  const met = people.flatMap((q) => {
    const far = steps.map((w) => Math.hypot(q.x - w.x, q.z - w.z)); const i = far.indexOf(Math.min(...far)); const w = steps[i]; const along = (q.x - w.x) * w.ux + (q.z - w.z) * w.uz;
    return (i === 0 && along < 0) || (i === steps.length - 1 && along > 0) ? [] : [{ i, side: (q.x - w.x) * w.uz - (q.z - w.z) * w.ux }];
  });
  const passes = (off) => met.every((m) => Math.abs(m.side - off) >= DODGE.room - 1e-9); if (passes(0)) return 0;
  const free = (off) => met.every(({ i }) => [-4, 0, 4].every((k) => { const p = beside(steps[Math.min(steps.length - 1, Math.max(0, i + k))], off); return !solids.some((b) => circleHitsBox(p, DODGE.body, b)); }));
  return met.flatMap((m) => [m.side - DODGE.room, m.side + DODGE.room]).filter((off) => Math.abs(off) <= DODGE.most && passes(off) && free(off)).sort((a, b) => Math.abs(a - was) - Math.abs(b - was))[0] ?? null;
}
// Camionnette au temps t d'une étape : { x, d, run } (repère de la rue ; run : mètres roulés, pour les roues), ou null quand elle n'est pas là.
export function vanAt(phase, t) {
  if (phase === 'idle' || phase === 'called') return null;
  if (phase === 'leave') { const run = (VAN.pull * t * t) / 2; return { x: VAN.x + run, d: VAN.d, run }; }
  if (phase !== 'arrive') return { x: VAN.x, d: VAN.d, run: 0 };
  // Allure constante, puis freinage régulier jusqu'à l'arrêt.
  const speed = (VAN.from + VAN.brake) / DELIVERY.arrive; const slow = (2 * VAN.brake) / speed; const left = Math.max(0, DELIVERY.arrive - t);
  const gap = left < slow ? VAN.brake * (left / slow) ** 2 : VAN.brake + (left - slow) * speed; return { x: VAN.x - gap, d: VAN.d, run: -gap };
}
const NEXT = Object.freeze({ arrive: 'open', open: 'bring', drop: 'back', shut: 'leave' });
const CUES = Object.freeze({ arrive: 'van', open: 'van_door', shut: 'van_door' });

// Une tournée après l'autre. onCue(nom) : « van », « van_door », « parcel » ; onLand(uids) : ces cartons sont posés ; route() : trajet, demandé une
// fois par tournée, au moment de partir à pied ; still() : animations réduites.
export function createDelivery({ route, onCue = () => {}, onLand = () => {}, still = () => false }) {
  let waiting = Object.freeze([]); let aboard = Object.freeze([]); let phase = 'idle'; let t = 0; let s = 0; let way = null; let held = 0; let put = false; let calm = false;
  function enter(next) { phase = next; t = 0; if (CUES[next]) onCue(CUES[next]); if (next === 'bring') { aboard = waiting; waiting = Object.freeze([]); way = route(); s = 0; held = 0; } if (next === 'drop') put = false; }
  function land() { put = true; const uids = aboard; aboard = Object.freeze([]); if (uids.length) { onCue('parcel'); onLand(uids); } }
  function walk(dt, speed, blocked) { if (blocked && held < DELIVERY.polite) { held += dt; return; } if (!blocked) held = Math.max(0, held - dt); s += speed * dt; }

  // Le rideau descend pendant la tournée. Pas encore entré : il finit par la cour. Sur le retour, arrivé à la porte : il est dehors.
  function sidestep() {
    const { z } = pointAt(way.track, s); if (phase === 'bring' && z < DOORSTEP) { way = route(); s = Math.min(s, way.track.total); } else if (phase === 'back' && z < DOORSTEP) { s = 0; enter('shut'); }
  }

  return {
    // Articles achetés : ceux qui arrivent avant le départ à pied partent ensemble, les autres à la tournée suivante.
    order(uids) { waiting = Object.freeze([...waiting, ...uids]); if (phase === 'idle' || phase === 'called') enter('called'); },
    // Ce qui n'est plus en stock (placé depuis le PC) n'est plus à livrer. has(uid).
    keep(has) { if (!waiting.every(has)) waiting = Object.freeze(waiting.filter(has)); if (!aboard.every(has)) aboard = Object.freeze(aboard.filter(has)); },
    // ready : le joueur est aux commandes, debout ; clear : aucune voiture ne passe ; blocked : le joueur est juste devant le livreur ;
    // open : la porte se passe.
    frame(dt, { ready = true, clear = true, blocked = false, open = true } = {}) {
      if (phase === 'idle') return; t += dt;
      if (phase === 'called') {
        if (!waiting.length) { phase = 'idle'; return; } calm = still(); if (!(ready ? t >= DELIVERY.pause : t >= DELIVERY.seated)) return;
        if (calm) { enter('quiet'); onCue('van'); } else if (clear || t >= DELIVERY.seated + DELIVERY.street) enter('arrive'); return;
      }
      if (phase === 'quiet') { if (t < DELIVERY.still) return; aboard = waiting; waiting = Object.freeze([]); land(); phase = 'idle'; return; }
      if (way?.inside && !open) sidestep();
      if (phase === 'bring') { walk(dt, DELIVERY.loaded, blocked); if (s >= way.track.total) { s = way.track.total; enter('drop'); } return; }
      if (phase === 'back') { walk(dt, -DELIVERY.light, blocked); if (s <= 0) { s = 0; enter('shut'); } return; }
      if (phase === 'drop' && !put && t >= DELIVERY.landed) land();
      if (t < DELIVERY[phase]) return; if (NEXT[phase]) enter(NEXT[phase]); else if (waiting.length) enter('called'); else phase = 'idle';
    },
    get phase() { return phase; }, get time() { return t; }, get way() { return way; }, get along() { return s; }, get busy() { return phase !== 'idle'; }, get cargo() { return aboard.length; }, get due() { return waiting.length; },
    // Le livreur est à pied : { x, z, ux, uz, y }, tourné dans son sens de marche ; null dans la camionnette.
    get walker() { if (!way || !['bring', 'drop', 'back'].includes(phase)) return null; const p = pointAt(way.track, s); return phase === 'back' ? { ...p, ux: -p.ux, uz: -p.uz } : p; },
    // Son tracé, d'un peu derrière lui à un peu devant, dans son sens de marche ; [] dans la camionnette.
    get ahead() {
      if (!this.walker) return []; const turn = phase === 'back' ? -1 : 1; const n = Math.round((DODGE.behind + DODGE.near) / DODGE.step);
      return Array.from({ length: n + 1 }, (_, i) => { const p = pointAt(way.track, s + turn * (i * DODGE.step - DODGE.behind)); return { ...p, ux: p.ux * turn, uz: p.uz * turn }; });
    },
    get van() { return vanAt(phase, t); },
  };
}
