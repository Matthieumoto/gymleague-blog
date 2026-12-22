// Cache borné par famille de clés : le moins récemment servi part le premier. Fonctions pures sur une Map gardée par l'appelant.
// Sert aux visages rendus par ui/thumbs.js : de nouvelles personnes arrivent chaque jour, la mémoire ne doit pas suivre.

// La clé passe en fin de file, la plus récente.
export function touch(cache, key) {
  if (!cache.has(key)) return cache;
  const entry = cache.get(key); cache.delete(key); cache.set(key, entry);
  return cache;
}
// Clés à libérer pour ne garder que max entrées parmi celles que counts(clé, entrée) retient, de la plus ancienne à la plus récente.
export function overflow(cache, max, counts = () => true) {
  const kept = [...cache].filter(([k, e]) => counts(k, e)).map(([k]) => k);
  return kept.slice(0, Math.max(0, kept.length - max));
}
