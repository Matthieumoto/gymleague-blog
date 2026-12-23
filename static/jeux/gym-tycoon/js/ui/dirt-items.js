// Saleté des machines : ce qui se voit de it.dirt, et le chiffon qui passe. La poussière est dans la matière des lots (batch-cut.js) ; ce que
// le chiffon a nettoyé tient dans un petit volume (32³) calé sur la machine. Plusieurs machines peuvent être entamées : une place chacune
// (WIPE_SLOTS), empilées dans une seule texture ; au-delà, la plus ancienne rend la sienne. Un trait efface le long du regard : la trace propre est
// exactement sous le réticule, quelle que soit la forme de la machine.
import * as THREE from 'three';
import { DIRT_CLEAN, isDirty } from '../data/renov.js';
import { modelRot } from '../data/facing.js';
import { PIECES } from '../data/pieces.js';
import { GROW, boxesOf, toModel } from '../fp/rub.js';
import { rayBox } from '../fp/pick.js';
import { P } from './materials.js';
import { WIPE, WIPE_SLOTS, clearWipe } from './batch-cut.js';

const N = 32; const CELLS = N * N * N; const MARGIN = 0.1;    // cases par côté, par place ; m de vide autour des pièces
const STEPS = 32;                    // la saleté monte doucement avec l'usage : la couleur du lot ne se renvoie que par paliers
const DEPTH = Object.freeze({ before: 0.12, after: 0.34 });      // m effacés le long du regard, avant et après le point touché
const EDGE = Object.freeze({ full: 1.35, soft: 0.6 });           // bord doux du trait, en rayons
const CLEAR_SEC = Object.freeze({ full: 0.6, still: 0.2 }); const GLINT_SEC = 0.55; const SAME = 1e-6;
const CLEAN = 255;

// Saleté montrée d'un objet : rien sous le seuil où il n'y a rien à faire.
export const shownDirt = (item) => (isDirty(item) ? Math.round(Math.min(1, item.dirt) * STEPS) / STEPS : 0);
// Boîte de toutes les pièces d'une machine, un peu élargie, dans le repère du modèle.
export function volumeOf(def) {
  const b = (PIECES[def]?.pieces ?? []).flatMap((p) => p.boxes); if (!b.length) return null; const lo = (k) => Math.min(...b.map((x) => x[k])) - MARGIN; const hi = (k) => Math.max(...b.map((x) => x[k])) + MARGIN;
  return Object.freeze({ x0: lo('x0'), x1: hi('x1'), y0: lo('y0'), y1: hi('y1'), z0: lo('z0'), z1: hi('z1') });
}
// Du monde (repère du rendu) vers le volume, de 0 à 1 sur chaque axe.
export function volumeMatrix(item, box, out = new THREE.Matrix4()) {
  const m = new THREE.Matrix4().makeRotationY((modelRot(item) * Math.PI) / 2).setPosition(P(item.x, item.z)); const scale = new THREE.Matrix4().makeScale(box.x1 - box.x0, box.y1 - box.y0, box.z1 - box.z0).setPosition(box.x0, box.y0, box.z0);
  return out.copy(m.multiply(scale)).invert();
}

const inBox = (b, [gx, gy, gz], x, y, z) => x > b.x0 - gx && x < b.x1 + gx && y > b.y0 - gy && y < b.y1 + gy && z > b.z0 - gz && z < b.z1 + gz;
const grown = (b) => ({ x0: b.x0 - GROW, x1: b.x1 + GROW, y0: b.y0 - GROW, y1: b.y1 + GROW, z0: b.z0 - GROW, z1: b.z1 + GROW });

export function createItemDirt({ still = () => false } = {}) {
  const data = new Uint8Array(CELLS * WIPE_SLOTS * 2);      // deux canaux : propre, éclat
  const volume = new THREE.Data3DTexture(data, N, N, N * WIPE_SLOTS); volume.format = THREE.RGFormat; volume.minFilter = THREE.LinearFilter; volume.magFilter = THREE.LinearFilter; volume.unpackAlignment = 1; volume.needsUpdate = true;
  WIPE.uEssuie.value = volume;
  const slots = Array(WIPE_SLOTS).fill(null); let turn = 0; let latest = null;      // place : { k, id, dirt, x, z, rot, box, shown, clear, glint, used }

  const slotOf = (id) => slots.find((s) => s?.id === id) ?? null;
  const untouched = (s, it) => Boolean(it) && Math.abs(it.dirt - s.dirt) < SAME && it.x === s.x && it.z === s.z && it.rot === s.rot && !it.stored;
  function release(s) { slots[s.k] = null; WIPE.uEssuieEclat.value[s.k] = 0; clearWipe(s.k); if (latest === s.id) latest = null; }
  // Chaque case de la place, dans le repère du modèle : visit(x, y, z, indice).
  function visit(s, f) {
    const at = (i, lo, hi) => lo + ((i + 0.5) * (hi - lo)) / N; const { box: b } = s; let o = s.k * CELLS * 2;
    for (let k = 0; k < N; k += 1) for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1, o += 2) f(at(i, b.x0, b.x1), at(j, b.y0, b.y1), at(k, b.z0, b.z1), o);
    volume.needsUpdate = true;
  }
  // Une case entière compte dès qu'elle touche une boîte de la pièce.
  const slack = ({ box: b }) => [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0].map((v) => Math.max(0.02, v / N / 2 + 0.012));
  // Boîtes d'une pièce nettoyées d'un coup ; bright : un reflet va les parcourir.
  function fill(s, item, id, bright) {
    const boxes = boxesOf(item, id); const g = slack(s);
    visit(s, (x, y, z, o) => { const inside = boxes.some((b) => inBox(b, g, x, y, z)); if (inside) data[o] = CLEAN; if (bright) data[o + 1] = inside ? CLEAN : 0; });
  }
  // Une place pour cette machine : libre, sinon la plus ancienne. Les pièces déjà finies y sont propres.
  function start(item, view) {
    const box = volumeOf(item.def); if (!box) return null;
    const old = slotOf(item.id) ?? (slots.includes(null) ? null : slots.reduce((a, b) => (b.used < a.used ? b : a))); if (old) release(old);
    const k = slots.indexOf(null); data.fill(0, k * CELLS * 2, (k + 1) * CELLS * 2);
    const s = { k, id: item.id, dirt: item.dirt, x: item.x, z: item.z, rot: item.rot, box, shown: Math.max(DIRT_CLEAN, view.shown ?? item.dirt), clear: -1, glint: 0, used: 0 }; slots[k] = s;
    volumeMatrix(item, box, WIPE.uEssuieDe.value[k]);
    for (const p of view.pieces ?? []) if (p.done) fill(s, item, p.id, false);
    volume.needsUpdate = true; return s;
  }
  function touch(s) { turn += 1; s.used = turn; latest = s.id; return s; }
  // Distance le long du regard jusqu'à la première pièce, ou null.
  function reachOf(item, o, d) { const hits = PIECES[item.def].pieces.flatMap((p) => p.boxes).map((b) => rayBox(o, d, grown(b))).filter((h) => h !== null); return hits.length ? Math.min(...hits) : null; }

  return {
    // Saleté à montrer. Machine entamée : ce qui reste garde sa saleté de départ, le volume montre ce qui est propre.
    dirtOf(item) {
      const s = slotOf(item.id); if (!s) return shownDirt(item);
      if (s.clear >= 0) return s.shown * (1 - s.clear);
      if (untouched(s, item)) return s.shown;
      release(s); return shownDirt(item);
    },
    // Le chiffon passe sous le réticule. r : rayon du trait (m) ; piece, spread : la pièce frottée se nettoie jusqu'à spread mètres plus loin.
    wipeAt(item, view, { eye, dir }, r, { piece = null, spread = 0 } = {}) {
      const kept = slotOf(item.id); const s = kept && kept.clear < 0 && untouched(kept, item) ? kept : start(item, view); if (!s) return; touch(s);
      const o = toModel(item, eye); const d = toModel({ ...item, x: 0, z: 0 }, dir); const t = reachOf(item, o, d); if (t === null) return;
      const [t0, t1] = [Math.max(0, t - DEPTH.before), t + DEPTH.after]; const own = spread > 0 ? boxesOf(item, piece) : []; const g = slack(s);
      visit(s, (x, y, z, k) => {
        if (data[k] === CLEAN) return;
        const along = Math.min(t1, Math.max(t0, (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z)); const far = Math.hypot(x - o.x - d.x * along, y - o.y - d.y * along, z - o.z - d.z * along);
        if (far >= (r + spread) * EDGE.full) return;
        const wide = own.some((b) => inBox(b, g, x, y, z)) ? r + spread : r; if (far >= wide * EDGE.full) return;
        data[k] = Math.max(data[k], Math.round(CLEAN * Math.min(1, (wide * EDGE.full - far) / (r * EDGE.soft))));
      });
    },
    // Pièce finie : un reflet la parcourt. La dernière : la machine entière s'éclaircit.
    wipeDone(item, pieceId, { last = false } = {}) {
      const s = slotOf(item.id) ?? start(item, { shown: item.dirt }); if (!s) return; touch(s);
      s.dirt = item.dirt; fill(s, item, pieceId, true); s.glint = still() ? 0 : 1; if (last) s.clear = 0;
    },
    // Une image. items : machines de la partie ; une place dont la machine a été vendue, déplacée ou salie depuis est rendue.
    update(dt, items = null) {
      for (const s of slots) {
        if (!s) continue; s.glint = Math.max(0, s.glint - dt / GLINT_SEC); WIPE.uEssuieEclat.value[s.k] = s.glint;
        if (s.clear >= 0) { s.clear = Math.min(1, s.clear + dt / (still() ? CLEAR_SEC.still : CLEAR_SEC.full)); if (s.clear >= 1) release(s); } else if (items && !untouched(s, items.find((i) => i.id === s.id))) release(s);
      }
    },
    // Dernière machine frottée, ou null ; nombre de machines entamées à l'écran.
    get item() { return latest; }, get started() { return slots.filter(Boolean).length; }, data,
    dispose() { for (const s of slots) if (s) release(s); volume.dispose(); },
  };
}
