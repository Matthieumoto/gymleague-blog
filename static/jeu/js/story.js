// Histoire : 10 chapitres (= les 10 lieux de la scène), puis une phase infinie de « Records du monde ».
import { GYM_STAGES, LAST_STAGE } from './config.js';

// kg à vie nécessaires pour entrer dans chaque chapitre (réglés avec tools/simulate-jeu.mjs).
export const CHAPTER_KG = Object.freeze([0, 1.7e6, 7.6e7, 9e9, 2.8e11, 1.9e12, 3.2e13, 3e15, 4.5e18, 7e19]);

const TEXTS = Object.freeze([
  'Un garage, une barre, un vieux banc récupéré sur un trottoir. Le voisin passe en riant : « Tu vas t\'abîmer le dos ! » Toi, tu serres les poings : tout commence ici.',
  'Le gérant te prête un casier. Les habitués te regardent pousser, certains hochent la tête. Pour la première fois, quelqu\'un te demande ton programme.',
  'Le club t\'offre un maillot et un créneau le samedi. Un entraîneur te corrige l\'angle des coudes, et ta barre devient plus droite que ta timidité.',
  'Des lumières douces, du chrome partout, un coach qui connaît ton prénom. Ici, on ne s\'excuse plus de prendre de la place.',
  'Capteurs de vitesse, magnésie, analyse vidéo : chaque millimètre de la barre est mesuré. Tu découvres que la patience se planifie aussi.',
  'Trois juges, trois lampes, un plateau silencieux. Tu attends le signal, et ta première barre validée sonne comme une promesse.',
  'Les drapeaux, le tableau d\'affichage, ton nom en grandes lettres lumineuses. Tu n\'es plus un espoir local : on te cite parmi les favoris.',
  'Un portique de projecteurs, des écrans géants, des adversaires venus de vingt pays. Le niveau monte, et toi aussi, kilo après kilo.',
  'L\'arène est immense, la lumière dorée. Tu poses les mains, tu respires, et le monde entier retient son souffle sur ta barre.',
  'Le hall de marbre t\'attendait depuis toujours. Les statues dorées de tes aînés te regardent. Il reste une seule question : jusqu\'où peut aller une barre ?',
]);

export const CHAPTERS = Object.freeze(GYM_STAGES.map((name, index) => Object.freeze({
  index, name, kg: CHAPTER_KG[index], text: TEXTS[index],
})));

export function chapterFor(totalKg) {
  const safe = Number.isFinite(totalKg) && totalKg > 0 ? totalKg : 0;
  let index = 0;
  CHAPTER_KG.forEach((kg, i) => { if (safe >= kg) index = i; });
  return index;
}

// Records du monde (après le Panthéon) : le n-ième demande RECORD_FIRST_KG × n ** RECORD_POWER kg à vie.
export const RECORD_FIRST_KG = 2e20;
export const RECORD_POWER = 2.2;

export function recordThreshold(n) {
  if (!Number.isInteger(n) || n < 1) return CHAPTER_KG[LAST_STAGE];
  return RECORD_FIRST_KG * n ** RECORD_POWER;
}

const MAX_SAFE_RECORDS = 2 ** 40; // au-delà, n + 1 n'est plus représentable de façon fiable

export function recordsFor(totalKg) {
  if (!(totalKg >= RECORD_FIRST_KG)) return 0;
  const guess = Math.floor((totalKg / RECORD_FIRST_KG) ** (1 / RECORD_POWER));
  if (!Number.isFinite(guess) || guess >= MAX_SAFE_RECORDS) return MAX_SAFE_RECORDS;
  let n = Math.max(1, guess);
  for (let i = 0; i < 4 && recordThreshold(n + 1) <= totalKg; i += 1) n += 1; // corrige l'erreur d'arrondi de la puissance
  for (let i = 0; i < 4 && n > 0 && recordThreshold(n) > totalKg; i += 1) n -= 1;
  return n;
}

const PLACES = ['sur le plateau central', 'devant les caméras', 'sous les projecteurs', 'dans un silence total',
  'à la dernière tentative', 'sans même s\'échauffer', 'au petit matin', 'sous les applaudissements des statues',
  'avec un sourire en coin', 'les yeux fermés', 'après une nuit blanche', 'pour la beauté du geste'];
const FEATS = ['la barre plie mais ne rompt pas', 'le jury relit le règlement', 'les disques chantent en chœur',
  'le sol de marbre vibre', 'ton coach en lâche son chrono', 'les lampes des juges clignotent d\'admiration',
  'la magnésie forme un nuage doré', 'les anciens records changent de vitrine', 'ton nom s\'ajoute au mur des légendes',
  'le tableau d\'affichage manque de chiffres', 'les trophées de l\'étagère tremblent', 'l\'aura te précède de trois pas'];

// Ligne d'histoire générée, déterministe : le record n donne toujours la même phrase.
export function recordBeat(n) {
  const safe = Math.max(1, Math.floor(Number.isFinite(n) ? n : 1));
  const place = PLACES[(safe * 5 + 3) % PLACES.length];
  const feat = FEATS[(safe * 7 + Math.floor(safe / 12)) % FEATS.length];
  return `${place[0].toUpperCase()}${place.slice(1)}, ${feat}.`;
}

export const recordTitle = (n) => `Record du monde n° ${n}`;

// Prochain objectif : chapitre suivant, ou record suivant.
export function nextGoal(totalKg, stage = chapterFor(totalKg), records = recordsFor(totalKg)) {
  const safe = Number.isFinite(totalKg) && totalKg > 0 ? totalKg : 0;
  const isChapter = stage < LAST_STAGE;
  const kg = isChapter ? CHAPTER_KG[stage + 1] : recordThreshold(records + 1);
  const from = isChapter ? CHAPTER_KG[stage] : (records > 0 ? recordThreshold(records) : CHAPTER_KG[LAST_STAGE]);
  const label = isChapter ? `Chapitre ${stage + 2} : ${GYM_STAGES[stage + 1]}` : recordTitle(records + 1);
  return { kind: isChapter ? 'chapter' : 'record', label, kg, remaining: Math.max(0, kg - safe), progress: Math.min(1, Math.max(0, (safe - from) / (kg - from))) };
}
