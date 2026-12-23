// L'horloge avance d'elle-même avant le premier client, câblé pour story.js : quand tout est prêt et que rien n'attend, l'écran s'assombrit un instant,
// l'heure défile en grand, puis la salle revient. Jamais pendant qu'il marche. Aucune règle : game.lull() dit si l'on peut, game.leap() le fait (sim/lull.js, CFG.lull).
import { h } from './dom.js';
import { CFG, clockStr } from '../data/config.js';
import { LULL_TEXT, fmt } from '../data/texts.js';

const FADE = 0.35;                   // s : l'écran s'assombrit avant que l'heure bouge (fp/story.css, .lull)

// shell : hud, audio ; hold() : ce qu'il regarde se propose à lui, l'heure ne bouge pas ; toDo() : reste-t-il une machine à poser ou à essuyer, une étape à faire ? ; root : page.
export function createLullControl({ game, shell, toDo = () => false, hold = () => false, root = document.body }) {
  const { hud, audio } = shell; let calm = 0; let phase = null; let left = 0; let shown = '';
  const clock = h('strong', {}); const top = h('span', { class: 'lull-top' }, LULL_TEXT.top); const el = h('div', { class: 'lull', 'aria-hidden': 'true' }, top, clock, h('span', { class: 'lull-foot' }, LULL_TEXT.foot)); el.dataset.on = 'false'; root.append(el);
  function paint() { const t = clockStr(game.state.t); if (t !== shown) { shown = t; clock.textContent = t; } }
  function end() { if (!phase) return; game.stopLeap(); phase = null; el.dataset.on = 'false'; audio.soften?.(false); hud.announce(fmt(LULL_TEXT.said, { heure: clockStr(game.state.t) })); }
  return {
    get active() { return phase !== null; },
    // Une image. free : le joueur est aux commandes, mains vides, sans écran, geste, fête ni moment d'histoire ; moving : il marche.
    frame(dt, { free, moving }) {
      if (phase) {
        paint(); if (!free) { end(); return; }      // il ouvre un écran, prend une machine : l'heure s'arrête là où elle est
        if (phase === 'fade') { left -= dt; if (left <= 0) phase = game.leap() ? 'run' : 'stop'; } else if (!game.leaping) end();
        if (phase === 'stop') end(); return;
      }
      if (!free || moving || hold() || !game.lull()) { calm = 0; return; }
      const busy = toDo(); calm += dt; if (calm < (busy ? CFG.lull.hold : CFG.lull.calm)) return;
      calm = 0; phase = 'fade'; left = FADE; top.textContent = busy ? LULL_TEXT.idle : LULL_TEXT.top; paint(); el.dataset.on = 'true'; audio.soften?.(true);
    },
    stop: end,
    dispose() { end(); el.remove(); },
  };
}
