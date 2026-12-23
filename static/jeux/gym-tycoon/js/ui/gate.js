// Carte au milieu de l'écran, quand le jeu ne peut pas (ou plus) jouer : connexion, erreur, partie ouverte ailleurs.
import { h, clear } from './dom.js';
import { loginUrl } from '../../../../jeu/js/account-api.js';

const root = () => document.getElementById('gate');
export const btn = (label, onclick, cls = 'goal-btn') => h('button', { type: 'button', class: cls, onclick }, label);
export const reload = () => btn('Recharger', () => location.reload());

// Carte affichée : ce qui écoute la page avant elle (l'intro) la laisse répondre.
export const gateOpen = () => root()?.hidden === false;
// Tant qu'elle est là, elle garde le focus : un voile ou le menu pause qui paraît derrière ne prend pas la touche Entrée à son bouton.
let guarded = false;
const firstAction = (el) => el.querySelector('a') ?? el.querySelector('button');
function keepFocus() {
  if (guarded) return; guarded = true;
  document.addEventListener('focusin', (e) => { const el = root(); if (gateOpen() && !el.contains(e.target)) firstAction(el)?.focus(); });
}

export function gate(title, text, actions = [], cause = '') {
  keepFocus(); const el = root(); el.hidden = false; el.dataset.cause = cause;
  clear(el).append(h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gt' }, h('h2', { id: 'gt' }, title), h('p', {}, text), actions.length ? h('div', { class: 'actions' }, actions) : null));
  firstAction(el)?.focus();
}
export const closeGate = (cause = null) => { if (cause === null || root().dataset.cause === cause) root().hidden = true; };

// L'enregistrement s'arrête : pourquoi, et quoi faire. status : jeu/js/sync.js.
const HALTS = Object.freeze({
  conflict: ['Partie ouverte ailleurs', 'Cette partie est maintenant jouée sur un autre écran. Recharge pour reprendre depuis ton compte : rien n’est écrasé.'],
  expired: ['Session expirée', 'Reconnecte-toi pour continuer : ta progression est conservée.'],
  refused: ['Enregistrement refusé', 'Le serveur a refusé cet enregistrement. Recharge la page pour reprendre depuis ton compte.'],
});
export const HALTING = Object.freeze(['conflict', 'expired', 'missing', 'rejected']);
export function haltGate(status) {
  const [title, text] = HALTS[status] ?? HALTS.refused; gate(title, text, [status === 'expired' ? h('a', { class: 'goal-btn', href: loginUrl('tycoon') }, 'Se reconnecter') : reload()]);
}
