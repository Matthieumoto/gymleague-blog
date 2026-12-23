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

// Tirage à part : un nombre entier tiré d'un texte (graine, jour, qui…), sans jamais toucher à state.rng. Mêmes entrées, même nombre.
export function hashOf(...parts) {
  let h = 2166136261;
  for (const c of parts.join('|')) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
// Dé à part, à donner à nextFloat, nextInt ou pick à la place de l'état.
export const sideDice = (...parts) => ({ rng: hashOf(...parts) });
