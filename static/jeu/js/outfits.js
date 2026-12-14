// Tenues du pratiquant : liste fermée, conditions de déblocage et choix. Pur, sans DOM ni three.js.
// Les conditions ne reposent que sur des valeurs qui ne reculent jamais (lieu atteint, rang à vie, Rebirths) :
// ni `kg` ni `seasonKg`, qu'un Rebirth remet à zéro. Pas de marque, pas de personnage : couleurs et motifs originaux.
import { GYM_STAGES } from './config.js';
import { rankFor, RANK_NAMES } from './ranks.js';

export const DEFAULT_OUTFIT = 'basique';

// Conditions : { kind: 'free' } | { kind: 'chapter', at: index de lieu } | { kind: 'rank', at: index de rang } | { kind: 'rebirth', at: nombre }.
// Rythme visé (joueur typique, tools/simulate-jeu.mjs) : 0, 3 min, ~4 h, 11 h 30, 17 h, 47 h 30.
const free = Object.freeze({ kind: 'free' });
const chapter = (at) => Object.freeze({ kind: 'chapter', at });
const rank = (at) => Object.freeze({ kind: 'rank', at });
const rebirth = (at) => Object.freeze({ kind: 'rebirth', at });
const days = (at) => Object.freeze({ kind: 'days', at }); // cases du calendrier réclamées, tous mois confondus

/* look : shirt (haut), trim (col, ourlet, liserés), shorts, stripe (liseré du short), sock, sockStripe (rayures, ou null),
   chest (bande sur la poitrine, ou null), cap / capBand (casquette, ou null), sleeves (manches courtes), sockHigh (chaussettes hautes),
   metal (0..1, effet métallique), shiny (parties réfléchissantes). */
const outfit = (def) => Object.freeze({ ...def, look: Object.freeze({ sockStripe: null, chest: null, cap: null, capBand: null, sleeves: false, sockHigh: false, metal: 0, shiny: Object.freeze([]), ...def.look }) });

export const OUTFITS = Object.freeze([
  outfit({
    id: 'basique', mult: 1, name: 'Basique', blurb: 'Le t-shirt gris du premier jour.', unlock: free,
    look: { shirt: '#9aa0a8', trim: '#6e747c', shorts: '#1f2f66', stripe: '#f4f4f2', sock: '#f4f4f2', sleeves: true },
  }),
  outfit({
    id: 'orange', mult: 2, name: 'Débardeur orange', blurb: 'Les couleurs de la maison, bien visibles.', unlock: chapter(1),
    look: { shirt: '#ff6a13', trim: '#b5430a', shorts: '#26272b', stripe: '#ff6a13', sock: '#f4f4f2' },
  }),
  outfit({
    id: 'oldschool', mult: 5, name: 'Old school', blurb: 'Débardeur blanc, short bleu, chaussettes hautes rayées.', unlock: rank(RANK_NAMES.indexOf('Titan')),
    look: { shirt: '#f4f4f2', trim: '#2b5fd0', shorts: '#2b5fd0', stripe: '#f4f4f2', sock: '#f4f4f2', sockStripe: '#d6362b', chest: '#2b5fd0', sockHigh: true },
  }),
  outfit({
    id: 'competition', mult: 10, name: 'Compétition', blurb: 'Un singlet bleu nuit, sobre, pour le plateau.', unlock: chapter(5),
    look: { shirt: '#14213d', trim: '#c9d3ea', shorts: '#14213d', stripe: '#c9d3ea', sock: '#f4f4f2', chest: '#c9d3ea' },
  }),
  outfit({
    id: 'nuit', mult: 25, name: 'Nuit', blurb: 'Tout noir, avec des bandes réfléchissantes et une casquette.', unlock: rebirth(5),
    look: {
      shirt: '#17181c', trim: '#2e3036', shorts: '#1b1c21', stripe: '#e9f1ff', sock: '#26272c', sockStripe: '#e9f1ff', chest: '#e9f1ff',
      cap: '#3a3d46', capBand: '#e9f1ff', sockHigh: true, shiny: ['stripe', 'sockStripe', 'chest', 'capBand'],
    },
  }),
  outfit({
    id: 'dore', mult: 100, name: 'Doré', blurb: 'De l’or de la tête aux chaussettes. Réservé aux légendes.', unlock: chapter(GYM_STAGES.length - 1),
    look: { shirt: '#e0b030', trim: '#f7e08a', shorts: '#e0b030', stripe: '#1d1d1f', sock: '#e0b030', sockStripe: '#1d1d1f', chest: '#1d1d1f', sockHigh: true, metal: 0.8 },
  }),
  outfit({
    id: 'flamme', mult: 3, name: 'Flamme', blurb: 'Rouge et jaune, pour les fidèles des premiers jours.', unlock: days(3),
    look: { shirt: '#e8341c', trim: '#ffc247', shorts: '#2a0f0b', stripe: '#ffc247', sock: '#e8341c', sockStripe: '#ffc247', chest: '#ffc247', sockHigh: true },
  }),
  outfit({
    id: 'glacier', mult: 10, name: 'Glacier', blurb: 'Bleu glace, une semaine de calendrier.', unlock: days(7),
    look: { shirt: '#9fe6ff', trim: '#ffffff', shorts: '#1b6fa8', stripe: '#ffffff', sock: '#ffffff', chest: '#ffffff', cap: '#1b6fa8', capBand: '#ffffff', metal: 0.3 },
  }),
  outfit({
    id: 'neon', mult: 50, name: 'Néon', blurb: 'Rose et vert fluo, deux semaines de calendrier.', unlock: days(14),
    look: { shirt: '#ff2d8a', trim: '#39ff88', shorts: '#14141a', stripe: '#39ff88', sock: '#14141a', sockStripe: '#ff2d8a', chest: '#39ff88', sockHigh: true, shiny: ['stripe', 'chest', 'sockStripe'] },
  }),
  outfit({
    id: 'galaxie', mult: 1000, name: 'Galaxie', blurb: 'Violet étoilé, pour un calendrier entier.', unlock: days(28),
    look: { shirt: '#3b1d73', trim: '#b88cff', shorts: '#1a0f38', stripe: '#6fe3ff', sock: '#3b1d73', sockStripe: '#6fe3ff', chest: '#b88cff', cap: '#1a0f38', capBand: '#6fe3ff', sockHigh: true, metal: 0.5, shiny: ['stripe', 'sockStripe', 'chest', 'capBand'] },
  }),
]);

export const OUTFIT_IDS = Object.freeze(OUTFITS.map((o) => o.id));

export const outfitById = (id) => (typeof id === 'string' ? OUTFITS.find((o) => o.id === id) ?? null : null);

const MET = {
  free: () => true,
  chapter: (s, at) => s.stage >= at,
  rank: (s, at) => rankFor(s.totalKg).index >= at,
  rebirth: (s, at) => s.rebirths >= at,
  days: (s, at) => (s.calendar?.total ?? 0) >= at,
};

export function isOutfitUnlocked(state, id) {
  const o = outfitById(id);
  return o !== null && MET[o.unlock.kind](state, o.unlock.at);
}

// Multiplicateur de production de la tenue portée (1 si elle est inconnue ou verrouillée).
export const outfitMult = (state) => (isOutfitUnlocked(state, state.outfit) ? outfitById(state.outfit).mult : 1);

export const unlockedOutfitIds = (state) => OUTFIT_IDS.filter((id) => isOutfitUnlocked(state, id));

// Tenues débloquées qui ne sont pas dans `known` (Set ou tableau d'identifiants), dans l'ordre de la liste.
export function newlyUnlockedOutfits(known, state) {
  const seen = new Set(known);
  return OUTFITS.filter((o) => !seen.has(o.id) && isOutfitUnlocked(state, o.id));
}

// Tenues débloquées que le joueur n'a pas encore vues dans la fenêtre « Tenues » (pastille de la bulle).
export function unseenOutfits(state) {
  const seen = new Set(state.outfitsSeen ?? []);
  return unlockedOutfitIds(state).filter((id) => !seen.has(id));
}

// Toutes les tenues débloquées passent en « vues » ; même état si rien ne change.
export function markOutfitsSeen(state) {
  if (unseenOutfits(state).length === 0) return state;
  return Object.freeze({ ...state, outfitsSeen: Object.freeze(unlockedOutfitIds(state)) });
}

// Condition affichée sur la carte d'une tenue verrouillée.
export function unlockText(o) {
  const { kind, at } = o.unlock;
  if (kind === 'chapter') return `Atteindre le lieu : ${GYM_STAGES[at]}`;
  if (kind === 'rank') return `Atteindre le rang ${RANK_NAMES[at]}`;
  if (kind === 'rebirth') return `Faire ${at} Rebirths`;
  if (kind === 'days') return `Réclamer ${at} cases du calendrier`;
  return 'Disponible dès le départ';
}

// Un choix refusé (inconnue, verrouillée, déjà portée) renvoie le même état.
export function chooseOutfit(state, id) {
  if (!isOutfitUnlocked(state, id) || state.outfit === id) return state;
  return Object.freeze({ ...state, outfit: id });
}

// Pour la sauvegarde : l'identifiant s'il est connu et débloqué, sinon la tenue par défaut.
export const validOutfit = (state, id) => (isOutfitUnlocked(state, id) ? id : DEFAULT_OUTFIT);
