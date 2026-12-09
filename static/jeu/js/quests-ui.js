// Trois quêtes adaptées à la vitesse du joueur : texte, barre de progression, récompense.
import { questText, questProgress, isDone } from './quests.js';
import { rewardLabel } from './rewards.js';
import { formatKg } from './format.js';
import { h, setText } from './dom.js';

const keyOf = (q) => `${q.id}:${q.base}:${q.target}`;

// Nombre de quêtes affichées que le joueur n'a pas encore vues (pastille de la bulle).
export function countUnseen(keys, seen) {
  return keys.filter((k) => !seen.has(k)).length;
}

export function createQuestsUi(doc) {
  const list = doc.getElementById('quest-list');
  const badge = doc.getElementById('quests-badge');
  const seen = new Set();
  let rows = [];
  let shownUnseen = -1;

  function paintBadge() {
    const n = countUnseen(rows.map((r) => r.key), seen);
    if (!badge || n === shownUnseen) return;
    shownUnseen = n;
    setText(badge, n > 0 ? String(n) : '');
    badge.hidden = n === 0;
  }

  function build(quests) {
    rows = quests.map((q) => {
      const bar = h('span', {});
      const text = h('p', { class: 'quest-text' }, questText(q));
      const count = h('span', { class: 'num muted' });
      const li = h('li', { class: 'quest' },
        text,
        h('div', { class: 'meter', 'aria-hidden': 'true' }, bar),
        h('p', { class: 'quest-reward' }, 'Récompense : ', rewardLabel(q.reward), ' · ', count));
      return { key: keyOf(q), q, li, bar, count };
    });
    list.replaceChildren(...rows.map((r) => r.li));
  }

  return {
    render(state) {
      const keys = state.quests.map(keyOf).join('|');
      if (keys !== rows.map((r) => r.key).join('|')) build(state.quests);
      rows.forEach((r) => {
        const done = questProgress(state, r.q);
        const pct = Math.round((done / r.q.target) * 100);
        r.bar.style.width = `${pct}%`;
        setText(r.count, `${formatKg(done)} / ${formatKg(r.q.target)}`);
        r.li.classList.toggle('is-done', isDone(state, r.q));
      });
      paintBadge();
    },
    // Le joueur a ouvert la fenêtre des quêtes : la pastille disparaît.
    markSeen() {
      rows.forEach((r) => seen.add(r.key));
      paintBadge();
    },
  };
}
