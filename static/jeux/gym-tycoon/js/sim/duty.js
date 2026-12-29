// Qui est de service. Lecture seule, sans rien importer de la simulation : le comptoir, les signaux et le temps qui file s'en servent tous.
import { BONUSES, CANDIDATES, GREETED, JOB_IDS, LEVEL_AT, STAFF_V, TUNE, WORK } from '../data/staff.js';

export const onDuty = (state, job) => state.equipe?.gens.find((p) => p.metier === job && !p.conge) ?? null;
// Durée d'une séance sur cette machine : plus courte quand un technicien est là et qu'elle est bien réglée. 1 sans technicien.
export function tuned(state, it) {
  const here = state.equipe?.gens.filter((p) => p.metier === 'technician' && !p.conge) ?? []; if (!here.length) return 1;
  return it.wear < TUNE.good * (here.some((p) => p.bonus.includes('precis')) ? 2 : 1) ? TUNE.faster : 1;
}
// Service ressenti à l'arrivée : mieux quand quelqu'un tient l'accueil ce soir.
export const greeting = (state, base) => (onDuty(state, 'cashier') ? Math.max(base, GREETED) : base);
// Ce client au comptoir (ou en route) est l'affaire du caissier. S'il attend trop, il appelle aussi le joueur.
export const covered = (state, v) => Boolean(onDuty(state, 'cashier')) && (v.counterWait ?? 0) < WORK.called;

// Bloc equipe lu dans une sauvegarde : les règles du serveur (gl_games_tycoon_equipe). Un bloc qu'elles refusent ne pourrait plus être enregistré.
const MOST = 10; const DAY_END = 90000; const ID = /^s[1-9][0-9]{0,5}$/; const REF = /^[A-Za-z0-9_-]{1,64}$/;
const FIELDS = ['id', 'metier', 'cand', 'depuis', 'soirs', 'niveau', 'bonus', 'conge', 'tache'];
const exact = (o, keys) => Boolean(o) && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length && keys.every((k) => Object.hasOwn(o, k));
const within = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const matches = (s, re) => typeof s === 'string' && re.test(s);
const soundTask = (t) => t === null || (exact(t, ['item', 'fin']) && matches(t.item, REF) && within(t.fin, 0, DAY_END));
const soundWorker = (p, day) => exact(p, FIELDS) && matches(p.id, ID) && JOB_IDS.includes(p.metier) && within(p.cand, 0, CANDIDATES.length - 1)
  && within(p.depuis, 1, day) && within(p.soirs, 0, day - p.depuis + 1) && within(p.niveau, 1, LEVEL_AT.length + 1) && typeof p.conge === 'boolean'
  && Array.isArray(p.bonus) && p.bonus.length < p.niveau && p.bonus.every((b) => typeof b === 'string' && Object.hasOwn(BONUSES, b)) && soundTask(p.tache);
export const soundCrew = (equipe, day) => equipe === undefined || equipe === null || (exact(equipe, ['v', 'gens']) && equipe.v === STAFF_V && Array.isArray(equipe.gens)
  && equipe.gens.length <= MOST && equipe.gens.every((p) => soundWorker(p, day)) && new Set(equipe.gens.map((p) => p.id)).size === equipe.gens.length);
