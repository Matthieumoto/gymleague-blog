// Rivaux (PNJ) : 20 personnages fictifs à scores fixes, répartis le long du parcours. Jamais de vrais joueurs.
import { CHAPTER_KG, recordThreshold } from './story.js';

export const RIVAL_NAMES = Object.freeze([
  'Gaston Gainage', 'Mamie Fonte', 'Bob Biceps', 'Léa Levier', 'Capitaine Disque', 'Tonton Tractopelle',
  'Docteur Magnésie', 'Sergent Sueur', 'Ninja Haltère', 'Baron Barre', 'Zoé Zénith', 'Titan Tupperware',
  'Lady Lingot', 'Maître Marteau', 'Pépé Pompes', 'Roméo Raclette', 'Colonel Chrome', 'Impératrice Fonte',
  'Vulcain Vitesse', 'Le Grand Sigma',
]);

const ANCHORS = Object.freeze([60, ...CHAPTER_KG.slice(1), recordThreshold(30)]);

export const RIVALS = Object.freeze(RIVAL_NAMES.map((name, i) => {
  const lo = ANCHORS[Math.floor(i / 2)];
  const hi = ANCHORS[Math.floor(i / 2) + 1];
  const score = lo * (hi / lo) ** (i % 2 ? 0.7 : 0.3);
  return Object.freeze({ index: i, name, score });
}));

export const rivalsBeaten = (totalKg) => RIVALS.filter((r) => totalKg >= r.score).length;

// Classement : toi parmi les 20 rivaux (rang 1 = en tête).
export function ladder(totalKg) {
  const rank = RIVALS.length - rivalsBeaten(totalKg) + 1;
  return { rank, total: RIVALS.length + 1, next: RIVALS.find((r) => totalKg < r.score) ?? null };
}
