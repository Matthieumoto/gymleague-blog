// Montants qui bougent près de la caisse (fonctions pures). Rien ici ne touche au solde : on compare deux valeurs affichées.
const NB = '\u00a0';
const MINUS = '\u2212';

// ms : montants proches regroupés, chiffre qui défile, durée du montant affiché.
export const AMOUNT = Object.freeze({ mergeMs: 400, rollMs: 420, showMs: 1840 });

const euros = (cents) => `${(Math.abs(cents) / 100).toFixed(2).replace('.', ',')}${NB}€`;
export const signedEur = (cents) => `${cents > 0 ? '+' : cents < 0 ? MINUS : ''}${euros(cents)}`;
// Phrase courte pour les lecteurs d'écran.
export const spokenAmount = (cents) => `${euros(cents)} ${cents > 0 ? 'encaissés' : 'dépensés'}`;

// Montant affiché après un changement de delta centimes à l'instant now (ms) : ajouté au précédent s'il est tout proche.
export function mergeAmount(prev, delta, now) {
  const joined = prev && now - prev.at <= AMOUNT.mergeMs;
  return Object.freeze({ cents: (joined ? prev.cents : 0) + delta, at: now });
}
// Chiffre affiché entre from et to, k de 0 à 1 : départ vif, arrivée douce. Toujours un nombre entier de centimes.
export function rollCents(from, to, k) {
  if (!Number.isFinite(k) || k >= 1) return to;
  const e = 1 - (1 - Math.max(0, k)) ** 3;
  return Math.round(from + (to - from) * e);
}
