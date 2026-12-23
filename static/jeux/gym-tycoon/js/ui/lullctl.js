// L'horloge avance d'elle-même dans une longue attente, câblé pour story.js : quand rien n'attend le joueur, l'écran s'assombrit un instant, l'heure
// défile en grand, puis la salle revient. Immobile, elle part vite ; s'il se promène sans rien viser, un peu plus tard ; touche F tenue, tout de suite.
// Aucune règle : game.lull() dit si l'on peut, game.leap() le fait (sim/lull.js, sim/rush.js). Réglage « Accélérer quand rien ne se passe » coupé : avec
// la touche F seulement.
import { h } from './dom.js';
import { CFG, clockStr } from '../data/config.js';
import { LULL_TEXT, fmt } from '../data/texts.js';

const FADE = 0.35;                   // s : l'écran s'assombrit avant que l'heure bouge (fp/story.css, .lull)

// shell : hud, audio ; hold() : ce qu'il regarde se propose à lui, l'heure ne bouge pas ; toDo() : reste-t-il une machine à poser ou à essuyer, une étape
// à faire ? ; show() : quelqu'un passe devant lui (le livreur), le noir le cacherait ; root : page.
export function createLullControl({ game, shell, toDo = () => false, hold = () => false, show = () => false, root = document.body }) {
  const { hud, audio } = shell; let calm = 0; let roam = 0; let press = 0; let phase = null; let left = 0; let shown = '';
  const foot = h('span', { class: 'lull-foot' }, LULL_TEXT.foot); const clock = h('strong', {}); const top = h('span', { class: 'lull-top' }, LULL_TEXT.top); const el = h('div', { class: 'lull', 'aria-hidden': 'true' }, top, clock, foot); el.dataset.on = 'false'; root.append(el);
  function paint() { const t = clockStr(game.state.t); if (t !== shown) { shown = t; clock.textContent = t; } }
  function end() { if (!phase) return; game.stopLeap(); phase = null; el.dataset.on = 'false'; audio.soften?.(false); hud.announce(fmt(LULL_TEXT.said, { heure: clockStr(game.state.t) })); }
  return {
    get active() { return phase !== null; },
    // Une image. free : le joueur est aux commandes, mains vides, sans écran, geste, fête ni moment d'histoire ; moving : il marche ; aimed : il vise
    // quelque chose ; asked : il tient la touche « laisser passer le temps ».
    frame(dt, { free, moving = false, aimed = false, asked = false }) {
      if (phase) {
        paint(); if (!free) { end(); return; }      // il ouvre un écran, prend une machine : l'heure s'arrête là où elle est
        if (phase === 'fade') { left -= dt; if (left <= 0) phase = game.leap() ? 'run' : 'stop'; } else if (!game.leaping) end();
        if (phase === 'stop') end(); return;
      }
      press = free && asked ? press + dt : 0; const wait = free && !show() && (asked || (shell.settings?.rush !== false && !hold())) ? game.lull() : null; if (!wait) { calm = 0; roam = 0; return; }
      const busy = toDo(); calm = moving ? 0 : calm + dt; roam = busy ? 0 : roam + dt;
      if (press < CFG.rush.press && calm < (busy ? CFG.lull.hold : wait.first ? CFG.lull.calm : CFG.rush.still) && (aimed || roam < CFG.rush.roam)) return;
      calm = 0; roam = 0; press = 0; phase = 'fade'; left = FADE; top.textContent = busy || !wait.first ? LULL_TEXT.idle : LULL_TEXT.top; foot.textContent = wait.first ? LULL_TEXT.foot : LULL_TEXT.next; paint(); el.dataset.on = 'true'; audio.soften?.(true);
    },
    stop: end,
    dispose() { end(); el.remove(); },
  };
}
