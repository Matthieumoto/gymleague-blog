// Effets brefs posés sur un objet de la scène, à la place d'une phrase (C5) : halo (anneau orange qui s'ouvre) ou coche.
// Vue en DOM, projetée à chaque image à la position de l'objet : rien dans la scène 3D, rien à recompiler.
import { h } from '../ui/dom.js';
import { icon } from './icons.js';

export const EFFECT_MS = Object.freeze({ halo: 600, check: 920 });
export const STILL_MS = 500;          // animations réduites : image fixe
const MAX = 4;

export function createEffectsView({ timers = globalThis, still = () => false } = {}) {
  const el = h('div', { class: 'fp-effects', 'aria-hidden': 'true' });
  let live = [];
  function drop(e) { timers.clearTimeout(e.timer); e.root.remove(); live = live.filter((x) => x !== e); }
  return {
    el,
    get size() { return live.length; },
    // kind : 'halo' | 'check' ; point : { x, y, z } dans le repère de la simulation.
    burst(kind, point) {
      if (!Object.hasOwn(EFFECT_MS, kind) || !point) return false;
      while (live.length >= MAX) drop(live[0]);
      const root = h('div', { class: 'fp-effect', dataset: { kind } }, h('span', { class: 'fp-effect-shape' }, kind === 'check' ? icon('check') : null));
      root.hidden = true;                       // placé à l'image suivante
      const e = { root, point: { x: point.x, y: point.y ?? 1, z: point.z }, timer: null };
      e.timer = timers.setTimeout(() => drop(e), still() ? STILL_MS : EFFECT_MS[kind]);
      live = [...live, e]; el.append(root);
      return true;
    },
    // project(point) → { x, y, visible } (pixels) : objet hors du champ ou derrière, l'effet se cache.
    frame(project) {
      for (const e of live) {
        const p = project(e.point); const on = Boolean(p?.visible);
        e.root.hidden = !on;
        if (on) e.root.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      }
    },
    dispose() { live.slice().forEach(drop); el.remove(); },
  };
}
