// Effets d'ouverture des caisses : combo (gains d'affilée), feux d'artifice sur un ×15, flammes sur un ×6.
// Seuls transform et opacity sont animés (léger sur téléphone) ; rien si le mouvement réduit est demandé.
import { h } from './dom.js';

const MAX_POWER = 6;
const MAX_PARTICLES = 420;
const SPARKS = 22;
const FLAMES = 9;
const COLORS = ['#ff6a13', '#ffb21e', '#ffd60a', '#ff8a1a', '#e8341c']; // orange de la marque et or

export const EMPTY_COMBO = Object.freeze({ streak: 0, jackpots: 0, power: 0, effect: null });

// État du combo après un lot : nouvel objet, l'ancien n'est jamais modifié.
export function nextCombo(combo, prize) {
  const jackpots = combo.jackpots + (prize.rarity === 'legendary' ? 1 : 0);
  const effect = prize.rarity === 'legendary' ? 'firework' : prize.rarity === 'epic' ? 'flame' : null;
  return Object.freeze({
    streak: prize.lump > 0 ? combo.streak + 1 : 0,
    jackpots,
    power: effect === 'firework' ? Math.min(MAX_POWER, jackpots) : effect ? 1 : 0,
    effect,
  });
}

export function createCrateFx(host, { reduced = false } = {}) {
  let layer = null;
  let live = 0;

  const getLayer = () => {
    if (!layer || !layer.isConnected) { layer = h('div', { class: 'crate-fx', 'aria-hidden': 'true' }); host.append(layer); live = 0; }
    return layer;
  };

  function particle(cls, text, frames, options) {
    if (live >= MAX_PARTICLES) return;
    const node = h('span', { class: cls }, text);
    if (!node.animate) return;
    live += 1;
    getLayer().append(node);
    node.animate(frames, { fill: 'both', ...options }).onfinish = () => { live -= 1; node.remove(); };
  }

  const at = (x, y, s = 1) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;

  function firework(x, y, delay) {
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    for (let i = 0; i < SPARKS; i += 1) {
      const angle = (i / SPARKS) * Math.PI * 2;
      const r = 90 + Math.random() * 150;
      const spark = `crate-spark${i % 3 === 0 ? ' is-white' : ''}`;
      particle(spark, '', [
        { transform: at(x, y, 0.4), opacity: 1, color },
        { transform: at(x + Math.cos(angle) * r, y + Math.sin(angle) * r, 1.2), opacity: 1, offset: 0.6, color },
        { transform: at(x + Math.cos(angle) * r * 1.15, y + Math.sin(angle) * r * 1.15 + 60, 0.2), opacity: 0, color },
      ], { duration: 900, delay, easing: 'cubic-bezier(.1, .7, .3, 1)' });
    }
  }

  function flames(x, y) {
    for (let i = 0; i < FLAMES; i += 1) {
      const dx = (Math.random() - 0.5) * 120;
      particle('crate-flame', '🔥', [
        { transform: at(x + dx, y + 8, 0.4), opacity: 0 },
        { transform: at(x + dx, y - 14, 1.4), opacity: 1, offset: 0.3 },
        { transform: at(x + dx * 1.2, y - 80 - Math.random() * 40, 0.6), opacity: 0 },
      ], { duration: 850, delay: i * 45, easing: 'ease-out' });
    }
  }

  return {
    // `rect` : case gagnante à l'écran.
    celebrate(combo, rect) {
      if (reduced || !combo.effect || !rect) return;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      if (combo.effect === 'flame') { flames(x, y); return; }
      const w = window.innerWidth;
      const hgt = window.innerHeight;
      firework(x, y, 0);
      // Chaque ×15 de plus dans la même ouverture : des fusées ailleurs sur l'écran.
      for (let i = 1; i <= 4 + combo.power * 2; i += 1) firework(w * (0.08 + Math.random() * 0.84), hgt * (0.08 + Math.random() * 0.8), i * 110);
      const label = combo.jackpots > 1 ? `JACKPOT ×${combo.jackpots} !` : 'JACKPOT !';
      particle('crate-shout', label, [
        { transform: at(w / 2, hgt * 0.4, 0.3), opacity: 0 },
        { transform: at(w / 2, hgt * 0.4, 1 + combo.power * 0.12), opacity: 1, offset: 0.25 },
        { transform: at(w / 2, hgt * 0.34, 1), opacity: 0 },
      ], { duration: 1300, easing: 'ease-out' });
    },
  };
}
