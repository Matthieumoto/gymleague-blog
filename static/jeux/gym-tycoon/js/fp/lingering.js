// Quelqu'un attend dehors (H53), partie pure : le premier soir, de 18 h 02 à 18 h 12, une femme reste devant la vitre. Elle regarde sa montre, fait trois
// pas, revient. À 18 h 12, elle entre : c'est la première cliente. Tout vient de l'heure du jeu : rien n'est tiré au hasard, rien n'est sauvegardé.
import { SCRIPTED } from '../data/people.js';
import { at } from '../data/config.js';

const [FIRST] = SCRIPTED;
export const WAITER = Object.freeze({ personId: FIRST.id, name: FIRST.name, from: at(18, 2), to: FIRST.arrive, x: 8.5, z: -1.9 });      // devant la vitrine de droite, là où elle commencera sa visite
const FACE_IN = 0; const RIGHT = Math.PI / 2;      // caps : vers la salle, le long du trottoir
// [seconde depuis 18 h 02, x] : elle vient de la droite, au pas des clients (0,2 m par seconde de jeu), attend, s'éloigne de trois pas, revient, deux fois.
const WALK = Object.freeze([[0, 18.5], [50, 8.5], [170, 8.5], [180.5, 10.6], [205, 10.6], [215.5, 8.5], [370, 8.5], [380.5, 10.6], [396, 10.6], [406.5, 8.5], [600, 8.5]].map(Object.freeze));
const WATCH = Object.freeze([110, 190, 300, 450, 540]); const WATCH_SEC = 18;      // seconde où elle lève le poignet ; durée (trois secondes réelles à ×1)

const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
// Force du geste, de 0 à 1 : le bras monte, reste, redescend.
function watchAt(s) { const from = WATCH.find((w) => s >= w && s < w + WATCH_SEC); if (from === undefined) return 0; const k = (s - from) / WATCH_SEC; return smooth(k / 0.25) * smooth((1 - k) / 0.25); }

// { x, z, heading, watch } à l'heure t (s), ou null hors de l'attente.
export function waiterAt(t) {
  const s = t - WAITER.from; if (!(s >= 0) || t >= WAITER.to) return null;
  const i = Math.max(1, WALK.findIndex(([k]) => k > s)); const [[t0, x0], [t1, x1]] = [WALK[i - 1], WALK[i]]; const x = x0 + ((x1 - x0) * (s - t0)) / (t1 - t0); const way = Math.sign(x1 - x0);
  return { x, z: WAITER.z, heading: way ? way * RIGHT : x > WAITER.x ? RIGHT : FACE_IN, watch: watchAt(s) };
}
// Premier soir, horloge lancée, sa visite pas encore commencée.
const expected = (state) => state.day === 1 && Boolean(state.quests?.flags?.clockRunning) && state.phase !== 'closed' && Boolean(state.schedule?.some((a) => a.personId === WAITER.personId));
export const waiterNow = (state) => (expected(state) ? waiterAt(state.t) : null);
// Va-t-elle paraître ? Son corps se charge avant (early : s de jeu).
export const waiterSoon = (state, early) => expected(state) && state.t >= WAITER.from - early && state.t < WAITER.to;
