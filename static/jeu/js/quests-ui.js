// Quêtes adaptées à la vitesse du joueur : texte, barre de progression, récompense ; récompenses terminées à réclamer.
import { questText, questProgress, isDone } from './quests.js';
import { rewardLabel } from './rewards.js';
import { rewardKg } from './claims.js';
import { formatKg } from './format.js';
import { h, setText } from './dom.js';

const keyOf = (q) => `${q.id}:${q.base}:${q.target}`;

// Nombre de quêtes affichées que le joueur n'a pas encore vues (pastille de la bulle).
export function countUnseen(keys, seen) {
  return keys.filter((k) => !seen.has(k)).length;
}

// Texte du bouton d'une récompense : les kg gagnés, ou l'effet.
export function claimLabel(state, reward) {
  const kg = rewardKg(state, reward);
  return kg > 0 ? `Réclamer +${formatKg(kg)} kg` : `Réclamer · ${rewardLabel(reward)}`;
}

// Bouton court au bout de la ligne : « Réclamer », avec les kg quand la récompense en donne.
export function claimButtonText(state, reward) {
  const kg = rewardKg(state, reward);
  return kg > 0 ? `Réclamer +${formatKg(kg)} kg` : 'Réclamer';
}

// Intitulé de la mission terminée (absent des anciennes sauvegardes).
export const missionText = (reward) => (reward.quest ? questText(reward.quest) : 'Mission terminée');

export function createQuestsUi(doc, { onClaim = () => {} } = {}) {
  const list = doc.getElementById('quest-list');
  const badge = doc.getElementById('quests-badge');
  const claimBox = doc.getElementById('claim-box');
  const claimList = doc.getElementById('claim-list');
  const claimAll = doc.getElementById('claim-all');
  const claimTitle = doc.getElementById('claim-title');
  let claimSig = '';
  let pendingCount = 0;
  let seenClaims = 0; // récompenses déjà montrées au joueur : une fois vues, elles passent sous les quêtes en cours
  const seen = new Set();
  claimAll?.addEventListener('click', () => onClaim(null));
  let rows = [];
  let shownUnseen = '';

  // La pastille compte d'abord les récompenses à réclamer (elle se met en valeur), sinon les quêtes pas encore vues.
  function paintBadge() {
    const n = pendingCount > 0 ? pendingCount : countUnseen(rows.map((r) => r.key), seen);
    const key = `${pendingCount > 0 ? 'c' : 'u'}${n}`;
    if (!badge || key === shownUnseen) return;
    shownUnseen = key;
    setText(badge, n > 0 ? String(n) : '');
    badge.hidden = n === 0;
    badge.classList.toggle('is-claim', pendingCount > 0);
  }

  // Section « à réclamer » : reconstruite seulement quand son contenu change (un clic ne tombe jamais sur un bouton remplacé).
  function paintClaims(state) {
    pendingCount = state.pending.length;
    seenClaims = Math.min(seenClaims, pendingCount);
    if (!claimBox) return;
    claimBox.hidden = pendingCount === 0;
    const labels = state.pending.map((r) => claimButtonText(state, r));
    const sig = state.pending.map((r, i) => `${missionText(r)}|${labels[i]}`).join('||');
    if (sig === claimSig) return;
    claimSig = sig;
    setText(claimTitle, pendingCount === 1 ? '1 récompense à réclamer' : `${pendingCount} récompenses à réclamer`);
    if (claimAll) {
      claimAll.hidden = pendingCount < 2;
      const total = state.pending.reduce((sum, r) => sum + rewardKg(state, r), 0);
      setText(claimAll, total > 0 ? `Tout réclamer · +${formatKg(total)} kg` : 'Tout réclamer');
    }
    claimList.replaceChildren(...state.pending.map((r, i) => h('li', { class: 'claim-item' },
      h('div', { class: 'claim-what' },
        h('p', { class: 'claim-quest' }, missionText(r)),
        h('p', { class: 'claim-reward' }, 'Récompense : ', rewardLabel(r))),
      h('button', { type: 'button', class: 'chunky chunky-purple claim-btn', onclick: () => onClaim(i) }, labels[i]))));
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
      paintClaims(state);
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
    // Récompenses déjà vues → sous la liste des quêtes ; nouvelles → au-dessus, bien visibles.
    markSeen() {
      if (claimBox) (pendingCount > seenClaims ? list.before(claimBox) : list.after(claimBox));
      seenClaims = pendingCount;
      rows.forEach((r) => seen.add(r.key));
      paintBadge();
    },
  };
}
