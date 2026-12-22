// Écran de chargement : le nom du jeu, une barre qui suit les fichiers réellement reçus, puis un fondu vers la salle. Construit avec h().
import { h } from './dom.js';

const FADE_MS = 620;                 // --vite puis --fete (theme.css) : le texte, puis le fond
const PERCENT = 100;

// root : élément qui reçoit l'écran. still() : animations réduites, l'écran s'en va d'un coup.
// Renvoie { el, set(0 à 1), finish() } ; la barre ne recule jamais.
export function createLoadingScreen({ root, still = () => false, timers = globalThis }) {
  const bar = h('i', { class: 'load-fill' }); const track = h('div', { class: 'load-bar', role: 'progressbar', 'aria-label': 'Chargement de la salle', 'aria-valuemin': 0, 'aria-valuemax': PERCENT }, bar);
  const text = h('p', { class: 'load-text' }); const el = h('div', { class: 'load' }, h('h1', { class: 'load-title' }, 'Gym Tycoon'), track, text); let shown = -1;
  function set(k) {
    const v = Math.max(shown, Math.min(PERCENT, Math.max(0, Math.round((Number.isFinite(k) ? k : 0) * PERCENT)))); if (v === shown) return; shown = v;
    track.setAttribute('aria-valuenow', String(v)); bar.style.setProperty?.('--k', String(v / PERCENT)); text.textContent = v < PERCENT ? `Chargement de la salle, ${v}\u202f%` : 'La salle est prête';
  }
  set(0); root.append(el);
  return { el, set, finish() { set(1); if (still()) { el.remove(); return; } el.dataset.done = 'true'; timers.setTimeout(() => el.remove(), FADE_MS); } };
}
