// Dialogues d'action : confirmation du Rebirth, roue, retour d'absence.
import { h, svgEl } from './dom.js';
import { WHEEL, spinRemaining } from './wheel.js';
import { rewardLabel } from './rewards.js';
import { formatKg, formatInt, formatMult, formatDuration, formatTrophies } from './format.js';

const ROLL_MS = 1500;
const SPIN_MS = 3400;
const SEGMENT_COLORS = Object.freeze(['#ff6a13', '#ffc247', '#2f9bff', '#34c759', '#af52de', '#ff3b6b', '#00c7be', '#ffd60a']);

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

// Roue gratuite : 8 segments, premier tour offert puis toutes les 30 min de jeu, tour supplémentaire si une pub récompensée est disponible.
export function openWheelDialog(dialogs, state, { onSpin, reduced, adSpin = null }) {
  const size = 200;
  const n = WHEEL.length;
  const arc = (2 * Math.PI) / n;
  const slices = WHEEL.map((seg, i) => {
    const a0 = i * arc - Math.PI / 2 - arc / 2;
    const a1 = a0 + arc;
    const p = (a, r) => `${size / 2 + r * Math.cos(a)} ${size / 2 + r * Math.sin(a)}`;
    const mid = (a0 + a1) / 2;
    const text = svgEl('text', { x: size / 2 + 62 * Math.cos(mid), y: size / 2 + 62 * Math.sin(mid), 'text-anchor': 'middle', transform: `rotate(${(mid * 180) / Math.PI + 90} ${size / 2 + 62 * Math.cos(mid)} ${size / 2 + 62 * Math.sin(mid)})` });
    text.textContent = seg.label;
    return [svgEl('path', { d: `M${size / 2} ${size / 2} L${p(a0, 96)} A96 96 0 0 1 ${p(a1, 96)} Z`, fill: SEGMENT_COLORS[i % SEGMENT_COLORS.length], stroke: '#ffffff', 'stroke-width': 2 }), text];
  }).flat();
  const wheel = svgEl('svg', { viewBox: `0 0 ${size} ${size}`, class: 'wheel', role: 'img', 'aria-label': 'Roue de récompenses' }, slices);
  const pointer = h('p', { class: 'dlg-pointer', 'aria-hidden': 'true' }, '▼');
  const result = h('p', { class: 'dlg-hero', 'aria-live': 'polite' });
  const status = h('p', { class: 'muted' }, spinRemaining(state) > 0 ? `Prochain tour gratuit dans ${formatDuration(spinRemaining(state))} de jeu.` : 'Ton tour gratuit est prêt.');
  let busy = false;
  const run = (free) => {
    if (busy) return;
    const spun = onSpin(free);
    if (!spun) return;
    busy = true;
    result.classList.remove('is-won'); wheel.classList.remove('is-won');
    const turn = 360 * 5 - (spun.index * 360) / n;
    wheel.style.transform = reduced ? `rotate(${-(spun.index * 360) / n}deg)` : `rotate(${turn}deg)`;
    setTimeout(() => { result.textContent = `${spun.segment.label} : ${rewardLabel(spun.segment.reward)}`; result.classList.add('is-won'); wheel.classList.add('is-won'); busy = false; }, reduced ? 0 : SPIN_MS);
  };
  const go = h('button', { type: 'button', class: 'chunky chunky-purple', disabled: spinRemaining(state) > 0, onclick: () => run(false) }, 'Tourner la roue');
  const extra = adSpin ? h('button', { type: 'button', class: 'chunky chunky-blue', onclick: async () => { if (await adSpin()) run(true); } }, 'Un tour de plus : regarder une pub') : null;
  dialogs.open({ title: 'Roue gratuite', body: h('div', {}, pointer, wheel, result, status), actions: [go, ...(extra ? [extra] : [])] });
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
