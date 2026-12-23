// L'adresse : où relâcher, répétition par répétition. La zone change de place (la descente dure plus ou moins longtemps) et de taille ; plus le joueur a
// fait de séries, plus elle bouge et plus elle se resserre. À l'intérieur d'une série aussi, la fin demande plus que le début. Aucun tirage : la suite
// se déduit du nombre de séries faites et de la machine, rien n'entre dans la sauvegarde.
import { REPS, SKILL, TIGHT, AIM, RING_SIZE } from '../data/training.js';

const F = Object.freeze;
const frac = (v) => v - Math.floor(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const cents = (v) => Math.round(v * 1000) / 1000;
const saltOf = (def) => [...def].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

// Palier d'adresse (rang dans SKILL) d'après les séries faites en tout.
export const skillOf = (series) => SKILL.reduce((level, s, i) => ((Number.isFinite(series) ? series : 0) >= s.from ? i : level), 0);

// Un cercle parcouru par grands pas : deux répétitions de suite ne tombent jamais au même endroit de l'écran.
function spotOf(salt, i, roam) {
  const turn = (salt * 0.3819660113 + i * 0.3819660113) * 2 * Math.PI; const far = 0.7 + 0.3 * frac(salt * 0.4142135624 + i * 0.7320508076); const [least, most] = RING_SIZE;
  const size = 1 + (least + (most - least) * frac(salt * 0.2360679775 + i * 0.6180339887) - 1) * roam; return F({ x: cents(Math.cos(turn) * far * roam), y: cents(Math.sin(turn) * far * roam), size: cents(size) });
}

// Deux suites qui se répartissent sans jamais retomber deux fois de suite au même endroit (pas irrationnels) : l'une place la zone, l'autre la taille.
// Rend REPS fois { tempo, window, span, tight, spot } : span, durée d'un tour d'anneau, la même pour toute la série ; tight : zone étroite, à fêter ;
// spot : place du rond à l'écran, x et y de -1 à 1 autour du centre, et sa taille.
export function aimsOf(exercise, window, series = 0) {
  const { sway, small, large, near, roam } = SKILL[skillOf(series)]; const { tempo } = exercise; const salt = saltOf(exercise.def) + (Number.isFinite(series) ? series : 0);
  const span = cents(tempo.down * (1 + sway) + window.presque * Math.max(1, large) + AIM.rest);
  return F(Array.from({ length: REPS }, (_, i) => {
    const effort = AIM.start + (1 - AIM.start) * (i / (REPS - 1)); const place = frac(salt * 0.7548776662 + i * 0.6180339887) * 2 - 1; const size = frac(salt * 0.5698402910 + i * 0.7548776662);
    const down = cents(tempo.down * (1 + sway * effort * place)); const wide = 1 + ((small + (large - small) * size) - 1) * effort;
    const juste = cents(clamp(window.juste * wide, AIM.juste, down - AIM.early - AIM.around)); const presque = cents(clamp(window.presque * wide * near, juste + AIM.around, down - AIM.early));
    return F({ tempo: F({ down, up: tempo.up }), window: F({ juste, presque }), span, tight: wide < TIGHT, spot: spotOf(salt, i, roam) });
  }));
}
