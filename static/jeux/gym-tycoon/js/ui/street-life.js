// Vie de la rue : une voiture de temps en temps, quelques passants sur le trottoir d'en face. Trajets : calcul pur, testé sous Node.
// Repère de la rue : x vers la gauche vu de la salle, z vers les façades d'en face. Les modèles avancent vers -x.

const at = (u, d) => Object.freeze({ x: -u, z: d });
// Sens unique, de droite à gauche vu de la salle : débouché de la place, ligne droite, puis le virage.
export const CAR_PATH = Object.freeze([at(47.4, 30), at(47.4, 20), at(47.4, 11.2), at(46.6, 8.2), at(44.4, 6), at(41.4, 5.2), at(32, 5.2), at(20, 5.2), at(0, 5.2), at(-16, 5.2), at(-23.5, 3.4), at(-29.5, -1.4), at(-33.5, -8.5)]);
export const WALKS = Object.freeze([
  Object.freeze([at(48, 26), at(44.5, 13), at(42, 10.9), at(10.6, 10.7), at(5, 10.6), at(-12, 10.9), at(-20.5, 10.6), at(-29.6, 7.2), at(-37, -1), at(-40, -7)]),
  Object.freeze([at(8.3, 37), at(8.0, 24), at(8.9, 13), at(11.4, 10.8), at(24, 10.7), at(42, 10.9), at(48, 24)]),
]);
export const CAR = Object.freeze({ speed: 7.2, first: 9, pause: [32, 70] });     // m/s, puis secondes avant le premier passage et entre deux

// Trajet mesuré : position et cap au bout de s mètres ; les angles sont arrondis (Catmull-Rom, pas de 5 % du segment).
export function measure(points, steps = 20) {
  const p = points; const dots = [];
  for (let i = 0; i < p.length - 1; i += 1) for (let k = 0; k < steps; k += 1) {
    const t = k / steps; const q = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(p.length - 1, i + 2)]];
    const f = (a) => 0.5 * (2 * q[1][a] + (q[2][a] - q[0][a]) * t + (2 * q[0][a] - 5 * q[1][a] + 4 * q[2][a] - q[3][a]) * t * t + (3 * q[1][a] - q[0][a] - 3 * q[2][a] + q[3][a]) * t ** 3); dots.push({ x: f('x'), z: f('z') });
  }
  dots.push(p[p.length - 1]); const run = [0]; for (let i = 1; i < dots.length; i += 1) run.push(run[i - 1] + Math.hypot(dots[i].x - dots[i - 1].x, dots[i].z - dots[i - 1].z));
  const length = run[run.length - 1];
  return Object.freeze({ length, at(s) {
    const d = Math.min(length, Math.max(0, s)); let lo = 0; let hi = run.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (run[m] <= d) lo = m; else hi = m; }
    const a = dots[lo]; const b = dots[hi]; const t = (d - run[lo]) / Math.max(1e-6, run[hi] - run[lo]); return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / Math.max(1e-6, run[hi] - run[lo]), dz: (b.z - a.z) / Math.max(1e-6, run[hi] - run[lo]) };
  } });
}
// Rotation autour de y pour un modèle qui avance vers -x.
export const headingOf = (dx, dz) => Math.atan2(dz, -dx);

// Hasard rejouable : la même graine donne la même rue (captures, tests).
export function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const PAINTS = Object.freeze([[0.62, 0.62, 0.60], [0.05, 0.055, 0.06], [0.22, 0.24, 0.26], [0.05, 0.09, 0.17], [0.30, 0.04, 0.035]]);
// Voiture : attend, passe, attend. Renvoie null tant que la rue est vide, sinon { x, z, turn, wheel, paint }. held : la voie est prise (une
// livraison), elle ne part pas.
export function createCar(random = seeded(5)) {
  const path = measure(CAR_PATH); let wait = CAR.first; let s = -1; let paint = PAINTS[0];
  return { update(dt, { held = false } = {}) {
    if (s < 0) { wait -= dt; if (wait > 0 || held) return null; s = 0; paint = PAINTS[Math.floor(random() * PAINTS.length)]; }
    s += CAR.speed * dt; if (s >= path.length) { s = -1; wait = CAR.pause[0] + random() * (CAR.pause[1] - CAR.pause[0]); return null; }
    const p = path.at(s); return { x: p.x, z: p.z, turn: headingOf(p.dx, p.dz), wheel: s / 0.305, paint };
  }, start(at0 = 0) { s = at0; }, get length() { return path.length; } };
}

const TOPS = Object.freeze([[0.05, 0.06, 0.085], [0.17, 0.13, 0.085], [0.10, 0.11, 0.10], [0.19, 0.055, 0.05], [0.30, 0.29, 0.26], [0.06, 0.10, 0.085]]); const LOWS = Object.freeze([[0.03, 0.035, 0.05], [0.055, 0.075, 0.13], [0.09, 0.08, 0.07], [0.02, 0.02, 0.022]]);
// Passants : chacun suit un trajet en boucle, dans un sens ou dans l'autre, et tient sa droite : deux personnes se croisent sans se toucher. STEP : mètres par radian de foulée.
const STEP = 0.235;
export function createWalkers(count, random = seeded(11)) {
  const paths = WALKS.map((w) => measure(w)); const pick = (list) => list[Math.floor(random() * list.length)];
  const people = Array.from({ length: count }, (_, i) => { const path = paths[i % 3 === 2 ? 1 : 0]; const speed = 1.12 + random() * 0.35; const way = random() < 0.5 ? 1 : -1; return Object.freeze({ path, speed, way, start: ((i + 0.35 + 0.4 * random()) / count) * path.length, side: way * (0.24 + random() * 0.3), size: 0.94 + random() * 0.12, pace: speed / STEP, phase: random() * 6.28, tone: 0.35 + random() * 1.0, bag: random() < 0.4 ? 1 : 0, top: pick(TOPS), low: pick(LOWS) }); });
  // Position au temps t (secondes) : { x, z, turn, size }, puis le sens (dx, dz) et la vitesse (m/s) de la marche.
  const place = (p, t) => { const run = (p.start + p.speed * t) % p.path.length; const q = p.path.at(p.way > 0 ? run : p.path.length - run); return { x: q.x - q.dz * p.side, z: q.z + q.dx * p.side, turn: headingOf(q.dx * p.way, q.dz * p.way), size: p.size, dx: q.dx * p.way, dz: q.dz * p.way, speed: p.speed }; };
  return Object.freeze({ people, place });
}
