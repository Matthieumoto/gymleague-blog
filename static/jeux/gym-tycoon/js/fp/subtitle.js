// Sous-titre d'histoire : une parole ou un bruit qui raconte (le mot de Marc, les trois notes du carnet). Toujours affiché, quel que soit le réglage des
// sous-titres, et lu à voix haute. Un seul à la fois : le nouveau remplace l'ancien.
import { h } from '../ui/dom.js';

export const SUBTITLE_MS = 3500;
export function createSubtitle({ timers = globalThis } = {}) {
  const el = h('p', { class: 'fp-subtitle', role: 'status', 'aria-live': 'polite' }); el.hidden = true; let timer = null;
  function hide() { timers.clearTimeout(timer); timer = null; el.hidden = true; }
  return { el, hide, show(text, { ms = SUBTITLE_MS } = {}) { hide(); el.hidden = false; el.textContent = text; timer = timers.setTimeout(hide, ms); } };
}
