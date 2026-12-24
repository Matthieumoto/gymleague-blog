// Commande des pièces mobiles d'un modèle : set('bras', 0.5) met le bras à mi-course, belt(0.02) avance la bande de 2 cm,
// follow(personne) cale la machine sur la personne qui s'en sert, relax(dt) la ramène au repos. Table : rigs-data.js.
import { rigOf, partsOf, clockHands } from './rigs-data.js';
import { syncMachine, tieParts } from './people-machines.js';

const EASE = 5;                      // 1/s : retour au repos
const DONE = 1e-4;
const clamp = (v) => Math.min(1, Math.max(0, v));
const TAU = Math.PI * 2;
const short = (a) => a - TAU * Math.round(a / TAU);   // une pédale revient par le chemin le plus court, pas en refaisant tous ses tours

// group : copie rendue par assets.create(name). pbr : donne à la bande sa propre matière, pour que le sol ne défile pas avec elle.
export function createRig(group, name, { pbr = null } = {}) {
  const table = rigOf(name); const nodes = new Map(); const values = {}; let belt = null; let travelled = 0; let still = true;
  // Nœud mobile et sa pose de repos, celle du fichier.
  function node(id) { if (!nodes.has(id)) { const o = group.getObjectByName(id); nodes.set(id, o ? { o, rest: { position: o.position.clone(), rotation: o.rotation.clone(), scale: o.scale.clone() } } : null); } return nodes.get(id); }
  if (table) for (const key of partsOf(name)) for (const [id] of table[key].moves) node(id);
  if (table?.belt) {
    node(table.belt.roller); let mesh = null; group.getObjectByName(table.belt.node)?.traverse((o) => { if (o.isMesh) mesh = o; });
    if (mesh && pbr) { const own = pbr.own(pbr.get(mesh.material.name, { color: mesh.material.color, offset: [0, 0] })); mesh.material = own.material; mesh.userData.solo = true; belt = own; }
  }

  function set(key, k) {
    if (!table || key === 'belt' || !Object.hasOwn(table, key) || !Number.isFinite(k)) return; const p = table[key]; const v = p.free ? k : clamp(k); values[key] = v; still = false;
    for (const [id, what, axis, end] of p.moves) { const n = node(id); if (n) n.o[what][axis] = n.rest[what][axis] + end * v; } tieParts(name, group);
  }
  // Avance la bande : metres > 0 quand le dessus file vers l'arrière. Le motif revient à lui-même à chaque carreau entier.
  function roll(metres) {
    if (!table?.belt || !Number.isFinite(metres)) return; travelled += metres; const roller = node(table.belt.roller); if (roller) roller.o.rotation.x = (travelled / table.belt.radius) % TAU;
    if (!belt) return; const y = (travelled * table.belt.perMetre) % 1; const { map, normalMap, roughnessMap } = belt.material; for (const t of [map, normalMap, roughnessMap]) if (t) t.offset.y = y;
  }
  // Un pas de retour au repos ; faux quand tout est rendu à sa place.
  function relax(dt) {
    if (still) return false; const k = Math.min(1, dt * EASE); let left = 0;
    for (const n of nodes.values()) { if (!n) continue; for (const what of ['position', 'rotation', 'scale']) for (const axis of ['x', 'y', 'z']) { const gap = what === 'rotation' ? short(n.rest.rotation[axis] - n.o.rotation[axis]) : n.rest[what][axis] - n.o[what][axis]; if (gap === 0) continue; if (Math.abs(gap) < DONE) n.o[what][axis] = n.rest[what][axis]; else { n.o[what][axis] += gap * k; left += Math.abs(gap); } } }
    tieParts(name, group); still = left === 0; return !still;
  }

  return {
    group, name, parts: partsOf(name), set, belt: roll, relax,
    get: (key) => values[key] ?? 0,
    // person : { move, part, action, moves, sex } (people-model.js). Pièces dans l'ordre exact de l'animation ; bande à la vitesse des pieds.
    // weight : 0 à 1, part de la prise en main (la barre quitte ses crochets en douceur quand la personne s'installe).
    follow(person, dt = 0, weight = 1) {
      if (!person?.move) return; still = false; syncMachine(person.move, group, person.part);
      if (weight < 1) for (const n of nodes.values()) { if (!n) continue; for (const what of ['position', 'rotation', 'scale']) for (const axis of ['x', 'y', 'z']) { const from = n.rest[what][axis]; n.o[what][axis] = from + (n.o[what][axis] - from) * Math.max(0, weight); } }
      tieParts(name, group);
      if (table?.belt) { const pace = person.moves.info(person.move, person.sex)?.vitesse ?? 0; roll(pace * dt * (person.action?.timeScale ?? 1)); }
    },
    setClock(hour) { const hands = clockHands(hour); for (const [key, angle] of Object.entries(hands)) set(key, angle); },
    dispose() { belt?.release(); belt = null; },
  };
}
