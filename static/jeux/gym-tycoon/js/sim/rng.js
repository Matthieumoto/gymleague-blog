// Aléatoire déterministe (mulberry32). L'état entier est stocké dans la sauvegarde : mêmes entrées, mêmes résultats après rechargement.
export function nextFloat(state) {
  state.rng = (state.rng + 0x6d2b79f5) >>> 0;
  let t = state.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const nextInt = (state, min, max) => min + Math.floor(nextFloat(state) * (max - min + 1));
export const pick = (state, list) => list[Math.floor(nextFloat(state) * list.length)];
