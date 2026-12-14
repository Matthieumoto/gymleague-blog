// Effets d'ouverture des caisses : combo (gains d'affilée), feux d'artifice sur un ×15, flammes sur un ×6.
// Seuls transform et opacity sont animés (léger sur téléphone) ; rien si le mouvement réduit est demandé.
import { h } from './dom.js';

const MAX_POWER = 6;
const MAX_PARTICLES = 420;
const SPARKS = 22;
const FLAMES = 9;
const MAX_SHOUTS = 14;
const COMBO_SHOUT_FROM = 3;
const JACKPOT_MS = 2800;
const SHOUT_MS = 1900;
const COLORS = ['#ff6a13', '#ffb21e', '#ffd60a', '#ff8a1a', '#e8341c']; // orange de la marque et or

export const EMPTY_COMBO = Object.freeze({ streak: 0, best: 0, jackpots: 0, power: 0, effect: null });

// État du combo après un lot : nouvel objet, l'ancien n'est jamais modifié.
export function nextCombo(combo, prize) {
  const jackpots = combo.jackpots + (prize.rarity === 'legendary' ? 1 : 0);
  const effect = prize.rarity === 'legendary' ? 'firework' : prize.rarity === 'epic' ? 'flame' : null;
  const streak = prize.lump > 0 ? combo.streak + 1 : 0;
  return Object.freeze({
    streak,
    best: Math.max(combo.best, streak),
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

  let shouts = 0;
  const slots = new Map(); // un seul texte à la fois par emplacement : deux « JACKPOT » ne se superposent pas
  // Grand texte qui reste lisible : il surgit, tient à l'écran, puis s'efface. Plafond à part des étincelles.
  function shout(cls, text, x, y, scale, duration, slot = null) {
    if (slot) slots.get(slot)?.();
    if (shouts >= MAX_SHOUTS) return;
    const node = h('span', { class: cls }, text);
    if (!node.animate) return;
    shouts += 1;
    getLayer().append(node);
    let gone = false;
    const drop = () => { if (gone) return; gone = true; shouts -= 1; node.remove(); };
    if (slot) slots.set(slot, drop);
    node.animate([
      { transform: at(x, y, 0.3), opacity: 0 },
      { transform: at(x, y, scale * 1.2), opacity: 1, offset: 0.1 },
      { transform: at(x, y, scale), opacity: 1, offset: 0.2 },
      { transform: at(x, y - 10, scale), opacity: 1, offset: 0.8 },
      { transform: at(x, y - 50, scale * 0.9), opacity: 0 },
    ], { duration, fill: 'both', easing: 'ease-out' }).onfinish = drop;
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
    // `rect` : case gagnante à l'écran ; `gain` : texte du gain de cette caisse (« +12 M kg »).
    celebrate(combo, rect, gain = '') {
      if (reduced || !rect) return;
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const w = window.innerWidth;
      const hgt = window.innerHeight;
      if (combo.streak >= COMBO_SHOUT_FROM) {
        shout('crate-shout is-combo', `COMBO ×${combo.streak}`, w * (0.22 + Math.random() * 0.56), hgt * (Math.random() < 0.5 ? 0.14 + Math.random() * 0.1 : 0.62 + Math.random() * 0.16), 1 + Math.min(combo.streak, 10) * 0.05, SHOUT_MS, `combo-${combo.streak % 2}`);
      }
      if (combo.effect === 'flame') {
        flames(x, y);
        shout('crate-shout is-epic', `×6 ${gain}`, Math.min(w * 0.72, Math.max(w * 0.28, x)), y, 1, SHOUT_MS);
        return;
      }
      if (combo.effect !== 'firework') return;
      firework(x, y, 0);
      // Chaque ×15 de plus dans la même ouverture : des fusées ailleurs sur l'écran.
      for (let i = 1; i <= 4 + combo.power * 2; i += 1) firework(w * (0.08 + Math.random() * 0.84), hgt * (0.08 + Math.random() * 0.8), i * 180);
      const label = combo.jackpots > 1 ? `JACKPOT ×${combo.jackpots} !` : 'JACKPOT !';
      shout('crate-shout', label, w / 2, hgt * 0.38, 1 + combo.power * 0.04, JACKPOT_MS, 'jackpot');
      shout('crate-shout is-gain', gain, w / 2, hgt * 0.38 + 80, 1, JACKPOT_MS, 'gain');
    },
    // Bilan de fin d'ouverture : le total gagné, en grand.
    total(text) {
      if (reduced) return;
      const w = window.innerWidth;
      const hgt = window.innerHeight;
      for (let i = 0; i < 6; i += 1) firework(w * (0.1 + Math.random() * 0.8), hgt * (0.12 + Math.random() * 0.6), i * 200);
      shout('crate-shout is-total', text, w / 2, hgt * 0.55, 1, JACKPOT_MS + 600, 'gain');
    },
  };
}
