// Surveille les images par seconde en jeu, partie pure : si elles restent basses, dit une seule fois qu'on peut baisser la qualité.
export const SLOW_FPS = 40;
export const SLOW_SEC = 5;
const WINDOW = 1;                    // s : durée d'une mesure
const GAP = 2;                       // s : au-delà, la page était cachée, pas lente

// sample(dt, { playing, quality }) à chaque image : vrai une seule fois, quand la proposition doit être faite.
export function createFpsWatch() {
  let frames = 0; let time = 0; let slow = 0; let said = false; const reset = () => { frames = 0; time = 0; };
  return { sample(dt, { playing = false, quality = 'moyen' } = {}) {
    if (said) return false; if (!playing || quality === 'bas' || !(dt >= 0) || dt > GAP) { reset(); slow = 0; return false; }
    frames += 1; time += dt; if (time < WINDOW) return false;
    slow = frames / time < SLOW_FPS ? slow + time : 0; reset(); if (slow < SLOW_SEC) return false;
    said = true; return true;
  } };
}
