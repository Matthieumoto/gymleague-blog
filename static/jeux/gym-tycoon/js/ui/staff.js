// L'équipe dans la salle : l'agent d'entretien va de machine en machine, le caissier se tient au comptoir. Rendu seulement : sim/staff.js décide de tout,
// ici on lit l'état à chaque image. Les corps viennent de la bibliothèque des clients. Qui a pris sa soirée n'est pas là.
import { DEFS } from '../data/catalog.js';
import { OUTSIDE_SPAWN, PLAYER_SPAWN, accessPoint, findPath, layoutKey, narrowed, playerGrid, reachableCells, spotHolder, walkGrid } from '../sim/geometry.js';
import { APART, PLAYER } from '../sim/player.js';
import { siteOf } from '../sim/terrain.js';
import { profileOf } from '../sim/staff.js';
import { arrivedAtCounter } from '../sim/places.js';
import { bodyOfClient } from './people-look.js';

const PACE = 1.25;                   // m/s
const NEAR = 0.05;                   // m : arrivé
const AGAIN = 2.4;                   // s entre deux gestes
const DESK = Object.freeze({ x: 3.03, z: 1.775, heading: Math.PI / 2 });      // contre le comptoir, mains à plat (HANDS, fp/stance.js) : le joueur passe derrière lui
const REST = Object.freeze([[4.4, 4.2], [5.4, 4.4], [6.4, 4], [7.4, 3], [6.4, 1.8]].map(([x, z]) => Object.freeze({ x, z })));      // où l'agent attend, première place libre
const DOORSIDE = Object.freeze({ x: 5.05, z: 0.35 });      // à côté de la porte : aucune pose n'y est permise, il reste toujours cette place
const GIRTH = APART - PLAYER.radius;                       // m : demi-côté d'une personne debout pour la grille du joueur

const toward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// Debout en p, fermerait-il un coin de la salle au joueur ?
function corners(items, p, site) {
  const opts = { frames: narrowed(items, site), site }; const open = reachableCells(playerGrid(items, [], opts), PLAYER_SPAWN);
  const grid = playerGrid(items, [{ x0: p.x - GIRTH, x1: p.x + GIRTH, z0: p.z - GIRTH, z1: p.z + GIRTH }], opts); const left = reachableCells(grid, PLAYER_SPAWN);
  return open.some((v, i) => v && !left[i] && !grid.blocked[i]);
}

export function createStaff(world, { people3d }) {
  const shown = new Map(); let grid = null; let key = null; let site = null; let rest = DOORSIDE;      // identifiant de l'employé → { look, man, at, heading, goal, path }
  function remove(id) { people3d.disposePerson(shown.get(id).man); shown.delete(id); }
  function add(state, p, at) {
    const { name, look } = profileOf(state, p); const man = people3d.createPerson(look, { name, model: bodyOfClient(look, name) }); world.add(man);
    const s = { look, man, at: { ...at }, heading: at.heading ?? 0, goal: null, path: [], clock: 0, thin: false }; shown.set(p.id, s); return s;
  }
  const restSpot = (items) => REST.find((spot) => spotHolder(items, spot, { frames: narrowed(items, site) }) === null && findPath(grid, OUTSIDE_SPAWN, spot) && !corners(items, spot, site)) ?? DOORSIDE;

  function step(s, dt) {
    let left = PACE * dt;
    while (left > 0 && s.path.length) {
      const [next, ...rest] = s.path; const far = Math.hypot(next.x - s.at.x, next.z - s.at.z);
      if (far > NEAR) s.heading = toward(s.at, next);
      if (far <= left) { s.at = { x: next.x, z: next.z }; s.path = rest; left -= far; } else { s.at = { x: s.at.x + ((next.x - s.at.x) * left) / far, z: s.at.z + ((next.z - s.at.z) * left) / far }; left = 0; }
    }
  }
  const gesture = (s, dt) => { s.clock += dt; return { pose: 'comptoir', again: Math.floor(s.clock / AGAIN) }; };

  function clean(state, p, dt, walked) {
    const task = state.phase === 'closed' ? null : p.tache; const it = task ? state.items.find((i) => i.id === task.item && !i.stored) : null;
    const s = shown.get(p.id) ?? add(state, p, rest); const goal = it ? accessPoint(DEFS[it.def], it.x, it.z, it.rot) : rest; const name = `${key}:${goal.x}:${goal.z}`;
    if (s.goal !== name) {
      if (!findPath(grid, s.at, rest)) s.at = { ...rest };      // enfermé par une machine posée : il reparaît à sa place d'attente
      s.goal = name; s.path = findPath(grid, s.at, goal) ?? []; s.thin = corners(state.items, goal, site);      // aucun chemin : il reste où il est
    }
    step(s, walked); const there = it && !s.path.length; if (there) s.heading = toward(s.at, it);
    people3d.updatePerson(s.man, { ...s.at, heading: s.heading, state: 'walk', ...(there ? gesture(s, dt) : {}) }, dt);
  }
  function serve(state, p, dt) {
    const s = shown.get(p.id) ?? add(state, p, DESK); const busy = state.phase !== 'closed' && p.tache && arrivedAtCounter(state.visitors[p.tache.item]);
    people3d.updatePerson(s.man, { x: DESK.x, z: DESK.z, heading: DESK.heading, state: 'walk', ...(busy ? gesture(s, dt) : {}) }, dt);
  }

  return {
    // dt : durée de l'image ; walked : la même, multipliée quand le temps file.
    update(state, dt, walked = dt) {
      const here = (state.equipe?.gens ?? []).filter((p) => !p.conge);
      for (const [id, s] of [...shown]) { const p = here.find((x) => x.id === id); if (!p || profileOf(state, p).look !== s.look) remove(id); }
      if (!here.length) return;
      site = siteOf(state); const now = site.key + layoutKey(state.items); if (now !== key) { key = now; grid = walkGrid(state.items, site); rest = restSpot(state.items); }
      for (const p of here) { if (p.metier === 'cleaner') clean(state, p, dt, walked); else serve(state, p, dt); }
    },
    // Pour les essais : où chacun se tient, par identifiant.
    get at() { return Object.fromEntries([...shown].map(([id, s]) => [id, { ...s.at }])); },
    // Ceux que le joueur contourne : tous, sauf l'agent là où il lui fermerait un coin (on le traverse, il s'efface).
    get solid() { return [...shown.values()].filter((s) => !s.thin).map((s) => s.at); },
    dispose() { for (const id of [...shown.keys()]) remove(id); },
  };
}
