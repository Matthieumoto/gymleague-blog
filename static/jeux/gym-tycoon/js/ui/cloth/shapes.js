// Formes de collision du tissu (module pur, sans Three.js) : boîte à arêtes arrondies (yaw libre), capsule, demi-espace.
// margin : épaisseur gardée entre la forme et le tissu (elle arrondit les arêtes d'une boîte) ; friction : coefficient de
// Coulomb (tissu sur vinyle ≈ 0,35, sur caoutchouc ≈ 0,5). Toutes les longueurs sont en mètres, dans le repère du tissu.
// collide() traite tous les points d'un coup, sans rien allouer : p positions, q positions au début du sous-pas, w poids
// (0 = tenu par la main, jamais repoussé).

const EPS = 1e-12;
const finite = (...v) => v.every(Number.isFinite);
function check(ok, what) { if (!ok) throw new RangeError(`Forme de collision invalide : ${what}.`); }

export function boxShape({ x, y, z, hx, hy, hz, rot = 0, margin = 0.02, friction = 0.35 }) {
  check(finite(x, y, z, hx, hy, hz, rot, margin, friction) && hx > 0 && hy > 0 && hz > 0 && margin >= 0 && friction >= 0, 'boîte');
  return { type: 'box', x, y, z, hx, hy, hz, c: Math.cos(rot), s: Math.sin(rot), margin, friction };
}
export function capsuleShape({ ax, ay, az, bx, by, bz, r, margin = 0.01, friction = 0.2 }) {
  check(finite(ax, ay, az, bx, by, bz, r, margin, friction) && r > 0 && margin >= 0 && friction >= 0, 'capsule');
  return { type: 'capsule', ax, ay, az, bx, by, bz, r, margin, friction };
}
// Demi-espace autorisé : n · p ≥ d (un sol : n = (0, 1, 0), d = 0).
export function planeShape({ nx, ny, nz, d, margin = 0.006, friction = 0.45 }) {
  const l = Math.hypot(nx, ny, nz);
  check(finite(nx, ny, nz, d, margin, friction) && l > EPS && margin >= 0 && friction >= 0, 'plan');
  return { type: 'plane', nx: nx / l, ny: ny / l, nz: nz / l, d: d / l, margin, friction };
}
// Capsule verticale qui suit quelqu'un (le joueur) : seul son axe se déplace au sol.
export function moveCapsule(sh, x, z) { sh.ax = x; sh.bx = x; sh.az = z; sh.bz = z; }

// Repousse le point a de pen le long de la normale, puis freine son glissement du sous-pas (Coulomb : au plus friction × pen).
function resolve(p, q, a, nx, ny, nz, pen, mu) {
  p[a] += nx * pen; p[a + 1] += ny * pen; p[a + 2] += nz * pen;
  let tx = p[a] - q[a]; let ty = p[a + 1] - q[a + 1]; let tz = p[a + 2] - q[a + 2];
  const dn = tx * nx + ty * ny + tz * nz;
  tx -= nx * dn; ty -= ny * dn; tz -= nz * dn;
  const t2 = tx * tx + ty * ty + tz * tz; const lim = mu * pen;
  const k = t2 <= lim * lim ? 1 : lim / Math.sqrt(t2);
  p[a] -= tx * k; p[a + 1] -= ty * k; p[a + 2] -= tz * k;
}

function collideBox(sh, p, q, w, n) {
  const { x, y, z, hx, hy, hz, c, s, margin, friction } = sh;
  for (let i = 0, a = 0; i < n; i += 1, a += 3) {
    const dy = p[a + 1] - y; const ey = Math.abs(dy) - hy;
    if (ey >= margin || w[i] === 0) continue;
    const dx = p[a] - x; const dz = p[a + 2] - z;
    const lx = c * dx - s * dz; const ex = Math.abs(lx) - hx;
    if (ex >= margin) continue;
    const lz = s * dx + c * dz; const ez = Math.abs(lz) - hz;
    if (ez >= margin) continue;
    let mx = 0; let my = 0; let mz = 0; let pen;
    if (ex <= 0 && ey <= 0 && ez <= 0) {           // dedans : sortie par la face la plus proche
      if (ey >= ex && ey >= ez) { my = dy < 0 ? -1 : 1; pen = margin - ey; } else if (ez >= ex) { mz = lz < 0 ? -1 : 1; pen = margin - ez; } else { mx = lx < 0 ? -1 : 1; pen = margin - ex; }
    } else {
      const ox = ex > 0 ? ex : 0; const oy = ey > 0 ? ey : 0; const oz = ez > 0 ? ez : 0;
      const d2 = ox * ox + oy * oy + oz * oz; if (d2 >= margin * margin) continue;
      const d = Math.sqrt(d2); pen = margin - d;
      mx = lx < 0 ? -ox / d : ox / d; my = dy < 0 ? -oy / d : oy / d; mz = lz < 0 ? -oz / d : oz / d;
    }
    resolve(p, q, a, c * mx + s * mz, my, c * mz - s * mx, pen, friction);
  }
}

function collideCapsule(sh, p, q, w, n) {
  const { ax, ay, az, bx, by, bz, friction } = sh; const R = sh.r + sh.margin;
  const ux = bx - ax; const uy = by - ay; const uz = bz - az; const u2 = ux * ux + uy * uy + uz * uz;
  for (let i = 0, a = 0; i < n; i += 1, a += 3) {
    if (w[i] === 0) continue;
    const px = p[a] - ax; const py = p[a + 1] - ay; const pz = p[a + 2] - az;
    let t = u2 > EPS ? (px * ux + py * uy + pz * uz) / u2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const dx = px - ux * t; const dy = py - uy * t; const dz = pz - uz * t;
    const d2 = dx * dx + dy * dy + dz * dz; if (d2 >= R * R || d2 < EPS) continue;
    const d = Math.sqrt(d2);
    resolve(p, q, a, dx / d, dy / d, dz / d, R - d, friction);
  }
}

function collidePlane(sh, p, q, w, n) {
  const { nx, ny, nz, friction } = sh; const lim = sh.d + sh.margin;
  for (let i = 0, a = 0; i < n; i += 1, a += 3) {
    const pen = lim - (p[a] * nx + p[a + 1] * ny + p[a + 2] * nz);
    if (pen > 0 && w[i] !== 0) resolve(p, q, a, nx, ny, nz, pen, friction);
  }
}

export function collide(sh, p, q, w, n) {
  if (sh.type === 'box') collideBox(sh, p, q, w, n);
  else if (sh.type === 'capsule') collideCapsule(sh, p, q, w, n);
  else collidePlane(sh, p, q, w, n);
}

// Distance d'un point à la surface de la forme, sans sa marge (négative dedans).
export function distanceTo(sh, x, y, z) {
  if (sh.type === 'plane') return x * sh.nx + y * sh.ny + z * sh.nz - sh.d;
  if (sh.type === 'capsule') {
    const ux = sh.bx - sh.ax; const uy = sh.by - sh.ay; const uz = sh.bz - sh.az; const u2 = ux * ux + uy * uy + uz * uz;
    const t = u2 > EPS ? Math.min(1, Math.max(0, ((x - sh.ax) * ux + (y - sh.ay) * uy + (z - sh.az) * uz) / u2)) : 0;
    return Math.hypot(x - sh.ax - ux * t, y - sh.ay - uy * t, z - sh.az - uz * t) - sh.r;
  }
  const dx = x - sh.x; const dz = z - sh.z;
  const ex = Math.abs(sh.c * dx - sh.s * dz) - sh.hx; const ey = Math.abs(y - sh.y) - sh.hy; const ez = Math.abs(sh.s * dx + sh.c * dz) - sh.hz;
  return Math.hypot(Math.max(0, ex), Math.max(0, ey), Math.max(0, ez)) + Math.min(0, Math.max(ex, ey, ez));
}

// La forme peut-elle toucher la boîte englobante lo..hi du tissu ? (évite de tester chaque point contre une forme lointaine)
export function mayTouch(sh, lo, hi) {
  if (sh.type === 'plane') {
    const m = (sh.nx > 0 ? lo[0] : hi[0]) * sh.nx + (sh.ny > 0 ? lo[1] : hi[1]) * sh.ny + (sh.nz > 0 ? lo[2] : hi[2]) * sh.nz;
    return m < sh.d + sh.margin;
  }
  if (sh.type === 'capsule') {
    const R = sh.r + sh.margin;
    return Math.min(sh.ax, sh.bx) - R < hi[0] && Math.max(sh.ax, sh.bx) + R > lo[0] && Math.min(sh.ay, sh.by) - R < hi[1] && Math.max(sh.ay, sh.by) + R > lo[1]
      && Math.min(sh.az, sh.bz) - R < hi[2] && Math.max(sh.az, sh.bz) + R > lo[2];
  }
  const rx = Math.abs(sh.c) * sh.hx + Math.abs(sh.s) * sh.hz + sh.margin; const rz = Math.abs(sh.s) * sh.hx + Math.abs(sh.c) * sh.hz + sh.margin;
  return sh.x - rx < hi[0] && sh.x + rx > lo[0] && sh.y - sh.hy - sh.margin < hi[1] && sh.y + sh.hy + sh.margin > lo[1] && sh.z - rz < hi[2] && sh.z + rz > lo[2];
}
