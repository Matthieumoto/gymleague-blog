// Fantôme de pose : la vraie machine en vert, ou en rouge hachuré au sol si la pose est refusée, son emprise, sa zone d'usage, et la
// grille. Le modèle est fondu en une seule forme par genre de machine, dessinée en deux passes (la profondeur, puis la couleur) : on voit
// une silhouette pleine et propre, pas les pièces cachées l'une derrière l'autre. Tout existe dès le départ : rien à compiler en jeu.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEFS } from '../data/catalog.js';
import { footprint, useZone } from '../sim/geometry.js';
import { P } from './materials.js';

const OK = 0x30c46b; const REFUSED = 0xe5484d;
const LOOK = Object.freeze({ ghost: 0.62, foot: 0.35, hatched: 0.6, zone: 0.12 });
const GRID_Y = 0.012; const ZONE_Y = 0.013; const FOOT_Y = 0.015;

// Position et relief d'un modèle entier, réunis. source : objet posé à l'origine, hors des lots.
export function fuse(source) {
  source.updateMatrixWorld(true); const parts = []; const flip = new THREE.Matrix4();
  source.traverse((o) => {
    if (!o.isMesh || o.name === 'poids') return; const g = new THREE.BufferGeometry(); const from = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
    for (const name of ['position', 'normal']) { const a = from.attributes[name]; const out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i += 1) for (let k = 0; k < 3; k += 1) out[i * 3 + k] = a.getComponent(i, k); g.setAttribute(name, new THREE.BufferAttribute(out, 3)); }
    for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i += 1) { const m = o.isInstancedMesh ? flip.fromArray(o.instanceMatrix.array, i * 16).premultiply(o.matrixWorld) : o.matrixWorld; parts.push((o.isInstancedMesh ? g.clone() : g).applyMatrix4(m)); }
  });
  const all = mergeGeometries(parts); parts.forEach((g) => g.dispose()); return all;
}
// Blanc uni, ou rayures diagonales : le rouge seul ne suffit pas à tous les yeux.
function stripes(hatched) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, 64, 64);
  if (hatched) { g.strokeStyle = '#3a0d09'; g.lineWidth = 10; for (let k = -64; k <= 128; k += 22) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - 64, 64); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

// room : { w, d } ; layer : couche vue du joueur mais pas du miroir ; hasModel(def) : le vrai modèle est-il là ? modelOf(def) : { object,
// real }, une copie de la machine à fondre.
export function createGhost(world, { room, layer = 0, hasModel, modelOf }) {
  const group = new THREE.Group(); group.name = 'fantome'; group.visible = false; const grid = new THREE.Group(); grid.name = 'grille'; grid.visible = false; world.add(group, grid); const shapes = new Map(); const empty = new THREE.BoxGeometry(0.01, 0.01, 0.01);
  const depth = new THREE.MeshBasicMaterial({ name: 'fantome-profondeur', colorWrite: false }); const skin = new THREE.MeshStandardMaterial({ name: 'fantome', color: OK, emissive: OK, emissiveIntensity: 0.12, transparent: true, opacity: LOOK.ghost, roughness: 0.6, depthWrite: false });
  const [back, front] = [new THREE.Mesh(empty, depth), new THREE.Mesh(empty, skin)]; back.renderOrder = 6; front.renderOrder = 7; const body = new THREE.Group(); body.add(back, front);
  const plain = stripes(false); const hatch = stripes(true); const flat = (opacity, order) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: OK, map: plain, transparent: true, opacity, depthWrite: false })); o.rotation.x = -Math.PI / 2; o.renderOrder = order; return o; };
  const foot = flat(LOOK.foot, 5); const zone = flat(LOOK.zone, 4); group.add(body, foot, zone); const lines = [0.22, 0.5].map((opacity) => { const o = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity })); grid.add(o); return o; });
  for (const o of [group, grid]) o.traverse((x) => x.layers.set(layer)); let def = null; let forced = false; let built = null;

  let lots = [{ x0: 0, x1: room.w, z0: 0, z1: room.d }];
  function setStep(step) {
    if (step === built) return; built = step; const [thin, bold] = [[], []];
    for (const l of lots) {
      for (let x = l.x0; x <= l.x1 + 1e-6; x += step) (Math.abs(x - Math.round(x)) < 1e-6 ? bold : thin).push(P(x, l.z0, GRID_Y), P(x, l.z1, GRID_Y));
      for (let z = l.z0; z <= l.z1 + 1e-6; z += step) (Math.abs(z - Math.round(z)) < 1e-6 ? bold : thin).push(P(l.x0, z, GRID_Y), P(l.x1, z, GRID_Y));
    }
    [thin, bold].forEach((pts, i) => { lines[i].geometry.dispose(); lines[i].geometry = new THREE.BufferGeometry().setFromPoints(pts); });
  }
  setStep(0.5);
  // Forme d'une machine, gardée pour la prochaine pose. Modèle pas encore arrivé : la forme simple, reprise dès que le vrai est là.
  function shapeOf(id) {
    const known = shapes.get(id); if (known && (known.real || !hasModel(id))) return known.geometry; known?.geometry.dispose();
    const { object, real } = modelOf(id); const geometry = fuse(object); shapes.set(id, { geometry, real }); return geometry;
  }

  return {
    group, grid, setSite(site) { lots = site.lots; const step = built; built = null; setStep(step); },
    // hatched : pose refusée, hachures sur l'emprise.
    set(defId, x, z, rot, ok, { hatched = false } = {}) {
      if (!defId) { group.visible = false; def = null; grid.visible = forced; return; } grid.visible = true; group.visible = true; def = defId; const d = DEFS[defId]; const geometry = shapeOf(defId); if (back.geometry !== geometry) { back.geometry = geometry; front.geometry = geometry; }
      body.position.copy(P(x, z)); body.rotation.y = rot * Math.PI / 2; const f = footprint(d, x, z, rot); const u = useZone(d, x, z, rot); const lay = (o, b, y) => { o.scale.set(b.x1 - b.x0, b.z1 - b.z0, 1); o.position.copy(P((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, y)); }; lay(foot, f, FOOT_Y); lay(zone, u, ZONE_Y);
      for (const m of [skin, foot.material, zone.material]) m.color.setHex(ok ? OK : REFUSED); skin.emissive.setHex(ok ? OK : REFUSED); foot.material.map = hatched ? hatch : plain; foot.material.opacity = hatched ? LOOK.hatched : LOOK.foot; hatch.repeat.set((f.x1 - f.x0) * 3, (f.z1 - f.z0) * 3);
    },
    setGrid(on, step) { forced = on; if (step) setStep(step); if (!def) grid.visible = on; },
    get active() { return def; },
    dispose() { for (const s of shapes.values()) s.geometry.dispose(); for (const o of [back, front, foot, zone, ...lines]) { o.geometry.dispose(); o.material.dispose(); } plain.dispose(); hatch.dispose(); group.removeFromParent(); grid.removeFromParent(); },
  };
}
