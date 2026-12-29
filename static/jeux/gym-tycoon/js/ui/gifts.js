// Ce que le quartier apporte à la salle, niveau après niveau : deux lampes et une applique, deux plantes, une photo encadrée, des fanions, un tapis,
// et les prénoms peints au mur du fond. Tout existe avant la préparation des programmes ; ensuite, on montre. Aucune lumière de plus dans la scène :
// l'abat-jour et son halo s'éclairent eux-mêmes. Places : fp/gift-spots.js. Aucune règle : Game.reputation() dit quoi montrer.
import * as THREE from 'three';
import { LAMP, bunting, freeSpot, giftSpots, haloOn, wallRows } from '../fp/gift-spots.js';
import { footprint } from '../sim/geometry.js';
import { DEFS } from '../data/catalog.js';
import { P } from './materials.js';
import { block, rod } from './shapes.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const WARM = 0xffc27a; const POP_SEC = 0.7; const CHECK_SEC = 0.5;
// Une seule planche pour ce qui est peint : prénoms, photo, tapis. Une seule matière, un seul appel de dessin. Rectangles en pixels.
const SHEET = Object.freeze({ w: 1024, h: 768, names: Object.freeze([0, 0, 1024, 352]), photo: Object.freeze([0, 358, 576, 400]), rug: Object.freeze([582, 358, 442, 181]) });
const FLAGS = Object.freeze([0xff6a13, 0x2457c5, 0xf0b32a, 0x1f7a55, 0xf4f1ea]);      // couleurs des fanions, dans l'ordre
const INKS = Object.freeze(['#b23a06', '#1b3f8f', '#17693a', '#7d1620', '#3b3b40']);      // un pot de peinture par prénom
const HAND = '"Bradley Hand", "Segoe Script", "Segoe Print", "Dancing Script", cursive';
const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = Math.round(w); c.height = Math.round(h); return c; };
const mapOf = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const flat = (o) => { o.castShadow = false; o.receiveShadow = false; return o; };

// Halo doux d'une lampe : une tache de lumière posée sur le mur, le comptoir ou le sol.
function haloMap() { const c = canvasOf(128, 128); const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,190,110,.95)'); r.addColorStop(0.35, 'rgba(255,160,80,.42)'); r.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return mapOf(c); }
// Abat-jour éclairé du dedans : plus clair à hauteur de l'ampoule, plus roux vers les bords ; pleats : plis de tissu, un pli sur deux dans l'ombre.
const FOLDS = 64; const RINGS = 12;
function lit(g, { pleats = 0, bulb = 0.4 } = {}) {
  const p = g.attributes.position; g.computeBoundingBox(); const { min, max } = g.boundingBox; const col = [];
  for (let i = 0; i < p.count; i += 1) { const k = (p.getY(i) - min.y) / (max.y - min.y); const fold = Math.round((Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2)) * FOLDS); const v = (0.5 + 0.5 * Math.exp(-(((k - bulb) / 0.36) ** 2))) * (pleats && fold % 2 ? 1 - pleats : 1); col.push(v, v ** 1.35, v ** 1.9); }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
const drum = (top, foot, h) => lit(new THREE.CylinderGeometry(top, foot, h, FOLDS, RINGS, true), { pleats: 0.16 });

// La salle en photo, dessinée : la perspective, le bandeau, le miroir, le banc bleu. Un tirage un peu passé.
function drawPicture(g) {
  const poly = (color, ...p) => { g.fillStyle = color; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  poly('#e9e2d3', [0, 0], [576, 0], [576, 400], [0, 400]); poly('#d6cfc0', [0, 0], [576, 0], [420, 96], [150, 96]); poly('#efe9dc', [0, 0], [150, 96], [150, 250], [0, 360]); poly('#e4dccb', [576, 0], [420, 96], [420, 250], [576, 360]); poly('#f3eee3', [150, 96], [420, 96], [420, 250], [150, 250]); poly('#55565b', [0, 360], [150, 250], [420, 250], [576, 360], [576, 400], [0, 400]);
  poly('#e8712c', [0, 92], [150, 138], [150, 148], [0, 112]); poly('#e8712c', [150, 138], [420, 138], [420, 148], [150, 148]); poly('#e8712c', [576, 92], [420, 138], [420, 148], [576, 112]); poly('#a9bcc0', [232, 160], [406, 160], [406, 232], [232, 232]); poly('#c6d4d6', [250, 160], [300, 160], [268, 232], [238, 232]);
  for (const [x, y, w] of [[215, 40, 50], [300, 40, 50], [235, 66, 34], [298, 66, 34]]) { g.fillStyle = '#fffdf4'; g.fillRect(x, y, w, 7); } poly('#2f5fc4', [236, 292], [330, 292], [346, 312], [222, 312]); g.fillStyle = '#26448c'; g.fillRect(232, 312, 9, 44); g.fillRect(328, 312, 9, 44); g.fillRect(222, 236, 9, 76); g.fillRect(338, 236, 9, 76); g.fillStyle = '#7f8288'; g.fillRect(176, 240, 218, 6); g.fillStyle = '#2b2c30'; for (const x of [186, 200, 362, 376]) g.fillRect(x, 212, 10, 62);
  const v = g.createRadialGradient(288, 190, 120, 288, 200, 380); v.addColorStop(0, 'rgba(120,80,30,0)'); v.addColorStop(1, 'rgba(110,70,25,.34)'); g.fillStyle = v; g.fillRect(0, 0, 576, 400);
}
function drawRug(g, color) { g.fillStyle = '#34353a'; g.fillRect(0, 0, 512, 210); g.strokeStyle = color; g.lineWidth = 12; g.strokeRect(20, 20, 472, 170); g.lineWidth = 3; g.strokeRect(36, 36, 440, 138); for (let i = 0; i < 5200; i += 1) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.045)' : 'rgba(0,0,0,.09)'; g.fillRect((i * 197.3) % 512, (i * 83.7) % 210, 2, 3); } }

// Rectangle posé dans la salle : milieu, demi-largeur et demi-hauteur (vecteurs), et sa place sur la planche.
function quad(center, right, up, [x, y, w, h] = [0, 0, 1, 1], [W, H] = [1, 1]) {
  const g = new THREE.BufferGeometry(); const at = (a, b) => center.clone().addScaledVector(right, a).addScaledVector(up, b); const pos = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)].flatMap((v) => v.toArray()); const n = right.clone().cross(up).normalize().toArray(); const [u0, u1, v0, v1] = [x / W, (x + w) / W, 1 - (y + h) / H, 1 - y / H];
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([...n, ...n, ...n, ...n], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return g;
}
const NOTHING = Object.freeze([]);
// Pièces du même genre en un seul maillage, rangées dans l'ordre où le quartier les apporte : on ne dessine que celles qui se montrent (upTo les range devant et rend leur nombre d'indices).
export function inOrder(list) { const ends = []; let n = 0; for (const { geometry } of list) { n += geometry.index.count; ends.push(n); } const geometry = mergeGeometries(list.map((x) => x.geometry)); for (const x of list) x.geometry.dispose(); 
  const all = geometry.index.array.slice(); let was = null;
  return { geometry, upTo: (has) => {
    const key = list.map(({ id }) => (has(id) ? 1 : 0)).join(''); if (key === was?.key) return was.n; let k = 0;
    list.forEach(({ id }, i) => { if (!has(id)) return; const part = all.subarray(i ? ends[i - 1] : 0, ends[i]); geometry.index.array.set(part, k); k += part.length; }); geometry.index.needsUpdate = true; was = { key, n: k }; return k;
  } };
}

// stage : objets partagés (stage.js) ; room : la salle ; still() : animations réduites.
export function createGifts(world, plan, { stage, room, still = () => false }) {
  const { pbr, batch, assets } = stage; const spots = giftSpots(plan); const group = new THREE.Group(); group.name = 'cadeaux'; world.add(group); const made = {}; const own = []; const keep = (x) => { own.push(x); return x; }; const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mesh = (geometry, material, name) => { const o = flat(new THREE.Mesh(keep(geometry), material)); o.name = name; o.frustumCulled = false; return o; }; const holder = (id) => { const g = new THREE.Group(); g.name = id; g.visible = false; group.add(g); made[id] = g; return g; }; const posed = (id) => { const { at } = spots[id]; const g = holder(id); g.position.copy(P(at.x, at.z, at.y)); return g; };
  const shades = []; const halos = []; const lamp = (id, geometry, [x, y, z], spill) => { const { at } = spots[id]; const o = P(at.x, at.z, at.y); shades.push({ id, geometry: geometry.translate(o.x + x, o.y + y, o.z + z) }); const [c, r, u, part] = spill; halos.push({ id, geometry: quad(c.add(o), r, u, part) }); };

  function lamps() {
    const desk = posed('lampe-comptoir'); desk.add(rod(pbr, 'acier-brosse', V(0, 0, 0), V(0, 0.018, 0), LAMP.foot), rod(pbr, 'acier-brosse', V(0, 0.018, 0), V(0, 0.33, 0), 0.0075)); const top = spots['lampe-comptoir'].at; const h = haloOn(top, LAMP.halo, plan.counter);
    lamp('lampe-comptoir', mergeGeometries([drum(0.07, LAMP.shade, 0.15), lit(new THREE.SphereGeometry(0.03, 12, 8), { bulb: 0.5 })]), [0, 0.37, 0], [V((h.x0 + h.x1) / 2 - top.x, 0.004, top.z - (h.z0 + h.z1) / 2), V((h.x1 - h.x0) / 2, 0, 0), V(0, 0, (h.z0 - h.z1) / 2), h.part]);
    const wall = posed('lampe-fond'); wall.add(rod(pbr, 'acier-brosse', V(-0.02, 0, 0), V(0, 0, 0), 0.05), rod(pbr, 'acier-brosse', V(-0.13, 0, 0), V(-0.02, 0, 0), 0.008)); lamp('lampe-fond', drum(0.055, 0.095, 0.17), [-0.13, 0.05, 0], [V(-0.006, 0.02, 0), V(0, 0, 0.85), V(0, 0.95, 0)]);
    const { at } = spots['lampe-vitrine']; const front = posed('lampe-vitrine'); front.add(rod(pbr, 'metal-peint.anthracite', V(0, 0.2, 0), V(0, plan.room.h - at.y, 0), 0.006), rod(pbr, 'metal-peint.anthracite', V(0, 0.17, 0), V(0, 0.22, 0), 0.03)); lamp('lampe-vitrine', lit(new THREE.SphereGeometry(0.17, 28, 18), { bulb: 0.45 }), [0, 0, 0], [V(0, 0.012 - at.y, -0.3), V(1.05, 0, 0), V(0, 0, -1.05)]);
  }
  function plant(id) { const g = holder(id); const o = assets.create('plant'); if (!o) return; o.scale.setScalar(spots[id].scale); o.rotation.y = id === 'plante-fond' ? 2.1 : 0.6; g.add(o); }
  function frame() {
    const { w, h } = spots['cadre-salle']; const g = posed('cadre-salle'); const wood = 'bois-comptoir'; const [y, z, t] = [h / 2, w / 2, 0.03]; for (const [z0, z1, y0, y1] of [[-z - t, z + t, y, y + t], [-z - t, z + t, -y - t, -y], [-z - t, -z, -y, y], [z, z + t, -y, y]]) g.add(block(pbr, wood, 0, 0.026, z0, z1, y0, y1));
  }
  function flags() {
    const g = holder('fanions'); const s = spots.fanions; const pos = []; const col = []; const paint = new THREE.Color(); const list = bunting(s); const half = 0.105; const tall = 0.27;
    for (const f of list) { const [c, n] = [Math.cos(f.roll), Math.sin(f.roll)]; const pt = (x, y) => { pos.push(f.x + x * c - y * n, f.y + x * n + y * c, -s.z); }; pt(-half, 0); pt(half, 0); pt(0, -tall); paint.setHex(FLAGS[f.i % FLAGS.length]); for (let k = 0; k < 3; k += 1) col.push(paint.r, paint.g, paint.b); }
    // La corde : un ruban de quelques millimètres d'un fanion au suivant.
    const ends = [{ x: s.x0, y: s.y }, ...list, { x: s.x1, y: s.y }]; for (let i = 1; i < ends.length; i += 1) { const [a, b] = [ends[i - 1], ends[i]]; for (const [x, y] of [[a.x, a.y + 0.012], [b.x, b.y + 0.012], [b.x, b.y - 0.002], [a.x, a.y + 0.012], [b.x, b.y - 0.002], [a.x, a.y - 0.002]]) { pos.push(x, y, -s.z); col.push(0.8, 0.77, 0.7); } }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); const o = mesh(geo, keep(new THREE.MeshStandardMaterial({ name: 'fanions', vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })), 'fanions'); o.receiveShadow = true; g.add(o);
  }

  // --- La planche : prénoms du mur (un pot de couleur chacun), photo encadrée, tapis à la couleur du club ---
  const board = canvasOf(SHEET.w, SHEET.h); const boardMap = keep(mapOf(board)); const pen = board.getContext('2d'); let painted = ''; let rugColor = '';
  const inside = ([x, y, w, h], draw) => { pen.save(); pen.clearRect(x, y, w, h); pen.beginPath(); pen.rect(x, y, w, h); pen.clip(); pen.translate(x, y); draw(w, h); pen.restore(); boardMap.needsUpdate = true; };
  function paint(list) {
    const key = list.join('|'); if (key === painted) return; painted = key;
    inside(SHEET.names, (w, h) => {
      const font = (px) => `oblique 600 ${px}px ${HAND}`; const { px, rows, step } = wallRows(list, { w: w - 40, h: h - 20 }, (text, n) => { pen.font = font(n); return pen.measureText(text).width; }); pen.font = font(px); pen.textBaseline = 'middle'; const top = (h - rows.length * step) / 2; let i = 0;
      rows.forEach((row, r) => { for (const n of row) { pen.save(); pen.translate(20 + n.x, top + (r + 0.5) * step); pen.rotate((((i * 37) % 7) - 3) * 0.008); pen.fillStyle = INKS[i % INKS.length]; pen.globalAlpha = 0.92; pen.fillText(n.text, 0, 0); pen.restore(); i += 1; } });
    });
  }
  function dyeRug(color) { if (color === rugColor) return; rugColor = color; inside(SHEET.rug, (w, h) => { pen.scale(w / 512, h / 210); drawRug(pen, color); }); }
  function sheet() {
    const size = [SHEET.w, SHEET.h]; const w = spots.mur; const f = spots['cadre-salle']; const r = spots['tapis-entree'];
    return inOrder([{ id: 'prenoms', geometry: quad(P((w.x0 + w.x1) / 2, w.z - 0.006, (w.y0 + w.y1) / 2), V((w.x1 - w.x0) / 2, 0, 0), V(0, (w.y1 - w.y0) / 2, 0), SHEET.names, size) }, { id: 'cadre-salle', geometry: quad(P(f.at.x + 0.012, f.at.z, f.at.y), V(0, 0, -f.w / 2), V(0, f.h / 2, 0), SHEET.photo, size) }, { id: 'tapis-entree', geometry: quad(P(r.at.x, r.at.z, 0.007), V(r.w / 2, 0, 0), V(0, 0, -r.d / 2), SHEET.rug, size) }]);
  }

  lamps(); plant('plante-entree'); plant('plante-fond'); frame(); flags(); inside(SHEET.photo, () => drawPicture(pen)); dyeRug('#ff6a13');
  const parts = Object.values(made).flatMap((g) => (g === made.fanions ? [] : g.children)); group.updateMatrixWorld(true); for (const o of parts) batch.add(o);
  const layers = [
    { ...inOrder(shades), material: new THREE.MeshBasicMaterial({ name: 'abat-jour', color: new THREE.Color(WARM).multiplyScalar(1.25), vertexColors: true, side: THREE.DoubleSide }) },
    { ...inOrder(halos), material: new THREE.MeshBasicMaterial({ name: 'halo', map: keep(haloMap()), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }) },
    { ...sheet(), material: new THREE.MeshStandardMaterial({ name: 'planche-quartier', map: boardMap, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false }) },
  ].map((l) => { const o = mesh(l.geometry, keep(l.material), l.material.name); o.receiveShadow = l.material.isMeshStandardMaterial === true; o.visible = false; group.add(o); return { o, upTo: l.upTo }; });
  // La vue plan montre et cache ce qui tient au mur (room.js planWalls) : elle agit sur ce porteur, le choix du joueur reste sur l'applique.
  const hung = new THREE.Group(); hung.name = 'mur-droit'; group.add(hung); hung.add(made['lampe-fond']); room.addDeco?.('wall_right', [hung]);
  const shown = new Set(); const pops = new Map(); let first = true; let clock = 0; let view = 'fp'; const HIGH = ['fanions', 'lampe-vitrine']; const GROWS = ['plante-entree', 'plante-fond', 'fanions'];      // vue plan : murs coupés, ce qui pend est caché

  // Au sol, chacun prend un coin libre ; une machine posée là le pousse au suivant.
  function settle(items) {
    const taken = items.filter((i) => !i.stored && Object.hasOwn(DEFS, i.def)).map((i) => footprint(DEFS[i.def], i.x, i.z, i.rot));
    for (const id of ['plante-entree', 'plante-fond']) { const s = spots[id]; const at = freeSpot(s.spots, s.r, taken); made[id].userData.free = Boolean(at); if (at) made[id].position.copy(P(at.x, at.z)); }
  }
  let hidden = NOTHING; const has = (id) => !hidden.includes(id) && (id === 'prenoms' ? painted !== '' : shown.has(id)); const seen = (id) => has(id) && made[id]?.userData.free !== false && !(view === 'plan' && HIGH.includes(id));
  function apply() { for (const id of Object.keys(made)) made[id].visible = seen(id); for (const { o, upTo } of layers) { const n = upTo(has); o.visible = n > 0 && view !== 'plan'; o.geometry.setDrawRange(0, n); } }
  return {
    group, spots,
    // Ce que la réputation montre : { objects, wall } (Game.reputation) ; un objet nouveau grandit d'un coup.
    show({ objects = [], wall: list = [] } = {}) {
      const key = `${objects.join()}/${list.length}`; if (key === group.userData.key) return; group.userData.key = key; paint(list); for (const id of objects) if (!shown.has(id)) { shown.add(id); if (!first && !still() && GROWS.includes(id)) pops.set(id, 0); } for (const id of [...shown]) if (!objects.includes(id)) shown.delete(id); first = false; apply();
    },
    // Une image : state de la partie, dt secondes.
    update(state, dt) {
      const off = state.decor?.caches ?? NOTHING; if (off !== hidden) { hidden = off; clock = 0; }      // le bloc est remplacé à chaque choix
      clock -= dt; if (clock <= 0) { clock = CHECK_SEC; settle(state.items); dyeRug(state.paint?.color ?? '#ff6a13'); apply(); }
      for (const [id, t] of pops) { const k = Math.min(1, t + dt / POP_SEC); const s = k < 1 ? 1 + Math.sin(k * Math.PI * 1.5) * 0.35 * (1 - k) - (1 - k) ** 3 : 1; made[id].scale.setScalar(Math.max(0.01, s)); if (k < 1) pops.set(id, k); else pops.delete(id); }
    },
    setView(v) { view = v; apply(); },
    dispose() { for (const o of parts) batch.remove(o); for (const x of own) x.dispose(); group.removeFromParent(); },
  };
}
