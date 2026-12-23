// Élan et saut du joueur, image par image : fonctions pures, temps réel en paramètre. Le saut ne change que la hauteur des yeux : les collisions au sol
// restent celles de la marche, on ne monte donc sur rien et l'on ne traverse rien. Rien de tout cela n'est sauvegardé.
export const PACE = Object.freeze({ start: 16, stop: 22, air: 5 });      // m/s² : partir, s'arrêter, se diriger en l'air
export const JUMP = Object.freeze({ height: 0.45, time: 0.55 });         // m, s
const GIVE = Object.freeze({ depth: 0.045, time: 0.22 });                // m, s : les genoux plient à la réception

// vx, vz : vitesse (m/s) ; air : s depuis l'appel, null au sol ; give : s depuis la réception, null quand les genoux sont tendus.
export const STILL = Object.freeze({ vx: 0, vz: 0, air: null, give: null });
export const grounded = (m) => m.air === null;
export const jump = (m) => (grounded(m) ? Object.freeze({ ...m, air: 0, give: null }) : m);
// Hauteur des yeux au-dessus de la normale (m) ; room : place au-dessus de la tête (headroom).
export function lift({ air, give }, room = Infinity) {
  if (air !== null) { const k = air / JUMP.time; return Math.min(room, 4 * JUMP.height * k * (1 - k)); }
  return give === null ? 0 : -GIVE.depth * Math.sin((Math.PI * give) / GIVE.time);
}

// Sous une porte, on saute moins haut : l'œil reste sous le linteau. La place se réduit en approchant, sans à-coup. openings : ouvertures du plan
// ({ x0, x1, z0, z1, y1 }) ; eye : hauteur des yeux debout. Au pied d'un muret ou loin de tout : aucune limite.
const LINTEL = Object.freeze({ gap: 0.15, near: 0.3, far: 0.9 });      // m : sous le linteau ; l'œil est dessous ; il en est loin
export function headroom(openings, { x, z }, eye) {
  let room = Infinity;
  for (const o of openings) {
    if (o.y1 < eye) continue; const d = Math.hypot(Math.max(o.x0 - x, 0, x - o.x1), Math.max(o.z0 - z, 0, z - o.z1)); if (d >= LINTEL.far) continue;
    const low = Math.max(0, o.y1 - LINTEL.gap - eye); room = Math.min(room, low + Math.max(0, JUMP.height - low) * Math.max(0, (d - LINTEL.near) / (LINTEL.far - LINTEL.near)));
  }
  return room;
}

// Vitesse après dt, vers la vitesse voulue { x, z, moving }. En l'air, touches relâchées : l'élan reste.
export function push(m, want, dt) {
  if (!grounded(m) && !want.moving) return m; const dx = want.x - m.vx; const dz = want.z - m.vz; const gap = Math.hypot(dx, dz); const most = (grounded(m) ? (want.moving ? PACE.start : PACE.stop) : PACE.air) * dt;
  const k = gap <= most ? 1 : most / gap; return Object.freeze({ ...m, vx: m.vx + dx * k, vz: m.vz + dz * k });
}
// Ce que les solides laissent de l'élan : asked, déplacement voulu ; got, déplacement obtenu.
export function brake(m, asked, got, dt) {
  if (!(dt > 0) || Math.hypot(asked.x - got.x, asked.z - got.z) < 1e-6) return m; const top = Math.hypot(m.vx, m.vz); const v = Math.hypot(got.x, got.z) / dt; const k = v > top ? top / v : 1; return Object.freeze({ ...m, vx: (got.x / dt) * k, vz: (got.z / dt) * k });
}
// Le temps passe en l'air ou à la réception. soft : aucune secousse (balancement coupé, animations réduites). Rend { motion, landed }.
export function settle(m, dt, { soft = false } = {}) {
  if (!grounded(m)) { const air = m.air + dt; const landed = air >= JUMP.time - 1e-9; return { motion: Object.freeze({ ...m, air: landed ? null : air, give: landed && !soft ? 0 : null }), landed }; }
  if (m.give === null) return { motion: m, landed: false }; const give = m.give + dt; return { motion: Object.freeze({ ...m, give: give >= GIVE.time ? null : give }), landed: false };
}
