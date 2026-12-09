// Dialogues d'action : confirmation du Rebirth, roue, retour d'absence.
import { h, svgEl } from './dom.js';
import { WHEEL, spinRemaining } from './wheel.js';
import { rewardLabel } from './rewards.js';
import { formatKg, formatInt, formatMult, formatDuration, formatTrophies } from './format.js';

const ROLL_MS = 1500;
const SPIN_MS = 4200;

// Compteur « qui défile » : de 0 à `to` (instantané si le mouvement est réduit).
export function rollNumber(node, to, format, reduced, ms = ROLL_MS) {
  if (reduced) { node.textContent = format(to); return; }
  const start = performance.now();
  const step = (now) => {
    const u = Math.min(1, (now - start) / ms);
    node.textContent = format(to * (1 - (1 - u) ** 3));
    if (u < 1 && node.isConnected) requestAnimationFrame(step); else node.textContent = format(to);
  };
  requestAnimationFrame(step);
}

const list = (items) => h('ul', {}, ...items.map((t) => h('li', {}, t)));

// Rebirth : ce qui est gardé, ce qui est perdu, le gain. Rien ne se fait sans confirmation.
export function openRebirthDialog(dialogs, preview, onConfirm) {
  const confirm = h('button', { type: 'button', class: 'chunky chunky-purple', onclick: () => { dialogs.close(); onConfirm(); } }, 'Faire mon Rebirth');
  dialogs.open({
    title: 'Faire un Rebirth ?',
    closeLabel: 'Pas maintenant',
    actions: [confirm],
    body: h('div', {},
      h('p', { class: 'dlg-hero' }, `+${formatTrophies(preview.gain)}`),
      h('p', {}, `Ta production permanente passe de ×${formatMult(preview.bonusBefore).slice(1)} à ×${formatMult(preview.bonusAfter).slice(1)}. Tu recommences avec 0 kg, mais plus fort.`),
      h('div', { class: 'dlg-two' },
        h('div', {}, h('strong', {}, 'Tu gardes'), list(preview.kept)),
        h('div', {}, h('strong', {}, 'Tu perds'), h('p', { class: 'muted' }, 'Tes kg et ces améliorations :'), list(preview.lost)))),
  });
}

// Roue gratuite : segments de tailles inégales (largeur = probabilité), certains perdent. Premier tour offert puis un tour toutes les 30 min de jeu.
// Repère à droite ; la roue tourne par requestAnimationFrame pour faire « tic » à chaque segment qui passe. `sound(nom)` : tick, click, win, lose, jackpot.
const SIZE = 200;
const SPIN_TURNS = 6;
const easeOut = (u) => 1 - (1 - u) ** 4;

export function wheelLayout(wheel = WHEEL) {
  // Largeur visuelle minimale : un segment très rare reste lisible (la probabilité, elle, suit le vrai poids).
  const width = (w) => Math.max(w.weight, 6);
  const total = wheel.reduce((n, w) => n + width(w), 0);
  let cum = 0;
  return wheel.map((seg, i) => {
    const start = -90 + (cum / total) * 360;
    cum += width(seg);
    const end = -90 + (cum / total) * 360;
    return { i, seg, start, end, mid: (start + end) / 2 };
  });
}
// Rotation finale (degrés) qui amène le centre du segment `index` sous le repère de droite (0°), avec un petit écart aléatoire dans le segment.
export const wheelRotation = (layout, index, jitter = 0) => {
  const l = layout[index];
  return SPIN_TURNS * 360 - l.mid + jitter * (l.end - l.start) * 0.8;
};

export function openWheelDialog(dialogs, state, { onSpin, reduced, adSpin = null, sound = () => {} }) {
  const layout = wheelLayout();
  const c = SIZE / 2;
  const pt = (deg, r) => `${c + r * Math.cos((deg * Math.PI) / 180)} ${c + r * Math.sin((deg * Math.PI) / 180)}`;
  const slices = layout.map(({ seg, start, end, mid }) => {
    const text = svgEl('text', { x: c + 92, y: c + 4, 'text-anchor': 'end', transform: `rotate(${mid} ${c} ${c})` });
    text.textContent = seg.short;
    const large = end - start > 180 ? 1 : 0;
    return [svgEl('path', { d: `M${c} ${c} L${pt(start, 98)} A98 98 0 ${large} 1 ${pt(end, 98)} Z`, fill: seg.color, stroke: '#ffffff', 'stroke-width': 2 }), text];
  }).flat();
  const wheel = svgEl('svg', { viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'wheel', role: 'img', 'aria-label': 'Roue de récompenses' }, slices);
  const pointer = h('span', { class: 'wheel-pointer', 'aria-hidden': 'true' }, '◀');
  const result = h('p', { class: 'dlg-hero', 'aria-live': 'polite' });
  const detail = h('p', { class: 'muted', style: 'text-align:center;margin:0' });
  const status = h('p', { class: 'muted', style: 'text-align:center' });
  let busy = false;
  let angle = 0;
  const paintStatus = (next) => {
    const wait = spinRemaining(next);
    go.hidden = wait > 0;
    status.textContent = wait > 0 ? `Prochain tour gratuit dans ${formatDuration(wait)} de jeu.` : 'Ton tour gratuit est prêt.';
  };
  const run = (free) => {
    if (busy) return;
    const spun = onSpin(free);
    if (!spun) return;
    busy = true;
    go.hidden = true;
    result.className = 'dlg-hero';
    result.textContent = '…';
    detail.textContent = '';
    const target = wheelRotation(layout, spun.index, Math.random() - 0.5);
    const from = angle;
    const finish = () => {
      angle = target;
      wheel.style.transform = `rotate(${target}deg)`;
      const win = spun.won;
      result.textContent = win ? spun.segment.short === 'JACKPOT' ? 'JACKPOT !' : `Gagné : ${spun.segment.short}` : 'Perdu';
      result.classList.add(win ? 'is-won' : 'is-lost');
      if (win) wheel.classList.add('is-won');
      detail.textContent = spun.kg > 0 ? `+${formatKg(spun.kg)} kg` : win ? rewardLabel(spun.segment.reward) : '+0 kg';
      sound(!win ? 'lose' : spun.segment.short === 'JACKPOT' ? 'jackpot' : 'win');
      busy = false;
      paintStatus(spun.state ?? state);
    };
    wheel.classList.remove('is-won');
    if (reduced) { finish(); return; }
    const start = performance.now();
    let lastTick = -1;
    const frame = (now) => {
      const u = Math.min(1, (now - start) / SPIN_MS);
      const a = from + (target - from) * easeOut(u);
      wheel.style.transform = `rotate(${a}deg)`;
      const tick = Math.floor(a / 18);
      if (tick !== lastTick) { lastTick = tick; if (u < 1) sound('tick'); }
      if (u < 1 && wheel.isConnected) requestAnimationFrame(frame); else finish();
    };
    requestAnimationFrame(frame);
  };
  const go = h('button', { type: 'button', class: 'chunky chunky-purple', onclick: () => run(false) }, 'Tourner la roue');
  const extra = adSpin ? h('button', { type: 'button', class: 'chunky chunky-blue', onclick: async () => { if (await adSpin()) run(true); } }, 'Un tour de plus : regarder une pub') : null;
  paintStatus(state);
  dialogs.open({ title: 'Roue gratuite', body: h('div', {}, h('div', { class: 'wheel-wrap' }, wheel, pointer), result, detail, status), actions: [go, ...(extra ? [extra] : [])] });
}

// Retour d'absence : reps et kg qui défilent, durée, plafond, bouton pour ramasser (et ×2 si une pub est proposée).
export function openAwayDialog(dialogs, gain, { reduced, onCollect, adDouble = null }) {
  const reps = h('span', { class: 'num' }, '0');
  const kg = h('span', { class: 'num' }, '0');
  const doubled = h('p', { class: 'muted', 'aria-live': 'polite' });
  const collect = h('button', { type: 'button', class: 'chunky chunky-purple', onclick: () => dialogs.close() }, 'Ramasser');
  const double = adDouble ? h('button', { type: 'button', class: 'chunky chunky-blue', onclick: async (e) => {
    e.currentTarget.disabled = true;
    const extra = await adDouble();
    if (extra > 0) { doubled.textContent = `Gains doublés : +${formatKg(extra)} kg de plus.`; e.currentTarget.hidden = true; } else e.currentTarget.disabled = false;
  } }, 'Doubler : regarder une pub') : null;
  dialogs.open({
    title: 'Content de te revoir !',
    closeLabel: '',
    whenClosed: onCollect,
    actions: [collect, ...(double ? [double] : [])],
    body: h('div', {},
      h('p', { class: 'dlg-hero' }, 'Pendant ton absence, il a poussé ', reps, ' reps : +', kg, ' kg'),
      h('p', { class: 'muted num' }, `Absent ${formatDuration(gain.seconds)}${gain.capped ? ' (plafond atteint : une amélioration ou un Rebirth le repousse)' : ''}. Aucune pénalité : 100 % de ta production.`),
      doubled),
  });
  rollNumber(reps, gain.reps, (v) => formatInt(v), reduced);
  rollNumber(kg, gain.kg, (v) => formatKg(v), reduced);
}
