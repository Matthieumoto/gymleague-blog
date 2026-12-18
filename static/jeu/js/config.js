// Constantes et données du jeu : aucune logique, aucune dépendance.

export const SAVE_KEY = 'gl-clicker-v2';
export const LEGACY_SAVE_KEY = 'gl-clicker-v1';
export const SAVE_VERSION = 2;
export const AUTOSAVE_MS = 5000;
// Absence : il continue de pousser (production de base + coach), à 100 % d'efficacité, jusqu'à ce plafond.
export const OFFLINE_BASE_CAP_SECONDS = 8 * 3600;
export const OFFLINE_MAX_CAP_SECONDS = 24 * 3600;
export const OFFLINE_EFFICIENCY = 1;
export const BASE_IDLE_RPS = 0.2;      // 1 rep toutes les 5 s, même sans coach
export const OFFLINE_MIN_ANNOUNCE_SECONDS = 30;

export const BAR_WEIGHT = 20;

// Lieux (index de scene.setStage), dans l'ordre du contrat de scène.
export const GYM_STAGES = Object.freeze([
  'Garage', 'Salle de quartier', 'Club municipal', 'Salle premium', 'Centre de performance',
  'Compétition régionale', 'Championnat national', "Championnat d'Europe", 'Championnat du monde', 'Panthéon',
]);
export const LAST_STAGE = GYM_STAGES.length - 1;

// Équipement visible (scene.setGear) : un nouvel élément par niveau de l'amélioration « gear ».
export const GEAR_ORDER = Object.freeze(['shoes', 'chalk', 'wraps', 'belt', 'headband']);
export const MUSCLE_LEVELS_PER_STAGE = 3;
export const MAX_BUILD_STAGE = 9;

/* Améliorations. coût du niveau n = round(baseCost × growth ** n).
   kind : bar (+per kg sur la barre), rps (+per rep/s du coach), rpsPct (+per × reps du coach),
          gainMult (gains × per ** niveau), gainPct (gains × (1 + per × niveau)), offline (+per secondes de plafond d'absence).
   unlock : chapitre (lieu) qui débloque la carte. permanent : conservé par un Rebirth. */
const up = (def) => Object.freeze(def);
export const UPGRADES = Object.freeze([
  up({ id: 'plates', name: 'Disques', baseCost: 40, growth: 1.35, maxLevel: 100, unlock: 0, kind: 'bar', per: 5,
    blurb: 'Plus de fonte sur la barre (2,5 kg par côté et par niveau).' }),
  up({ id: 'coach', name: 'Coach', baseCost: 120, growth: 1.35, maxLevel: 100, unlock: 0, kind: 'rps', per: 0.5,
    blurb: 'Il compte les reps et pousse avec toi.' }),
  up({ id: 'pre', name: 'Pré-workout', baseCost: 600, growth: 1.4, maxLevel: 45, unlock: 0, kind: 'gainMult', per: 1.04,
    blurb: 'Une dose d\'énergie avant chaque série.' }),
  up({ id: 'muscles', name: 'Muscles', baseCost: 6e3, growth: 1.4, maxLevel: 27, unlock: 1, kind: 'gainPct', per: 0.08,
    permanent: true, blurb: 'Un physique plus massif. Conservé après un Rebirth.' }),
  up({ id: 'nutrition', name: 'Nutrition', baseCost: 1.5e6, growth: 1.4, maxLevel: 45, unlock: 1, kind: 'gainMult', per: 1.04,
    blurb: 'Des repas pensés au gramme près.' }),
  up({ id: 'sleep', name: 'Récupération', baseCost: 5e7, growth: 1.4, maxLevel: 45, unlock: 2, kind: 'rpsPct', per: 0.05,
    blurb: 'Un coach qui dort bien lève mieux : plus de reps automatiques.' }),
  up({ id: 'gear', name: 'Équipement', baseCost: 2.5e5, growth: 4, maxLevel: 5, unlock: 2, kind: 'gainMult', per: 1.3,
    permanent: true, crit: 0.01, blurb: 'Un accessoire visible de plus, et +1 % de chance de critique. Conservé après un Rebirth.' }),
  up({ id: 'physio', name: 'Kiné', baseCost: 2.5e8, growth: 1.4, maxLevel: 45, unlock: 3, kind: 'gainMult', per: 1.04,
    permanent: true, blurb: 'Un dos sain porte plus lourd. Conservé après un Rebirth.' }),
  up({ id: 'sponsor', name: 'Sponsor', baseCost: 6e9, growth: 1.4, maxLevel: 45, unlock: 4, kind: 'gainMult', per: 1.05,
    permanent: true, blurb: 'Un contrat, des moyens. Conservé après un Rebirth.' }),
  up({ id: 'overnight', name: 'Salle ouverte la nuit', baseCost: 2e5, growth: 2.4, maxLevel: 6, unlock: 2, kind: 'offline', per: 3600,
    permanent: true, blurb: 'La salle reste ouverte la nuit : il s\'entraîne plus longtemps pendant ton absence. Conservé après un Rebirth.' }),
  up({ id: 'training', name: 'Entraînement continu', baseCost: 1e8, growth: 1.012, maxLevel: 1e6, unlock: 3, kind: 'gainMult', per: 1.002,
    blurb: 'Sans limite : il y a toujours un niveau de plus à acheter.' }),
  up({ id: 'academy', name: 'Académie', baseCost: 1e11, growth: 1.4, maxLevel: 40, unlock: 5, kind: 'rps', per: 5,
    blurb: 'Toute une équipe de coachs qui s\'entraîne pour toi.' }),
  up({ id: 'tech', name: 'Analyse vidéo', baseCost: 3e12, growth: 1.4, maxLevel: 45, unlock: 6, kind: 'gainMult', per: 1.05,
    permanent: true, blurb: 'Chaque rep décortiquée image par image. Conservé après un Rebirth.' }),
]);

// Rebirth (prestige).
export const TROPHY_DIVISOR = 2e9;       // trophées = floor(cbrt(kg à vie / TROPHY_DIVISOR))
export const TROPHY_BONUS = 0.25;        // +25 % de gains par trophée
export const REBIRTH_MIN_CLAIM = 1;

// Critiques, combo, plaque dorée.
export const CRIT_BASE_CHANCE = 0.05;
export const CRIT_MAX_CHANCE = 0.25;
export const CRIT_ACHIEVEMENT_CHANCE = 0.001;
export const CRIT_MULTIPLIER = 5;
export const COMBO_PER_CLICK = 0.1;
export const COMBO_DECAY_PER_SEC = 1.2;
export const COMBO_TIERS = Object.freeze([
  Object.freeze({ min: 0.1, mult: 1.5 }), Object.freeze({ min: 0.25, mult: 2 }),
  Object.freeze({ min: 0.45, mult: 2.5 }), Object.freeze({ min: 0.7, mult: 3.5 }),
  Object.freeze({ min: 0.9, mult: 5 }),
]);
// Une poussée vaut au moins cette part de la production par seconde (le clic compte toujours face à l'idle).
export const CLICK_SHARE_OF_RATE = 0.08;
// Paliers de niveau (barre « prochain boost » des cartes) : voir economy.milestoneBase.
export const LEVEL_MILESTONES = Object.freeze([10, 25, 40]);
export const GOLDEN_MIN_DELAY_S = 120;
export const GOLDEN_MAX_DELAY_S = 240;
export const GOLDEN_LIFETIME_S = 8;
export const GOLDEN_BOOST_MULT = 7;
export const GOLDEN_BOOST_SECONDS = 30;
export const GOLDEN_LUMP_SECONDS = 300;
export const GOLDEN_FRENZY_SECONDS = 12;

// Retours automatiques du coach (anti-répétition) et sons.
export const AUTO_PUSH_MIN_MS = 1500;
export const AUTO_HUSS_MIN_MS = 4000;
export const AUTO_CHEER_MIN_MS = 6000;
export const MANUAL_QUIET_MS = 900;
export const AUTO_HUSS_VOLUME = 0.22;

export const MAX_FLOATING_WORDS = 3; // au-delà, les mots s'empilent et deviennent illisibles
export const MAX_FLOATING_NUMBERS = 10;
export const WORD_LIFETIME_MS = 700;
export const PUSH_DURATION_MS = 350;
export const MAX_AUDIO_VOICES = 3;
export const RATE_MIN = 0.94;
export const RATE_MAX = 1.08;
