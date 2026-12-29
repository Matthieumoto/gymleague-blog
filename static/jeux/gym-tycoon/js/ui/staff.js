// L'équipe dans la salle : agents et techniciens vont de machine en machine, le coach de client en client, le caissier se tient au comptoir, le second près de la porte. Rendu seulement : sim/staff.js décide de tout,
// ici on lit l'état à chaque image. Les corps viennent de la bibliothèque des clients. Qui a pris sa soirée n'est pas là.
import { DEFS } from '../data/catalog.js';
import { DOOR, OUTSIDE_SPAWN, PLAYER_SPAWN, QUEUE_SPOTS, STAFF_ZONES, accessPoint, circleHitsBox, findPath, layoutKey, narrowed, playerGrid, reachableCells, reacher, walkGrid } from '../sim/geometry.js';
import { APART, PLAYER, playerSolids } from '../sim/player.js';
import { insideSite, siteOf } from '../sim/terrain.js';
import { profileOf } from '../sim/staff.js';
import { arrivedAtCounter } from '../sim/places.js';
import { bodyOfClient } from './people-look.js';

const PACE = 1.25;                   // m/s
const NEAR = 0.05;                   // m : arrivé
const AGAIN = 2.4;                   // s entre deux gestes
const DESK = Object.freeze({ x: 3.03, z: 1.775, heading: Math.PI / 2 });      // contre le comptoir, mains à plat (HANDS, fp/stance.js) : le joueur passe derrière lui
const REST = Object.freeze([[4.4, 4.2], [5.4, 4.4], [6.4, 4], [7.4, 3], [6.4, 1.8]].map(([x, z]) => Object.freeze({ x, z })));      // où l'agent attend, première place libre
const DOORSIDE = Object.freeze({ x: 5.05, z: 0.35 });      // à côté de la porte : aucune pose n'y est permise. Le second caissier s'y tient ; sans lui, elle dépanne une personne
const MORE = Object.freeze([[8.4, 1.6], [5.4, 3], [8.4, 3.4], [9.6, 2.4], [7.4, 5], [13.5, 2], [13.5, 7], [15.5, 2], [15.5, 7]].map(([x, z]) => Object.freeze({ x, z })));      // et les suivants, chacun la sienne
const BESIDE = 0.75;                 // m entre le coach et son client
const DOOR_DUTY = Object.freeze({ ...DOORSIDE, heading: 0.6 });
const GIRTH = APART - PLAYER.radius;                       // m : demi-côté d'une personne debout pour la grille du joueur
const BODY = 0.2;                    // m : rayon d'une personne debout, comme dans la file (sim/geometry.js)
const ELBOW = 0.6;                   // m : entre deux places d'attente
const SCAN = 0.5;                    // m : pas de la recherche d'une place dans une salle pleine
const DOORWAY = Object.freeze({ x0: DOOR.x0 - 0.2, x1: DOOR.x1 + 0.2, z0: 0, z1: 1.4 });      // le passage de la porte, comme à la pose (sim/geometry.js)

const around = (p, r) => ({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r });
const close = (a, b) => Math.hypot(a.x - b.x, a.z - b.z) < ELBOW;
const toward = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// Debout en p, fermerait-il un coin de la salle au joueur ?
function corners(items, p, site) {
  const opts = { frames: narrowed(items, site), site }; const open = reachableCells(playerGrid(items, [], opts), PLAYER_SPAWN);
  const grid = playerGrid(items, [around(p, GIRTH)], opts); const left = reachableCells(grid, PLAYER_SPAWN);
  return open.some((v, i) => v && !left[i] && !grid.blocked[i]);
}

export function createStaff(world, { people3d }) {
  const shown = new Map(); let grid = null; let key = null; let site = null; let spots = []; let duty = false;      // identifiant de l'employé → { look, man, at, heading, goal, path }
  function remove(id) { people3d.disposePerson(shown.get(id).man); shown.delete(id); }
  function add(state, p, at) {
    const { name, look } = profileOf(state, p); const man = people3d.createPerson(look, { name, model: bodyOfClient(look, name) }); world.add(man);
    const s = { look, man, at: { ...at }, heading: at.heading ?? 0, goal: null, path: [], clock: 0, thin: false }; shown.set(p.id, s); return s;
  }
  // Debout ici : dans la salle, hors des murs, des meubles, des machines et du coin du personnel, et l'on y vient depuis la porte.
  const clear = (items, spot) => insideSite(site, around(spot, BODY)) && ![...playerSolids(items, site), ...STAFF_ZONES].some((b) => circleHitsBox(spot, BODY, b));
  const free = (items, spot) => clear(items, spot) && Boolean(findPath(grid, OUTSIDE_SPAWN, spot));
  // Salle pleine : la première place libre en partant du fond, ni dans le passage de la porte, ni dans la file, ni devant une machine.
  function elsewhere(items, taken) {
    const reach = reacher(grid, OUTSIDE_SPAWN); const kept = [...taken, ...QUEUE_SPOTS, ...items.filter((i) => !i.stored && DEFS[i.def]).map((i) => accessPoint(DEFS[i.def], i.x, i.z, i.rot))];
    for (let z = site.d - SCAN; z > 0; z -= SCAN) for (let x = SCAN; x < site.w; x += SCAN) { const p = { x, z }; if (!kept.some((k) => close(k, p)) && !circleHitsBox(p, BODY, DOORWAY) && clear(items, p) && reach(p)) return p; }
    return null;
  }
  // Une place d'attente par personne, cherchée une fois par disposition de la salle ; null : plus une seule place, on ne le montre pas.
  function restOf(items, rank) {
    while (spots.length <= rank) {
      const taken = [DESK, ...spots.filter(Boolean)]; const near = spots.length || duty ? [...REST, ...MORE] : [...REST, DOORSIDE];
      spots.push(near.find((spot) => !taken.some((t) => close(t, spot)) && free(items, spot) && (spot === DOORSIDE || !corners(items, spot, site))) ?? elsewhere(items, taken));
    }
    return spots[rank];
  }
  // À côté du client, du premier côté libre ; nulle part : null, le coach attend.
  function beside(items, v) {
    for (let i = 0; i < 8; i += 1) { const a = (i * Math.PI) / 4; const p = { x: v.x + Math.sin(a) * BESIDE, z: v.z + Math.cos(a) * BESIDE }; if (free(items, p)) return p; } return null;
  }

  function step(s, dt) {
    let left = PACE * dt;
    while (left > 0 && s.path.length) {
      const [next, ...rest] = s.path; const far = Math.hypot(next.x - s.at.x, next.z - s.at.z);
      if (far > NEAR) s.heading = toward(s.at, next);
      if (far <= left) { s.at = { x: next.x, z: next.z }; s.path = rest; left -= far; } else { s.at = { x: s.at.x + ((next.x - s.at.x) * left) / far, z: s.at.z + ((next.z - s.at.z) * left) / far }; left = 0; }
    }
  }
  const gesture = (s, dt) => { s.clock += dt; return { pose: 'comptoir', again: Math.floor(s.clock / AGAIN) }; };

  // Où aller : { at, look }, au poste de la machine, ou à côté du client ; null : rien à faire.
  function errand(state, p, s) {
    const task = state.phase === 'closed' ? null : p.tache; if (!task) return null;
    if (p.metier !== 'coach') { const it = state.items.find((i) => i.id === task.item && !i.stored); return it ? { at: accessPoint(DEFS[it.def], it.x, it.z, it.rot), look: it } : null; }
    const v = state.visitors[task.item]; if (!v) return null; const spot = `${key}:${v.id}:${v.x.toFixed(1)}:${v.z.toFixed(1)}`;
    if (s.near?.spot !== spot) s.near = { spot, at: beside(state.items, v) }; return s.near.at ? { at: s.near.at, look: v } : null;
  }
  function roam(state, p, rank, dt, walked) {
    const rest = restOf(state.items, rank); if (!rest) { if (shown.has(p.id)) remove(p.id); return; }
    const s = shown.get(p.id) ?? add(state, p, rest); const it = errand(state, p, s); const goal = it?.at ?? rest; const name = `${key}:${goal.x}:${goal.z}`;
    if (s.goal !== name) {
      if (!findPath(grid, s.at, rest)) s.at = { ...rest };      // enfermé par une machine posée : il reparaît à sa place d'attente
      s.goal = name; s.path = findPath(grid, s.at, goal) ?? []; s.thin = corners(state.items, goal, site);      // aucun chemin : il reste où il est
    }
    step(s, walked); const there = it && !s.path.length; if (there) s.heading = toward(s.at, it.look);
    people3d.updatePerson(s.man, { ...s.at, heading: s.heading, state: 'walk', ...(there && p.metier !== 'coach' ? gesture(s, dt) : {}) }, dt);
  }
  // Le premier caissier est au comptoir ; le second accueille près de la porte, et le joueur le traverse.
  function serve(state, p, rank, dt) {
    const place = rank ? DOOR_DUTY : DESK; const s = shown.get(p.id) ?? add(state, p, place); s.thin = rank > 0; s.at = { x: place.x, z: place.z }; const busy = state.phase !== 'closed' && p.tache && arrivedAtCounter(state.visitors[p.tache.item]);
    people3d.updatePerson(s.man, { ...s.at, heading: place.heading, state: 'walk', ...(busy && !rank ? gesture(s, dt) : {}) }, dt);
  }

  return {
    // dt : durée de l'image ; walked : la même, multipliée quand le temps file.
    update(state, dt, walked = dt) {
      const here = (state.equipe?.gens ?? []).filter((p) => !p.conge);
      for (const [id, s] of [...shown]) { const p = here.find((x) => x.id === id); if (!p || profileOf(state, p).look !== s.look) remove(id); }
      if (!here.length) return;
      site = siteOf(state); duty = here.filter((p) => p.metier === 'cashier').length > 1; const now = `${duty ? '2:' : ''}${site.key}${layoutKey(state.items)}`; if (now !== key) { key = now; grid = walkGrid(state.items, site); spots = []; }
      let [walkers, desk] = [0, 0]; for (const p of here) { if (p.metier === 'cashier') { serve(state, p, desk, dt); desk += 1; } else { roam(state, p, walkers, dt, walked); walkers += 1; } }
    },
    // Pour les essais : où chacun se tient, par identifiant.
    get at() { return Object.fromEntries([...shown].map(([id, s]) => [id, { ...s.at }])); },
    // Ceux que le joueur contourne : tous, sauf l'agent là où il lui fermerait un coin (on le traverse, il s'efface).
    get solid() { return [...shown.values()].filter((s) => !s.thin).map((s) => s.at); },
    dispose() { for (const id of [...shown.keys()]) remove(id); },
  };
}
