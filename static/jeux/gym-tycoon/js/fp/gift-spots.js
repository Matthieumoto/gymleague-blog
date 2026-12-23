// Où vont les cadeaux du quartier (Game.reputation().objects) et les prénoms du mur, partie pure : tout vient du plan du local. Aucune règle : ce sont
// des décors, que la simulation ne connaît pas. Au sol, un objet essaie plusieurs coins et prend le premier qu'aucune machine n'occupe.
const F = Object.freeze;
const spot = (x, z, y = 0) => F({ x, y, z });

export const LAMP = F({ foot: 0.075, shade: 0.115, halo: 0.31 });      // m : rayons de la lampe du comptoir

export function giftSpots(plan) {
  const { room, counter, door } = plan; const mid = (door.x0 + door.x1) / 2;
  return F({
    'lampe-comptoir': F({ at: spot(counter.x1 - 0.125, counter.z0 + 0.13, counter.y1), r: LAMP.shade }),      // au bout du comptoir, côté porte, à côté de la plante : loin de la caisse
    'plante-entree': F({ spots: F([spot(door.x0 - 0.28, 0.26), spot(door.x1 + 1.05, 0.26), spot(room.w - 0.3, 0.3)]), r: 0.2, scale: 0.92 }),
    'plante-fond': F({ spots: F([spot(room.w - 0.32, room.d - 0.32), spot(0.32, room.d - 0.32), spot(room.w - 0.32, room.d - 2.4)]), r: 0.24, scale: 1.12 }),
    'cadre-salle': F({ at: spot(2.2, 1.68, 1.62), w: 0.72, h: 0.5 }),      // derrière le comptoir, face à l'entrée
    fanions: F({ z: room.d * 0.44, y: 3.18, x0: 0.05, x1: room.w - 0.05, sag: 0.42, swags: 3, each: 11 }),
    'lampe-fond': F({ at: spot(room.w, room.d - 1.35, 2.02) }),              // applique, mur de droite
    'tapis-entree': F({ at: spot(mid, 1.18), w: 2.1, d: 0.86 }),
    'lampe-vitrine': F({ at: spot(room.w * 0.8, 0.5, 2.42) }),               // suspension, dans la vitrine
    mur: F({ x0: 0.55, x1: 4.05, y0: 1.18, y1: 2.38, z: room.d }),           // mur du fond, à gauche du grand miroir
  });
}
// Halo d'une lampe posée sur un meuble, coupé à ses bords (box) : { x0, x1, z0, z1, part } ; part : morceau de l'image du halo, [x, y, l, h] de 0 à 1.
export function haloOn(at, r, box) {
  const [x0, x1, z0, z1] = [Math.max(box.x0, at.x - r), Math.min(box.x1, at.x + r), Math.max(box.z0, at.z - r), Math.min(box.z1, at.z + r)];
  return F({ x0, x1, z0, z1, part: F([(x0 - at.x + r) / (2 * r), (at.z + r - z1) / (2 * r), (x1 - x0) / (2 * r), (z1 - z0) / (2 * r)]) });
}
// Premier coin libre : footprints, emprises au sol des machines posées [{ x0, x1, z0, z1 }]. null : tous sont pris.
export const freeSpot = (spots, r, footprints) => spots.find((p) => !footprints.some((b) => p.x + r > b.x0 && p.x - r < b.x1 && p.z + r > b.z0 && p.z - r < b.z1)) ?? null;

// Guirlande : fanions en triangles le long de swags creux. Renvoie [{ x, y, roll, i }].
export function bunting({ x0, x1, y, sag, swags, each }) {
  const long = (x1 - x0) / swags; const out = [];
  for (let s = 0; s < swags; s += 1) for (let i = 0; i < each; i += 1) { const u = (i + 0.5) / each; const at = 4 * u * (1 - u); out.push(F({ x: x0 + (s + u) * long, y: y - sag * at, roll: (-4 * sag * (1 - 2 * u)) / long, i: s * each + i })); }
  return F(out);
}
// Prénoms rangés sur le mur : lignes centrées, de plus en plus serrées. measure(texte, px) : largeur. Renvoie { px, rows: [[{ text, x }]], step }.
export function wallRows(names, { w, h, most = 92, least = 30, gap = 0.62 }, measure = (t, px) => t.length * px * 0.55) {
  if (!names.length) return F({ px: most, rows: F([]), step: most * 1.32 });
  for (let px = most; ; px -= 4) {
    const rows = [[]]; let x = 0; for (const text of names) { const wide = measure(text, px); if (x > 0 && x + px * gap + wide > w) { rows.push([]); x = 0; } const at = x > 0 ? x + px * gap : 0; rows.at(-1).push({ text, x: at }); x = at + wide; }
    if (rows.length * px * 1.32 <= h || px <= least) return F({ px, step: px * 1.32, rows: F(rows.map((row) => { const last = row.at(-1); const wide = last.x + measure(last.text, px); return F(row.map((n) => F({ text: n.text, x: n.x + (w - wide) / 2 }))); })) });
  }
}
