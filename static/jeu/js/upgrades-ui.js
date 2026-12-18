// Liste des améliorations : cartes, sélecteur ×1 / ×10 / ×100 / MAX, badge NOUVEAU, pastille « affordable », pop à l'achat.
import { UPGRADES, GYM_STAGES } from './config.js';
import { bulkQuote, isUnlocked, maxAffordable, nextMilestone } from './economy.js';
import { formatKg } from './format.js';
import { effectText } from './upgrade-text.js';
import { h, setText } from './dom.js';

export const BUY_AMOUNTS = Object.freeze([1, 10, 100, 'max']);

function buildCard(def, onBuy) {
  const level = h('span', { class: 'up-level num' });
  const effect = h('p', { class: 'up-effect num' });
  const buy = h('button', { type: 'button', class: 'buy' });
  const fill = h('i', {});
  const mileText = h('small', { class: 'up-mile-text num' });
  const mile = h('div', { class: 'up-mile', hidden: true }, h('span', { class: 'up-mile-bar' }, fill), mileText);
  buy.addEventListener('click', () => onBuy(def.id));
  const li = h('li', { class: 'up', 'data-id': def.id },
    h('div', { class: 'up-head' }, h('h3', { class: 'up-name' }, def.name), level),
    h('p', { class: 'up-blurb' }, def.blurb), effect, mile, buy);
  return { id: def.id, def, li, level, effect, buy, mile, fill, mileText };
}

export function createUpgrades(doc, { onBuy }) {
  const list = doc.getElementById('upgrade-list');
  let amount = 1;
  let last = null;
  // MAX : autant de niveaux que les kg actuels le permettent (au moins 1, pour afficher le prix du prochain).
  const countFor = (state, id) => (amount === 'max' ? Math.max(1, maxAffordable(state, id)) : amount);
  const cards = UPGRADES.map((def) => buildCard(def, (id) => onBuy(id, last ? countFor(last, id) : 1)));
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
    const quote = bulkQuote(state, def.id, countFor(state, def.id));
    const maxed = quote.count === 0;
    setText(card.level, `Niv. ${level}`);
    setText(card.effect, effectText(def.id, level, maxed, quote.count));
    const qty = quote.count > 1 ? ` ×${quote.count}` : '';
    setText(card.buy, maxed ? 'Niveau max' : `Acheter${qty} · ${formatKg(quote.cost)} kg`);
    const disabled = maxed || state.kg < quote.cost;
    if (card.buy.disabled !== disabled) card.buy.disabled = disabled;
    const next = nextMilestone(def, level);
    card.mile.hidden = next === null;
    if (next) {
      card.fill.style.width = `${Math.round(((level - next.from) / (next.at - next.from)) * 100)}%`;
      const pct = Math.round((next.factor - 1) * 100);
      setText(card.mileText, `Prochain boost +${pct} % dans ${next.remaining} niveau${next.remaining > 1 ? 'x' : ''}`);
    }
    card.li.classList.toggle('is-affordable', !disabled);
    card.li.classList.toggle('is-max', maxed && level >= def.maxLevel);
    card.li.classList.toggle('is-new', def.unlock > 0 && level === 0);
    return !disabled;
  }

  const amountButtons = [...doc.querySelectorAll('[data-amount]')];
  amountButtons.forEach((btn) => btn.addEventListener('click', () => {
    const value = btn.dataset.amount === 'max' ? 'max' : Number(btn.dataset.amount);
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
