// Heure de la rue, partie pure (aucun Three.js) : de 17 h, soleil bas sur les façades, à 20 h, nuit et lampadaires.
// Chaque réglage est une courbe entre des heures repères. Couleurs en lumière linéaire, 1 = surface blanche en pleine lumière du ciel.

export const HOURS = Object.freeze({ min: 17, max: 20 });

const key = (hour, o) => Object.freeze({ hour, ...o });
// mirror : force du reflet de la salle dans la vitre (dehors, il fait bien plus clair que dedans avant la nuit).
// sky, sun, lamps, shops : force et couleur des quatre éclairages précalculés. lit : part des fenêtres allumées. glow : éclat des lanternes.
// dusk : part du ciel de crépuscule ; skyGain : son éclat ; zenith et horizon : ciel vu dans les reflets ; haze : brume (couleur et densité par mètre).
const KEYS = Object.freeze([
  key(17, { mirror: 0.36, sky: [1.17, 1.24, 1.38], sun: [2.02, 1.58, 1.08], lamps: [0, 0, 0], shops: [0.5, 0.45, 0.38], lit: 0.02, glow: 0, dusk: 0, skyGain: [1, 1, 1], zenith: [0.20, 0.34, 0.60], horizon: [0.72, 0.74, 0.76], haze: [0.62, 0.65, 0.70], density: 0.0046 }),
  key(17.75, { mirror: 0.55, sky: [0.96, 0.97, 1.08], sun: [1.40, 0.94, 0.54], lamps: [0, 0, 0], shops: [0.6, 0.54, 0.45], lit: 0.08, glow: 0, dusk: 0.35, skyGain: [0.92, 0.88, 0.86], zenith: [0.16, 0.24, 0.46], horizon: [0.74, 0.62, 0.55], haze: [0.60, 0.55, 0.55], density: 0.0052 }),
  key(18.25, { mirror: 0.78, sky: [0.62, 0.61, 0.73], sun: [0.40, 0.22, 0.11], lamps: [0.19, 0.14, 0.085], shops: [0.8, 0.71, 0.59], lit: 0.2, glow: 0.35, dusk: 0.9, skyGain: [0.86, 0.78, 0.78], zenith: [0.10, 0.14, 0.30], horizon: [0.58, 0.42, 0.42], haze: [0.44, 0.37, 0.42], density: 0.0058 }),
  key(18.5, { mirror: 0.9, sky: [0.52, 0.52, 0.66], sun: [0.09, 0.045, 0.025], lamps: [0.60, 0.44, 0.265], shops: [0.9, 0.80, 0.67], lit: 0.32, glow: 0.8, dusk: 1, skyGain: [0.70, 0.62, 0.68], zenith: [0.07, 0.10, 0.24], horizon: [0.44, 0.32, 0.36], haze: [0.31, 0.27, 0.34], density: 0.0062 }),
  key(19, { mirror: 1, sky: [0.17, 0.19, 0.31], sun: [0, 0, 0], lamps: [0.92, 0.68, 0.41], shops: [1.0, 0.89, 0.74], lit: 0.52, glow: 1, dusk: 1, skyGain: [0.25, 0.27, 0.40], zenith: [0.022, 0.035, 0.10], horizon: [0.13, 0.12, 0.18], haze: [0.10, 0.10, 0.155], density: 0.0066 }),
  key(19.5, { mirror: 1, sky: [0.066, 0.079, 0.145], sun: [0, 0, 0], lamps: [1.06, 0.785, 0.475], shops: [1.0, 0.89, 0.74], lit: 0.62, glow: 1, dusk: 1, skyGain: [0.075, 0.095, 0.18], zenith: [0.008, 0.013, 0.042], horizon: [0.045, 0.045, 0.075], haze: [0.046, 0.046, 0.066], density: 0.0068 }),
  key(20, { mirror: 1, sky: [0.040, 0.050, 0.098], sun: [0, 0, 0], lamps: [1.10, 0.815, 0.49], shops: [0.95, 0.85, 0.71], lit: 0.68, glow: 1, dusk: 1, skyGain: [0.032, 0.043, 0.09], zenith: [0.004, 0.007, 0.024], horizon: [0.03, 0.03, 0.048], haze: [0.034, 0.033, 0.045], density: 0.007 }),
]);

const mix = (a, b, t) => (Array.isArray(a) ? a.map((v, i) => v + (b[i] - v) * t) : a + (b - a) * t);
const clampHour = (h) => (Number.isFinite(h) ? Math.min(HOURS.max, Math.max(HOURS.min, h)) : HOURS.min);

// Réglages de l'heure demandée (décimale : 18,5 = 18 h 30) ; hors des bornes, l'heure la plus proche.
export function streetLight(hour) {
  const h = clampHour(hour); const i = Math.max(1, KEYS.findIndex((k) => k.hour >= h)); const a = KEYS[i - 1]; const b = KEYS[i]; const t = (h - a.hour) / (b.hour - a.hour);
  const out = Object.fromEntries(Object.keys(a).filter((k) => k !== 'hour').map((k) => [k, mix(a[k], b[k], t)]));
  return Object.freeze({ ...out, hour: h });
}

// Lumière du jour à donner à la salle : force relative de la lampe qui passe par la vitrine et couleur (1 = plein jour du labo).
const ROOM = Object.freeze([[17, 0.82, 0xffe9cf], [17.75, 0.5, 0xffd3a6], [18.25, 0.2, 0xd9cfe0], [18.5, 0.12, 0xb4bfe2], [19, 0.045, 0x9aabdc], [19.5, 0.015, 0x8fa0d4], [20, 0, 0x8fa0d4]]);
const channels = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
export function roomDaylight(hour) {
  const h = clampHour(hour); const i = Math.max(1, ROOM.findIndex((k) => k[0] >= h)); const [a, b] = [ROOM[i - 1], ROOM[i]]; const t = (h - a[0]) / (b[0] - a[0]);
  const [r, g, v] = mix(channels(a[2]), channels(b[2]), t).map(Math.round);
  return Object.freeze({ intensity: mix(a[1], b[1], t), color: (r << 16) | (g << 8) | v });
}
