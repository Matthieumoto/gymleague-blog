// Compteurs du tapis et du vélo pendant une série du héros, partie pure : ce que la dalle affiche, compté en secondes réelles. L'allure de l'animation
// (ui/trainctl.js, rate) est bornée pour rester belle ; la vitesse affichée, elle, est celle qu'on a choisie, atteinte en montée douce.
const RUN_KMH = 2.411 * 3.6; const TURN_SEC = 0.85; const WATT = 1.6;      // vitesse de la foulée et tour de pédale des animations, à l'allure 1
const EASE = 1.6;                                                           // 1/s : montée vers la vitesse choisie
export const STILL = Object.freeze({ speed: 0, distance: 0, time: 0 });     // km/h, m, s
export const RUN_RATE = 1 / RUN_KMH;                                        // allure pour 1 km/h

// g : relevé d'avant ; dt : s ; load : vitesse choisie, km/h ; going : la série est en cours ; rate : allure de l'animation (au repos, le tapis marche).
export function stepGauge(g, { dt, load, going, rate }) {
  const want = going ? load : Math.min(load, rate * RUN_KMH); const next = g.speed + (want - g.speed) * (1 - Math.exp(-EASE * dt)); const speed = Math.abs(want - next) < 0.05 ? want : next;
  return Object.freeze({ speed, distance: g.distance + (speed / 3.6) * dt, time: g.time + (going ? dt : 0) });
}
// Ce que la dalle reçoit (ui/screens.js) : arrondi, pour ne la redessiner que quand un chiffre change.
export const readingOf = (def, g, rate) => (def === 'treadmill'
  ? { speed: Math.round(g.speed * 10) / 10, distance: Math.round(g.distance / 10) / 100, time: Math.floor(g.time) }
  : { cadence: Math.round((60 / TURN_SEC) * rate), power: Math.round((60 / TURN_SEC) * rate * WATT), time: Math.floor(g.time) });
