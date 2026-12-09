// Fenêtre « Caisses » : un bandeau de lots défile et ralentit (tic à chaque case) jusqu'au lot gagné, comme une ouverture de caisse.
// Prix en kg du jeu uniquement ; on affiche ce qu'on gagne (« +0 kg » si perdu), jamais de négatif. `sound(nom)` : tick, click, win, lose, jackpot.
import { h } from './dom.js';
import { CRATES, PRIZES, crateCost, rollPrize } from './crates.js';
import { formatKg } from './format.js';

const REEL_MS = 4600;
const TILE_W = 92;
const TILES = 48;
const WIN_TILE = 40;
const MULTI = 10;
const easeOut = (u) => 1 - (1 - u) ** 4;

const tile = (prize, winner = false) => h('div', { class: `reel-tile rarity-${prize.rarity}${winner ? ' is-winner' : ''}`, style: `--tile: ${prize.color}` }, h('span', {}, prize.tile));

// Meilleur tirage d'un lot d'ouvertures (celui qui rapporte le plus par rapport à son prix).
const bestOf = (opened) => opened.reduce((a, b) => (b.kg / b.cost > a.kg / a.cost ? b : a));
const soundFor = (prize) => (prize.rarity === 'lose' ? 'lose' : prize.rarity === 'legendary' || prize.rarity === 'epic' ? 'jackpot' : 'win');

// open(id, count) -> { opened } ou null ; getState() -> état courant.
export function openCratesDialog(dialogs, { getState, open, reduced, sound = () => {} }) {
  const track = h('div', { class: 'reel-track' });
  const reel = h('div', { class: 'reel', 'aria-hidden': 'true' }, track, h('div', { class: 'reel-marker' }));
  const prize = h('p', { class: 'crate-prize', 'aria-live': 'polite' }, 'Choisis une caisse. Tu peux tout perdre, ou gagner gros.');
  const detail = h('p', { class: 'muted crate-detail' });
  const rows = h('ul', { class: 'crate-list' });
  let busy = false;

  const fillReel = (winning) => {
    const tiles = Array.from({ length: TILES }, (_, i) => (i === WIN_TILE ? tile(winning, true) : tile(rollPrize(Math.random))));
    track.replaceChildren(...tiles);
    track.style.transform = 'translateX(0)';
  };

  const paintRows = () => {
    const state = getState();
    rows.replaceChildren(...CRATES.map((crate) => {
      const cost = crateCost(state, crate);
      const can1 = !busy && state.kg >= cost;
      const canMulti = !busy && state.kg >= cost * MULTI;
      return h('li', { class: 'crate-row', style: `--crate: ${crate.color}` },
        h('div', { class: 'crate-info' }, h('strong', {}, crate.name), h('small', { class: 'num' }, `Prix ${formatKg(cost)} kg`)),
        h('button', { type: 'button', class: 'chunky chunky-purple', disabled: !can1, onclick: () => run(crate, 1) }, 'Ouvrir'),
        h('button', { type: 'button', class: 'chunky chunky-blue', disabled: !canMulti, onclick: () => run(crate, MULTI) }, `×${MULTI}`));
    }));
  };

  function reveal(result, best) {
    const total = result.opened.reduce((n, o) => n + o.kg, 0);
    const lost = best.prize.rarity === 'lose';
    prize.className = `crate-prize is-revealed rarity-${best.prize.rarity}`;
    prize.textContent = result.opened.length > 1 ? (total > 0 ? `+${formatKg(total)} kg` : 'Perdu') : lost ? 'Perdu' : `${best.prize.label} !`;
    detail.textContent = `${result.opened.length > 1 ? `${result.opened.length} caisses · ` : ''}+${formatKg(total)} kg${best.prize.boost ? ' + Production ×5 (60 s)' : ''}`;
    sound(total > 0 ? soundFor(best.prize) : 'lose');
    busy = false;
    paintRows();
  }

  function run(crate, count) {
    if (busy) return;
    const result = open(crate.id, count);
    if (!result) return;
    busy = true;
    paintRows();
    const best = bestOf(result.opened);
    prize.className = 'crate-prize';
    prize.textContent = '…';
    detail.textContent = '';
    fillReel(best.prize);
    if (reduced) { track.style.transform = `translateX(${-(WIN_TILE * TILE_W)}px)`; reveal(result, best); return; }
    const width = reel.clientWidth || 320;
    const target = WIN_TILE * TILE_W + TILE_W / 2 - width / 2 + (Math.random() - 0.5) * TILE_W * 0.6;
    const start = performance.now();
    let last = -1;
    const frame = (now) => {
      const u = Math.min(1, (now - start) / REEL_MS);
      const x = target * easeOut(u);
      track.style.transform = `translateX(${-x}px)`;
      const index = Math.floor((x + width / 2) / TILE_W);
      if (index !== last) { last = index; if (u < 1) sound('tick'); }
      if (u < 1 && track.isConnected) requestAnimationFrame(frame); else reveal(result, best);
    };
    requestAnimationFrame(frame);
  }

  fillReel(PRIZES[1]);
  paintRows();
  dialogs.open({ title: 'Caisses', body: h('div', { class: 'crates' }, reel, prize, detail, rows) });
}
