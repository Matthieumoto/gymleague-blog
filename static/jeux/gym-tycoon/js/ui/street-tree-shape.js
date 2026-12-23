// Platanes de la rue, partie pure : tronc, branches et masses de feuilles, avec leur lumière. Aucun fichier : le même hasard rejouable donne les
// mêmes arbres. Les branches vont chercher les masses de feuilles une à une, en partant du bois le plus proche ; leur grosseur vient de ce
// qu'elles portent. Repère de la rue (street.js) : z vers les façades d'en face, y = 0 au niveau du sol de la salle.
// Cases de la planche des feuilles (street-tree-paint.js), en parts de l'image, y vers le haut : [x, y, largeur, hauteur].
import { seeded } from './street-life.js';

export const SHEET = Object.freeze({ w: 1024, h: 768, sprig: 384, bark: [256, 512], grate: 256 });
const cell = (x, y, w, h, inset = 4) => Object.freeze([(x + inset) / SHEET.w, 1 - (y + h - inset) / SHEET.h, (w - 2 * inset) / SHEET.w, (h - 2 * inset) / SHEET.h]);
export const CELLS = Object.freeze({ sprigs: Object.freeze([cell(0, 0, 384, 384), cell(384, 0, 384, 384), cell(0, 384, 384, 384), cell(384, 384, 384, 384)]), bark: cell(768, 0, 256, 512), grate: cell(768, 512, 256, 256, 1) });

const PAVEMENT = -0.02;
// Mêmes pieds que dans la lumière précalculée (tools/blender/rue_mobilier.py) : l'ombre du feuillage est déjà sur le trottoir. grate : grille au pied.
export const TREES = Object.freeze([
  { x: 3.6, z: 2.48, seed: 3, tall: 7.7, masses: 58, sprigs: 23, grate: true }, { x: -12.4, z: 2.48, seed: 8, tall: 7.3, masses: 46, sprigs: 20, grate: true }, { x: 12.6, z: 2.48, seed: 5, tall: 7.1, masses: 46, sprigs: 20, grate: true },
  { x: -47, z: 21, seed: 12, tall: 8.4, masses: 22, sprigs: 11 }, { x: -47.2, z: 3, seed: 13, tall: 8.4, masses: 22, sprigs: 11 },
].map(Object.freeze));
const TRUNK = Object.freeze({ fork: 0.3, base: 0.165, top: 0.118, flare: 0.075, sides: 14 });      // hauteur des premières branches (part de l'arbre) ; m : rayons
const TWIG = 0.011; const GROW = 0.47; const STEP = 0.24;      // m : rayon d'un bout de branche ; il grossit avec ce qu'il porte ; m entre deux nœuds
const MASS = Object.freeze({ r: 0.5, flat: 0.78, apart: 0.6 });   // m : rayon d'une masse de feuilles, son aplatissement, écart entre deux
const WALL = 1.05; const LOWEST = 2.8;                           // m de la vitrine et du sol : aucune masse plus près, ses feuilles entreraient dans la salle ou gêneraient les passants
const SPRIG = Object.freeze({ least: 0.52, most: 0.78, bend: 0.13 });     // m : côté d'un rameau ; creux, en part du côté
const SUN = Object.freeze([0.77, 0.342, -0.539]);                 // soleil de 17 h, bas, derrière la salle (rue_cuisson.py)
const OAK = 9;                                                   // couche sans photo : la planche des feuilles porte l'image

const { hypot, min, max, sin, cos, PI, sqrt } = Math; const TAU = PI * 2; const clamp = (v, a = 0, b = 1) => min(b, max(a, v)); const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; const sub = (a, b) => add(a, b, -1); const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const size = (a) => hypot(a[0], a[1], a[2]); const unit = (a) => { const l = size(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Couronne : ellipsoïde un peu bosselé. Centre et rayons.
const crownOf = ({ x, z, tall }) => ({ c: [x, PAVEMENT + tall * 0.64, z], r: [2.2 * tall / 7.6, tall * 0.335, 2.02 * tall / 7.6] });
// Centres des masses de feuilles : sur l'enveloppe surtout, quelques-unes dedans, jamais deux l'une dans l'autre.
function massesOf(tree, crown, random) {
  const out = []; let apart = MASS.apart * (tree.masses > 40 ? 1 : 1.5); let tries = 0;
  while (out.length < tree.masses && tries < 6000) {
    tries += 1; if (tries % 400 === 0) apart *= 0.93; const a = random() * TAU; const up = random() * 2 - 1; const flat = sqrt(1 - up * up); const deep = out.length % 6 === 5 ? mix(0.2, 0.55, random()) : mix(0.72, 0.9, random()); const bump = 1 + 0.09 * sin(3 * a + tree.seed) + 0.06 * sin(5 * up * 2 + 2 * tree.seed);
    const p = [crown.c[0] + crown.r[0] * flat * cos(a) * deep * bump, max(LOWEST, crown.c[1] + crown.r[1] * up * deep), max(WALL, crown.c[2] + crown.r[2] * flat * sin(a) * deep * bump)]; if (out.every((o) => size(sub(o.p, p)) > apart)) out.push({ p, r: MASS.r * mix(0.82, 1.18, random()), deep, tone: random() });
  }
  return out;
}
// Charpente : des nœuds { p, from, load }. Chaque masse, de la plus proche du tronc à la plus lointaine, part du nœud qui donne le trajet le plus court,
// du pied jusqu'à elle ; la branche monte d'abord, puis se couche vers sa masse.
function limbsOf(tree, crown, masses, random) {
  const nodes = []; const fork = tree.tall * TRUNK.fork; const top = tree.tall * 0.74; const lean = [(random() - 0.5) * 0.16, (random() - 0.5) * 0.12]; const heart = (y) => [tree.x + lean[0] * y / 2 + 0.035 * sin(y * 1.7 + tree.seed), PAVEMENT + y, tree.z + lean[1] * y / 2 + 0.03 * sin(y * 1.3 + tree.seed * 2)];
  const put = (p, from, main = false) => { nodes.push({ p, from, load: 0, way: from < 0 ? 0 : nodes[from].way + size(sub(p, nodes[from].p)), main }); return nodes.length - 1; };
  let last = -1; for (let y = -0.06; y < top; y += y < 0.6 ? 0.11 : STEP) last = put(heart(y), last, true); const far = (m) => size(sub(m.p, heart(fork + 0.4)));
  for (const m of [...masses].sort((a, b) => far(a) - far(b))) {
    let best = -1; let cost = Infinity; nodes.forEach((n, i) => { const y = n.p[1] - PAVEMENT; if (y < fork) return; const v = sub(m.p, n.p); const d = size(v); const steep = v[1] / (d || 1); const c = d + 0.28 * n.way + max(0, -steep - 0.1) * 1.6 + (n.main && y > top - 0.1 ? 0.15 : 0); if (c < cost) { cost = c; best = i; } });
    const from = nodes[best]; const v = sub(m.p, from.p); const l = size(v); const steps = max(2, Math.round(l / STEP)); const rise = l * (from.main ? 0.24 : 0.12); const side = unit(cross(v, [0, 1, 0.01])); const sway = (random() - 0.5) * 0.22 * l; let at = best;
    for (let k = 1; k <= steps; k += 1) { const t = k / steps; const arch = 4 * t * (1 - t); at = put(add(add(add(from.p, v, t), [0, 1, 0], rise * arch * (1 - 0.35 * t)), side, sway * arch), at); }
    for (let i = at; i >= 0; i = nodes[i].from) nodes[i].load += 1; m.node = at;
  }
  return nodes;
}
const thick = (n, tree) => { const y = n.p[1] - PAVEMENT; const branch = TWIG * n.load ** GROW * 1.25; if (!n.main) return max(TWIG * 0.8, branch); const k = clamp(y / (tree.tall * TRUNK.fork)); const stem = mix(TRUNK.base, TRUNK.top, k) + TRUNK.flare * Math.exp(-max(0, y) * 7); return k < 1 ? stem : max(TWIG, min(stem, TRUNK.top * (max(1, n.load) / (tree.masses * 0.98)) ** 0.42)); };

// Lampadaires et vitrine de la salle : même calcul que tools/blender/rue.py (lumiere_feuilles). GLOW : ce que la rue renvoie partout la nuit, façades et
// vitrines voisines comprises ; valeurs lues sur les anciens troncs, dont la lumière avait été calculée par Blender.
const GLOW = Object.freeze({ wood: 0.12, street: 0.07, leaf: 0.045, ground: 0.16, shop: 0.012 });
function lampsAt(p, lamps) { let s = 0; for (const l of lamps) { const v = sub(l, p); const r2 = max(0.5, dot(v, v)); s += 1.35 * clamp(0.35 + 0.65 * v[1] / sqrt(r2), 0.06, 1) / r2; } return s; }
const shopAt = (p) => 0.55 * Math.exp(-((p[0] / 5.5) ** 2)) / (1 + 0.28 * max(0.6, p[2]) ** 1.6) * clamp(1.3 - p[1] * 0.16, 0.1, 1);

// Tableaux d'un maillage de la rue (street-shader.js). La lumière et la teinte y sont rangées en racine carrée.
function buffers() {
  const b = { position: [], normal: [], uv: [], teinte: [], lumiere: [], mat: [], index: [] }; let count = 0;
  const vertex = (p, n, u, v, tint, light, wind, id) => { b.position.push(...p); b.normal.push(...n); b.uv.push(u, v); for (const c of tint) b.teinte.push(sqrt(max(0, c))); for (const l of light) b.lumiere.push(sqrt(max(0, l))); b.mat.push(OAK, 0, wind, id); count += 1; return count - 1; };
  return { b, vertex, quad: (i, j, k, l) => b.index.push(i, j, k, i, k, l), get count() { return count; } };
}

// Écorce : le tronc et chaque branche, en anneaux. L'image se répète en miroir, autour et en hauteur ; près du sol elle est plus sombre.
function wood(out, tree, nodes, crown, lamps) {
  const kids = nodes.map(() => []); nodes.forEach((n, i) => { if (n.from >= 0) kids[n.from].push(i); }); const [bx, by, bw, bh] = CELLS.bark; const chains = []; const start = (from, i) => { const chain = from < 0 ? [] : [from]; let at = i; while (at !== undefined) { chain.push(at); const next = [...kids[at]].sort((a, b) => (nodes[b].main - nodes[a].main) || nodes[b].load - nodes[a].load); for (const k of next.slice(1)) start(at, k); [at] = next; } chains.push(chain); }; start(-1, 0);
  for (const chain of chains) {
    const own = nodes[chain[1]]; const trunk = nodes[chain[0]].from < 0; const r0 = thick(own, tree); const sides = trunk ? TRUNK.sides : r0 > 0.045 ? 8 : r0 > 0.02 ? 5 : 3; let side = null; let rows = null; let v = 0;
    chain.forEach((id, k) => {
      const n = nodes[id]; const a = nodes[chain[max(0, k - 1)]].p; const b = nodes[chain[min(chain.length - 1, k + 1)]].p; const dir = unit(sub(b, a)); side = unit(side ? sub(side, dir.map((c) => c * dot(side, dir))) : cross(dir, trunk ? [0, 0, 1] : [0.3, 0.2, 1])); const other = cross(dir, side); const r = k === 0 && !trunk ? r0 : k === chain.length - 1 ? TWIG * 0.45 : thick(n, tree); if (k) v += size(sub(n.p, nodes[chain[k - 1]].p)) / 1.15; const row = [];
      const y = n.p[1] - PAVEMENT; const inside = clamp(1 - hypot((n.p[0] - crown.c[0]) / crown.r[0], (n.p[1] - crown.c[1]) / crown.r[1], (n.p[2] - crown.c[2]) / crown.r[2])); const shade = mix(0.42, 0.2, smooth(0, 0.7, inside)) * mix(0.62, 1, smooth(0, 0.35, y));
      for (let s = 0; s <= sides; s += 1) {
        const t = s / sides * TAU; const root = trunk ? 1 + 0.2 * Math.exp(-max(0, y) * 6) * sin(5 * t + tree.seed) + 0.03 * sin(3 * t + y * 2.3) : 1; const nor = add(side.map((c) => c * cos(t)), other, sin(t)); const p = add(n.p, nor, r * root); const m = v % 2; const up = m > 1 ? 2 - m : m; const round = 1 - Math.abs(1 - s / sides * 2); const wide = clamp(r * 5.5, 0.12, 1);
        const lit = shade * (0.62 + 0.38 * nor[1]); const low = mix(0.72, 1, smooth(0, 0.9, y)); row.push(out.vertex(p, nor, bx + bw * round * wide, by + bh * up, [low, low * 0.985, low * 0.95], [lit * 0.72, 0.03 * max(0, dot(nor, SUN)) + 0.015, (GLOW.wood + GLOW.street * nor[2] + lampsAt(p, lamps)) * mix(0.55, 1, smooth(0, 0.35, y)) * mix(1, 0.5, smooth(0, 0.6, inside)), GLOW.shop + shopAt(p) * (0.3 + 1.1 * max(0, -nor[2]))], 0, 0));
      }
      if (rows) for (let s = 0; s < sides; s += 1) out.quad(rows[s], rows[s + 1], row[s + 1], row[s]); rows = row;
    });
  }
}
// Un rameau : une carte creusée en son milieu. Normales arrondies autour de sa masse et de la couronne : la lumière dessine des boules, pas des cartes.
function sprig(out, mass, crown, random, lamps, wind) {
  const a = random() * TAU; const up = random() * 1.9 - 0.8; const flat = sqrt(max(0, 1 - up * up)); const d = unit([flat * cos(a), up, flat * sin(a)]); const deep = random() ** 0.4; const tall = mix(SPRIG.least, SPRIG.most, random()); const at = add(mass.p, [d[0], d[1] * MASS.flat, d[2]], mass.r * deep * 0.72);
  const axis = unit(add(add(d, [0, -0.28, 0]), [random() - 0.5, random() - 0.5, random() - 0.5], 0.9)); const wide = unit(cross(axis, add(d, [random() - 0.5, random() - 0.5, random() - 0.5], 1.1))); const face = cross(wide, axis); const [cx, cy, cw, ch] = CELLS.sprigs[Math.floor(random() * CELLS.sprigs.length)]; const turn = random() < 0.5; const id = Math.floor(random() * 256); const grain = mix(0.84, 1.16, random());
  // Octobre : du vert encore, et des masses qui passent au jaune.
  const gold = clamp((mass.tone - 0.62) * 1.7 + (random() - 0.5) * 0.35) * 0.8; const own2 = 0.9 + 0.2 * ((mass.tone * 7) % 1); const tint = [mix(1.04, 2.1, gold) * own2, mix(1, 1.22, gold) * own2, mix(0.98, 0.72, gold)].map((c) => c * grain); const rows = [];
  for (let k = 0; k < 3; k += 1) {
    const t = k / 2; const c = add(add(at, axis, tall * (t - 0.42)), face, (k === 1 ? 1 : 0) * tall * SPRIG.bend); const row = [];
    for (const s of [-0.5, 0.5]) {
      const p = add(c, wide, s * tall); const q = [(p[0] - crown.c[0]) / crown.r[0], (p[1] - crown.c[1]) / crown.r[1], (p[2] - crown.c[2]) / crown.r[2]]; const out1 = unit(sub(p, mass.p)); const n = unit(add(add(out1, q, 0.75), [0, 0.3, 0])); const near = clamp(size(q)); const own = clamp(size(sub(p, mass.p)) / (mass.r * 1.35));
      const open = mix(0.3, 1, smooth(0.25, 1, near)) * mix(0.42, 1, own * own) * mix(0.72, 1, out1[1] * 0.5 + 0.5); const sky = open * (0.42 + 0.4 * (n[1] * 0.5 + 0.5) + 0.16 * clamp(q[1], -1, 1)); const sun = open * (0.07 + 0.85 * smooth(0.05, 0.75, q[1]) * max(0, dot(n, SUN) * 0.8 + 0.2)); const lamp = (GLOW.leaf + lampsAt(p, lamps)) * mix(0.5, 1, open);
      const u = (s > 0) === turn ? 1 : 0; row.push(out.vertex(p, n, cx + cw * u, cy + ch * t, tint, [sky, sun, lamp, shopAt(p) * mix(0.5, 1, open) * (0.55 + 0.6 * max(0, -n[2]))], Math.round(wind * mix(70, 255, t) * mix(0.55, 1, near)), id));
    }
    rows.push(row);
  }
  for (let k = 0; k < 2; k += 1) out.quad(rows[k][0], rows[k][1], rows[k + 1][1], rows[k + 1][0]);
}
// Grille de fonte au pied, en quatre quarts de la même image, à peine au-dessus de la terre.
function grate(out, tree, lamps) {
  const half = 0.64; const y = PAVEMENT + 0.019; const [gx, gy, gw, gh] = CELLS.grate;
  for (const [sx, sz] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => { const p = [tree.x + sx * i * half, y, tree.z + sz * j * half]; return out.vertex(p, [0, 1, 0], gx + gw * i, gy + gh * j, [1, 1, 1], [0.34, 0.03, GLOW.ground + lampsAt(p, lamps), GLOW.shop + shopAt(p) * 0.9], 0, 0); }); out.quad(...q); }
}

// Tous les arbres en un seul maillage : le bois et les grilles d'abord, puis les rameaux mêlés, pour pouvoir n'en dessiner qu'une part.
// lamps : lanternes de la rue [[x, y, z]]. Renvoie { arrays, solid (indices du bois), total, trees }.
export function growTrees({ lamps = [], trees = TREES } = {}) {
  const out = buffers(); const leaves = [];
  for (const tree of trees) {
    const random = seeded(tree.seed * 977); const crown = crownOf(tree); const masses = massesOf(tree, crown, random); const nodes = limbsOf(tree, crown, masses, random); wood(out, tree, nodes, crown, lamps); if (tree.grate) grate(out, tree, lamps);
    for (const m of masses) for (let i = 0; i < tree.sprigs; i += 1) leaves.push([random(), m, crown, random]);
  }
  const solid = out.b.index.length; leaves.sort((a, b) => a[0] - b[0]); for (const [, m, crown, random] of leaves) sprig(out, m, crown, random, lamps, 1);
  const { b } = out; const arrays = { position: [new Float32Array(b.position), 3], normal: [new Float32Array(b.normal), 3], uv: [new Float32Array(b.uv), 2], uv1: [new Float32Array(out.count * 2).fill(-1), 2], teinte: [new Float32Array(b.teinte), 3], lumiere: [new Float32Array(b.lumiere), 4], mat: [new Uint8Array(b.mat), 4], index: [new Uint32Array(b.index), 1] };
  return Object.freeze({ arrays, solid, total: b.index.length, sprigs: leaves.length });
}
