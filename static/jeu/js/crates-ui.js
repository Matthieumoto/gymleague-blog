// Fenêtre « Caisses » : un bandeau de lots défile et ralentit (tic à chaque case) jusqu'au lot gagné, comme une ouverture de caisse.
// Prix en kg du jeu uniquement ; on affiche ce qu'on gagne (« +0 kg » si perdu), jamais de négatif. `sound(nom)` : tick, click, win, lose, jackpot.
import { h } from './dom.js';
import { CRATES, PRIZES, CRATE_AMOUNTS, CRATE_BATCH, CRATE_MAX, crateCost, rollPrize } from './crates.js';
import { formatKg } from './format.js';
import { EMPTY_COMBO, nextCombo, createCrateFx } from './crate-fx.js';

const REEL_MS = 2200;
const STAGGER_MS = 18;
const TILES = 48;
const WIN_TILE = 40;
const CHAIN_REEL_MS = 1100; // premier lot
const NEXT_REEL_MS = 800; // lots suivants : ça déroule
const HOLD_MS = 500; // on laisse voir le lot avant le suivant
const JACKPOT_HOLD_MS = 1800;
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
  const comboLabel = h('p', { class: 'crate-combo', 'aria-hidden': 'true' });
  const tally = h('p', { class: 'crate-tally num', 'aria-hidden': 'true' });
  let gained = 0;
  let busy = false;
  let skip = false;
  const skipBtn = h('button', { type: 'button', class: 'crate-skip', onclick: () => { skip = true; } }, 'Passer ⏩');
  skipBtn.hidden = true;
  let combo = EMPTY_COMBO;
  let fx = null;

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

  // Un bandeau vient de s'arrêter : case gagnante, combo, effets.
  function land(reel, won, kg) {
    gained += kg;
    tally.textContent = `+${formatKg(gained)} kg`;
    if (kg > 0) tally.animate?.([{ transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 160 });
    const winner = reel.track.querySelector?.('[data-win]');
    winner?.classList.add('is-winner');
    reel.box.classList?.add(`is-${won.rarity}`);
    combo = nextCombo(combo, won);
    // Le meilleur combo de l'ouverture reste affiché : il ne disparaît pas à la première caisse perdue.
    comboLabel.textContent = combo.best < 2 ? '' : combo.streak > 1 ? `COMBO ×${combo.streak} · max ×${combo.best}` : `COMBO max ×${combo.best}`;
    comboLabel.style.setProperty('--hot', String(Math.min(combo.streak, 10)));
    if (combo.streak > 1) comboLabel.animate?.([{ transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 180 });
    if (combo.effect) sound(combo.effect === 'firework' ? 'jackpot' : 'win');
    fx?.celebrate(combo, winner?.getBoundingClientRect?.(), `+${formatKg(kg)} kg`);
  }

  // Pause lisible entre deux lots, interrompue par « Passer ».
  async function hold(ms) {
    for (let t = 0; t < ms && !skip && !reduced; t += 100) await new Promise((resolve) => setTimeout(resolve, 100));
  }

  // Anime un lot de bandeaux ; se résout quand le dernier s'arrête.
  function animate(result, duration) {
    const compact = result.opened.length > 1;
    const built = result.opened.map((o) => makeReel(o.prize, compact));
    reels.replaceChildren(...built.map((r) => r.box));
    const tileW = compact ? 56 : 92;
    built.forEach((r) => r.box.style.setProperty('--tile-w', `${tileW}px`));
    const place = (r, x) => { r.track.style.transform = `translateX(${-x}px)`; };
    if (reduced) { built.forEach((r, i) => { place(r, WIN_TILE * tileW); land(r, result.opened[i].prize, result.opened[i].kg); }); return Promise.resolve(); }
    return new Promise((resolve) => {
      const width = built[0].box.clientWidth || 320;
      const targets = built.map(() => WIN_TILE * tileW + tileW / 2 - width / 2 + (Math.random() - 0.5) * tileW * 0.6);
      const start = performance.now();
      let lastTick = -1;
      const landed = new Set();
      const frame = (now) => {
        let running = false;
        built.forEach((r, i) => {
          const u = skip ? 1 : Math.min(1, Math.max(0, (now - start - i * STAGGER_MS) / duration));
          if (u < 1) running = true;
          place(r, targets[i] * easeOut(u));
          if (u >= 1 && !landed.has(i)) { landed.add(i); land(r, result.opened[i].prize, result.opened[i].kg); }
        });
        const lead = targets[0] * easeOut(Math.min(1, (now - start) / duration));
        const index = Math.floor((lead + width / 2) / tileW);
        if (index !== lastTick) { lastTick = index; if (running) sound('tick'); }
        if (running && reels.isConnected) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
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
    skip = false;
    skipBtn.hidden = false;
    const dlg = reels.closest?.('dialog');
    if (count > 1) dlg?.classList.add('is-rain');
    else dlg?.classList.remove('is-rain');
    // Un « close » en retard (onglet en arrière-plan) ne doit pas réduire une fenêtre déjà rouverte.
    dlg?.addEventListener('close', () => { if (!dlg.open) dlg.classList.remove('is-rain'); }, { once: true });
    combo = EMPTY_COMBO;
    gained = 0;
    tally.textContent = '';
    comboLabel.textContent = '';
    fx = createCrateFx(dlg ?? reels, { reduced });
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
      if (skip) { // « Passer » : le reste s'ouvre sans animation, le compteur suit.
        result.opened.forEach((o) => { gained += o.kg; });
        tally.textContent = `+${formatKg(gained)} kg`;
      } else await animate(result, count === 1 ? REEL_MS : all.length <= CRATE_BATCH ? CHAIN_REEL_MS : NEXT_REEL_MS);
      if (count > 1 && !skip && left > 0) await hold(result.opened.some((o) => o.prize.rarity === 'legendary') ? JACKPOT_HOLD_MS : HOLD_MS);
      if (!reels.isConnected || (dlg && !dlg.open)) break;
      if (count > 1) left = Math.min(left, affordable());
    }
    busy = false;
    skipBtn.hidden = true;
    if (all.length) reveal(all);
    if (all.length > 1 && dlg?.open) fx?.total(`TOTAL +${formatKg(gained)} kg`);
    paintRows();
  }

  const idle = makeReel(PRIZES[1], false);
  reels.append(idle.box);
  paintRows();
  dialogs.open({ title: 'Caisse', body: h('div', { class: 'crates' }, skipBtn, comboLabel, tally, reels, prize, detail, rows) });
}
