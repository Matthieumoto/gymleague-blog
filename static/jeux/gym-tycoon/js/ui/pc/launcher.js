// Lanceurs du PC : icônes du bureau et Dock. Un clic, Entrée ou Espace ouvre ; les flèches passent d'une icône à l'autre (un seul arrêt
// de tabulation). La pastille est orange, et le nom surligné, quand l'étape en cours demande l'application.
import { h } from '../dom.js';
import { appIcon } from './icons.js';

const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };

// kind : 'desk' (bureau) ou 'dock' ; cols : icônes par rangée, pour les flèches haut et bas.
export function createLauncher({ apps, kind, label, cols = apps.length, onOpen }) {
  const items = new Map(); let current = apps[0].id;
  const ids = apps.map((a) => a.id); const el = h('nav', { class: `pc-${kind}`, 'aria-label': label });
  for (const a of apps) {
    const disc = h('span', { class: 'pc-icon-disc' }, appIcon(a.id)); const badge = h('span', { class: 'pc-badge', 'aria-hidden': 'true' }); badge.hidden = true;
    const button = h('button', { type: 'button', class: 'pc-icon', 'data-app': a.id, 'aria-label': a.title, tabindex: a.id === current ? '0' : '-1', onclick: () => { stop(a.id); onOpen(a.id); } }, h('span', { class: 'pc-icon-top' }, disc, badge), h('span', { class: 'pc-icon-name', 'aria-hidden': 'true' }, a.title));
    items.set(a.id, { button, disc, badge, title: a.title, day: 1 }); el.append(button);
  }
  function stop(id) { current = id; items.forEach((it, k) => it.button.setAttribute('tabindex', k === id ? '0' : '-1')); }
  const move = Object.freeze({ ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols === ids.length ? 1 : cols, ArrowUp: cols === ids.length ? -1 : -cols });
  el.addEventListener('keydown', (e) => {
    const ids = apps.map((a) => a.id).filter((id) => !items.get(id).button.hidden); const at = ids.indexOf(current); const to = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : move[e.key] ? Math.min(ids.length - 1, Math.max(0, at + move[e.key])) : null;
    if (to === null) return;
    e.preventDefault(); stop(ids[to]); items.get(ids[to]).button.focus();
  });
  return {
    el,
    button: (id) => items.get(id)?.button ?? null,
    focus(id) { const it = items.get(id); if (it) { stop(id); it.button.focus(); } },
    // hidden : applications que la partie n'a pas encore.
    hide(hidden) { for (const [id, it] of items) { const off = hidden.includes(id); if (it.button.hidden !== off) it.button.hidden = off; } if (hidden.includes(current)) stop(ids[0]); },
    // badges : ui/pc/notify.js ; open : identifiants des fenêtres ouvertes ; day : numéro écrit sur l'icône d'Aujourd'hui.
    update({ badges, open, day }) {
      items.forEach((it, id) => {
        const b = badges[id] ?? null; it.badge.hidden = !b; if (b) { setText(it.badge, String(b.n)); it.badge.dataset.goal = String(b.goal); }
        it.button.dataset.goal = String(Boolean(b?.goal)); it.button.dataset.open = String(open.includes(id));
        it.button.setAttribute('aria-label', [it.title, b?.text, open.includes(id) ? 'ouverte' : null].filter(Boolean).join(', '));
        if (id === 'today' && it.day !== day) { it.day = day; it.disc.replaceChildren(appIcon('today', { day })); }
      });
    },
  };
}
