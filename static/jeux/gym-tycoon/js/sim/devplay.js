// Politique de test déterministe : mène une partie de jour en jour, sans joueur (Game.devSkipTo, tests, mesures). Jamais proposée en jeu normal.
import { BOOKS, closeMonths } from './books.js';
import { serve, intervene, offerAt } from './counter.js';
import { curtainBlock, lowerCurtain } from './evening.js';
import { cleanEverything } from './cleaning.js';
import { beginDay, tick, closeDay, nextDay } from './day.js';
import { interact, scriptedEvents } from './interactions.js';
import { updateQuests } from './quests.js';
import { repairItem } from './state.js';
import { visitorsAtCounter } from './visits.js';

const LEAK_STEPS = Object.freeze(['leak_close', 'leak_clean', 'leak_open']);   // la fuite du premier soir est réglée

// Comptoir de la politique de test : qui doit essayer essaie, les autres signent (ou essaient, le premier soir, si la vente est refusée).
function devServe(state) {
  for (const v of visitorsAtCounter(state)) {
    if (offerAt(state, v) === 'try_first' || !serve(state, v.id, { type: 'sell', payment: 'card' }).ok) serve(state, v.id, { type: 'trial' });
  }
}
// Politique de test : nettoie la salle d'office (sans rien annoncer ; aucune machine essuyée), répare au matin ce qui est en panne,
// accueille tout le monde, vend à qui accepte, règle la fuite des WC, baisse le rideau dès que la salle est vide, clôture, passe au jour
// suivant. Même graine, même résultat.
// onSync(state, moment) : appelé là où une synchronisation peut partir ('pas' après chaque seconde de jeu et ses décisions,
// 'cloture' après la clôture, 'jour' après le passage au jour suivant). Réservé aux tests des règles serveur 13 à 15.
export function devFastForward(state, targetDay, { purge = true, onSync = null } = {}) {
  const sync = (moment) => onSync?.(state, moment);
  let guard = 0;
  cleanEverything(state); state.quests.flags.clockRunning = true;
  if (!state.schedule && state.day === 1) beginDay(state);
  while (state.day < targetDay && guard++ < 400) {
    let g2 = 0;
    for (const it of state.items) if (it.status === 'broken') repairItem(state, it.id);
    while (state.phase !== 'closed' && g2++ < 40000) {
      tick(state, 1); scriptedEvents(state);
      if (state.quests.flags.leakStarted && !state.quests.flags.leakFixed) for (const id of LEAK_STEPS) interact(state, id);
      devServe(state);
      const w = Object.values(state.visitors).find((x) => x.state === 'wait_decision'); if (w) intervene(state, w.id, w.decisionInfo?.canRotate ? 'rotate' : 'wait');
      if (!curtainBlock(state)) lowerCurtain(state);
      sync('pas');
    }
    closeDay(state); sync('cloture');
    nextDay(state, { purge }); if (BOOKS.on) closeMonths(state); sync('jour');
  }
  updateQuests(state);
  return { ok: true, day: state.day };
}
