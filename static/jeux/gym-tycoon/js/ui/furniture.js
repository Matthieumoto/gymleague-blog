// Meubles fixes et appareils réalistes : modèles posés d'après fp/furnishing.js, écrans allumés, pièces mobiles qui suivent la partie
// (tableau électrique, vanne, clochette, tiroir-caisse, horloge), et les pièces faites sur mesure (portillon, commande du rideau, chariot).
// Aucune règle. Un groupe dont un fichier manque renvoie null : props.js garde alors ses formes simples.
import * as THREE from 'three';
import { HOTSPOTS } from '../data/hotspots.js';
import { HIGH, furnishing } from '../fp/furnishing.js';
import { storedSpot } from '../fp/layout.js';
import { P, block, box, rod } from './shapes.js';
import { createRig } from './rigs.js';

const QUARTER = Math.PI / 2;
const SCREENS = Object.freeze({ kiosk: [['borne']], till: [['caisse', 'ecran'], ['client', 'ecran_client']], terminal: [['terminal']], computer: [['ordinateur']], phone: [['telephone']] });
const SHADED = Object.freeze(['counter', 'desk', 'office_chair', 'shelf', 'kiosk']);      // posés au sol : ombre de contact
const AJAR = 0.62;                   // porte du tableau, ouverte tant que le courant est coupé
const SALE_SEC = 5; const DRAWER_SEC = 1.6; const RING_SEC = 0.3; const VALVE_TURN = Math.PI * 3;
const CHAIR = 0.35;                  // rad : un fauteuil qu'on vient de quitter
const byId = (list, id) => list.find((e) => e.id === id);
const OUTSIDE = Object.freeze(['approach', 'leaving', 'gone']);
const insideOf = (state) => Object.values(state.visitors).filter((v) => !OUTSIDE.includes(v.state)).length;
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
// Commande du rideau : boîtier jaune à deux boutons sur le trumeau, câble dans sa gaine vers le coffre.
export function buildCurtainReal(pbr, plan) {
  const c = HOTSPOTS.curtain; const g = new THREE.Group(); g.name = 'commande-rideau'; const front = 0.062;
  g.add(block(pbr, 'metal-peint.jaune', c.x - 0.04, c.x + 0.04, 0, front, c.y - 0.075, c.y + 0.075), block(pbr, 'metal-peint.gomme', c.x - 0.043, c.x + 0.043, 0, 0.012, c.y - 0.08, c.y + 0.08), rod(pbr, 'metal-peint.gris', P(c.x, 0.018, c.y + 0.075), P(c.x, 0.018, plan.room.h - 0.35), 0.008));
  for (const [dy, name] of [[0.032, 'metal-peint.blanc'], [-0.032, 'metal-peint.noir']]) g.add(rod(pbr, 'acier-brosse', P(c.x, front, c.y + dy), P(c.x, front + 0.003, c.y + dy), 0.019), rod(pbr, name, P(c.x, front, c.y + dy), P(c.x, front + 0.011, c.y + dy), 0.014));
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
// vaut null si un modèle du groupe manque.
export function createFurniture(world, plan, { stage, floor }) {
  const { assets, batch, screens, pbr } = stage; const holder = new THREE.Group(); holder.name = 'mobilier'; world.add(holder); const objects = new Map(); const rigs = new Map(); const lit = new Map(); const shades = []; const groups = {};
  for (const [name, list] of Object.entries(furnishing(plan))) {
    if (!list.every((f) => assets.has(f.model))) { groups[name] = null; continue; } groups[name] = list;
    for (const f of list) {
      const o = assets.create(f.model); o.position.copy(P(f.x, f.z, f.y)); o.rotation.y = f.rot * QUARTER + f.turn; o.scale.setScalar(f.scale); holder.add(o); objects.set(f.id, o); rigs.set(f.id, createRig(o, f.model));
      for (const [kind, node] of SCREENS[f.model] ?? []) { const s = screens.attach(o, kind, node); if (s) lit.set(kind, s); }
      if (f.y === 0 && (SHADED.includes(f.model) || f.model === 'plant')) { floor.imprint(f.model, assets.create(f.model)); shades.push({ name: f.model, object: o }); }
    }
  }
  const own = [buildGateReal(pbr, plan), buildCurtainReal(pbr, plan)]; holder.add(...own); holder.updateMatrixWorld(true);
  for (const o of holder.children) batch.add(o); rigs.get('fauteuil')?.set('assise', CHAIR);

  const now = { door: null, lever: 0, valve: 0, ring: 0, sale: 0, drawer: 0, waiting: null, entries: null, total: 0 };
  // Dernière vente : le tiroir s'ouvre, le total s'affiche, puis la caisse revient à zéro.
  function till({ ledger }, dt) {
    for (let i = now.entries ?? ledger.length; i < ledger.length; i += 1) if (ledger[i].type === 'subscription') { now.total = ledger[i].cents; now.sale = SALE_SEC; }
    now.entries = ledger.length; now.sale = Math.max(0, now.sale - dt); now.drawer = glide(now.drawer, now.sale > SALE_SEC - DRAWER_SEC ? 1 : 0, dt, 9); rigs.get('caisse')?.set('tiroir', now.drawer);
    const total = now.sale > 0 ? now.total : 0; lit.get('caisse')?.set({ total }); lit.get('client')?.set({ total }); lit.get('terminal')?.set({ paid: total > 0 });
  }
  // Tableau, vanne et clochette : la partie dit leur état, la pièce y va en douceur. Au chargement, elle y est déjà.
  function controls(state, dt) {
    const F = state.quests.flags; const power = Boolean(F.power); if (now.door === null) { now.door = power ? 0 : AJAR; now.lever = power ? 0 : 1; now.valve = F.water ? VALVE_TURN : 0; }
    now.lever = glide(now.lever, power ? 0 : 1, dt, 14); now.door = glide(now.door, power ? 0 : AJAR, dt, 2.5); rigs.get('tableau')?.set('manette', now.lever); rigs.get('tableau')?.set('porte', now.door);
    now.valve = glide(now.valve, F.water ? VALVE_TURN : 0, dt, 2); rigs.get('vanne')?.set('volant', now.valve);
    const waiting = state.queue.length; if (now.waiting !== null && waiting > now.waiting) now.ring = RING_SEC; now.waiting = waiting; now.ring = Math.max(0, now.ring - dt); rigs.get('clochette')?.set('bouton', now.ring > 0 ? 1 : 0);
  }
  return {
    groups, holder, floorList: () => shades.map(({ name, object }) => ({ name, matrix: object.matrixWorld })), object: (id) => objects.get(id) ?? null, gate: own[0], curtain: own[1],
    setView(v) { for (const id of HIGH) { const o = objects.get(id); if (o) o.visible = v !== 'plan'; } },
    // Une image : state de la partie ; hour : heure montrée (room.hour) ; hello : une carte est sur le lecteur ; dt secondes.
    update(state, dt, { hour = 17, hello = false } = {}) {
      const clock = Math.floor(hour * 60) / 60; controls(state, dt); till(state, dt); rigs.get('horloge')?.setClock(clock); lit.get('borne')?.set({ hello });
      lit.get('ordinateur')?.set({ hour: clock, name: state.paint?.name || state.clubName, color: state.paint?.color ?? '#ff6a13', inside: insideOf(state), visits: state.dayStats?.[state.day]?.entered ?? 0, cash: state.cashCents }); lit.get('telephone')?.set({ hour: clock, ringing: state.calls.some((c) => c.status === 'ringing') });
    },
    dispose() { for (const o of holder.children) batch.remove(o); for (const s of lit.values()) s.release(); for (const r of rigs.values()) r.dispose(); holder.removeFromParent(); },
  };
}
