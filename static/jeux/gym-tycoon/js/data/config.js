// Paramètres d'équilibrage : un seul endroit. Les montants sont en centimes. Voir docs/jeux/gym-tycoon.md.
export const CFG = Object.freeze({
  startCash: 60000,
  fixedCostPerDay: 1500,          // 15 €/jour
  visitCost: 50,                  // 0,50 € par visite (passage du portique ou essai)
  formulas: Object.freeze({
    libre: Object.freeze({ id: 'libre', name: 'Libre', priceCents: 4200, rights: 'Cardio, force et hybride en accès libre selon disponibilité', serviceCentsPerDay: 140 }),
  }),
  periodDays: 30,                 // un mois de jeu = 30 jours ; J1 → J31 → J61
  graceDays: 2,
  open: Object.freeze({ preopenStart: 63000, preopenEnd: 68400, dayStart: 61200, dayEnd: 72000 }), // 17h30–19h ; jours ordinaires 17h–20h
  walkSpeed: 1.4,                 // m/s (temps de jeu)
  walkSpeedFp: 0.23,              // m par seconde de jeu : 1,4 m/s réels à la vitesse ×1 (6 s de jeu par seconde réelle)
  fpWalk: true,                   // marche réaliste des clients (décision 4 du plan) : active par défaut, oracles de caisse inchangés ; state.flags.fpWalk = false rend l'ancienne vitesse
  badgeStop: true,                // les abonnés s'arrêtent à la borne de badge ; state.flags.badgeStop = false les laisse passer sans s'arrêter (soldes inchangés dans les deux cas)
  badgeStopSec: 6,                // arrêt devant la borne, en secondes de jeu : une seconde réelle à ×1
  player: Object.freeze({ radius: 0.3, eyeHeight: 1.65, height: 1.8, walkSpeed: 1.5, runSpeed: 2.6 }), // joueur en première personne, m et m/s réels
  speeds: Object.freeze({ normal: 6, fast: 12, calm: 30 }),
  stepSec: 1,
  satisfaction: Object.freeze({ weightProgram: 45, weightWait: 20, weightClean: 15, weightService: 10, weightPrice: 10, promiseKept: 5, promiseBroken: -15, impossibleCap: 45, signThreshold: 60, memoryStart: 70, memoryKeep: 0.65 }),
  renewal: Object.freeze({ repeatedPenalty: 10, rivalPenalty: 8, rivalCheaper: 0.2, fixedBonus: 5, keepAt: 70, askAt: 50 }),
  reserveMinutes: 5,
  counterPatienceSec: 420,        // un client attend le joueur au comptoir au plus 7 min de jeu
  decisionTimeoutSec: 120,        // une décision posée au joueur attend 120 s de jeu (20 s réelles à ×1), puis le profil décide
  hesitationSec: 45,              // hésitation d'un client devant un poste pris quand aucune question n'est posée au joueur
  unhappyWaitSec: 180,            // au-delà de 3 min de jeu dans une file de poste, le client apparaît « mécontent » dans les signaux
  phoneReach: 2.5,                // m : la touche T décroche à moins de 2,5 m du téléphone (ou depuis le bureau)
  breakAtWear: 1,                 // usure (0 à 1, +2 % par heure d'usage) à laquelle une machine tombe en panne : environ 50 h d'usage
  breakdowns: false,              // pannes désactivées tant qu'aucune interface ne permet de réparer ; une partie peut les activer (state.flags.breakdowns)
  maxSignupsPerDay: 20,           // inscriptions (contrats signés) par jour au plus : contrat etat-v2 §4 règle 11, refusé au-delà par le serveur
  wcClosedService: 0.6,           // service ressenti au plus quand la cabine WC est fermée (0,8 par défaut)
  grid: 0.25,
});

export const clockStr = (t) => `${String(Math.floor(t / 3600) % 24).padStart(2, '0')} h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}`;
export const at = (h, m = 0) => h * 3600 + m * 60;
export const eur = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;
