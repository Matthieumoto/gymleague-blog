// Meubles fixes et appareils réalistes : modèles posés d'après fp/furnishing.js, écrans allumés, pièces mobiles qui suivent la partie
// (tableau électrique, vanne, clochette, tiroir-caisse, horloge), et les pièces faites sur mesure (portillon, commande du rideau, chariot).
// Aucune règle. Un groupe dont un fichier manque renvoie null : props.js garde alors ses formes simples.
import * as THREE from 'three';
import { HOTSPOTS } from '../data/hotspots.js';
import { HIGH, furnishing } from '../fp/furnishing.js';
import { storedSpot } from '../fp/layout.js';
import { P, block, box, rod } from './shapes.js';
import { createRig } from './rigs.js';
import { createTill } from './till.js';
import { FIXTURES, fixtureColors } from './tints.js';
import { isHidden, zoneColor } from '../sim/decor.js';

const QUARTER = Math.PI / 2;
const SCREENS = Object.freeze({ kiosk: [['borne']], till: [['caisse', 'ecran'], ['client', 'ecran_client']], terminal: [['terminal']], computer: [['ordinateur']], phone: [['telephone']] });
const SHADED = Object.freeze(['counter', 'desk', 'office_chair', 'shelf', 'kiosk']);      // posés au sol : ombre de contact
const ON_TOP = Object.freeze(['till', 'terminal', 'bell']);      // posés sur le comptoir : une ombre courte, qui ne déborde pas du plateau
const AJAR = 0.62;                   // porte du tableau, ouverte tant que le courant est coupé
const RING_SEC = 0.3; const RING_UP = 0.12; const VALVE_TURN = Math.PI * 3;
const CHAIR = 0.35;                  // rad : un fauteuil qu'on vient de quitter
// Plantes de la salle fermée depuis onze mois : feuilles sèches, tassées et penchées. Le lendemain, elles ont repris : personne n'en parle.
const PLANTS = Object.freeze(['plante-comptoir', 'plante-bureau']); const DRY = Object.freeze({ wide: 0.86, high: 0.74, lean: 0.1 });
const DEAD = Object.freeze({ 'metal-peint.feuille': new THREE.Color(0x6e5232), 'metal-peint.feuille-jeune': new THREE.Color(0x8d7040), 'metal-peint.tige': new THREE.Color(0x4c3b28) });
const byId = (list, id) => list.find((e) => e.id === id);
const glide = (from, to, dt, rate) => (Math.abs(to - from) < 1e-3 ? to : from + (to - from) * (1 - Math.exp(-rate * dt)));

// Portillon du personnel, ouvert à 90° vers le passage, contre le muret du fond : cadre d'acier, panneau de bois, paumelles.
export function buildGateReal(pbr, plan) {
  const g = new THREE.Group(); g.name = 'portillon'; const o = byId(plan.openings, 'staff_gate'); const low = byId(plan.walls, 'wing_low'); const x1 = o.x1 - 0.04; const x0 = x1 - o.width + 0.08; const z1 = low.z0 - 0.018; const z0 = z1 - 0.032; const [y0, y1] = [0.1, o.y1 - 0.06];
  g.add(block(pbr, 'metal-peint.anthracite', x0, x1, z0, z1, y1 - 0.035, y1), block(pbr, 'metal-peint.anthracite', x0, x1, z0, z1, y0, y0 + 0.035)); for (const x of [x0, x1 - 0.035]) g.add(block(pbr, 'metal-peint.anthracite', x, x + 0.035, z0, z1, y0 + 0.035, y1 - 0.035));
  g.add(block(pbr, 'bois-comptoir', x0 + 0.035, x1 - 0.035, z0 + 0.007, z1 - 0.007, y0 + 0.035, y1 - 0.035, { uv: { turn: true } }));
  const grip = (x) => P(x, z0 - 0.034, y1 - 0.13); g.add(rod(pbr, 'acier-brosse', grip(x0 + 0.06), grip(x0 + 0.2), 0.008)); for (const x of [x0 + 0.075, x0 + 0.185]) g.add(rod(pbr, 'acier-brosse', P(x, z0, y1 - 0.13), grip(x), 0.005));
  for (const y of [y0 + 0.12, y1 - 0.14]) g.add(rod(pbr, 'acier-brosse', P(x1 + 0.008, (z0 + z1) / 2, y), P(x1 + 0.008, (z0 + z1) / 2, y + 0.07), 0.009));
  return g;
}
// Commande du rideau : un treuil à manivelle sur le trumeau, sa tringle vers le coffre. Il marche sans courant. La manivelle tourne avec le rideau.
export const WINCH = Object.freeze({ turns: 4, arm: 0.15, half: 1.1 });      // tours pour lever le rideau à moitié ; m : bras ; m : rideau à moitié levé
export function buildCurtainReal(pbr, plan) {
  const c = HOTSPOTS.curtain; const g = new THREE.Group(); g.name = 'commande-rideau'; const [plate, box2, axle] = [0.022, 0.072, 0.098]; const dark = 'metal-peint.anthracite';
  g.add(block(pbr, dark, c.x - 0.055, c.x + 0.055, 0, plate, c.y - 0.12, c.y + 0.13), rod(pbr, 'metal-peint.gris', P(c.x, plate, c.y), P(c.x, box2, c.y), 0.05), rod(pbr, 'acier-brosse', P(c.x, box2, c.y), P(c.x, box2 + 0.006, c.y), 0.03));
  for (const dx of [-0.04, 0.04]) for (const dy of [-0.105, 0.115]) g.add(rod(pbr, 'acier-brosse', P(c.x + dx, plate, c.y + dy), P(c.x + dx, plate + 0.006, c.y + dy), 0.007));
  g.add(rod(pbr, 'metal-peint.gris', P(c.x, 0.044, c.y + 0.045), P(c.x, 0.044, plan.room.h - 0.35), 0.009)); for (const y of [c.y + 0.16, plan.room.h - 0.62]) g.add(block(pbr, dark, c.x - 0.018, c.x + 0.018, 0, 0.058, y, y + 0.03));
  // Repère de la manivelle : son axe. Le bras part vers le bas ; la poignée de bois est au bout, tournée vers la salle.
  const crank = new THREE.Group(); crank.name = 'manivelle'; crank.position.copy(P(c.x, 0, c.y)); const end = -WINCH.arm; g.add(crank);
  crank.add(rod(pbr, 'acier-brosse', P(0, box2, 0), P(0, axle, 0), 0.012), block(pbr, 'acier-brosse', -0.011, 0.011, axle - 0.012, axle, end - 0.014, 0.016), rod(pbr, 'bois-comptoir', P(0, axle, end), P(0, axle + 0.095, end), 0.017), rod(pbr, 'acier-brosse', P(0, axle + 0.095, end), P(0, axle + 0.1, end), 0.009));
  return g;
}
// Chariot de la réserve : plateau de contreplaqué sur cadre d'acier bleu, arceau, quatre roulettes. Renvoie ses morceaux, dans l'ordre
// attendu par le drap : le plateau, puis la poignée.
export function buildTrolleyReal(pbr) {
  const t = storedSpot(); const [w, d] = [0.32, 0.48]; const g = new THREE.Group(); g.name = 'chariot';
  const deck = block(pbr, 'bois-comptoir', t.x - w, t.x + w, t.z - d, t.z + d, 0.138, 0.16); g.add(deck, block(pbr, 'metal-peint.stratifie-bleu', t.x - w - 0.004, t.x + w + 0.004, t.z - d - 0.004, t.z + d + 0.004, 0.104, 0.139));
  const back = t.z + d - 0.02; const top = 0.95; const r = 0.013; const side = (s) => t.x + s * (w - 0.03); for (const s of [-1, 1]) g.add(rod(pbr, 'metal-peint.stratifie-bleu', P(side(s), back, 0.13), P(side(s), back, top - r), r)); for (const y of [top - r, 0.55]) g.add(rod(pbr, 'metal-peint.stratifie-bleu', P(side(-1), back, y), P(side(1), back, y), r));
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [x, z] = [t.x + dx * (w - 0.07), t.z + dz * (d - 0.09)]; g.add(rod(pbr, 'metal-peint.gomme', P(x - 0.014, z, 0.048), P(x + 0.014, z, 0.048), 0.048), box(pbr, 'acier-brosse', [0.04, 0.05, 0.03], [x, 0.082, z])); }
  return g;
}

// stage : objets partagés (stage.js) ; floor : planche des ombres de contact. Renvoie { groups, update, place(id), dispose } ; groups[nom]
// vaut null si un modèle du groupe manque. still() : animations réduites ; onCue(nom, meuble) : un bruit à jouer (« drawer » : la caisse s'ouvre).
export function createFurniture(world, plan, { stage, floor, still = () => false, onCue = () => {} }) {
  const { assets, batch, screens, pbr } = stage; const holder = new THREE.Group(); holder.name = 'mobilier'; world.add(holder); const objects = new Map(); const rigs = new Map(); const lit = new Map(); const shades = []; const groups = {};
  for (const [name, list] of Object.entries(furnishing(plan))) {
    if (!list.every((f) => assets.has(f.model))) { groups[name] = null; continue; } groups[name] = list;
    for (const f of list) {
      const o = assets.create(f.model); o.position.copy(P(f.x, f.z, f.y)); o.rotation.y = f.rot * QUARTER + f.turn; o.scale.setScalar(f.scale); holder.add(o); objects.set(f.id, o); rigs.set(f.id, createRig(o, f.model));
      for (const [kind, node] of SCREENS[f.model] ?? []) { const s = screens.attach(o, kind, node); if (s) lit.set(kind, s); }
      const top = ON_TOP.includes(f.model); if (top || (f.y === 0 && (SHADED.includes(f.model) || f.model === 'plant'))) { floor.imprint(f.model, assets.create(f.model), { top }); shades.push({ name: f.model, object: o }); }
    }
  }
  const own = [buildGateReal(pbr, plan), buildCurtainReal(pbr, plan)]; const crank = own[1].getObjectByName('manivelle'); holder.add(...own); holder.updateMatrixWorld(true);
  for (const o of holder.children) batch.add(o); rigs.get('fauteuil')?.set('assise', CHAIR);

  const now = { dry: false, door: null, lever: 0, valve: 0, ring: 0, waiting: null };
  const till = createTill({ rig: rigs.get('caisse'), screen: (kind) => lit.get(kind), still, onOpen: () => onCue('drawer', 'caisse') });
  // dry : salle abandonnée. Sous son drap, la plante du comptoir se cache : ses feuilles le perçaient.
  function plants(state, dry) {
    const covered = (state.renov?.zones?.sheet_counter ?? 100) < 100; for (const id of PLANTS) { const o = objects.get(id); if (o) o.visible = !(covered && id === PLANTS[0]) && !isHidden(state, id); } if (dry === now.dry) return; now.dry = dry;
    for (const id of PLANTS) { const o = objects.get(id); if (!o) continue; const s = o.scale.x / (o.userData.dry ? DRY.wide : 1); o.userData.dry = dry; o.scale.set(s * (dry ? DRY.wide : 1), s * (dry ? DRY.high : 1), s * (dry ? DRY.wide : 1)); o.rotation.z = dry ? DRY.lean : 0; batch.recolor(o, dry ? DEAD : null); }
  }
  // Comptoir et bureau à la couleur du joueur.
  const worn = {}; function dye(state) { for (const [zone, { id }] of Object.entries(FIXTURES)) { const hex = zoneColor(state, zone); const o = objects.get(id); if (!o || hex === (worn[zone] ?? null)) continue; worn[zone] = hex; batch.recolor(o, fixtureColors(zone, hex)); } }
  // Tableau, vanne et clochette : la partie dit leur état, la pièce y va en douceur. Au chargement, elle y est déjà.
  function controls(state, dt) {
    const F = state.quests.flags; const power = Boolean(F.power); if (now.door === null) { now.door = power ? 0 : AJAR; now.lever = power ? 0 : 1; now.valve = F.water ? VALVE_TURN : 0; }
    now.lever = glide(now.lever, power ? 0 : 1, dt, 14); now.door = glide(now.door, power ? 0 : AJAR, dt, 2.5); rigs.get('tableau')?.set('manette', now.lever); rigs.get('tableau')?.set('porte', now.door);
    now.valve = glide(now.valve, F.water ? VALVE_TURN : 0, dt, 2); rigs.get('vanne')?.set('volant', now.valve);
    const waiting = state.queue.length; if (now.waiting !== null && waiting > now.waiting) now.ring = RING_SEC; now.waiting = waiting; now.ring = Math.max(0, now.ring - dt); rigs.get('clochette')?.set('bouton', now.ring > RING_UP ? 1 : 0);
  }
  return {
    // Un appui sur la clochette : le bouton s'enfonce un instant.
    press() { now.ring = RING_SEC; },
    groups, holder, floorList: () => shades.map(({ name, object }) => ({ name, matrix: object.matrixWorld, shown: () => object.visible })), object: (id) => objects.get(id) ?? null, gate: own[0], curtain: own[1],
    setView(v) { for (const id of HIGH) { const o = objects.get(id); if (o) o.visible = v !== 'plan'; } },
    // Une image : state de la partie ; hour : heure de l'horloge du mur (room.clock) ; phone : celle du téléphone ; shutter : hauteur du rideau (m) ;
    // hello : une carte est sur le lecteur ; dry : salle abandonnée, plantes sèches ; dt secondes.
    update(state, dt, { hour = 17, phone = hour, shutter = 0, hello = false, dry = false } = {}) {
      const minute = (h) => Math.floor(h * 60) / 60; controls(state, dt); till.update(state, dt); plants(state, dry); dye(state); crank.rotation.z = (-shutter / WINCH.half) * WINCH.turns * Math.PI * 2; rigs.get('horloge')?.setClock(minute(hour)); lit.get('borne')?.set({ hello });
      lit.get('ordinateur')?.set({ name: state.clubName, color: state.paint?.color ?? '#ff6a13' }); lit.get('telephone')?.set({ hour: minute(phone), ringing: state.calls.some((c) => c.status === 'ringing') });
    },
    dispose() { for (const o of holder.children) batch.remove(o); for (const s of lit.values()) s.release(); for (const r of rigs.values()) r.dispose(); holder.removeFromParent(); },
  };
}
