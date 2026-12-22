// Dessin de la poussière au sol, vu du dessus et fait en code : pas des derniers visiteurs, emplacements des anciennes machines, traînées de
// leur départ, moutons et cheveux au pied des murs, miettes et feuilles mortes, prospectus près de la porte. Une planche pour toute la salle (repère du
// plan : x vers la droite, z vers le bas de l'image). Rouge : épaisseur (128 = moyenne, 0 = sol nu) ; vert : moutons ; bleu : miettes ; opacité :
// papiers. Aucun hasard du jeu : suite fixe.
import { MARKS } from '../data/renov.js';

export const SHEET = Object.freeze({ w: 1536, h: 1280 });
const SHOE = Object.freeze({ long: 0.29, wide: 0.104, stride: 0.66, gap: 0.1, out: 0.12 });      // m, et pointe vers l'extérieur (radians)
// Chemins suivis (x, z) : la porte, le comptoir, le milieu, le miroir, retour ; puis un second visiteur qui fait le tour des machines.
const WALKS = Object.freeze([
  { age: 0.72, path: [[6.1, 0.2], [5.6, 1.5], [4.7, 2.25], [4.62, 2.5], [5.3, 4.4], [6.6, 6.9], [7.4, 8.9], [7.7, 9], [7.9, 7.6], [7.2, 4.6], [6.5, 1.8], [6.3, 0.2]] },
  { age: 0.5, path: [[6.7, 0.3], [7.9, 2], [8.1, 4.4], [9.6, 5.4], [11, 5.6], [11.2, 7.4], [9.7, 8.7], [5.2, 8.3], [2.2, 8.2], [1.6, 6.4], [2.6, 5.3], [4.9, 4.7], [6.2, 2.6], [6.5, 0.4]] },
]);
const HAULS = Object.freeze([[0, [[3.4, 5.9], [4.6, 4.9], [6, 3.2], [6.1, 0.1]]], [1, [[8.7, 5.8], [8, 4.4], [6.7, 2.4], [6.5, 0.1]]]]);      // machine tirée jusqu'à la porte
const HOPE = 2147483647;

export function lottery(seed) { let s = seed; return () => { s = (s * 16807) % HOPE; return s / HOPE; }; }
// Point et cap à la distance s le long d'un chemin adouci.
function along(path, s) {
  let left = s; for (let i = 1; i < path.length; i += 1) { const [a, b] = [path[i - 1], path[i]]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (left <= l) { const t = left / l; return { x: a[0] + (b[0] - a[0]) * t, z: a[1] + (b[1] - a[1]) * t, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }; } left -= l; }
  return null;
}
// Coins arrondis (Chaikin) : personne ne tourne à angle droit.
const soften = (path) => { let p = path; for (let k = 0; k < 2; k += 1) p = p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return [a]; const q = [a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]; const r = [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]; return i === 0 ? [a, q, r] : [q, r]; }); return p; };

// Semelle de basket : avant-pied, talon, et les barres de caoutchouc qui laissent un peu de poussière entre elles.
function sole(g, side, dark) {
  const { long: L, wide: W } = SHOE; g.fillStyle = `rgba(14,14,14,${dark})`; g.beginPath(); g.ellipse(side * 0.006, L * 0.2, W * 0.5, L * 0.29, side * 0.06, 0, 7); g.fill(); g.beginPath(); g.ellipse(0, -L * 0.33, W * 0.37, L * 0.165, 0, 0, 7); g.fill();
  g.fillStyle = `rgba(14,14,14,${dark * 0.55})`; g.fillRect(-W * 0.24 + side * 0.008, -L * 0.24, W * 0.5, L * 0.26);
  g.strokeStyle = `rgba(150,150,150,${0.85 * dark})`; g.lineWidth = 0.0095; for (let y = -L * 0.44; y < L * 0.45; y += 0.027) { g.beginPath(); g.moveTo(-W * 0.5, y - 0.006); g.lineTo(0, y + 0.006); g.lineTo(W * 0.5, y - 0.006); g.stroke(); }
}
function walk(g, { path, age }, rnd) {
  const soft = soften(path); let side = 1;
  for (let s = 0.2; ; s += SHOE.stride * (0.92 + 0.16 * rnd())) { const p = along(soft, s); if (!p) return; const out = SHOE.gap * (0.85 + 0.3 * rnd()); g.save(); g.translate(p.x + Math.cos(p.yaw) * out * side, p.z - Math.sin(p.yaw) * out * side); g.rotate(-p.yaw + side * -SHOE.out * (0.6 + rnd())); sole(g, side, age * (0.75 + 0.25 * rnd())); g.restore(); side = -side; }
}
// Emplacement d'une ancienne machine : sol presque nu, bourrelet de poussière contre les pieds, coins arrondis.
function footprint(g, { x, z, w, d }, rnd) {
  const round = (grow, r) => { g.beginPath(); g.roundRect(x - w / 2 - grow, z - d / 2 - grow, w + 2 * grow, d + 2 * grow, r); };
  g.save(); g.shadowColor = 'rgba(235,235,235,0.9)'; g.shadowBlur = 9; g.fillStyle = 'rgba(200,200,200,0.4)'; round(0.02, 0.05); g.fill(); g.restore(); g.fillStyle = 'rgba(46,46,46,0.94)'; round(0, 0.03); g.fill();
  g.strokeStyle = 'rgba(8,8,8,0.6)'; for (const l of [0.085, 0.06, 0.035]) { g.lineWidth = l; round(-0.05, 0.02); g.stroke(); } g.lineWidth = 0.06; g.beginPath(); g.moveTo(x - w / 2 + 0.05, z); g.lineTo(x + w / 2 - 0.05, z); g.stroke();
  for (let i = 0; i < 26; i += 1) { g.fillStyle = `rgba(150,150,150,${0.1 + 0.14 * rnd()})`; g.beginPath(); g.ellipse(x + (rnd() - 0.5) * w * 0.9, z + (rnd() - 0.5) * d * 0.9, 0.03 + rnd() * 0.09, 0.02 + rnd() * 0.05, rnd() * 3, 0, 7); g.fill(); }
}
// Deux traînées parallèles : la machine accroche, puis glisse. Traits longs qui se recouvrent, jamais une bande de pneu.
function haul(g, half, path, rnd) {
  const soft = soften(path); for (const side of [-1, 1]) for (let s = 0; ; s += 0.04) {
    const [p, q] = [along(soft, s), along(soft, s + 0.3)]; if (!p || !q) break; const at = (o, k) => [o.x + Math.cos(o.yaw) * half * side + k, o.z - Math.sin(o.yaw) * half * side]; const grip = 0.5 + 0.5 * Math.sin(s * 2.3 + side * 1.4) * Math.sin(s * 0.9);
    g.strokeStyle = `rgba(16,16,16,${0.05 + 0.13 * grip})`; g.lineWidth = 0.006 + 0.018 * rnd(); const k = (rnd() - 0.5) * 0.034; g.beginPath(); g.moveTo(...at(p, k)); g.lineTo(...at(q, k)); g.stroke();
  }
}
// Poussière plus épaisse au pied des murs et des meubles, poussée là par les courants d'air.
function drift(g, room, solids) {
  const edge = (x0, z0, x1, z1) => { const f = g.createLinearGradient(x0, z0, x1, z1); f.addColorStop(0, 'rgba(255,255,255,0.75)'); f.addColorStop(0.35, 'rgba(255,255,255,0.28)'); f.addColorStop(1, 'rgba(255,255,255,0)'); return f; };
  const D = 0.7; for (const [x, z, w, h, f] of [[0, 0, D, room.d, edge(0, 0, D, 0)], [room.w - D, 0, D, room.d, edge(room.w, 0, room.w - D, 0)], [0, room.d - D, room.w, D, edge(0, room.d, 0, room.d - D)], [0, 0, room.w, D * 0.6, edge(0, 0, 0, D * 0.6)]]) { g.fillStyle = f; g.fillRect(x, z, w, h); }
  for (const b of solids) { g.save(); g.shadowColor = 'rgba(255,255,255,0.8)'; g.shadowBlur = 26; g.fillStyle = 'rgba(255,255,255,0.5)'; g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); g.restore(); }
}

// Mouton : pelote de fibres grises emmêlées, plus dense au milieu, jamais ronde. size : m.
function bunny(g, x, z, size, rnd) {
  const turn = rnd() * 3; const flat = 0.45 + 0.35 * rnd(); g.save(); g.translate(x, z); g.rotate(turn); g.scale(1, flat);
  for (let i = 0; i < 5; i += 1) { const [dx, dz, r] = [(rnd() - 0.5) * size, (rnd() - 0.5) * size, size * (0.45 + 0.5 * rnd())]; const f = g.createRadialGradient(dx, dz, 0, dx, dz, r); f.addColorStop(0, 'rgba(255,255,255,0.2)'); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(-2 * size, -2 * size, 4 * size, 4 * size); }
  for (let i = 0; i < 46; i += 1) { const a = rnd() * 6.3; const [cx, cz] = [Math.cos(a) * size * 0.45 * rnd(), Math.sin(a) * size * 0.45 * rnd()]; const r = size * (0.12 + 0.75 * rnd() ** 1.6); g.strokeStyle = `rgba(255,255,255,${0.07 + 0.2 * rnd()})`; g.lineWidth = 0.004; g.beginPath(); g.ellipse(cx, cz, r, r * (0.3 + 0.7 * rnd()), rnd() * 6.3, a, a + 0.8 + rnd() * 2.2); g.stroke(); }
  g.restore();
}
function hair(g, x, z, rnd) { const l = 0.03 + 0.07 * rnd(); const a = rnd() * 6.3; const b = a + (rnd() - 0.5) * 2.2; g.strokeStyle = `rgba(255,255,255,${0.1 + 0.16 * rnd()})`; g.lineWidth = 0.004; g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, z + Math.sin(a) * l * 0.6, x + Math.cos(b) * l, z + Math.sin(b) * l); g.stroke(); }
// Point au hasard, souvent contre un mur ou dans un coin.
function besideWall(room, rnd) {
  const off = 0.05 + 0.4 * rnd() ** 2.4; const t = rnd(); const k = t * t * (3 - 2 * t); const side = Math.floor(rnd() * 3);
  return side === 0 ? [off, 4.35 + k * (room.d - 4.4)] : side === 1 ? [room.w - off, k * room.d] : [k * room.w, room.d - off];
}

// Courrier jamais ramassé : prospectus éventés au bord du tapis d'entrée, les plus vieux plus loin. [x, z, tour, largeur, hauteur] (m et radians).
const MAIL = Object.freeze([[6.02, 1.24, 0.24, 0.21, 0.297], [6.3, 1.42, -0.5, 0.21, 0.297], [5.66, 1.3, 1.25, 0.11, 0.22], [6.62, 1.22, 0.95, 0.148, 0.21], [6.1, 1.78, 2.1, 0.21, 0.297], [5.42, 1.7, 0.4, 0.148, 0.21], [6.98, 1.62, -0.8, 0.21, 0.297], [7.75, 2.2, 0.55, 0.11, 0.22], [5.25, 3.3, 1.9, 0.148, 0.21]]);
// Une feuille : fond, titre, image, lignes et un pli. Ce qui n'est pas blanc laisse voir la poussière dessous.
function leaflet(g, [x, z, turn, w, h], rnd) {
  g.save(); g.translate(x, z); g.rotate(turn); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-w / 2, -h / 2); g.lineTo(w / 2 - 0.02, -h / 2); g.lineTo(w / 2, -h / 2 + 0.02); g.lineTo(w / 2, h / 2); g.lineTo(-w / 2, h / 2); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(-w * 0.38, -h * 0.4, w * (0.5 + 0.2 * rnd()), h * 0.07); g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(-w * 0.38, -h * 0.27, w * 0.76, h * 0.26);
  g.fillStyle = 'rgba(0,0,0,0.3)'; for (let k = 0; k < 6; k += 1) g.fillRect(-w * 0.38, h * (0.06 + k * 0.062), w * (0.5 + 0.26 * rnd()), h * 0.022);
  g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 0.006; g.beginPath(); g.moveTo(-w / 2, h * 0.02); g.lineTo(w / 2, h * 0.02); g.stroke(); g.restore();
}
// Feuille morte entrée par la porte : limbe pointu et nervure.
function leaf(g, x, z, size, rnd) {
  g.save(); g.translate(x, z); g.rotate(rnd() * 6.3); g.fillStyle = `rgba(255,255,255,${0.7 + 0.3 * rnd()})`; g.beginPath(); g.moveTo(-size, 0); g.quadraticCurveTo(-size * 0.1, -size * (0.55 + 0.3 * rnd()), size, 0); g.quadraticCurveTo(-size * 0.1, size * (0.55 + 0.3 * rnd()), -size, 0); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 0.005; g.beginPath(); g.moveTo(-size * 1.4, 0); g.lineTo(size * 0.8, 0); g.stroke(); g.restore();
}
// Du vent sous la porte : beaucoup de feuilles près d'elle, quelques-unes jusqu'au milieu.
const blown = (rnd) => { const far = 0.15 + 4.6 * rnd() ** 2.2; const a = (rnd() - 0.5) * 2.5; return [6 + Math.sin(a) * far, Math.max(0.08, Math.cos(a) * far)]; };

// board(largeur, hauteur) : canevas neuf. room : { w, d } ; solids : boîtes au sol { x0, x1, z0, z1 }. Renvoie des octets RVBA, première ligne à z = 0.
export function drawTraces(board, room, solids) {
  const { w: W, h: H } = SHEET; const layer = (back, draw, seed) => { const g = board(W, H).getContext('2d', { willReadFrequently: true }); g.fillStyle = back; g.fillRect(0, 0, W, H); g.save(); g.scale(W / room.w, H / room.d); g.lineCap = 'round'; draw(g, lottery(seed)); g.restore(); return g.getImageData(0, 0, W, H).data; };
  const thick = layer('rgb(128,128,128)', (g, rnd) => { drift(g, room, solids); for (const m of MARKS) footprint(g, m, rnd); for (const [i, path] of HAULS) haul(g, MARKS[i].w * 0.38, path, rnd); for (const w of WALKS) walk(g, w, rnd); }, 7907);
  const lint = layer('#000', (g, rnd) => {
    for (let i = 0; i < 84; i += 1) { const [x, z] = besideWall(room, rnd); bunny(g, x, z, 0.025 + 0.085 * rnd() ** 1.8, rnd); } for (let i = 0; i < 30; i += 1) bunny(g, rnd() * room.w, rnd() * room.d, 0.02 + 0.035 * rnd(), rnd);
    for (let i = 0; i < 190; i += 1) hair(g, rnd() * room.w, rnd() * room.d, rnd); for (let i = 0; i < 150; i += 1) hair(g, ...besideWall(room, rnd), rnd);
  }, 104729);
  const crumbs = layer('#000', (g, rnd) => { for (let i = 0; i < 1500; i += 1) { const [x, z] = rnd() < 0.45 ? besideWall(room, rnd) : [rnd() * room.w, rnd() * room.d]; g.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * rnd()})`; g.beginPath(); g.ellipse(x, z, 0.004 + 0.009 * rnd() ** 3, 0.004 + 0.005 * rnd(), rnd() * 3, 0, 7); g.fill(); } for (let i = 0; i < 46; i += 1) leaf(g, ...blown(rnd), 0.018 + 0.026 * rnd(), rnd); }, 15485863);
  const paper = layer('#000', (g, rnd) => { for (const m of MAIL) leaflet(g, m, rnd); }, 6700417);
  const out = new Uint8Array(W * H * 4); for (let k = 0; k < out.length; k += 4) { out[k] = thick[k]; out[k + 1] = lint[k]; out[k + 2] = crumbs[k]; out[k + 3] = paper[k]; } return out;
}
