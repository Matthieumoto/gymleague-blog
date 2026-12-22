// Drap simulé (module pur et déterministe : ni Three.js, ni DOM, ni horloge, ni hasard). Une nappe de points reliés par des
// distances (dynamique par positions, intégration de Verlet, petits sous-pas fixes d'une seule passe) : liens de structure,
// de cisaillement et de flexion, gravité, air qui freine surtout le tissu à plat, contacts avec des formes simples
// (shapes.js) et avec lui-même, frottement. Le résultat ne dépend pas de la cadence d'affichage.
// Usage : createCloth({ width, depth, shapes }) → lay() (posé à plat) → settle() (drapé naturel, avant l'affichage) →
// grab(i) / moveGrip(x, y, z) / release() → advance(dt) à chaque image. Immobile, il s'endort : advance() ne calcule plus rien.
// Rendu seulement : aucune règle du jeu ne dépend du tissu.
import { collide, mayTouch, planeShape } from './shapes.js';
import { solveLinks, solveLeash, solvePairs, createPairFinder } from './solver.js';

export const SUBSTEP = 1 / 480;                // s
export const MAX_FRAME_SEC = 0.05;             // un gel d'image ne fait pas exploser le tissu
export const DEFAULTS = Object.freeze({
  spacing: 0.04,                               // m entre deux points
  gravity: 9.81,
  stretch: 1, buckle: 0.3,                    // liens de structure : tendus sans élasticité, plissent facilement
 shear: 0.4, shearBuckle: 0.1, bend: 0.028, hem: 0.08,  // l'ourlet, doublé, plie moins
  airNormal: 4.8,                              // 1/m : un coton de 150 g/m² tombe à plat à 1,4 m/s
  damping: 0.35,                               // 1/s, frottement interne
  thickness: 0.03, layerGrip: 0.12, heapPasses: 2,   // écart entre deux couches (plus que la demi-diagonale d'une maille : un point
                                               // ne passe pas entre quatre autres), frottement, passes une fois l'étoffe lâchée
  floorMargin: 0.006, floorFriction: 0.5,
  gripRadius: 0.1, gather: 0.28, gatherSec: 0.25,         // étoffe pincée : rayon pris, resserrement, durée
  hemGather: 0.55, tip: 0.035,                           // près d'un ourlet, pincée plus large ; bout arrondi (m), jamais une aiguille
});
const MAX_POINTS = 20000;
const MAX_SPEED = 7;                           // m/s
const CHECK_STEPS = 16;                        // voisins, contacts possibles et vitesses : tous les 16 sous-pas (1/30 s)
const NORMAL_STEPS = 4;
const REEL_MIN = 0.4;                         // l'étoffe ramassée dans la main garde au moins cette part de sa longueur
const PAIR_SLACK = 0.018;                      // m parcourus entre deux recherches de voisins
const LEASH_SLACK = 0.012;
const AXIS_MIN = 0.02; const AXIS_FOLLOW = 0.06;   // m, part suivie par sous-pas
const FLAT = 0.35;                              // étoffe retournée au sol : son endroit regarde vers le bas
const PINCH = 0.17;                             // m autour de la main : les plis y convergent, sans épaisseur qui les gonfle
const REACH_PAD = 0.12;                        // marge des boîtes englobantes
const CALM_SPEED = 0.3; const CALM_RATE = 7;   // tissu lâché et presque immobile : il s'apaise au lieu de trembler,
const CALM_GROWTH = 2;                         // de plus en plus vite passé une seconde (le tas ne rampe pas)
const SLEEP_MEAN = 0.015; const SLEEP_MAX = 0.25; const SLEEP_SEC = 0.25;
const RESTLESS_SEC = 3.5;                       // lâché depuis si longtemps : endormi de force
const SETTLE_DAMPING = 2.2;

const smooth = (t) => t * t * (3 - 2 * t);
const positive = (v) => Number.isFinite(v) && v > 0;

export function createCloth({ width, depth, spacing = DEFAULTS.spacing, shapes = [], ...tune }) {
  if (!positive(width) || !positive(depth) || !positive(spacing)) throw new RangeError('Dimensions du tissu invalides.');
  const nx = Math.max(2, Math.round(width / spacing)) + 1; const nz = Math.max(2, Math.round(depth / spacing)) + 1; const n = nx * nz;
  if (n > MAX_POINTS) throw new RangeError(`Tissu trop fin : ${n} points.`);
  const o = { ...DEFAULTS, ...tune };
  const sx = width / (nx - 1); const sz = depth / (nz - 1); const sd = Math.hypot(sx, sz);
  const p = new Float64Array(n * 3); const q = new Float64Array(n * 3); const normals = new Float64Array(n * 3);
  const seen = new Float64Array(n * 3);      // positions au contrôle précédent : vitesse nette, sans le tremblement des liens
  const w = new Float64Array(n).fill(1); const leash = new Float64Array(n);
  const gripIds = new Int32Array(n); const gripOff = new Float64Array(n * 3); let gripCount = 0;
  const ring = new Int32Array(n); let ringCount = 0; const axis = new Float64Array(3);      // étoffe juste sous les doigts : axe du cône pincé
  const taken = new Float64Array(3); const under = new Float64Array(3);      // point de la prise, sens de ce qui porte l'étoffe
  const gripUV = new Float64Array(n * 2); const tu = new Float64Array(3); const tv = new Float64Array(3); let hand = 1;   // place des points tenus sur l'étoffe ; repère du cône autour de son axe
  const grip = new Float64Array(3); const target = new Float64Array(3);
  const lo = new Float64Array(3); const hi = new Float64Array(3);
  const all = [planeShape({ nx: 0, ny: 1, nz: 0, d: 0, margin: o.floorMargin, friction: o.floorFriction }), ...shapes];
  const near = all.map(() => 1);
  const finder = createPairFinder(n, n * 10);
  const maxMove = MAX_SPEED * SUBSTEP; const fall = o.gravity * SUBSTEP * SUBSTEP;
  let pairCount = 0; let rest = 0; let steps = 0; let awake = false; let holding = false; let freeFor = 0; let still = 0;
  let speed = 0; let maxSpeed = 0; let extraDamping = 0; let reel = 1; let pinch = 0; let gather = o.gather; let loose = false;

  const restU = (i) => (i % nx) * sx; const restV = (i) => Math.floor(i / nx) * sz;
  function wake() { awake = true; still = 0; freeFor = 0; }
  // Points tout juste placés : aucun élan, rien de tenu.
  function rested() { q.set(p); seen.set(p); w.fill(1); holding = false; loose = false; gripCount = 0; steps = 0; rest = 0; pairCount = 0; near.fill(1); wake(); }

  // Normales du tissu (différences centrées) : l'air pousse surtout les parties à plat.
  function computeNormals() {
    for (let j = 0, i = 0; j < nz; j += 1) {
      const up = j > 0 ? -nx * 3 : 0; const down = j < nz - 1 ? nx * 3 : 0;
      for (let k = 0; k < nx; k += 1, i += 1) {
        const a = i * 3; const l = k > 0 ? a - 3 : a; const r = k < nx - 1 ? a + 3 : a; const u = a + up; const d = a + down;
        const ax = p[r] - p[l]; const ay = p[r + 1] - p[l + 1]; const az = p[r + 2] - p[l + 2];
        const bx = p[d] - p[u]; const by = p[d + 1] - p[u + 1]; const bz = p[d + 2] - p[u + 2];
        const x = by * az - bz * ay; const y = bz * ax - bx * az; const z = bx * ay - by * ax;
        const len = Math.sqrt(x * x + y * y + z * z) || 1;
        normals[a] = x / len; normals[a + 1] = y / len; normals[a + 2] = z / len;
      }
    }
  }

  function integrate() {
    const keep = Math.exp(-(o.damping + extraDamping) * SUBSTEP);
    const calm = holding ? 0 : CALM_RATE * (1 + CALM_GROWTH * Math.max(0, freeFor - 1)) * SUBSTEP; const slow = CALM_SPEED * SUBSTEP; const { airNormal } = o;
    for (let i = 0, a = 0; i < n; i += 1, a += 3) {
      if (w[i] === 0) continue;
      let vx = (p[a] - q[a]) * keep; let vy = (p[a + 1] - q[a + 1]) * keep; let vz = (p[a + 2] - q[a + 2]) * keep;
      const vn = vx * normals[a] + vy * normals[a + 1] + vz * normals[a + 2];
      const drag = vn - vn / (1 + airNormal * (vn < 0 ? -vn : vn));   // traînée quadratique, implicite (toujours stable)
      vx -= normals[a] * drag; vy -= normals[a + 1] * drag; vz -= normals[a + 2] * drag;
      const v = Math.sqrt(vx * vx + vy * vy + vz * vz);
      const k = v > maxMove ? maxMove / v : v < slow ? 1 - calm * (1 - v / slow) : 1;
      q[a] = p[a]; q[a + 1] = p[a + 1]; q[a + 2] = p[a + 2];
      p[a] += vx * k; p[a + 1] += vy * k - fall; p[a + 2] += vz * k;
    }
  }

  // Axe du cône d'étoffe : de la main vers le tissu qui en pend.
  function aimAxis() {
    let x = 0; let y = 0; let z = 0;
    for (let k = 0; k < ringCount; k += 1) { const a = ring[k] * 3; x += p[a] - grip[0]; y += p[a + 1] - grip[1]; z += p[a + 2] - grip[2]; }
    const l = Math.sqrt(x * x + y * y + z * z) || 1; const k = l > AXIS_MIN * ringCount ? AXIS_FOLLOW / l : 0;
    x = axis[0] + x * k; y = axis[1] + y * k; z = axis[2] + z * k;
    const m = Math.sqrt(x * x + y * y + z * z) || 1; axis[0] = x / m; axis[1] = y / m; axis[2] = z / m; turnFrame();
  }
  // Repère (tu, tv) du cône, porté par son axe : le cône garde sa section ronde quand l'axe tourne, il ne s'aplatit jamais en lame.
  function turnFrame() {
    const d = tu[0] * axis[0] + tu[1] * axis[1] + tu[2] * axis[2]; for (let c = 0; c < 3; c += 1) tu[c] -= axis[c] * d;
    const l = Math.sqrt(tu[0] * tu[0] + tu[1] * tu[1] + tu[2] * tu[2]) || 1; for (let c = 0; c < 3; c += 1) tu[c] /= l;
    for (let c = 0; c < 3; c += 1) tv[c] = hand * (axis[(c + 1) % 3] * tu[(c + 2) % 3] - axis[(c + 2) % 3] * tu[(c + 1) % 3]);
  }
  // Profondeur du cône pincé sous la main, à d mètres d'étoffe du centre : le bout est arrondi, jamais pointu.
  const coneDepth = (d) => (Math.sqrt(d * d + o.tip * o.tip) - o.tip) * 0.97;
  // Part du cône que la main a la place de former : il ne descend pas sous l'endroit de la prise (l'objet couvert est dessous).
  function coneRoom() {
    let lift = 0; let dot = 0; for (let c = 0; c < 3; c += 1) { lift -= (grip[c] - taken[c]) * under[c]; dot += axis[c] * under[c]; }
    return dot > 0 ? Math.max(0, lift) / (coneDepth(o.gripRadius) * dot) : 1;
  }
  // Points tenus : de leur place au moment de la prise vers un cône dont la pointe est dans la main ; les plis en partent.
  function placeGrip() {
    aimAxis(); pinch = Math.max(pinch, Math.min(1, pinch + SUBSTEP / o.gatherSec, coneRoom())); const k = smooth(pinch);
    for (let g = 0; g < gripCount; g += 1) {
      const a = gripIds[g] * 3; const b = g * 3; const along = coneDepth(leash[gripIds[g]] - LEASH_SLACK);
      const u = gripUV[g * 2] * gather; const v = gripUV[g * 2 + 1] * gather;
      for (let c = 0; c < 3; c += 1) {
        const cone = axis[c] * along + tu[c] * u + tv[c] * v;
        q[a + c] = p[a + c]; p[a + c] = grip[c] + gripOff[b + c] * (1 - k) + cone * k;
      }
    }
  }

  // Une passe de liens ; un sous-pas sur deux dans l'autre sens.
  function links(ni, nj, off, first, restLen, pull, push) {
    if (steps % 2 === 0) solveLinks(p, w, first, 1, ni, nx, nj, off, restLen, pull, push);
    else solveLinks(p, w, first + (nj - 1) * nx + ni - 1, -1, ni, -nx, nj, off, restLen, pull, push);
  }
  function hem() {
    const k = o.hem;
    solveLinks(p, w, 0, 1, nx - 2, 0, 1, 2, sx * 2, 0, k); solveLinks(p, w, (nz - 1) * nx, 1, nx - 2, 0, 1, 2, sx * 2, 0, k);
    solveLinks(p, w, 0, nx, nz - 2, 0, 1, nx * 2, sz * 2, 0, k); solveLinks(p, w, nx - 1, nx, nz - 2, 0, 1, nx * 2, sz * 2, 0, k);
  }
  // Flexion et cisaillement, bien plus souples que les fils, se relaient : un sens par paire de sous-pas.
  function fabric() {
    if (steps % 4 < 2) { links(nx - 2, nz, 2, 0, sx * 2, 0, o.bend); links(nx - 1, nz - 1, nx + 1, 0, sd, o.shear, o.shearBuckle); hem(); } else { links(nx, nz - 2, 2 * nx, 0, sz * 2, 0, o.bend); links(nx - 1, nz - 1, nx - 1, 1, sd, o.shear, o.shearBuckle); }
    links(nx - 1, nz, 1, 0, sx, o.stretch, o.buckle); links(nx, nz - 1, nx, 0, sz, o.stretch, o.buckle);
  }

  // Étoffe pincée : les couples tout près de la main ne se repoussent plus.
  function dropPinched() {
    const { pairs } = finder; let out = 0;
    for (let k = 0; k < pairCount; k += 2) {
      if (leash[pairs[k]] < PINCH && leash[pairs[k + 1]] < PINCH) continue;
      pairs[out] = pairs[k]; pairs[out + 1] = pairs[k + 1]; out += 2;
    }
    pairCount = out;
  }

  // Tous les CHECK_STEPS : vitesses, boîte englobante, formes à tester, couples de couches proches, endormissement.
  function check() {
    let sum = 0; let max = 0; lo.fill(Infinity); hi.fill(-Infinity);
    for (let i = 0, a = 0; i < n; i += 1, a += 3) {
      const dx = p[a] - seen[a]; const dy = p[a + 1] - seen[a + 1]; const dz = p[a + 2] - seen[a + 2];
      const v = Math.sqrt(dx * dx + dy * dy + dz * dz); sum += v; if (v > max) max = v;
      for (let c = 0; c < 3; c += 1) { const x = p[a + c]; seen[a + c] = x; if (x < lo[c]) lo[c] = x; if (x > hi[c]) hi[c] = x; }
    }
    speed = sum / n / (CHECK_STEPS * SUBSTEP); maxSpeed = max / (CHECK_STEPS * SUBSTEP);
    for (let c = 0; c < 3; c += 1) { lo[c] -= REACH_PAD; hi[c] += REACH_PAD; }
    for (let k = 0; k < all.length; k += 1) near[k] = mayTouch(all[k], lo, hi) ? 1 : 0;
    pairCount = finder.find(p, o.thickness + PAIR_SLACK); if (holding) dropPinched();
    still = !holding && speed < SLEEP_MEAN && maxSpeed < SLEEP_MAX ? still + CHECK_STEPS * SUBSTEP : 0;
    if (!holding && (still >= SLEEP_SEC || freeFor > RESTLESS_SEC)) { awake = false; speed = 0; maxSpeed = 0; q.set(p); rest = 0; }
  }

  function substep() {
    if (steps % NORMAL_STEPS === 0) computeNormals();
    integrate();
    if (holding) placeGrip(); else freeFor += SUBSTEP;
    fabric();
    if (holding) solveLeash(p, w, leash, n, grip[0], grip[1], grip[2], reel);
    for (let k = loose ? o.heapPasses : 1; k > 0; k -= 1) solvePairs(p, q, w, finder.pairs, pairCount, o.thickness, o.layerGrip);
    for (let k = 0; k < all.length; k += 1) if (near[k]) collide(all[k], p, q, w, n);
    steps += 1;
    if (steps % CHECK_STEPS === 0) check();
  }

  // Avance de dt secondes par sous-pas fixes ; renvoie le nombre de sous-pas faits (0 : endormi ou dt invalide).
  function advance(dt) {
    if (!awake || !positive(dt)) return 0;
    rest += Math.min(dt, MAX_FRAME_SEC);
    const count = Math.floor(rest / SUBSTEP + 1e-6); rest = Math.max(0, rest - count * SUBSTEP);
    const gx = (target[0] - grip[0]) / count; const gy = (target[1] - grip[1]) / count; const gz = (target[2] - grip[2]) / count;
    let k = 0;
    for (; k < count && awake; k += 1) { if (holding) { grip[0] += gx; grip[1] += gy; grip[2] += gz; } substep(); }
    return k;
  }

  return {
    nx, nz, count: n, stepX: sx, stepZ: sz, width, depth, shapes, pos: p, prev: q, normals, restU, restV, advance, wake,
    // Obstacles arrivés après coup (murs, meubles voisins, joueur).
    addShapes(list) { all.push(...list); near.push(...list.map(() => 1)); },
    get awake() { return awake; }, get holding() { return holding; }, get steps() { return steps; },
    // Vitesses en m/s : moyenne du drap et point le plus rapide (sons, poussière).
    get speed() { return speed; }, get maxSpeed() { return maxSpeed; },
    // Pose à plat à la hauteur y, centré en (x, z), tourné de yaw ; ripple : hauteur des vagues (un drap n'est jamais plan) ;
    // slack : part de tissu en trop, qui deviendra des plis.
    lay({ x = 0, y = 1, z = 0, yaw = 0, ripple = 0.004, slack = 0 }) {
      const c = Math.cos(yaw) * (1 - slack); const s = Math.sin(yaw) * (1 - slack);
      for (let i = 0; i < n; i += 1) {
        const u = restU(i) - width / 2; const v = restV(i) - depth / 2; const a = i * 3;
        p[a] = x + c * u + s * v; p[a + 1] = y + ripple * (1.5 + Math.sin(u * 9.1 + v * 3.7 + 0.8) * Math.sin(v * 7.3 + 0.3) + 0.5 * Math.sin(u * 23.7 + v * 17.9 + Math.sin(u * 5.3))); p[a + 2] = z - s * u + c * v;
      }
      rested();
    },
    // Drap pendu : chaque point placé à la main, at(u, v, p, a) écrit p[a..a+2] (u, v : mètres depuis un coin). Puis des points cloués (pin),
    // qui portent tout le poids, et décloués (free).
    shape(at) { for (let i = 0; i < n; i += 1) at(restU(i), restV(i), p, i * 3); rested(); },
    pin(ids) { for (const i of ids) w[i] = 0; },
    free(ids) { if (!ids.length) return; for (const i of ids) w[i] = 1; loose = true; wake(); },
    // Fige le drap où il est : un seul bouge à la fois.
    sleep() { awake = false; speed = 0; maxSpeed = 0; q.set(p); rest = 0; },
    // Simule d'un trait jusqu'au sommeil (ou maxSec) : drapé de départ, avant l'affichage. Renvoie les secondes simulées.
    settle(maxSec = 6) {
      wake(); extraDamping = SETTLE_DAMPING; let sec = 0;
      while (awake && sec < maxSec) { substep(); sec += SUBSTEP; }
      extraDamping = 0; rest = 0;
      return sec;
    },
    nearest(x, y, z) {
      let best = -1; let min = Infinity;
      for (let i = 0; i < n; i += 1) { const a = i * 3; const d = (p[a] - x) ** 2 + (p[a + 1] - y) ** 2 + (p[a + 2] - z) ** 2; if (d < min) { min = d; best = i; } }
      return best;
    },
    // Point du tissu sous le rayon (d normé), le plus proche de l'œil ; -1 si le rayon passe à plus de miss mètres.
    nearestToRay(ox, oy, oz, dx, dy, dz, { miss = 0.15, far = 4 } = {}) {
      const free = Math.max(sx, sz) * 0.8; let best = -1; let min = Infinity;
      for (let i = 0; i < n; i += 1) {
        const a = i * 3; const x = p[a] - ox; const y = p[a + 1] - oy; const z = p[a + 2] - oz;
        const t = x * dx + y * dy + z * dz; if (t <= 0 || t > far) continue;
        const off = Math.sqrt(Math.max(0, x * x + y * y + z * z - t * t)); if (off > miss) continue;
        const cost = t + Math.max(0, off - free) * 30;
        if (cost < min) { min = cost; best = i; }
      }
      return best;
    },
    // Pince l'étoffe autour du point i : elle suit la main (moveGrip) et se fronce sous les doigts.
    grab(i, radius = Math.max(o.gripRadius, 1.05 * Math.max(sx, sz))) {
      if (!Number.isInteger(i) || i < 0 || i >= n) return false;
      if (holding) this.release();
      const a = i * 3; grip.set([p[a], p[a + 1], p[a + 2]]); target.set(grip); gripCount = 0; ringCount = 0;
      const edge = Math.min(restU(i), width - restU(i), restV(i), depth - restV(i)); gather = o.gather + (o.hemGather - o.gather) * (1 - smooth(Math.min(1, edge / (2 * radius))));
      // Ce qui porte l'étoffe est dessous, sinon (pan vertical) du côté de l'envers.
      computeNormals(); const way = normals[a + 1] < -FLAT ? 1 : -1;
      for (let c = 0; c < 3; c += 1) { axis[c] = way * normals[a + c]; under[c] = axis[c]; taken[c] = grip[c]; }
      const [l, r] = [i % nx ? a - 3 : a, i % nx < nx - 1 ? a + 3 : a]; const [t, d0] = [i >= nx ? a - nx * 3 : a, i < n - nx ? a + nx * 3 : a];
      for (let c = 0; c < 3; c += 1) tu[c] = p[r + c] - p[l + c];
      hand = 1; turnFrame(); if ((p[d0] - p[t]) * tv[0] + (p[d0 + 1] - p[t + 1]) * tv[1] + (p[d0 + 2] - p[t + 2]) * tv[2] < 0) { hand = -1; turnFrame(); }
      for (let k = 0; k < n; k += 1) {
        const d = Math.hypot(restU(k) - restU(i), restV(k) - restV(i)); leash[k] = d + LEASH_SLACK;
        if (d > radius) { if (d < radius * 2) { ring[ringCount] = k; ringCount += 1; } continue; }
        w[k] = 0; gripIds[gripCount] = k;
        for (let c = 0; c < 3; c += 1) gripOff[gripCount * 3 + c] = p[k * 3 + c] - grip[c];
        gripUV[gripCount * 2] = restU(k) - restU(i); gripUV[gripCount * 2 + 1] = restV(k) - restV(i);
        gripCount += 1;
      }
      holding = true; loose = false; pinch = 0; reel = 1; wake();
      return true;
    },
    moveGrip(x, y, z) { if (Number.isFinite(x + y + z)) { target[0] = x; target[1] = y; target[2] = z; } },
    // Étoffe ramassée dans la main : le reste du drap s'en rapproche (1 : toute sa longueur).
    setReel(k) { if (Number.isFinite(k)) reel = Math.min(1, Math.max(REEL_MIN, k)); },
    release() { if (!holding) return; for (let g = 0; g < gripCount; g += 1) w[gripIds[g]] = 1; gripCount = 0; holding = false; loose = true; wake(); },
  };
}
