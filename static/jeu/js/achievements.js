// Succès : conditions déclaratives (statistique ≥ seuil), chacun donne un petit bonus permanent de gains.
import { UPGRADES, CRIT_ACHIEVEMENT_CHANCE } from './config.js';
import { formatKg, formatTrophies } from './format.js';

const nice = (n) => (n < 10000 ? String(n) : formatKg(n));
const upName = (id) => UPGRADES.find((u) => u.id === id)?.name ?? id;

// Textes de condition : une phrase par statistique.
const DESCRIBE = Object.freeze({
  reps: (n) => `Faire ${nice(n)} rep${n > 1 ? 's' : ''} au total`,
  manualReps: (n) => `Pousser ${nice(n)} fois toi-même`,
  bar: (n) => `Charger la barre à ${nice(n)} kg`,
  totalKg: (n) => `Soulever ${nice(n)} kg au total`,
  stage: (n) => `Atteindre le chapitre ${n + 1}`,
  records: (n) => `Battre ${n} record${n > 1 ? 's' : ''} du monde`,
  rebirths: (n) => `Faire ${n} Rebirth${n > 1 ? 's' : ''}`,
  trophies: (n) => `Posséder ${formatTrophies(n)}`,
  crits: (n) => `Réussir ${nice(n)} critiques`,
  golden: (n) => `Attraper ${n} haltère${n > 1 ? 's' : ''} bonus`,
  quests: (n) => `Terminer ${n} quêtes`,
  playMinutes: (n) => `Jouer ${nice(n)} minutes`,
  count: (n) => `Débloquer ${n} autres succès`,
  crates: (n) => `Ouvrir ${n} caisse${n > 1 ? 's' : ''}`,
  spins: (n) => `Tourner la roue ${n} fois`,
  days: (n) => `Réclamer ${n} case${n > 1 ? 's' : ''} du calendrier`,
  perks: (n) => `Acheter ${n} bonus à achat unique en une saison`,
});

const def = (id, name, stat, min, bonus = 1) => {
  const level = stat.startsWith('level:') ? stat.slice(6) : null;
  const description = level ? `Atteindre le niveau ${min} en ${upName(level)}` : DESCRIBE[stat](min);
  return Object.freeze({ id, name, stat, min, bonus, description });
};

export const ACHIEVEMENTS = Object.freeze([
  def('rep-1', 'Première rep', 'reps', 1), def('rep-1k', 'Série marathon', 'reps', 1e3), def('rep-10k', 'Habitué', 'reps', 1e4),
  def('rep-100k', 'Machine', 'reps', 1e5, 2), def('rep-1m', 'Infatigable', 'reps', 1e6, 2),
  def('clic-500', 'Main leste', 'manualReps', 500), def('clic-5k', "Poignet d'acier", 'manualReps', 5e3),
  def('clic-50k', 'Doigts de fer', 'manualReps', 5e4, 2),
  def('barre-100', 'Cent kilos', 'bar', 100), def('barre-300', 'Costaud', 'bar', 300), def('barre-520', 'Barre pleine', 'bar', 520, 2),
  def('kg-1e3', 'Une tonne', 'totalKg', 1e3),
  def('kg-1e7', 'Poids de la tour Eiffel', 'totalKg', 1e7), def('kg-6e9', 'Poids de la Grande Pyramide', 'totalKg', 6e9),
  def('kg-1e12', 'Un milliard de tonnes', 'totalKg', 1e12, 2), def('kg-1e18', 'Montagne de fonte', 'totalKg', 1e18, 2),
  def('coach-1', 'Premier coach', 'level:coach', 1), def('pre-20', "Plein d'énergie", 'level:pre', 20),
  def('muscles-27', 'Colosse', 'level:muscles', 27, 2), def('gear-5', 'De pied en cap', 'level:gear', 5, 2),
  def('academy-10', "Directeur d'académie", 'level:academy', 10),
  def('chap-3', 'Salle premium', 'stage', 3), def('chap-6', 'Favori national', 'stage', 6),
  def('chap-9', 'Entré au Panthéon', 'stage', 9, 3),
  def('rec-1', 'Record du monde', 'records', 1, 2), def('rec-25', 'Habitué des records', 'records', 25, 2),
  def('reb-1', 'Renaissance', 'rebirths', 1),
  def('reb-15', 'Phénix', 'rebirths', 15, 2), def('reb-50', 'Éternel recommencement', 'rebirths', 50, 3),
  def('crit-1', 'Coup de foudre', 'crits', 1),
  def('crit-1k', 'Pluie de critiques', 'crits', 1000, 2),
  def('gold-1', 'Haltère bonus', 'golden', 1), def('gold-25', 'Chasseur d\'or', 'golden', 25, 2),
  def('quest-10', 'Chasseur de quêtes', 'quests', 10),
  def('time-1h', 'Une heure de fonte', 'playMinutes', 60), def('time-10h', 'Dix heures de fonte', 'playMinutes', 600),
  def('time-50h', 'Résident du Panthéon', 'playMinutes', 3000, 3),
  def('muscles-9', 'Premier physique', 'level:muscles', 9), def('sleep-20', 'Bien reposé', 'level:sleep', 20),
  def('training-100', 'Toujours plus', 'level:training', 100), def('night-6', 'Salle ouverte la nuit', 'level:overnight', 6),
  def('kg-1e15', 'Un million de tonnes de fonte', 'totalKg', 1e15, 2),
  def('crate-1', 'Première caisse', 'crates', 1), def('crate-10', 'Curieux', 'crates', 10), def('crate-100', 'Déballeur en série', 'crates', 100),
  def('spin-1', 'Ça tourne', 'spins', 1), def('spin-10', 'Habitué de la roue', 'spins', 10), def('spin-50', 'Roue libre', 'spins', 50),
  def('day-1', 'Premier rendez-vous', 'days', 1), def('day-3', 'Ça devient sérieux', 'days', 3), def('day-7', 'Une semaine de fonte', 'days', 7),
  def('day-14', 'Deux semaines sans faute', 'days', 14), def('day-28', 'Mois complet', 'days', 28), def('day-100', 'Pilier de la salle', 'days', 100, 2),
  def('perk-1', 'Petit plus', 'perks', 1), def('perk-8', 'Collectionneur de détails', 'perks', 8), def('perk-18', 'Perfectionniste', 'perks', 18),
  def('gold-100', 'Fortune en haltères', 'golden', 100),
  def('rec-100', 'Centurion', 'records', 100), def('rec-250', 'Collectionneur de records', 'records', 250), def('rec-500', 'Demi-millier', 'records', 500), def('rec-1000', 'Millième record', 'records', 1000), def('rec-1500', 'Gros tryhard', 'records', 1500), def('rec-2000', 'Hors catégorie', 'records', 2000), def('rec-3000', 'Hors du temps', 'records', 3000), def('rec-5000', 'Plus une seule barre libre', 'records', 5000), def('rec-7500', 'Au-delà du raisonnable', 'records', 7500), def('rec-10000', 'Dix mille', 'records', 10000), def('rec-15000', 'Presque mythique', 'records', 15000), def('rec-20000', 'Vingt mille', 'records', 20000), def('rec-50000', 'Inatteignable', 'records', 50000), def('rec-100000', 'Ça n’existe pas', 'records', 100000),
]);

export const ACHIEVEMENT_IDS = Object.freeze(ACHIEVEMENTS.map((a) => a.id));

// Statistiques lues par les conditions. `ctx` = { bar } fourni par l'appelant.
export function metrics(state, ctx) {
  const levels = Object.fromEntries(Object.entries(state.levels).map(([id, v]) => [`level:${id}`, v]));
  return {
    ...levels,
    reps: state.reps, manualReps: state.manualReps, bar: ctx.bar, totalKg: state.totalKg, stage: state.stage,
    records: state.records, rebirths: state.rebirths, trophies: state.trophies,
    crits: state.counters.crits,
    golden: state.counters.golden, quests: state.counters.quests,
    playMinutes: state.playSeconds / 60,
    count: Object.keys(state.achievements).length,
    crates: state.counters.crates, spins: state.counters.spins,
    days: state.calendar?.total ?? 0, perks: Object.keys(state.perks ?? {}).length,
  };
}

// Identifiants nouvellement débloqués (point fixe : un succès peut en débloquer un autre).
export function newlyUnlocked(state, ctx) {
  const owned = new Set(Object.keys(state.achievements));
  const gained = [];
  let changed = true;
  while (changed) {
    changed = false;
    const m = { ...metrics({ ...state, achievements: Object.fromEntries([...owned].map((id) => [id, true])) }, ctx) };
    ACHIEVEMENTS.forEach((a) => {
      if (!owned.has(a.id) && m[a.stat] >= a.min) { owned.add(a.id); gained.push(a.id); changed = true; }
    });
  }
  return gained;
}

// Les objets de succès sont immuables : on mémorise le résultat par objet (appelé à chaque poussée).
const bonusCache = new WeakMap();
function cached(unlocked, compute) {
  let hit = bonusCache.get(unlocked);
  if (!hit) { hit = compute(); bonusCache.set(unlocked, hit); }
  return hit;
}
const summary = (unlocked) => cached(unlocked, () => {
  const owned = ACHIEVEMENTS.filter((a) => unlocked[a.id]);
  return { gains: 1 + owned.reduce((s, a) => s + a.bonus, 0) / 100, crit: CRIT_ACHIEVEMENT_CHANCE * owned.length };
});

export const achievementBonus = (unlocked) => summary(unlocked).gains;
export const achievementCritBonus = (unlocked) => summary(unlocked).crit;
export const achievementById = (id) => ACHIEVEMENTS.find((a) => a.id === id) ?? null;
