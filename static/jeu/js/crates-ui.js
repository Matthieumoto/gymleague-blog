// Fenêtre « Caisses » : choix de la caisse, secousse, révélation du lot avec sa rareté (couleurs, halo). Prix en kg du jeu uniquement.
import { h, svgEl } from './dom.js';
import { CRATES, crateCost } from './crates.js';
import { formatKg } from './format.js';

const SHAKE_MS = 650;
const MULTI = 10;

const crateIcon = (color) => svgEl('svg', { viewBox: '0 0 64 64', class: 'crate-svg', 'aria-hidden': 'true' }, [
  svgEl('rect', { x: 8, y: 22, width: 48, height: 34, rx: 5, fill: color, stroke: '#1d1d1f', 'stroke-width': 2 }),
  svgEl('rect', { x: 5, y: 12, width: 54, height: 14, rx: 5, fill: color, stroke: '#1d1d1f', 'stroke-width': 2 }),
  svgEl('rect', { x: 28, y: 12, width: 8, height: 44, fill: '#ffffff', opacity: 0.85 }),
  svgEl('circle', { cx: 32, cy: 34, r: 4, fill: '#1d1d1f' }),
]);

const prizeText = (opened) => {
  const best = opened.reduce((a, b) => (b.kg / b.cost > a.kg / a.cost ? b : a));
  const total = opened.reduce((n, o) => n + o.kg, 0);
  const spent = opened.reduce((n, o) => n + o.cost, 0);
  const boost = opened.some((o) => o.prize.boost);
  return { best, line: `${opened.length > 1 ? `${opened.length} caisses · ` : ''}+${formatKg(total)} kg (prix ${formatKg(spent)} kg)${boost ? ' + Production ×5 (60 s)' : ''}` };
};

// open(id, count) -> { opened } ou null ; getState() -> état courant (pour les prix et les kg).
export function openCratesDialog(dialogs, { getState, open, reduced }) {
  const stage = h('div', { class: 'crate-stage' });
  const prize = h('p', { class: 'crate-prize', 'aria-live': 'polite' }, 'Choisis une caisse. Le contenu est tiré au sort.');
  const detail = h('p', { class: 'muted crate-detail' });
  const rows = h('ul', { class: 'crate-list' });
  let busy = false;

  const paintRows = () => {
    const state = getState();
    rows.replaceChildren(...CRATES.map((crate) => {
      const cost = crateCost(state, crate);
      const can1 = !busy && state.kg >= cost;
      const canMulti = !busy && state.kg >= cost * MULTI;
      const go = (n) => run(crate, n);
      return h('li', { class: 'crate-row', style: `--crate: ${crate.color}` },
        h('div', { class: 'crate-info' }, h('strong', {}, crate.name), h('small', { class: 'num' }, `${formatKg(cost)} kg`)),
        h('button', { type: 'button', class: 'chunky chunky-purple', disabled: !can1, onclick: () => go(1) }, 'Ouvrir'),
        h('button', { type: 'button', class: 'chunky chunky-blue', disabled: !canMulti, onclick: () => go(MULTI) }, `×${MULTI}`));
    }));
  };

  function run(crate, count) {
    if (busy) return;
    const result = open(crate.id, count);
    if (!result) return;
    busy = true;
    paintRows();
    prize.className = 'crate-prize';
    prize.textContent = '…';
    detail.textContent = '';
    stage.replaceChildren(crateIcon(crate.color));
    stage.classList.toggle('is-shaking', !reduced);
    const reveal = () => {
      stage.classList.remove('is-shaking');
      const text = prizeText(result.opened);
      const rarity = text.best.prize.rarity;
      prize.className = `crate-prize is-revealed rarity-${rarity}`;
      prize.textContent = `${text.best.prize.label} !`;
      detail.textContent = text.line;
      stage.dataset.rarity = rarity;
      busy = false;
      paintRows();
    };
    if (reduced) reveal(); else setTimeout(reveal, SHAKE_MS);
  }

  stage.append(crateIcon('#ffc247'));
  paintRows();
  dialogs.open({ title: 'Caisses', body: h('div', { class: 'crates' }, stage, prize, detail, rows) });
}
