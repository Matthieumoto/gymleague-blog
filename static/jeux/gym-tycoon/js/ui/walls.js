// Murs et portes posés par le joueur : cloisons à deux faces, plinthes, linteau et chambranle blanc. Les murs bout à bout ne font qu'un pan. Mêmes matières que
// les cloisons du bureau ; tout est refait à chaque pose, rien n'existe sans mur. En vue plan, coupés à mi-hauteur comme elles. preview : segment visé, ou pièce tirée.
import * as THREE from 'three';
import { WALL } from '../data/terrain.js';
import { segmentBox } from '../sim/terrain.js';
import { glassPanes, shadeAt, siteBoxes, skyAt } from '../fp/room-plan.js';
import { deep, farSky } from './annex.js';
import { P, slab } from './materials.js';
import { block } from './shapes.js';
import { RISE, createSurfaces, mergePanels, rise } from './room-surfaces.js';
import { skirt } from './room-shell.js';

const HALF = WALL.thick / 2; const JOIN = 0.001;      // m : retrait au croisement de deux murs, sans pans confondus
const FRAME = Object.freeze({ side: 0.045, out: 0.02, top: 0.06 });
const FAR_GAIN = 2.1; const PREVIEW = Object.freeze({ ok: 0x30c46b, no: 0xe5484d, h: 1.15, opacity: 0.55 });
const X = new THREE.Vector3(1, 0, 0); const OUT = new THREE.Vector3(0, 0, 1);

// Murs pleins bout à bout réunis ; un bout qui touche un mur en travers entre dedans. Rend [{ axis, at, from, to }].
export function runsOf(murs) {
  const solid = murs.filter((m) => WALL.kinds[m[3]] === 'wall'); const lines = new Map();
  for (const [axis, x, z] of solid) { const [at, s] = axis === 0 ? [z, x] : [x, z]; const k = `${axis}:${at}`; if (!lines.has(k)) lines.set(k, { axis, at, starts: [] }); lines.get(k).starts.push(s); }
  const across = (axis, s, at) => murs.some(([a, x, z]) => a !== axis && (axis === 0 ? x === s && (z === at || z + 1 === at) : z === s && (x === at || x + 1 === at)));
  return [...lines.values()].flatMap(({ axis, at, starts }) => {
    const runs = []; for (const s of [...starts].sort((a, b) => a - b)) { const last = runs[runs.length - 1]; if (last && last.to === s) last.to = s + 1; else runs.push({ axis, at, from: s, to: s + 1 }); }
    const reach = (s) => (across(axis, s, at) ? HALF - JOIN : 0); return runs.map((r) => ({ ...r, from: r.from - reach(r.from), to: r.to + reach(r.to) }));
  });
}
const boxOf = ({ axis, at, from, to }) => (axis === 0 ? { x0: from, x1: to, z0: at - HALF, z1: at + HALF } : { x0: at - HALF, x1: at + HALF, z0: from, z1: to });
function facesOf(b, y0, y1) {
  const mid = { wall: 'pose', h: y1 - y0, y0 }; const dx = b.x1 - b.x0; const dz = b.z1 - b.z0;
  return [{ ...mid, n: { x: 1, z: 0 }, origin: { x: b.x1, z: b.z0 }, w: dz }, { ...mid, n: { x: -1, z: 0 }, origin: { x: b.x0, z: b.z1 }, w: dz }, { ...mid, n: { x: 0, z: 1 }, origin: { x: b.x1, z: b.z1 }, w: dx }, { ...mid, n: { x: 0, z: -1 }, origin: { x: b.x0, z: b.z0 }, w: dx }];
}

// plain : matière du dessus, vu en vue plan ; flat : hauteur des murs coupés (m).
export function createPlacedWalls({ plan, pbr, power, dust, batch, world, plain, flat }) {
  const { h, w } = plan.room; let group = null; let tops = null; let trims = null; let shown = 'fp'; let panes = null;
  const ink = new THREE.MeshBasicMaterial({ color: PREVIEW.ok, transparent: true, opacity: PREVIEW.opacity, depthWrite: false }); const cube = new THREE.BoxGeometry(1, 1, 1);
  const aims = Array.from({ length: 4 }, () => { const m = new THREE.Mesh(cube, ink); m.name = 'mur-vise'; m.visible = false; world.add(m); return m; }); const hide = () => { for (const m of aims) m.visible = false; };
  const near = rise(RISE.side, h); const glow = (p) => { const k = deep(p); return near(p) * (1 - k) + FAR_GAIN * k; };
  function clear() { if (!group) return; batch.remove(trims); world.remove(group); group.traverse((o) => o.geometry?.dispose()); group = null; }
  function setView(v) { shown = v; if (v !== 'plan') hide(); if (group) { group.scale.y = v === 'plan' ? flat / h : 1; tops.visible = v === 'plan'; } }
  function doorway(seg) {
    const b = segmentBox(seg); const along = seg[0] === 0; const [o, s, t] = [FRAME.out, FRAME.side, FRAME.top]; const y = WALL.door;
    const piece = (from, to, y0, y1) => trims.add(along ? block(pbr, 'metal-peint.blanc', from, to, b.z0 - o, b.z1 + o, y0, y1) : block(pbr, 'metal-peint.blanc', b.x0 - o, b.x1 + o, from, to, y0, y1));
    const [a, z] = along ? [b.x0, b.x1] : [b.z0, b.z1]; piece(a, a + s, 0, y); piece(z - s, z, 0, y); piece(a, z, y, y + t); return b;
  }
  return {
    setView,
    set(site, murs) {
      clear(); if (!murs.length) return; panes ??= glassPanes(plan); const boxes = siteBoxes(plan, site);
      const s = createSurfaces(pbr, plan, power, dust, { shade: (p, n) => shadeAt(plan, p, n, boxes), sky: (p, n) => (p.x < w ? skyAt(plan, p, n, panes) : farSky(p)) });
      group = new THREE.Group(); group.name = 'murs-poses'; trims = new THREE.Group(); tops = new THREE.Group(); tops.name = 'coupe'; group.add(trims, tops); world.add(group);
      const solid = runsOf(murs).map(boxOf); const doors = murs.filter((m) => WALL.kinds[m[3]] === 'door').map(doorway); const low = solid.flatMap((b) => facesOf(b, 0, h));
      mergePanels(group, [...low, ...doors.flatMap((b) => facesOf(b, WALL.door, h))].map((f) => s.wall(f, 'mur-peint', { glow, start: [f.n.x ? f.origin.z : f.origin.x, 0] }))
        .concat(doors.map((b) => s.panel({ name: 'mur-peint', origin: P(b.x0, b.z1, WALL.door), u: X, v: OUT, w: b.x1 - b.x0, h: b.z1 - b.z0 }, { glow: () => FAR_GAIN }))));
      trims.add(...low.filter((f) => f.w > WALL.thick + 0.01).map((f) => skirt(pbr, f))); tops.add(...solid.map((b) => slab(b.x0, b.x1, b.z0, b.z1, h - 0.002, h, plain, { cast: false })), ...doors.map((b) => slab(b.x0, b.x1, b.z0, b.z1, h - 0.002, h, plain, { cast: false })));
      group.updateWorldMatrix(true, true); batch.add(trims); setView(shown);
    },
    // Visé en vue plan : un segment, ou les quatre côtés d'une pièce { x0, x1, z0, z1 }. Vert, ou rouge si la pose est refusée ; null l'enlève.
    preview(at, ok) {
      hide(); if (!at || shown !== 'plan') return; ink.color.setHex(ok ? PREVIEW.ok : PREVIEW.no);
      const boxes = Array.isArray(at) ? [segmentBox(at)] : [[0, at.z0], [0, at.z1], [1, at.x0], [1, at.x1]].map(([axis, line]) => boxOf({ axis, at: line, from: axis ? at.z0 : at.x0, to: axis ? at.z1 : at.x1 }));
      for (const [i, b] of boxes.entries()) { const m = aims[i]; m.visible = true; m.scale.set(b.x1 - b.x0 + 0.06, PREVIEW.h, b.z1 - b.z0 + 0.06); m.position.copy(P((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, PREVIEW.h / 2 + 0.02)); }
    },
    dispose() { clear(); world.remove(...aims); cube.dispose(); ink.dispose(); },
  };
}
