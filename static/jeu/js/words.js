// « Paroles » : HUSS qui sort de la bouche, monte en léger arc, grossit puis s'efface.
import { MAX_FLOATING_WORDS, WORD_LIFETIME_MS } from './config.js';
import { el, setAttrs } from './svg.js';

const VARIANTS = ['HUSS', 'HUSS !', 'HUUSS'];
const HEAVY_VARIANTS = ['HUSS !', 'HUUSS !', 'HUUSS !!'];
const HEAVY_FROM_KG = 100;

// Mots d'argot de jeu pour les gros gains (créations originales, aucun nom de marque).
export const SLANG = Object.freeze(['SIGMA', 'GOATED', 'W', 'INSANE', 'LÉGENDAIRE', 'CHEF']);
export const CRIT_WORD = 'CRITIQUE !';
// Couleur du texte selon le palier de combo (-1 = aucun) : blanc, puis jaune et orange de plus en plus chauds.
export const COMBO_FILLS = Object.freeze(['#ffffff', '#fff6c2', '#ffe37a', '#ffc247', '#ff9a3d', '#ff7a1a']);

export function wordStyle(tierIndex = -1, crit = false) {
  const tier = Math.min(COMBO_FILLS.length - 1, Math.max(-1, tierIndex) + 1 + (crit ? 1 : 0));
  return { fill: COMBO_FILLS[tier], rainbow: false, scale: 1 + 0.04 * tier };
}

// Texte d'une poussée manuelle : critique > palier haut de combo (argot) > HUSS habituel.
export function wordForRep({ weight, crit = false, tierIndex = -1, rng = Math.random }) {
  if (crit) return CRIT_WORD;
  if (tierIndex >= 3 && rng() < 0.35) return SLANG[Math.min(SLANG.length - 1, Math.floor(rng() * SLANG.length))];
  return pickWord(weight, rng);
}

export function pickWord(weight, rng = Math.random) {
  const list = weight >= HEAVY_FROM_KG ? HEAVY_VARIANTS : VARIANTS;
  return list[Math.min(list.length - 1, Math.floor(rng() * list.length))];
}

// Plus gros quand le poids est lourd (de 42 à 64 px).
export function wordSize(weight) {
  return Math.round(Math.min(64, 42 + weight * 0.16));
}

const smooth = (u) => 1 - (1 - u) ** 2;

// Position, échelle et opacité à l'âge `age` (ms). Mouvement réduit : sur place, simple fondu.
export function wordFrame(age, dir = 1, reduced = false) {
  const u = Math.min(1, Math.max(0, age / WORD_LIFETIME_MS));
  const fade = u < 0.55 ? 1 : 1 - (u - 0.55) / 0.45;
  if (reduced) return { dx: 0, dy: 0, scale: 1, rot: 0, opacity: Math.max(0, fade) };
  const rise = smooth(u);
  return {
    dx: dir * 90 * u,
    dy: -190 * rise + 46 * u * u, // monte puis s'infléchit : léger arc
    scale: 0.55 + 0.6 * smooth(Math.min(1, u * 1.4)),
    rot: dir * 10 * u,
    opacity: Math.max(0, fade),
  };
}

export function createWords(layer, isReduced = () => false) {
  const live = [];
  return {
    get count() { return live.length; },
    spawn(origin, label, size, now, dir = 1, style = null) {
      if (live.length >= MAX_FLOATING_WORDS) live.shift().node.remove();
      const node = el('text', {
        'text-anchor': 'middle', 'font-size': size, 'font-weight': 800, 'paint-order': 'stroke',
        fill: style && !style.rainbow ? style.fill : 'var(--sc-word)', stroke: 'var(--sc-word-stroke)', 'stroke-width': Math.max(5, size / 12),
        'stroke-linejoin': 'round', 'font-family': 'inherit', 'letter-spacing': -1, opacity: 0,
      });
      node.textContent = label;
      layer.append(node);
      live.push({ node, born: now, origin, dir, reduced: isReduced(), rainbow: Boolean(style?.rainbow) });
    },
    update(now) {
      for (let i = live.length - 1; i >= 0; i -= 1) {
        const w = live[i];
        const age = now - w.born;
        if (age >= WORD_LIFETIME_MS) { w.node.remove(); live.splice(i, 1); continue; }
        const f = wordFrame(age, w.dir, w.reduced);
        if (w.rainbow) w.node.setAttribute('fill', `hsl(${Math.round((now / 4) % 360)} 100% 62%)`);
        setAttrs(w.node, {
          transform: `translate(${w.origin.x + f.dx} ${w.origin.y + f.dy}) rotate(${f.rot}) scale(${f.scale})`,
          opacity: f.opacity.toFixed(3),
        });
      }
    },
  };
}
