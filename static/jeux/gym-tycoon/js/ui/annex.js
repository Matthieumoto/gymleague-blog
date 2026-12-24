// Parcelles achetées, vues de dedans : sols, murs, plafond, néons, et l'ancien mur de droite ouvert. Mêmes matières que la salle, aucune lampe en plus : la
// lumière est cuite dans les pans (ui/room-surfaces.js), les machines et les gens reçoivent un gain (ui/annex-light.js). Rien n'existe tant que rien n'est acheté.
import * as THREE from 'three';
import { OPENING, WALL } from '../data/terrain.js';
import { annexFaces, annexNeons, openingFaces, shadeAt, siteBoxes } from '../fp/room-plan.js';
import { P, slab } from './materials.js';
import { RISE, createSurfaces, mergePanels, rise } from './room-surfaces.js';
import { BAND, WALL_T, buildNeons, ceilingGlow, skirt } from './room-shell.js';

const X = new THREE.Vector3(1, 0, 0); const IN = new THREE.Vector3(0, 0, -1); const OUT = new THREE.Vector3(0, 0, 1);
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
export const deep = (p) => Math.max(smooth(12, 16, p.x), smooth(10, 12, p.z));      // 0 dans la salle, 1 loin des lampes
const GLOW = Object.freeze({ floor: 0.75, wall: 1.7, far: 0.4, top: 0.25, under: 3 });
const DAY = Object.freeze({ k: 0.05, fade: 1.5 });      // jour qui passe par l'ouverture
export const farSky = (p) => DAY.k * Math.exp(-(p.x - OPENING.x) / DAY.fade);

// walls : la liste des murs de la salle (abaissés en vue plan, repeints), tenue à jour ici. ground : pans déjà posés dont l'ombre change (sols, plafond).
export function createAnnex({ plan, pbr, power, dust, batch, surfaces, walls, world, floors, inside, ground, mats }) {
  const { h } = plan.room; let own = []; let ours = []; let shown = 'fp'; let opened = null;
  const wallGlow = (p) => GLOW.wall + GLOW.far * deep(p) + rise(GLOW.top, h)(p) - 1;
  const stripeOf = (s, g, faces, color) => { const m = mergePanels(g, faces.map((f) => s.wall(f, 'mur-peint', { use: { color }, glow: () => BAND.gain * (1 + RISE.side * 0.4), band: BAND, lift: BAND.lift })))[0]; m.name = 'bandeau'; return m; };
  const trimsOf = (g, faces) => { const t = new THREE.Group(); for (const f of faces) t.add(skirt(pbr, f)); g.add(t); t.updateWorldMatrix(true, true); batch.add(t); return t; };

  // Premier achat : le mur de droite change de contenu, il garde sa place dans la liste (l'applique du fond y est accrochée).
  function openWall(s, color) {
    const wl = walls.find((x) => x.id === 'wall_right'); const old = new THREE.Group(); old.name = 'ancien-mur'; old.visible = false; old.add(...wl.group.children); wl.group.add(old); wl.deco = wl.deco.filter((o) => o !== wl.stripe);
    const f = openingFaces(plan.room); const { x, z0, z1, y0 } = OPENING; const lintel = new THREE.Group(); lintel.name = 'linteau';
    mergePanels(wl.group, [...f.room.map((q) => surfaces.wall(q, 'mur-peint', { glow: rise(RISE.side, h) })), ...[...f.annex, ...f.ends].map((q) => s.wall(q, 'mur-peint', { glow: wallGlow }))]);
    mergePanels(lintel, [surfaces.wall(f.top[0], 'mur-peint', { glow: rise(RISE.side, h) }), s.wall(f.top[1], 'mur-peint', { glow: wallGlow }), s.panel({ name: 'mur-peint', origin: P(x, z1, y0), u: X, v: OUT, w: WALL.thick, h: z1 - z0 }, { glow: () => GLOW.under })]);
    wl.group.add(lintel); wl.stripe = stripeOf(s, wl.group, [...f.room, ...f.annex], color); wl.deco.push(wl.stripe); const plain = wl.solid.material; wl.solid = null; const trims = trimsOf(wl.group, [...f.room, ...f.annex]); opened = { lintel, plain, trims };
  }
  function clear() {
    for (const w of ours) walls.splice(walls.indexOf(w), 1); ours = [];
    for (const o of own) { batch.remove(o); o.parent?.remove(o); o.traverse((m) => m.geometry?.dispose()); } own = [];
  }
  const keep = (parent, o) => { parent.add(o); own.push(o); return o; };

  function set(site, color) {
    const boxes = siteBoxes(plan, site); const shade = (p, n) => shadeAt(plan, p, n, boxes); const s = createSurfaces(pbr, plan, power, dust, { shade, sky: farSky });
    clear(); if (!opened) openWall(s, color); for (const m of ground) surfaces.reshade(m, shade); const lots = site.lots.filter((l) => l.id !== 'base');
    const floor = keep(floors, new THREE.Group()); mergePanels(floor, lots.map((l) => s.panel({ name: 'caoutchouc', origin: P(l.x0, l.z0), u: X, v: IN, w: l.x1 - l.x0, h: l.z1 - l.z0, start: [l.x0, l.z0], cell: 0.3 }, { glow: (p) => 1 + GLOW.floor * deep(p) })));
    const spots = annexNeons(site); const top = keep(inside, new THREE.Group()); const glow = ceilingGlow(spots);
    mergePanels(top, lots.map((l) => s.panel({ name: 'dalle-plafond', origin: P(l.x0, l.z1, h), u: X, v: OUT, w: l.x1 - l.x0, h: l.z1 - l.z0, start: [l.x0, plan.room.d - l.z1], cell: 0.3 }, { glow }))); buildNeons(top, plan, spots, mats);
    const faces = annexFaces(site, h);
    for (const side of new Set(faces.map((f) => f.side))) {
      const list = faces.filter((f) => f.side === side); const { axis, sign } = list[0]; const g = keep(world, new THREE.Group()); g.name = `annexe_${side}`; const each = list.map((f) => f.face);
      mergePanels(g, each.map((f) => s.wall(f, 'mur-peint', { glow: wallGlow }))); const stripe = stripeOf(s, g, each, color); const trims = trimsOf(g, each); own.push(trims);
      const solid = new THREE.Group(); solid.visible = shown === 'plan'; g.add(solid);      // épaisseur, montrée en vue plan
      for (const f of each) { const [a, b] = sign < 0 ? [-WALL_T, -0.01] : [0.01, WALL_T]; const x = [f.origin.x, f.origin.x - f.n.z * f.w].sort((p, q) => p - q); const z = [f.origin.z, f.origin.z + f.n.x * f.w].sort((p, q) => p - q); solid.add(axis === 'x' ? slab(x[0] + a, x[0] + b, z[0], z[1], 0, h, opened.plain, { cast: false, receive: false }) : slab(x[0], x[1], z[0] + a, z[0] + b, 0, h, opened.plain, { cast: false, receive: false })); }
      const wl = { id: g.name, group: g, n: axis === 'x' ? { x: sign, z: 0 } : { x: 0, z: -sign }, k: 1, deco: [stripe], stripe, trims, solid }; ours.push(wl); walls.push(wl);
    }
  }
  return { set, setView(v) { shown = v; if (opened) opened.lintel.visible = v !== 'plan'; }, dispose() { clear(); if (opened) batch.remove(opened.trims); } };
}
