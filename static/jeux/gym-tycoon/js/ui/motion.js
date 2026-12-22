// Animations réduites demandées par le système (prefers-reduced-motion), relues à chaque appel : le réglage peut changer en jeu.
export function createStill(win = globalThis.window) {
  const q = win?.matchMedia?.('(prefers-reduced-motion: reduce)');
  return () => Boolean(q?.matches);
}
