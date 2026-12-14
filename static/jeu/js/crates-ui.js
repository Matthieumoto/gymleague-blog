// Fenêtre « Caisses » : un bandeau de lots défile et ralentit (tic à chaque case) jusqu'au lot gagné, comme une ouverture de caisse.
// Prix en kg du jeu uniquement ; on affiche ce qu'on gagne (« +0 kg » si perdu), jamais de négatif. `sound(nom)` : tick, click, win, lose, jackpot.
import { h } from './dom.js';
import { CRATES, PRIZES, CRATE_AMOUNTS, CRATE_BATCH, CRATE_MAX, crateCost, rollPrize } from './crates.js';
import { formatKg } from './format.js';

const REEL_MS = 4200;
const STAGGER_MS = 60;
const TILES = 48;
const WIN_TILE = 40;
const CHAIN_REEL_MS = 2000;
const easeOut = (u) => 1 - (1 - u) ** 4;

const tile = (prize, winner = false) => h('div', { class: `reel-tile rarity-${prize.rarity}`, 'data-win': winner ? '1' : null, style: `--tile: ${prize.color}` }, h('span', {}, prize.tile));

// Meilleur tirage d'un lot d'ouvertures (celui qui rapporte le plus par rapport à son prix).
const bestOf = (opened) => opened.reduce((a, b) => (b.kg / b.cost > a.kg / a.cost ? b : a));
const soundFor = (prize) => (prize.rarity === 'lose' ? 'lose' : prize.rarity === 'legendary' || prize.rarity === 'epic' ? 'jackpot' : 'win');

// open(id, count) -> { opened } ou null ; getState() -> état courant. Une seule caisse = un bandeau ; en masse, une pluie de bandeaux plein écran.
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

  const affordable = () => {
    const state = getState();
    const cost = crateCost(state, CRATES[0]);
    return Math.min(CRATE_MAX, Math.floor(state.kg / cost));
  };

  const paintRows = () => {
    const state = getState();
    const crate = CRATES[0];
    const cost = crateCost(state, crate);
    const n = affordable();
    rows.replaceChildren(h('li', { class: 'crate-buy' },
      h('div', { class: 'crate-buttons' },
        h('button', { type: 'button', class: 'crate-open', disabled: busy || n < 1, onclick: () => run(1) }, 'Ouvrir'),
        ...CRATE_AMOUNTS.map((amount) => h('button', { type: 'button', class: 'crate-x10', disabled: busy || n < 2, onclick: () => run(amount) }, `×${amount}`)),
        h('button', { type: 'button', class: 'crate-x10', disabled: busy || n < 2, onclick: () => run(CRATE_MAX) }, n > 1 ? `MAX · ${n}` : 'MAX')),
      h('p', { class: 'crate-price num' }, `Prix : ${formatKg(cost)} kg la caisse`),
      h('p', { class: 'muted crate-how' }, `Le prix = ${crate.seconds / 60} minutes de ta production actuelle (il grimpe avec elle). MAX ouvre tout ce que tu peux payer (jusqu’à ${CRATE_MAX}), ${CRATE_BATCH} par ${CRATE_BATCH}. Tu peux tout perdre, ou gagner jusqu'à ×15.`)));
  };

  // Anime un lot de bandeaux ; se résout quand le dernier s'arrête.
  function animate(result, duration) {
    const compact = result.opened.length > 1;
    const built = result.opened.map((o) => makeReel(o.prize, compact));
    reels.replaceChildren(...built.map((r) => r.box));
    const tileW = compact ? 56 : 92;
    built.forEach((r) => r.box.style.setProperty('--tile-w', `${tileW}px`));
    const place = (r, x) => { r.track.style.transform = `translateX(${-x}px)`; };
    if (reduced) { built.forEach((r) => place(r, WIN_TILE * tileW)); return Promise.resolve(); }
    return new Promise((resolve) => {
      const width = built[0].box.clientWidth || 320;
      const targets = built.map(() => WIN_TILE * tileW + tileW / 2 - width / 2 + (Math.random() - 0.5) * tileW * 0.6);
      const start = performance.now();
      let lastTick = -1;
      const frame = (now) => {
        let running = false;
        built.forEach((r, i) => {
          const u = Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / duration));
          if (u < 1) running = true;
          place(r, targets[i] * easeOut(u));
        });
        const lead = targets[0] * easeOut(Math.min(1, (now - start) / duration));
        const index = Math.floor((lead + width / 2) / tileW);
        if (index !== lastTick) { lastTick = index; if (running) sound('tick'); }
        if (running && reels.isConnected) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    }).then(() => built.forEach((r) => r.track.querySelector('[data-win]')?.classList.add('is-winner')));
  }

  function reveal(all) {
    const best = bestOf(all);
    const total = all.reduce((n, o) => n + o.kg, 0);
    const wins = all.filter((o) => o.kg > 0).length;
    prize.className = `crate-prize is-revealed rarity-${best.prize.rarity}`;
    prize.textContent = all.length > 1 ? (total > 0 ? `+${formatKg(total)} kg` : 'Tout perdu') : best.prize.rarity === 'lose' ? 'Perdu' : `${best.prize.label} !`;
    detail.textContent = `${all.length > 1 ? `${all.length} caisses · ${wins} gagnée${wins > 1 ? 's' : ''} · meilleur lot : ${best.prize.tile} · ` : ''}+${formatKg(total)} kg${all.some((o) => o.prize.boost) ? ' + Production ×5 (60 s)' : ''}`;
    sound(total > 0 ? soundFor(best.prize) : 'lose');
  }

  // `count` : nombre demandé, enchaîné par lots de CRATE_BATCH tant que c’est payable et que la fenêtre reste ouverte.
  async function run(count) {
    if (busy) return;
    busy = true;
    const dlg = reels.closest?.('dialog');
    if (count > 1) dlg?.classList.add('is-rain');
    else dlg?.classList.remove('is-rain');
    dlg?.addEventListener('close', () => dlg.classList.remove('is-rain'), { once: true });
    paintRows();
    prize.className = 'crate-prize';
    prize.textContent = '…';
    detail.textContent = '';
    const all = [];
    let left = Math.min(count, affordable());
    while (left > 0) {
      const result = open(CRATES[0].id, Math.min(CRATE_BATCH, left));
      if (!result) break;
      left -= result.opened.length;
      all.push(...result.opened);
      detail.textContent = count > 1 ? `${all.length} caisses ouvertes…` : '';
      await animate(result, count > 1 ? CHAIN_REEL_MS : REEL_MS);
      if (!reels.isConnected || (dlg && !dlg.open)) break;
      if (count > 1) left = Math.min(left, affordable());
    }
    busy = false;
    if (all.length) reveal(all);
    paintRows();
  }

  const idle = makeReel(PRIZES[1], false);
  reels.append(idle.box);
  paintRows();
  dialogs.open({ title: 'Caisse', body: h('div', { class: 'crates' }, reels, prize, detail, rows) });
}
