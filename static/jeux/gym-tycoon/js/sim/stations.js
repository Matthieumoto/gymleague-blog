// Postes d'entraînement vus par un client : lesquels répondent à son besoin, combien il attendrait devant chacun, et ce que donnerait
// chaque réponse du joueur à une main levée. Lectures pures : sim/visits.js décide, sim/signals.js montre, avec les mêmes calculs.
import { CFG } from '../data/config.js';
import { DEFS } from '../data/catalog.js';
import { extraPatience } from './comfort.js';
import { walkGrid, findPath, accessPoint, layoutVersion, pathLength } from './geometry.js';
import { siteOf } from './terrain.js';

const LEAVE_MARGIN_SEC = 120;       // s de jeu gardées entre la fin prévue de la séance et l'heure du départ

const gridCache = new Map();
export function gridFor(state) {
  const site = siteOf(state); const v = `${site.key}${layoutVersion(state.items) + state.items.filter((i) => !i.stored).length * 1000003}`;
  if (!gridCache.has(v)) { if (gridCache.size > 6) gridCache.clear(); gridCache.set(v, walkGrid(state.items, site)); }
  return gridCache.get(v);
}
export const resetPathCache = () => gridCache.clear();

// Vitesse de marche des clients (m par seconde de jeu) : l'ancienne par défaut, la marche réaliste si l'option est active.
export const walkSpeed = (state) => ((state.flags?.fpWalk ?? CFG.fpWalk) ? CFG.walkSpeedFp : CFG.walkSpeed);

const stationItems = (state, tag) => state.items.filter((i) => !i.stored && DEFS[i.def]?.provides?.[tag]);
const remaining = (state, it) => (it.occ ? Math.max(0, it.until - state.t) : 0);
export function reservedAgainst(state, it, personId) {
  return state.reservations.find((r) => r.itemId === it.id && r.personId !== personId && r.until > state.t && r.from <= state.t + 60);
}
export function estWait(state, it, personId) {
  const q = (it.queue ?? []).filter((id) => state.visitors[id]?.personId !== personId);
  let w = remaining(state, it);
  for (const id of q) { const o = state.visitors[id]; const s = o?.steps[o.stepIdx]; w += (s?.min ?? 10) * 60; }
  const r = reservedAgainst(state, it, personId);
  if (r) w = Math.max(w, r.until - state.t);
  return w;
}

export function candidates(state, v, step) {
  const p = state.people[v.personId];
  const tags = [[step.need, 1]];
  for (const [tag, w] of Object.entries(step.alts ?? {})) if (p.acceptAlt || step.alts) tags.push([tag, w]);
  const out = []; const grid = gridFor(state);
  for (const [tag, weight] of tags) {
    for (const it of stationItems(state, tag)) {
      if (it.def === 'lockers' || it.def === 'wc') continue;
      const def = DEFS[it.def]; const ap = accessPoint(def, it.x, it.z, it.rot);
      const path = findPath(grid, { x: v.x, z: v.z }, ap);
      out.push({ it, tag, weight, ap, path, travel: path ? pathLength(v, path) / walkSpeed(state) : Infinity, broken: it.status === 'broken' });
    }
  }
  return out;
}
export const usableOf = (cands) => cands.filter((c) => c.path && !c.broken);
// Postes utilisables, le plus tôt libre et le plus proche d'abord ; un remplacement passe après le poste demandé.
const cost = (c) => c.wait + c.travel + (1 - c.weight) * 240;
export const rankStations = (state, usable, personId) => usable.map((c) => ({ ...c, wait: estWait(state, c.it, personId) })).sort((a, b) => cost(a) - cost(b));

// Attente que la personne accepte d'elle-même : ce qui reste de sa patience.
export const patienceOf = (state, v) => state.people[v.personId].patienceMin * 60 + extraPatience(state);
export const patienceLeft = (state, v) => Math.max(0, patienceOf(state, v) - v.waitSec);
// « Attendre » tient : le poste se libère assez tôt pour faire l'exercice en entier avant son heure de départ.
export const fitsBeforeLeaving = (state, v, step, wait) => wait <= v.leaveBy - state.t - step.min * 60 - LEAVE_MARGIN_SEC;
// Autre exercice encore à faire dont un poste se libère à temps ; pending : ses étapes à faire, celle du moment exclue.
export const meanwhile = (state, v, pending, allowed) => pending.find((s) => !s.deferred && usableOf(candidates(state, v, s)).some((c) => estWait(state, c.it, v.personId) <= allowed)) ?? null;

// Ce que donnerait chaque réponse à une main levée, maintenant : { tag (poste attendu, parfois un remplacement), wait (s), canWait,
// canRotate }. null : visite sans étape en cours, ou plus aucun poste utilisable.
export function waitOutlook(state, v) {
  const step = v.steps?.[v.stepIdx]; if (!step) return null;
  const best = rankStations(state, usableOf(candidates(state, v, step)), v.personId)[0]; if (!best) return null;
  const allowed = patienceLeft(state, v); const pending = v.steps.filter((s) => s.status === 'todo' && s !== step);
  return { tag: best.tag, wait: best.wait, canWait: best.wait <= allowed || fitsBeforeLeaving(state, v, step, best.wait),
    canRotate: state.people[v.personId].rotate && !step.deferred && Boolean(meanwhile(state, v, pending, allowed)) };
}
