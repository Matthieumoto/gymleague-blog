// Une fenêtre du PC : en-tête (icône, titre, outils de l'application, réduire, agrandir, fermer) et corps qui défile. La place vient
// de ui/pc/windows.js ; ici on la pose, on suit le pointeur et le clavier, et on joue l'arrivée, la réduction et la fermeture.
import { h } from '../dom.js';
import { icon } from '../../fp/icons.js';

export const MOVES = Object.freeze({ open: 260, min: 220, close: 180 });      // ms, comme les durées de theme.css
const CONTROLS = 'button, input, select, a, label';
const KEYS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });
const px = (v) => `${Math.round(v)}px`;

// on : { focus, close, minimize, zoom (agrandir ou rétablir), nudge(dx, dy), grab() → { x, y, rem }, move(x, y) } ; dock() : place de
// l'icône du Dock, où va une fenêtre réduite (ou null).
export function createWindowView({ id, title, mark, on, dock = () => null, timers = globalThis, still = () => false }) {
  const tools = h('div', { class: 'pc-win-tools' }); let timer = null; let folded = false; let drag = null;
  const zoom = h('button', { type: 'button', class: 'pc-win-zoom', onclick: on.zoom }, icon('expand'), h('span', { class: 'sr' }, 'Agrandir'));
  const markEl = h('span', { class: 'pc-win-mark' }, mark);
  const head = h('div', { class: 'pc-win-head', tabindex: '0', role: 'group', 'aria-label': `Fenêtre ${title} : flèches pour la déplacer, Entrée pour l’agrandir` }, markEl, h('h2', {}, title), tools,
    h('div', { class: 'pc-win-ctl' }, h('button', { type: 'button', class: 'pc-win-min', onclick: on.minimize }, icon('minus'), h('span', { class: 'sr' }, 'Réduire')), zoom, h('button', { type: 'button', class: 'pc-win-close', onclick: on.close }, icon('close'), h('span', { class: 'sr' }, 'Fermer'))));
  const body = h('div', { class: 'pc-win-body', tabindex: '-1' });
  const el = h('section', { class: 'pc-win', role: 'region', 'aria-label': title, 'data-app': id }, head, body);

  const onControl = (e) => Boolean(e.target?.closest?.(CONTROLS));
  el.addEventListener('pointerdown', () => on.focus());
  head.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || onControl(e)) return;
    drag = { ...on.grab(), px: e.clientX, py: e.clientY }; head.setPointerCapture?.(e.pointerId); el.dataset.drag = 'true';
  });
  head.addEventListener('pointermove', (e) => { if (drag) on.move(drag.x + (e.clientX - drag.px) / drag.rem, drag.y + (e.clientY - drag.py) / drag.rem); });
  for (const type of ['pointerup', 'pointercancel']) head.addEventListener(type, () => { drag = null; el.dataset.drag = 'false'; });
  head.addEventListener('dblclick', (e) => { if (!onControl(e)) on.zoom(); });
  head.addEventListener('keydown', (e) => {
    if (e.target !== head) return;
    if (KEYS[e.key]) { e.preventDefault(); on.nudge(...KEYS[e.key]); } else if (e.key === 'Enter') { e.preventDefault(); on.zoom(); }
  });

  // Mouvement puis fin : sans animation si le système la refuse.
  function play(move, done) {
    timers.clearTimeout(timer); timer = null;
    if (still()) { el.dataset.move = 'none'; done?.(); return; }
    el.dataset.move = move; timer = timers.setTimeout(() => { timer = null; el.dataset.move = 'none'; done?.(); }, MOVES[move] ?? MOVES.open);
  }
  // La fenêtre rejoint son icône du Dock, ou en revient.
  function aimDock() {
    const a = el.getBoundingClientRect?.(); const b = dock(); if (!a?.width || !b) return;
    el.style.setProperty('--dx', px(b.left + b.width / 2 - a.left - a.width / 2)); el.style.setProperty('--dy', px(b.top + b.height / 2 - a.top - a.height / 2));
  }
  play('open');

  return {
    el, head, body, tools,
    // Nouvelle icône d'en-tête (le jour a changé).
    setMark(next) { markEl.replaceChildren(next); },
    // rect en rem ; z : rang dans la pile ; active : au premier plan.
    place(rect, { z, active, max, fixed, min }) {
      el.style.translate = `${rect.x}rem ${rect.y}rem`; el.style.width = `${rect.w}rem`; el.style.height = `${rect.h}rem`; el.style.zIndex = String(z);
      el.dataset.active = String(active); el.dataset.max = String(max); el.dataset.fixed = String(fixed); zoom.hidden = fixed; zoom.querySelector('.sr').textContent = max ? 'Rétablir' : 'Agrandir';
      if (min === folded) return;
      folded = min;
      if (min) { aimDock(); play('min', () => { el.hidden = true; }); } else { el.hidden = false; aimDock(); play('back'); }
    },
    close(done) { play('close', () => { el.remove(); done?.(); }); },
    dispose() { timers.clearTimeout(timer); el.remove(); },
  };
}
