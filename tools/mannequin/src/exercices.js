// Un exercice : muscles allumés, caméra, matériel et pose en fonction de u (0 = départ, 1 = fin de l'effort ou de la descente).
import * as M from './materiel.js';
import { tendre } from './materiel.js';
import { v3 } from './solveur.js';
import { Vector3 } from 'three';

const PI = Math.PI;
const mix = (a, b, u) => (Array.isArray(a) ? a.map((x, i) => mix(x, b[i], u)) : a + (b - a) * u);
const miroir = ([x, y, z]) => [-x, y, z];
const DEDANS = [-1, 0, 0];
const DEHORS = [1, 0, 0];
const AVANT = [0, 0, 1];
/** Longueur épaule → barre, bras tendus. */
const BRAS = 0.572;
/** Longueur coude → barre dans la main. */
const AVANT_BRAS = 0.32;
const PAUME = 0.027;
const DOS = 0.092;

function deux(s, f, o) {
  const g = s[f]('G', o);
  const m = { ...o };
  for (const k of ['prise', 'ancre', 'axe', 'coude', 'pied', 'genou']) if (o[k]) m[k] = miroir(Array.isArray(o[k]) ? o[k] : o[k].toArray());
  s[f]('D', m);
  return g;
}
const bras = (s, o) => deux(s, 'bras', o);
const jambes = (s, o) => deux(s, 'jambe', o);

/** Rejoue le tronc en déplaçant le bassin pour amener un point du corps à la hauteur ou à la profondeur voulue. */
function cale(s, t, mesure, { y, z }) {
  const b = [...t.bassin];
  s.tronc({ ...t, bassin: b });
  const p = mesure();
  if (y !== undefined) b[1] += y - p.y;
  if (z !== undefined) b[2] += z - p.z;
  s.tronc({ ...t, bassin: b });
  return b;
}
const place = (o, p) => o.position.set(...(Array.isArray(p) ? p : p.toArray()));
const DEBOUT = { pied: [0.12, 0, -0.03], lacet: 0.18 };

// — Familles de mouvements —

function presse(s, o, { incline, bassin, bas, prise, coude, pied, montee = BRAS, recul = 0, haltere }, u) {
  s.tronc({ bassin, incline, lombes: -0.06, thorax: 0.04, avant: mix(-0.2, 0.02, u), tete: 0.05 });
  const e = s.epaule();
  const b = s.point('thorax', bas);
  const x = haltere ? mix(prise[0], prise[1], u) : prise;
  const h = Math.sqrt(montee ** 2 - (x - e.x) ** 2) - 0.004;
  const p = [x, mix(b.y, e.y + h, u), mix(b.z, e.z + recul, Math.min(1, u * 1.25) ** 0.9)];
  bras(s, { prise: p, axe: haltere ? [-1, 0, 0.35] : DEDANS, coude, poignet: -0.1 });
  jambes(s, { pied, lacet: 0.3, genou: [0.35, 1, 0.3] });
  if (haltere) {
    place(o.g, p);
    place(o.d, miroir(p));
    o.g.rotation.y = 0.34;
    o.d.rotation.y = -0.34;
  } else place(o.barre, [0, p[1], p[2]]);
}
const COUCHE = { incline: -PI / 2, bassin: [0, 0.42 + DOS, 0], pied: [0.25, 0, 0.34] };
const salleBanc = () => ({ barre: M.barre(), banc: M.banc({ zA: -0.92, zB: 0.12 }), montants: M.montants({ z: -0.72, haut: 1.02 }) });

function squat(s, o, { epaule, incline, prise, coude, axe = DEDANS, poignet, ouvert, bas }, u) {
  const t = { bassin: [0, mix(0.922, bas, u), 0], incline: mix(0.05, incline, u), lombes: mix(0, -0.06, u), thorax: mix(-0.03, -0.1, u), cou: mix(0, -0.12, u), tete: mix(0, -0.12, u) };
  cale(s, t, () => s.point('thorax', epaule), { z: 0.03 });
  const b = s.point('thorax', epaule);
  bras(s, { prise: [prise, b.y, b.z], axe, coude, poignet, ouvert });
  jambes(s, { pied: [0.19, 0, -0.03], lacet: 0.42 });
  place(o.barre, [0, b.y, b.z]);
}

function suspendu(s, o, { barre, incline, dos = 0, x = 0.24, haut = 0, z = 0, pied = DEBOUT }) {
  const t = { bassin: [0, 0.93, 0], incline, lombes: dos * 0.5, thorax: dos * 0.5, cou: -incline * 0.18, tete: -incline * 0.18, haut };
  cale(s, t, () => s.epaule(), { y: barre[1] + BRAS, z: barre[2] + z });
  bras(s, { prise: [x, barre[1], barre[2]], axe: DEDANS, coude: [0.4, 0, -1] });
  jambes(s, pied);
  place(o.barre, barre);
}

function flexion(s, coude, phi, x, axe = DEHORS) {
  const d = [0, -Math.cos(phi), Math.sin(phi)];
  const n = [0, Math.sin(phi), Math.cos(phi)];
  const p = [x, coude[1] + d[1] * AVANT_BRAS + n[1] * PAUME, coude[2] + d[2] * AVANT_BRAS + n[2] * PAUME];
  bras(s, { prise: p, axe, coude: [0.05, -0.35, -1] });
  return p;
}

const halteres = () => ({ g: M.haltere(), d: M.haltere() });
const DISQUES_LOURDS = [[0.225, 0.04, true], [0.225, 0.035, false]];

export const EXERCICES = {
  'developpe-couche': {
    muscles: { pectoraux: 2, triceps: 1, epaules: 1 },
    camera: { az: 52, el: 22, cible: [0, 0.56, -0.2], d: 3.35 },

    materiel: salleBanc,
    pose: (s, o, u) => presse(s, o, { ...COUCHE, bas: [0, 1.235, 0.115], prise: 0.37, coude: [0.75, -1, 0.65] }, 1 - u),
  },
  'close-grip-bench': {
    muscles: { triceps: 2, pectoraux: 1, epaules: 1 },
    camera: { az: 52, el: 22, cible: [0, 0.56, -0.2], d: 3.35 },
    materiel: salleBanc,
    pose: (s, o, u) => presse(s, o, { ...COUCHE, bas: [0, 1.2, 0.118], prise: 0.18, coude: [0.3, -1, 0.8] }, 1 - u),
  },
  'developpe-couche-halteres': {
    muscles: { pectoraux: 2, triceps: 1, epaules: 1 },
    camera: { az: 48, el: 22, cible: [0, 0.54, -0.2], d: 3.15 },
    materiel: () => ({ ...halteres(), banc: M.banc({ zA: -0.92, zB: 0.12 }) }),
    pose: (s, o, u) => presse(s, o, { ...COUCHE, bas: [0, 1.25, 0.1], prise: [0.38, 0.2], coude: [0.8, -1, 0.6], haltere: true }, 1 - u),
  },
  'developpe-incline-barre': {
    muscles: { pectoraux: 2, epaules: 1, triceps: 1 },
    camera: { az: 58, el: 16, cible: [0, 0.7, -0.05], d: 3.5 },
    materiel: () => ({ barre: M.barre(), banc: M.banc({ zA: 0.0, zB: 0.32, dossier: 0.55 }), montants: M.montants({ z: -0.62, haut: 1.3 }) }),
    pose: (s, o, u) => presse(s, o, { incline: -1.02, bassin: [0, 0.525, 0.02], pied: [0.26, 0, 0.42], bas: [0, 1.315, 0.115], prise: 0.36, coude: [0.7, -1, 0.3], recul: 0.02 }, 1 - u),
  },
  'barre-au-front': {
    muscles: { triceps: 2, epaules: 1 },
    camera: { az: 78, el: 16, cible: [0, 0.65, -0.3], d: 3.1 },
    materiel: () => ({ barre: M.barre({ longueur: 1.25, disques: [[0.13, 0.03, true]] }), banc: M.banc({ zA: -0.92, zB: 0.12 }) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: COUCHE.bassin, incline: -PI / 2, tete: 0.05 });
      const e = s.epaule();
      const phi = mix(0.06, 1.95, u);
      const c = [0, e.y + 0.252, e.z - 0.05];
      const p = [0.15, c[1] + Math.cos(phi) * AVANT_BRAS + Math.sin(phi) * PAUME, c[2] - Math.sin(phi) * AVANT_BRAS + Math.cos(phi) * PAUME];
      bras(s, { prise: p, axe: DEDANS, coude: [0.1, 0.5, 1] });
      jambes(s, { pied: COUCHE.pied, lacet: 0.3, genou: [0.35, 1, 0.3] });
      place(o.barre, [0, p[1], p[2]]);
    },
  },
  'developpe-militaire': {
    muscles: { epaules: 2, triceps: 1, pectoraux: 1 },
    camera: { az: 38, el: 6, cible: [0, 1.06, 0], d: 4.6 },
    materiel: () => ({ barre: M.barre() }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.93, 0], incline: -0.03, thorax: mix(-0.08, 0, u), cou: mix(-0.1, 0.05, u), tete: mix(-0.16, 0.02, u), haut: mix(0.02, 0.42, u) });
      const e = s.epaule();
      const p = [0.27, mix(1.415, e.y + Math.sqrt(BRAS ** 2 - (0.27 - e.x) ** 2), u), mix(0.125, -0.01, u ** 2.2)];
      bras(s, { prise: p, axe: DEDANS, coude: mix([0.35, -1, 0.35], [0.9, -0.3, 0.5], u), poignet: -0.15 });
      jambes(s, DEBOUT);
      place(o.barre, [0, p[1], p[2]]);
    },
  },
  'elevations-laterales': {
    muscles: { epaules: 2, trapeze: 1 },
    camera: { az: 18, el: 5, cible: [0, 0.92, 0], d: 3.6 },
    materiel: halteres,
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.93, 0], incline: 0.06, tete: -0.05, haut: mix(0, 0.12, u) });
      const e = s.epaule();
      const phi = mix(0.16, 1.5, u);
      const L = 0.555;
      const p = [e.x + L * Math.sin(phi), e.y - L * Math.cos(phi), e.z + mix(0.05, 0.12, u)];
      bras(s, { prise: p, axe: AVANT, coude: mix([0.3, 0, -1], [0, 0.25, -1], u) });
      jambes(s, DEBOUT);
      for (const [k, q, a] of [['g', p, 1], ['d', miroir(p), -1]]) {
        place(o[k], q);
        o[k].rotation.set(0, PI / 2, 0);
      }
    },
  },
  'haussements-epaules': {
    muscles: { trapeze: 2, 'avant-bras': 1 },
    camera: { az: 150, el: 8, cible: [0, 0.86, 0], d: 3.9 },
    materiel: () => ({ barre: M.barre({ disques: DISQUES_LOURDS }) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.93, 0], incline: 0.04, haut: mix(-0.06, 0.4, u) });
      const e = s.epaule();
      const p = [0.25, e.y - 0.562, 0.095];
      bras(s, { prise: p, axe: DEDANS, coude: [0.4, 0, -1] });
      jambes(s, DEBOUT);
      place(o.barre, [0, p[1], p[2]]);
    },
  },
  'curl-barre': {
    muscles: { biceps: 2, 'avant-bras': 1 },
    camera: { az: 42, el: 6, cible: [0, 0.86, 0], d: 3.9 },
    materiel: () => ({ barre: M.barre({ longueur: 1.4, disques: [[0.15, 0.03, true]] }) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.93, 0], incline: -0.02 });
      const p = flexion(s, [0.2, 1.108, mix(-0.035, -0.005, u)], mix(0.34, 2.3, u), 0.215);
      jambes(s, DEBOUT);
      place(o.barre, [0, p[1], p[2]]);
    },
  },
  'curl-halteres': {
    muscles: { biceps: 2, 'avant-bras': 1 },
    camera: { az: 40, el: 6, cible: [0, 0.86, 0], d: 3.7 },
    materiel: halteres,
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.93, 0], incline: -0.02 });
      const p = flexion(s, [0.2, 1.108, mix(-0.035, -0.01, u)], mix(0.3, 2.3, u), 0.25);
      jambes(s, DEBOUT);
      place(o.g, p);
      place(o.d, miroir(p));
    },
  },
  wrist_curl: {
    muscles: { 'avant-bras': 2 },
    camera: { az: 48, el: 18, cible: [0, 0.56, 0.25], d: 2.5 },
    materiel: () => ({ barre: M.barre({ longueur: 1.2, disques: [[0.11, 0.028, true]] }), banc: M.banc({ zA: -0.75, zB: 0.16 }) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.51, -0.02], incline: 0.5, lombes: 0.1, thorax: 0.12, cou: 0.05, tete: 0.1 });
      jambes(s, { pied: [0.13, 0, 0.4], lacet: 0.08 });
      const p = bras(s, { ancre: [0.125, 0.585, 0.5], axe: DEHORS, coude: [0.35, -0.6, -1], poignet: mix(-0.75, 0.85, u) });
      place(o.barre, [0, p.y, p.z]);
    },
  },
  squat: {
    muscles: { quadriceps: 2, fessiers: 2, ischios: 1, adducteurs: 1 },
    camera: { az: 52, el: 8, cible: [0, 0.82, -0.05], d: 3.9 },
    materiel: () => ({ barre: M.barre({ disques: DISQUES_LOURDS }) }),
    pose: (s, o, u) => squat(s, o, { epaule: [0, 1.418, -0.125], incline: 0.72, prise: 0.36, coude: [0.25, -1, -0.45], poignet: -0.2, bas: 0.47 }, u),
  },
  'front-squat': {
    muscles: { quadriceps: 2, fessiers: 1, lombaires: 1, abdos: 1 },
    camera: { az: 50, el: 8, cible: [0, 0.82, 0], d: 3.9 },
    materiel: () => ({ barre: M.barre({ disques: DISQUES_LOURDS }) }),
    pose: (s, o, u) => squat(s, o, { epaule: [0, 1.418, 0.07], incline: 0.42, prise: 0.25, coude: [0.25, 0.05, 1], poignet: -0.9, ouvert: 0.45, bas: 0.46 }, u),
  },
  'sdt-classique': {
    muscles: { lombaires: 2, fessiers: 2, ischios: 2, quadriceps: 1, dos: 1, trapeze: 1 },
    camera: { az: 62, el: 8, cible: [0, 0.7, -0.05], d: 3.9 },
    materiel: () => ({ barre: M.barre({ disques: DISQUES_LOURDS }) }),
    pose: (s, o, u) => suspendu(s, o, { barre: [0, mix(0.226, 0.79, u), mix(0.06, 0.09, u)], incline: mix(1.12, 0, u ** 1.35), dos: mix(-0.12, 0, u), z: mix(-0.02, -0.12, u) }),
  },
  'sdt-roumain': {
    muscles: { ischios: 2, fessiers: 2, lombaires: 1, dos: 1 },
    camera: { az: 78, el: 6, cible: [0, 0.78, -0.1], d: 3.7 },
    materiel: () => ({ barre: M.barre() }),
    pose: (s, o, u) => suspendu(s, o, { barre: [0, mix(0.785, 0.38, u), mix(0.09, 0.075, u)], incline: mix(0.02, 1.2, u), dos: mix(0, -0.1, u), z: mix(-0.12, -0.01, u) }),
  },
  'rowing-barre': {
    muscles: { dos: 2, biceps: 1, trapeze: 1, lombaires: 1 },
    camera: { az: 66, el: 14, cible: [0, 0.75, 0], d: 3.4 },
    materiel: () => ({ barre: M.barre() }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.8, -0.25], incline: 0.98, lombes: -0.04, thorax: mix(0, -0.05, u), cou: -0.2, tete: -0.2, avant: mix(0.12, -0.25, u) });
      const e = s.epaule();
      const h = s.point('thorax', [0, 1.13, 0.125]);
      const p = [0.27, mix(e.y - 0.558, h.y, u), mix(e.z, h.z, u)];
      bras(s, { prise: p, axe: DEDANS, coude: mix([0.5, 0.1, -1], [0.45, 1, -0.6], Math.min(1, u * 3)) });
      jambes(s, { pied: [0.14, 0, -0.03], lacet: 0.2 });
      place(o.barre, [0, p[1], p[2]]);
    },
  },
  'hip-thrust': {
    muscles: { fessiers: 2, ischios: 1 },
    camera: { az: 56, el: 3, cible: [0, 0.44, 0.28], d: 3.1 },
    materiel: () => ({ barre: M.barre({ disques: DISQUES_LOURDS }), banc: M.caisse([1.1, 0.42, 0.34], [0, 0.21, -0.2]) }),
    pose: (s, o, u) => {
      const t = { bassin: [0, 0.4, 0.3], incline: mix(-0.92, -PI / 2 - 0.04, u), lombes: mix(0.02, 0.05, u), cou: 0.2, tete: 0.3 };
      cale(s, t, () => s.point('thorax', [0, 1.25, -0.115]), { y: 0.43, z: -0.05 });
      const b = s.point('bassin', [0, 0.885, 0.115]);
      bras(s, { prise: [0.29, b.y, b.z], axe: DEDANS, coude: [1, -0.2, -0.4] });
      jambes(s, { pied: [0.17, 0, 0.7], lacet: 0.25, genou: [0.25, 1, 0.4] });
      place(o.barre, b);
    },
  },
  'crunch-leste': {
    muscles: { abdos: 2 },
    camera: { az: 68, el: 16, cible: [0, 0.25, -0.1], d: 2.6 },
    materiel: () => ({ tapis: M.tapis(), poids: M.poids(0.15) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.025 + DOS, 0.05], incline: -PI / 2, lombes: mix(0, 0.22, u), thorax: mix(0, 0.48, u), cou: mix(0.05, 0.12, u), tete: mix(0.05, 0.12, u), avant: 0.15 });
      const c = s.point('thorax', [0, 1.27, 0.135]);
      const n = v3([0, 0, 1]).applyQuaternion(s.D.thorax);
      const g = s.point('thorax', [0.165, 1.27, 0.135]);
      bras(s, { prise: g, axe: n.toArray(), coude: [1, -0.5, 0.5], poignet: -0.2, ouvert: 0.35 });
      jambes(s, { pied: [0.14, 0.025, 0.56], lacet: 0.15, genou: [0.15, 1, 0.3] });
      place(o.poids, c);
      o.poids.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), n);
    },
  },
  'calf-raise-debout': {
    muscles: { mollets: 2 },
    camera: { az: 128, el: 6, cible: [0, 0.92, 0], d: 4.1 },
    materiel: () => ({ ...halteres(), marche: M.marche() }),
    pose: (s, o, u) => {
      const talon = mix(-0.3, 0.62, u);
      const y = 0.106;
      const R = s.R;
      const d = R.piedG.clone().sub(R.orteilsG).applyAxisAngle(new Vector3(1, 0, 0), talon);
      const cheville = { y: y + R.orteilsG.y + d.y, z: R.orteilsG.z + d.z };
      s.tronc({ bassin: [0, cheville.y + 0.796 + 0.055, cheville.z + 0.005] });
      const e = s.epaule();
      const p = [e.x + 0.075, e.y - 0.558, e.z + 0.02];
      bras(s, { prise: p, axe: AVANT, coude: [0.3, 0, -1] });
      jambes(s, { pied: [0.1, y, -0.03], lacet: 0.0, talon });
      o.marche.position.z = 0.19;
      for (const [k, q] of [['g', p], ['d', miroir(p)]]) {
        place(o[k], q);
        o[k].rotation.y = PI / 2;
      }
    },
  },
  machine_adducteurs: {
    muscles: { adducteurs: 2 },
    camera: { az: 24, el: 24, cible: [0, 0.62, 0.15], d: 2.9 },
    materiel: () => ({ siege: M.siegeAdducteurs(), a: M.coussin(), b: M.coussin(), bg: M.tube([0, 0, 0], [0, 1, 0], 0.02), bd: M.tube([0, 0, 0], [0, 1, 0], 0.02) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.505, -0.06], incline: -0.14, cou: 0.06, tete: 0.05 });
      const phi = mix(0.82, 0.14, u);
      const [sx, cz] = [Math.sin(phi), Math.cos(phi)];
      const h = [0.09, 0.445, -0.03];
      bras(s, { prise: [0.255, 0.515, 0.02], axe: AVANT, coude: [0.5, 0, -1] });
      jambes(s, { pied: [h[0] + 0.42 * sx + 0.01, 0, h[2] + 0.42 * cz], lacet: phi, genou: [sx, 0.35, cz] });
      const g = [h[0] + 0.36 * sx - 0.115 * cz, 0.455, h[2] + 0.36 * cz + 0.115 * sx];
      for (const [k, t, m] of [['a', 'bg', (q) => q], ['b', 'bd', miroir]]) {
        place(o[k], m(g));
        tendre(o[t], v3(m([0.1, 0.22, 0.05])), v3(m([g[0], 0.345, g[2]])));
      }
    },
  },
  'tirage-vertical': {
    muscles: { dos: 2, biceps: 1, trapeze: 1 },
    camera: { az: 140, el: 10, cible: [0, 1.0, 0.2], d: 4.3 },
    materiel: () => ({ machine: M.tirage(), barre: M.barreTirage(), cable: M.tube([0, 0, 0], [0, 1, 0], 0.006) }),
    pose: (s, o, u) => {
      s.tronc({ bassin: [0, 0.572, 0], incline: mix(-0.06, -0.2, u), thorax: mix(0, -0.12, u), cou: 0.05, tete: mix(-0.1, 0.02, u), haut: mix(0.4, -0.05, u), avant: mix(0.05, -0.15, u) });
      const e = s.epaule();
      const b = s.point('thorax', [0, 1.37, 0.125]);
      const x = 0.4;
      const p = [x, mix(e.y + Math.sqrt(0.565 ** 2 - (x - e.x) ** 2 - 0.1 ** 2), b.y, u), mix(e.z + 0.1, b.z, u)];
      bras(s, { prise: p, axe: [-1, 0.13, 0], coude: mix([1, -0.4, 0.1], [0.6, -1, -0.35], Math.min(1, u * 2)) });
      jambes(s, { pied: [0.15, 0, 0.36], lacet: 0.15 });
      place(o.barre, [0, p[1] + 0.03, p[2]]);
      tendre(o.cable, new Vector3(0, p[1] + 0.12, p[2]), new Vector3(0, 2.0, 0.17));
    },
  },
  'tractions-lestees': {
    muscles: { dos: 2, biceps: 1, 'avant-bras': 1 },
    camera: { az: 146, el: 2, cible: [0, 1.25, 0], d: 4.7 },
    materiel: () => ({ portique: M.portique(), poids: M.poids(0.13), corde: M.tube([0, 0, 0], [0, 1, 0], 0.006) }),
    pose: (s, o, u) => {
      const x = 0.3;
      const B = [0, 2.12, 0];
      const t = { bassin: [0, 1.2, 0], incline: mix(0, -0.2, u), thorax: mix(0, -0.1, u), cou: 0, tete: mix(-0.1, 0.0, u), haut: mix(0.42, -0.05, u), avant: mix(0, -0.12, u) };
      s.tronc(t);
      const h = Math.sqrt(0.568 ** 2 - (x - s.epaule().x) ** 2);
      const y = mix(B[1] - h, B[1] - 0.12, u);
      const b = cale(s, t, () => s.epaule(), { y, z: mix(-0.02, -0.17, u) });
      bras(s, { prise: [x, B[1], 0], axe: DEDANS, coude: mix([1, -0.3, 0.1], [0.7, -1, -0.1], Math.min(1, u * 2)) });
      jambes(s, { pied: [0.09, b[1] - 0.76, b[2] - 0.32], lacet: 0.05, talon: 0, bascule: 1.0, genou: [0.05, 0, 1] });
      const w = [0, b[1] - 0.02, b[2] + 0.13];
      tendre(o.corde, v3(w), v3([0, w[1] - 0.42, w[2] + 0.02]));
      place(o.poids, [0, w[1] - 0.53, w[2] + 0.02]);
      o.poids.rotation.x = PI / 2;
    },
  },
};

/** Rythme d'une répétition : part de temps pour aller, tenir, revenir, tenir. */
const RYTHME = [0.42, 0.08, 0.38, 0.12];
export const DUREE = 3.8;
const lisse = (x) => x * x * (3 - 2 * x);
export function avancement(t) {
  const x = ((t / DUREE) % 1 + 1) % 1;
  const [a, b, c] = RYTHME;
  if (x < a) return lisse(x / a);
  if (x < a + b) return 1;
  if (x < a + b + c) return lisse(1 - (x - a - b) / c);
  return 0;
}
