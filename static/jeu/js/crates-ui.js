// Fenêtre « Caisses » : un bandeau de lots défile et ralentit (tic à chaque case) jusqu'au lot gagné, comme une ouverture de caisse.
// Prix en kg du jeu uniquement ; on affiche ce qu'on gagne (« +0 kg » si perdu), jamais de négatif. `sound(nom)` : tick, click, win, lose, jackpot.
import { h } from './dom.js';
import { CRATES, PRIZES, crateCost, rollPrize } from './crates.js';
import { formatKg } from './format.js';

const REEL_MS = 4200;
const STAGGER_MS = 140;
const TILES = 48;
const WIN_TILE = 40;
const MULTI = 10;
const easeOut = (u) => 1 - (1 - u) ** 4;

const tile = (prize, winner = false) => h('div', { class: `reel-tile rarity-${prize.rarity}${winner ? ' is-winner' : ''}`, style: `--tile: ${prize.color}` }, h('span', {}, prize.tile));

// Meilleur tirage d'un lot d'ouvertures (celui qui rapporte le plus par rapport à son prix).
const bestOf = (opened) => opened.reduce((a, b) => (b.kg / b.cost > a.kg / a.cost ? b : a));
const soundFor = (prize) => (prize.rarity === 'lose' ? 'lose' : prize.rarity === 'legendary' || prize.rarity === 'epic' ? 'jackpot' : 'win');

// open(id, count) -> { opened } ou null ; getState() -> état courant. Une seule caisse : ×1 = un bandeau, ×10 = dix bandeaux qui tournent ensemble.
export function openCratesDialog(dialogs, { getState, open, reduced, sound = () => {} }) {
  const reels = h('div', { class: 'reels' });
  const prize = h('p', { class: 'crate-prize', 'aria-live': 'polite' }, 'Une caisse : tu peux tout perdre, ou gagner gros.');
  const detail = h('p', { class: 'muted crate-detail' });
  const rows = h('ul', { class: 'crate-list' });
  let busy = false;

  const makeReel = (winning, compact) => {
    const track = h('div', { class: 'reel-track' }, ...Array.from({ length: TILES }, (_, i) => (i === WIN_TILE ? tile(winning, true) : tile(rollPrize(Math.random)))));
    const box = h('div', { class: `reel${compact ? ' is-compact' : ''}`, 'aria-hidden': 'true' }, track, h('div', { class: 'reel-marker' }));
    return { box, track };
  };

  const paintRows = () => {
    const state = getState();
    const crate = CRATES[0];
    const cost = crateCost(state, crate);
    rows.replaceChildren(h('li', { class: 'crate-buy' },
      h('div', { class: 'crate-buttons' },
        h('button', { type: 'button', class: 'crate-open', disabled: busy || state.kg < cost, onclick: () => run(crate, 1) }, 'Ouvrir'),
        h('button', { type: 'button', class: 'crate-x10', disabled: busy || state.kg < cost * MULTI, onclick: () => run(crate, MULTI) }, `×${MULTI}`)),
      h('p', { class: 'crate-price num' }, `Prix : ${formatKg(cost)} kg · ×${MULTI} : ${formatKg(cost * MULTI)} kg`),
      h('p', { class: 'muted crate-how' }, `Le prix = ${crate.seconds / 60} minutes de ta production actuelle (il grimpe avec elle). Tu peux tout perdre, ou gagner jusqu'à ×15.`)));
  };

  function reveal(result) {
    const best = bestOf(result.opened);
    const total = result.opened.reduce((n, o) => n + o.kg, 0);
    const wins = result.opened.filter((o) => o.kg > 0).length;
    prize.className = `crate-prize is-revealed rarity-${best.prize.rarity}`;
    prize.textContent = result.opened.length > 1 ? (total > 0 ? `+${formatKg(total)} kg` : 'Tout perdu') : best.prize.rarity === 'lose' ? 'Perdu' : `${best.prize.label} !`;
    detail.textContent = `${result.opened.length > 1 ? `${wins} gagnée${wins > 1 ? 's' : ''} sur ${result.opened.length} · ` : ''}+${formatKg(total)} kg${result.opened.some((o) => o.prize.boost) ? ' + Production ×5 (60 s)' : ''}`;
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
    prize.className = 'crate-prize';
    prize.textContent = '…';
    detail.textContent = '';
    const compact = result.opened.length > 1;
    const built = result.opened.map((o) => makeReel(o.prize, compact));
    reels.replaceChildren(...built.map((r) => r.box));
    const tileW = compact ? 56 : 92;
    built.forEach((r) => r.box.style.setProperty('--tile-w', `${tileW}px`));
    const place = (r, x) => { r.track.style.transform = `translateX(${-x}px)`; };
    if (reduced) { built.forEach((r) => place(r, WIN_TILE * tileW)); reveal(result); return; }
    const width = built[0].box.clientWidth || 320;
    const targets = built.map(() => WIN_TILE * tileW + tileW / 2 - width / 2 + (Math.random() - 0.5) * tileW * 0.6);
    const start = performance.now();
    let lastTick = -1;
    const frame = (now) => {
      let running = false;
      built.forEach((r, i) => {
        const u = Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / REEL_MS));
        if (u < 1) running = true;
        place(r, targets[i] * easeOut(u));
      });
      const lead = targets[0] * easeOut(Math.min(1, (now - start) / REEL_MS));
      const index = Math.floor((lead + width / 2) / tileW);
      if (index !== lastTick) { lastTick = index; if (running) sound('tick'); }
      if (running && reels.isConnected) requestAnimationFrame(frame); else reveal(result);
    };
    requestAnimationFrame(frame);
  }

  const idle = makeReel(PRIZES[1], false);
  reels.append(idle.box);
  paintRows();
  dialogs.open({ title: 'Caisse', body: h('div', { class: 'crates' }, reels, prize, detail, rows) });
}
