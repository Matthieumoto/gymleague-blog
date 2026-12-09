// Liste des améliorations : cartes, sélecteur ×1 / ×10 / ×100, badge NOUVEAU, pastille « affordable », pop à l'achat.
import { UPGRADES, GYM_STAGES } from './config.js';
import { bulkQuote, isUnlocked } from './economy.js';
import { formatKg } from './format.js';
import { effectText } from './upgrade-text.js';
import { h, setText } from './dom.js';

export const BUY_AMOUNTS = Object.freeze([1, 10, 100]);

function buildCard(def, onBuy) {
  const level = h('span', { class: 'up-level num' });
  const effect = h('p', { class: 'up-effect num' });
  const buy = h('button', { type: 'button', class: 'buy' });
  buy.addEventListener('click', () => onBuy(def.id));
  const li = h('li', { class: 'up', 'data-id': def.id },
    h('div', { class: 'up-head' }, h('h3', { class: 'up-name' }, def.name), level),
    h('p', { class: 'up-blurb' }, def.blurb), effect, buy);
  return { id: def.id, def, li, level, effect, buy };
}

export function createUpgrades(doc, { onBuy }) {
  const list = doc.getElementById('upgrade-list');
  let amount = 1;
  let last = null;
  const cards = UPGRADES.map((def) => buildCard(def, (id) => onBuy(id, amount)));
  cards.forEach((c) => list.append(c.li));

  function renderCard(card, state) {
    const { def } = card;
    const level = state.levels[def.id];
    const unlocked = isUnlocked(state, def.id);
    card.li.classList.toggle('is-locked', !unlocked);
    if (!unlocked) {
      setText(card.level, '');
      setText(card.effect, `Se débloque au chapitre ${def.unlock + 1} : ${GYM_STAGES[def.unlock]}`);
      card.li.classList.remove('is-affordable', 'is-new', 'is-max');
      return false;
    }
    const quote = bulkQuote(state, def.id, amount);
    const maxed = quote.count === 0;
    setText(card.level, `Niv. ${level}`);
    setText(card.effect, effectText(def.id, level, maxed, quote.count));
    const qty = quote.count > 1 ? ` ×${quote.count}` : '';
    setText(card.buy, maxed ? 'Niveau max' : `Acheter${qty} · ${formatKg(quote.cost)} kg`);
    const disabled = maxed || state.kg < quote.cost;
    if (card.buy.disabled !== disabled) card.buy.disabled = disabled;
    card.li.classList.toggle('is-affordable', !disabled);
    card.li.classList.toggle('is-max', maxed && level >= def.maxLevel);
    card.li.classList.toggle('is-new', def.unlock > 0 && level === 0);
    return !disabled;
  }

  const amountButtons = [...doc.querySelectorAll('[data-amount]')];
  amountButtons.forEach((btn) => btn.addEventListener('click', () => {
    const value = Number(btn.dataset.amount);
    if (!BUY_AMOUNTS.includes(value)) return;
    amount = value;
    amountButtons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    if (last) cards.forEach((c) => renderCard(c, last));
  }));

  return {
    get amount() { return amount; },
    // Renvoie le nombre d'améliorations achetables (pastille du menu mobile).
    render(state) {
      last = state;
      return cards.reduce((n, c) => n + (renderCard(c, state) ? 1 : 0), 0);
    },
    pop(id) {
      const card = cards.find((c) => c.id === id);
      if (!card) return;
      card.li.classList.remove('pop');
      void card.li.offsetWidth;
      card.li.classList.add('pop');
      setTimeout(() => card.li.classList.remove('pop'), 420);
    },
  };
}
