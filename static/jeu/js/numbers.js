// Nombres flottants « +1 234 kg » : même calque SVG que les mots HUSS, taille et couleur selon le gain.
import { MAX_FLOATING_NUMBERS } from './config.js';
import { el, setAttrs } from './svg.js';
import { floatStyle } from './juice.js';
import { formatKg, formatFloat } from './format.js';

export const NUMBER_LIFETIME_MS = 950;
export const NUMBER_FILLS = Object.freeze(['#ffffff', '#fff6c2', '#ffe37a', '#ffc247', '#ff7a1a']);

export const formatGain = (kg) => `+${kg >= 1e5 ? formatKg(kg) : formatFloat(Math.max(1, kg))} kg`;

// Position à l'âge `age` (ms) : monte en ligne droite et s'efface. Mouvement réduit : fondu sur place.
export function numberFrame(age, reduced = false) {
  const u = Math.min(1, Math.max(0, age / NUMBER_LIFETIME_MS));
  return { dy: reduced ? 0 : -110 * (1 - (1 - u) ** 2), opacity: u < 0.6 ? 1 : Math.max(0, 1 - (u - 0.6) / 0.4), scale: reduced ? 1 : 0.8 + 0.35 * Math.min(1, u * 3) };
}

export function createNumbers(layer, isReduced = () => false) {
  const live = [];
  return {
    get count() { return live.length; },
    spawn(origin, kg, ratio, crit, now, jitter = 0) {
      if (live.length >= MAX_FLOATING_NUMBERS) live.shift().node.remove();
      const style = floatStyle(ratio, crit);
      const fill = NUMBER_FILLS[style.tier];
      const node = el('text', {
        'text-anchor': 'middle', 'font-size': style.size, 'font-weight': 900, 'paint-order': 'stroke', fill: fill === 'rainbow' ? '#ffd23f' : fill,
        stroke: '#1d1d1f', 'stroke-width': Math.max(4, style.size / 7), 'stroke-linejoin': 'round', 'font-family': 'inherit', opacity: 0,
      });
      node.textContent = formatGain(kg);
      layer.append(node);
      live.push({ node, born: now, x: origin.x + jitter, y: origin.y - 20, rainbow: fill === 'rainbow', reduced: isReduced() });
    },
    update(now) {
      for (let i = live.length - 1; i >= 0; i -= 1) {
        const n = live[i];
        const age = now - n.born;
        if (age >= NUMBER_LIFETIME_MS) { n.node.remove(); live.splice(i, 1); continue; }
        const f = numberFrame(age, n.reduced);
        if (n.rainbow) n.node.setAttribute('fill', `hsl(${Math.round((now / 3) % 360)} 100% 62%)`);
        setAttrs(n.node, { transform: `translate(${n.x} ${n.y + f.dy}) scale(${f.scale})`, opacity: f.opacity.toFixed(3) });
      }
    },
  };
}
