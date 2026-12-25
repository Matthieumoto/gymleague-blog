// Le temps qui file quand rien n'attend le joueur : à quelle allure, et jusqu'où l'on peut aller sans rien lui faire manquer. Chaque seconde de jeu est
// simulée comme d'habitude (Game.advance) : même partie, mêmes tirages. Rien ici n'est sauvegardé ni ne change la partie.
import { CFG } from '../data/config.js';
import { curtainFrom, firstArrival } from './evening.js';
import { covered } from './duty.js';
import { loadState } from './state.js';

const { rush: R, speeds } = CFG;
const AT_DESK = Object.freeze(['counter_wait', 'counter_return']);
// Quelqu'un est au comptoir, ou en route vers lui. Un abonné, lui, va à la borne ; un caissier s'occupe des autres.
export const someoneComing = (state) => Object.values(state.visitors).some((v) => (AT_DESK.includes(v.state) || (v.state === 'approach' && !v.member)) && !covered(state, v));

// Éclaireur : une copie de la partie, jouée un peu en avance. La simulation est sans hasard caché : ce qu'il voit arrivera, à la seconde près, tant que
// le joueur ne commande rien (forget). step(état) : une seconde de jeu ; needs(état) : quelque chose attend le joueur.
export function createScout({ step, needs, copy = (state) => loadState(JSON.stringify({ ...state, pendingEvents: [] })) }) {
  let ahead = null; let found = false;
  return {
    // Secondes de jeu sûres devant la partie : rien n'attendra le joueur avant. Un petit bout de chemin par appel.
    look(state) {
      if (!ahead || ahead.day !== state.day || ahead.t < state.t) { ahead = copy(state); found = needs(ahead); }
      for (let n = 0; !found && n < R.stride && ahead.t - state.t < R.ahead; n += 1) { step(ahead); found = needs(ahead); }
      return ahead.t - state.t;
    },
    forget() { ahead = null; found = false; },
  };
}

// Allure à ne pas dépasser (s de jeu par s réelle) pour que la journée dure au moins CFG.lull.floor secondes réelles (CFG.open) : ce qu'il reste
// d'ici l'heure du rideau, réparti sur le temps qu'il manque. spent : secondes réelles déjà passées aujourd'hui.
export function evenPace(state, spent) {
  const due = CFG.lull.floor + 1 - spent; return due <= 0 ? Infinity : Math.max(0, curtainFrom(state) - state.t) / due;
}
// Partie rechargée en pleine soirée : le temps réel qui a au moins passé aujourd'hui. L'allure n'est jamais descendue sous la normale et les sauts d'heure
// gardent de quoi finir la journée : ce qui reste, joué à l'allure normale, complète toujours la durée minimale.
export const spentAtLeast = (state) => (state.day < 2 || !Array.isArray(state.schedule) ? 0 : Math.max(0, CFG.lull.floor - Math.max(0, curtainFrom(state) - state.t) / speeds.normal));

// Longue attente : même en filant, elle durerait trop. L'heure défile alors comme le premier soir (sim/lull.js), jusqu'à un peu avant ce qui demande le
// joueur (un abonné entre sans lui), et toujours assez tôt pour que le reste de la journée dure ce qu'il faut. { from, to, first } en secondes de jeu,
// ou null ; first : personne n'est encore venu, l'heure va aussi loin que la journée le permet à l'allure normale.
export function longWait(state, far, played) {
  const first = state.t < (firstArrival(state) ?? 0); const owed = Math.max(0, CFG.lull.floor + 1 - played) * (first ? speeds.normal : R.keep); const to = Math.min(state.t + far - R.before, owed > 0 ? curtainFrom(state) - owed : Infinity);
  return (to - state.t) / Math.min(R.rate, evenPace(state, played)) >= R.long ? Object.freeze({ from: state.t, to, first }) : null;
}

// Temps réel d'avance (s) : ce que le joueur a passé en plus de la durée minimale d'une journée (ménage, série, PC, caisse, carnet, absence) reste acquis
// aux suivantes, qui peuvent alors filer davantage. En cumul, le compte de lull.floor secondes par journée tient toujours. real : s réelles de la journée finie.
export const carryOver = (bank, real) => Math.min(R.bank, Math.max(0, bank + real - CFG.lull.floor));

// Allure de l'image suivante. pace : la précédente ; far : secondes de jeu sûres ; limit : evenPace ; base : allure choisie par le joueur. Elle monte en
// CFG.rush.up s, redescend en down s, et a retrouvé la base lead secondes de jeu avant ce qui arrive.
export function rushPace(pace, { dt, far, limit, base = speeds.normal }) {
  const from = Math.max(pace, base); const brake = R.lead + ((from + base) / 2) * R.down; const go = far > (from > base ? brake : R.least);
  const want = go ? Math.max(base, Math.min(R.rate, limit)) : base; const step = ((R.rate - base) / (want > from ? R.up : R.down)) * dt;
  const next = want > from ? Math.min(want, from + step) : Math.max(want, from - step);
  return dt > 0 ? Math.max(base, Math.min(next, (far - R.lead) / dt)) : next;
}
