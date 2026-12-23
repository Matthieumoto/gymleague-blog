// Silhouette du héros, partie pure : le corps d'origine de l'avatar, plus des épaisseurs douces, fonctions de la place sur le corps. Peau, sweat,
// tee-shirt et pantalon passent par le même calcul : les couches bougent ensemble, rien ne craque ni ne se traverse. Aucun Three.js.
// look (sim/body.js) : ventre, epaules, bras, jambes, visage de 0 (le départ) à 1 (l'athlète). Tout est continu : un pas de plus se voit un peu.
// Repère : x à droite, y en haut, l'avant vers −z, mètres ; `rest` : place des os au repos.
const F = Object.freeze;

// Épaisseurs en mètres, [au départ, à l'athlète], et la part du look qui mène de l'une à l'autre. Au départ : la personne d'aujourd'hui.
const SIZES = F({
  ventre: ['ventre', 0.116, -0.004], flancs: ['ventre', 0.068, -0.013], hanches: ['ventre', 0.036, 0.001], dos: ['ventre', 0.046, 0.006], fesses: ['jambes', 0.042, 0.012],
  poitrine: ['ventre', 0.056, 0.006], epaules: ['epaules', 0.020, 0.015], pectoraux: ['epaules', 0, 0.024], dorsaux: ['epaules', 0, 0.029], trapezes: ['epaules', 0, 0.018],
  joues: ['visage', 0.0105, -0.0016], menton: ['visage', 0.017, -0.0012], cou: ['visage', 0.018, 0.009],
  cuisseHaut: ['jambes', 0.043, 0.012], cuisseBas: ['jambes', 0.028, 0.006], molletHaut: ['jambes', 0.017, 0.004], molletBas: ['jambes', 0.008, 0.001], quadriceps: ['jambes', 0, 0.011], jumeaux: ['jambes', 0, 0.009],
  brasHaut: ['bras', 0.027, 0.006], brasBas: ['bras', 0.020, 0.003], deltoides: ['epaules', 0, 0.022], biceps: ['bras', 0, 0.013], triceps: ['bras', 0, 0.014],
  avantHaut: ['bras', 0.015, 0.004], avantBas: ['bras', 0.005, 0.0005], avantbras: ['bras', 0, 0.0085], main: ['bras', 0.003, 0.001],
});
export const LOOK_PARTS = F(['ventre', 'epaules', 'bras', 'jambes', 'visage']);
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const amounts = (look = {}) => F(Object.fromEntries(Object.entries(SIZES).map(([k, [part, from, to]]) => [k, from + (to - from) * clamp(look[part] ?? 0)])));

// Cloche asymétrique : largeur `lo` sous le centre, `hi` au-dessus.
const bell = (y, c, lo, hi) => { const e = (y - c) / (y < c ? lo : hi); return Math.exp(-e * e); };
const soft = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); };
const TRUNK = F(['Pelvis', 'Spine', 'Spine1', 'Spine2', 'LClavicle', 'RClavicle']); const HEAD = F(['Head', 'Neck', 'Spine2']); const ARM = /^[LR](UpperArm|Forearm|Hand|Finger)/;

// Membre a-b : écart radial, avancement, longueur. Objet réemployé.
const limb = { x: 0, y: 0, z: 0, s: 0 };
function along(p, a, b) {
  const [ax, ay, az] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const raw = ((p[0] - a[0]) * ax + (p[1] - a[1]) * ay + (p[2] - a[2]) * az) / (ax * ax + ay * ay + az * az); const s = clamp(raw);
  const x = p[0] - a[0] - s * ax; const y = p[1] - a[1] - s * ay; const z = p[2] - a[2] - s * az; const d = Math.max(Math.hypot(x, y, z), 1e-5); limb.x = x / d; limb.y = y / d; limb.z = z / d; limb.s = raw; return d;
}

// Déplacement d'un point (écrit dans out). w(nom) : poids de l'os sur ce point ; r : os au repos ; m : épaisseurs.
function trunk(p, w, r, m, out) {
  const y = p[1]; const hip = r.Pelvis[1]; const neck = r.Neck[1]; const line = [r.Pelvis, r.Spine1, r.Spine2, r.Neck]; let zc = line[0][2]; for (let i = 0; i < 3; i += 1) if (y > line[i][1]) zc = line[i][2] + (line[i + 1][2] - line[i][2]) * clamp((y - line[i][1]) / (line[i + 1][1] - line[i][1]));
  const x = p[0]; const z = p[2] - zc; const d = Math.hypot(x, z) + 1e-5; const side = Math.abs(x) / d; const front = Math.max(-z, 0) / d; const back = Math.max(z, 0) / d; const middle = Math.exp(-((x / 0.15) ** 2));
  let a = m.ventre * front * (0.62 + 0.38 * middle) * bell(y, hip + 0.18, 0.15, 0.19) + m.poitrine * front * bell(y, hip + 0.43, 0.13, 0.09);
  a += m.flancs * side * bell(y, hip + 0.13, 0.19, 0.24) + m.dos * back * bell(y, hip + 0.30, 0.25, 0.18) + m.fesses * back * bell(y, hip - 0.01, 0.13, 0.11) + m.hanches * side * bell(y, hip, 0.20, 0.12) + m.epaules * side * bell(y, neck - 0.09, 0.11, 0.06);
  // Pectoraux : deux masses, leur bord du bas plus net que celui du haut ; dorsaux : le V du dos, du creux de la taille aux aisselles.
  a += m.pectoraux * front * Math.exp(-(((Math.abs(x) - 0.082) / 0.062) ** 2)) * bell(y, neck - 0.158, 0.045, 0.085) + m.dorsaux * Math.max(side, 0.62 * back) * bell(y, neck - 0.17, 0.15, 0.07);
  let reach = 0; let arm = 0; for (const n of TRUNK) reach += w(n); for (const n of ['UpperArm', 'Forearm', 'Hand']) arm += w(`L${n}`) + w(`R${n}`); reach = Math.max(reach, soft((y - hip + 0.24) / 0.22) * (1 - clamp(arm + w.fingers)));
  const traps = m.trapezes * Math.exp(-(((Math.abs(x) - 0.078) / 0.045) ** 2)) * bell(y, neck - 0.022, 0.06, 0.05) * clamp((p[2] - r.Neck[2] + 0.055) / 0.05) * reach;
  out[0] += (x / d) * a * reach; out[1] += -0.25 * m.ventre * front * middle * bell(y, hip + 0.10, 0.10, 0.10) * reach + 0.92 * traps; out[2] += (z / d) * a * reach + 0.3 * traps;
}
// Joues, dessous du menton et cou, sans toucher aux yeux, au nez ni aux lèvres.
function face(p, w, r, m, out) {
  let k = 0; for (const n of HEAD) k += w(n); k = clamp(k); if (k <= 0) return; const [x, y, z] = p; const cheek = r.LEye[1] - 0.045; const ax = Math.abs(x); let [dx, dy, dz] = [0, 0, 0];
  const j = m.joues * bell(y, cheek - 0.004, 0.034, 0.030) * clamp((ax - 0.022) / 0.03) * clamp((0.012 - z) / 0.045); dx += Math.sign(x) * j; dz -= 0.35 * j * clamp(-z / 0.08);
  const c = m.menton * bell(y, r.Head[1] - 0.012, 0.035, 0.028) * Math.exp(-((x / 0.058) ** 2)) * clamp((0.02 - z) / 0.05); dy -= 0.8 * c; dz -= 0.55 * c;
  const d = along(p, [r.Neck[0], r.Neck[1] - 0.06, r.Neck[2]], [r.Head[0], r.Head[1] + 0.03, r.Head[2]]); const n = m.cou * bell(y, r.Neck[1] + 0.03, 0.09, 0.05) * clamp((0.125 - d) / 0.03) * (0.75 + 0.25 * clamp(limb.z)); out[0] += (dx + limb.x * n) * k; out[1] += (dy + limb.y * n) * k; out[2] += (dz + limb.z * n) * k;
}
function arm(p, w, r, m, c, out) {
  const sign = c === 'R' ? 1 : -1; const up = w(`${c}UpperArm`); const collar = w(`${c}Clavicle`); const fore = w(`${c}Forearm`); const hand = w(`${c}Hand`) + (c === 'R' ? w.fingersR : w.fingersL);
  if (up + collar > 0) {
    along(p, r[`${c}UpperArm`], r[`${c}Forearm`]); const { x, y, z, s } = limb; const t = clamp(s); const out1 = clamp((sign * x + y) * 0.72); const thick = (m.brasHaut + (m.brasBas - m.brasHaut) * t) * up;
    const cap = m.deltoides * bell(s, 0.14, 0.24, 0.24) * (0.25 + 0.75 * out1) * (up + 0.6 * collar * clamp((sign * p[0] - 0.13) / 0.05));
    const flesh = (m.biceps * bell(s, 0.60, 0.22, 0.17) * clamp(-z + 0.15) + m.triceps * bell(s, 0.46, 0.22, 0.24) * clamp(z + 0.1)) * up; const a = thick + cap + flesh; out[0] += x * a; out[1] += y * a; out[2] += z * a;
  }
  if (fore > 0) { along(p, r[`${c}Forearm`], r[`${c}Hand`]); const { x, y, z, s } = limb; const a = (m.avantHaut + (m.avantBas - m.avantHaut) * clamp(s) + m.avantbras * bell(s, 0.22, 0.24, 0.27)) * fore; out[0] += x * a; out[1] += y * a; out[2] += z * a; }
  if (hand > 0) { along(p, r[`${c}Hand`], r[`${c}Finger2`]); const a = m.main * (1 - 0.6 * clamp(limb.s)) * hand; out[0] += limb.x * a; out[1] += limb.y * a; out[2] += limb.z * a; }
}
function leg(p, w, r, m, c, out) {
  const sign = c === 'R' ? 1 : -1; const thigh = w(`${c}Thigh`); const calf = w(`${c}Calf`); const inner = (x, k) => 1 - (1 - k) * Math.max(-x * sign, 0);
  if (thigh > 0) { along(p, r[`${c}Thigh`], r[`${c}Calf`]); const { x, y, z, s } = limb; const a = ((m.cuisseHaut + (m.cuisseBas - m.cuisseHaut) * clamp(s)) * inner(x, 0.35) + m.quadriceps * bell(s, 0.55, 0.3, 0.24) * clamp(0.35 - z) * inner(x, 0.5)) * thigh; out[0] += x * a; out[1] += y * a; out[2] += z * a; }
  if (calf > 0) { along(p, r[`${c}Calf`], r[`${c}Foot`]); const { x, y, z, s } = limb; const a = ((m.molletHaut + (m.molletBas - m.molletHaut) * clamp(s)) * inner(x, 0.7) + m.jumeaux * bell(s, 0.28, 0.2, 0.24) * clamp(z + 0.2)) * calf; out[0] += x * a; out[1] += y * a; out[2] += z * a; }
}

// Soude les points confondus (coutures d'image) : même normale des deux côtés.
export function weldOf(position) {
  const seen = new Map(); const n = position.length / 3; const weld = new Uint32Array(n); for (let i = 0; i < n; i += 1) { const key = `${Math.round(position[i * 3] * 1e5)},${Math.round(position[i * 3 + 1] * 1e5)},${Math.round(position[i * 3 + 2] * 1e5)}`; if (!seen.has(key)) seen.set(key, i); weld[i] = seen.get(key); }
  return weld;
}
export function smoothNormals(position, index, weld, out = new Float32Array(position.length)) {
  out.fill(0); const at = (i, k) => position[i * 3 + k];
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]]; const [ux, uy, uz, vx, vy, vz] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2), at(c, 0) - at(a, 0), at(c, 1) - at(a, 1), at(c, 2) - at(a, 2)];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const i of [a, b, c]) { const j = weld[i] * 3; out[j] += nx; out[j + 1] += ny; out[j + 2] += nz; }
  }
  for (let i = weld.length - 1; i >= 0; i -= 1) { const j = weld[i] * 3; if (j === i * 3) continue; out[i * 3] = out[j]; out[i * 3 + 1] = out[j + 1]; out[i * 3 + 2] = out[j + 2]; }
  for (let i = 0; i < out.length; i += 3) { const d = Math.max(Math.hypot(out[i], out[i + 1], out[i + 2]), 1e-12); out[i] /= d; out[i + 1] /= d; out[i + 2] /= d; }
  return out;
}

// Corps prêt à être modelé. position, normal : au repos, proportions d'origine ; joints, weights : quatre os par point ; names : os dans l'ordre ;
// rest : { nom: [x, y, z] }. shape(look, position, normal) écrit la silhouette dans les deux tableaux donnés ; move : { rank, delta }, déplacement
// de quelques points en plus (coupe de cheveux).
export function createShape({ position, normal, index, joints, weights, names, rest }) {
  const n = position.length / 3; const weld = weldOf(position); const flat = smoothNormals(position, index, weld); const fresh = new Float32Array(position.length); const isFinger = names.map((x) => /^[LR]Finger/.test(x)); const isRight = names.map((x) => x[0] === 'R');
  const rank = Object.fromEntries(names.map((x, i) => [x, i])); let v = 0; const w = (name) => { const j = rank[name]; let sum = 0; for (let k = 0; k < 4; k += 1) if (joints[v * 4 + k] === j) sum += weights[v * 4 + k]; return sum; };
  const limbs = Array.from({ length: n }, (_, i) => { let mask = 0; for (let k = 0; k < 4; k += 1) if (weights[i * 4 + k] > 0) { const x = names[joints[i * 4 + k]]; if (ARM.test(x) || /Clavicle/.test(x)) mask |= x[0] === 'R' ? 1 : 2; else if (/Thigh|Calf/.test(x)) mask |= x[0] === 'R' ? 4 : 8; } return mask; });
  return {
    shape(look, outP, outN, move = null) {
      const m = amounts(look); const p = [0, 0, 0]; const d = [0, 0, 0];
      for (v = 0; v < n; v += 1) {
        p[0] = position[v * 3]; p[1] = position[v * 3 + 1]; p[2] = position[v * 3 + 2]; d.fill(0); w.fingersR = 0; w.fingersL = 0; for (let k = 0; k < 4; k += 1) { const j = joints[v * 4 + k]; if (isFinger[j]) { if (isRight[j]) w.fingersR += weights[v * 4 + k]; else w.fingersL += weights[v * 4 + k]; } } w.fingers = w.fingersR + w.fingersL;
        trunk(p, w, rest, m, d); face(p, w, rest, m, d); const mask = limbs[v]; if (mask & 1) arm(p, w, rest, m, 'R', d); if (mask & 2) arm(p, w, rest, m, 'L', d); if (mask & 4) leg(p, w, rest, m, 'R', d); if (mask & 8) leg(p, w, rest, m, 'L', d);
        for (let k = 0; k < 3; k += 1) outP[v * 3 + k] = p[k] + d[k];
      }
      if (move) move.rank.forEach((i, j) => { for (let k = 0; k < 3; k += 1) outP[i * 3 + k] += move.delta[j * 3 + k]; }); smoothNormals(outP, index, weld, fresh); for (let i = 0; i < outN.length; i += 3) { const [x, y, z] = [normal[i] + fresh[i] - flat[i], normal[i + 1] + fresh[i + 1] - flat[i + 1], normal[i + 2] + fresh[i + 2] - flat[i + 2]]; const l = Math.max(Math.hypot(x, y, z), 1e-9); outN[i] = x / l; outN[i + 1] = y / l; outN[i + 2] = z / l; }
    },
  };
}
