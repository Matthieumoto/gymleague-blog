// Longue attente, touche F tenue, câblé pour story.js : l'écran s'assombrit un instant, l'heure défile en grand, puis la salle revient. L'heure ne saute
// jamais seule. Aucune règle : game.lull() dit si l'on peut, game.leap() le fait (sim/lull.js, sim/rush.js).
import { h } from './dom.js';
import { CFG, clockStr } from '../data/config.js';
import { LULL_TEXT, fmt } from '../data/texts.js';

const FADE = 0.35;                   // s : l'écran s'assombrit avant que l'heure bouge (fp/story.css, .lull)

// shell : hud, audio ; toDo() : reste-t-il une machine à poser ou à essuyer, une étape
// à faire ? ; show() : quelqu'un passe devant lui (le livreur), le noir le cacherait ; root : page.
export function createLullControl({ game, shell, toDo = () => false, show = () => false, root = document.body }) {
  const { hud, audio } = shell; let press = 0; let phase = null; let left = 0; let shown = '';
  const foot = h('span', { class: 'lull-foot' }, LULL_TEXT.foot); const clock = h('strong', {}); const top = h('span', { class: 'lull-top' }, LULL_TEXT.top); const el = h('div', { class: 'lull', 'aria-hidden': 'true' }, top, clock, foot); el.dataset.on = 'false'; root.append(el);
  function paint() { const t = clockStr(game.state.t); if (t !== shown) { shown = t; clock.textContent = t; } }
  function end() { if (!phase) return; game.stopLeap(); phase = null; el.dataset.on = 'false'; audio.soften?.(false); hud.announce(fmt(LULL_TEXT.said, { heure: clockStr(game.state.t) })); }
  return {
    get active() { return phase !== null; },
    // Une image. free : le joueur est aux commandes, mains vides, sans écran, geste, fête ni moment d'histoire ; asked : il tient la touche
    // « laisser passer le temps » ; reading : une phrase se lit près de lui.
    frame(dt, { free, asked = false, reading = false }) {
      if (phase) {
        paint(); if (!free || reading) { end(); return; }      // il ouvre un écran, prend une machine, quelqu'un parle : l'heure s'arrête là où elle est
        if (phase === 'fade') { left -= dt; if (left <= 0) phase = game.leap() ? 'run' : 'stop'; } else if (!game.leaping) end();
        if (phase === 'stop') end(); return;
      }
      press = free && asked && !reading ? press + dt : 0; const wait = free && !reading && !show() ? game.lull() : null;      // demandé sans attendre la touche : l'éclaireur regarde déjà loin devant
      if (!wait || press < CFG.rush.press) return;
      const busy = toDo(); press = 0; phase = 'fade'; left = FADE; top.textContent = busy || !wait.first ? LULL_TEXT.idle : LULL_TEXT.top; foot.textContent = wait.first ? LULL_TEXT.foot : LULL_TEXT.next; paint(); el.dataset.on = 'true'; audio.soften?.(true);
    },
    stop: end,
    dispose() { end(); el.remove(); },
  };
}
