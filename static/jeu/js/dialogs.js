// Boîte de dialogue partagée + contenus « lecture » : Journal, Succès, Rivaux, Boutique.
import { h } from './dom.js';
import { CHAPTERS, recordBeat, recordTitle } from './story.js';
import { ACHIEVEMENTS } from './achievements.js';
import { RIVALS, ladder } from './rivals.js';
import { SHOP_ITEMS, formatEuro, hasEntitlement } from './entitlements.js';
import { formatKg, formatInt } from './format.js';

const RECENT_RECORDS = 25;

export function createDialogs(doc) {
  const dlg = doc.getElementById('dialog');
  let onClose = null;
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => { const f = onClose; onClose = null; f?.(); });

  function open({ title, body, actions = [], closeLabel = 'Fermer', whenClosed = null }) {
    onClose = whenClosed;
    const close = h('button', { type: 'button', class: 'btn-quiet', onclick: () => dlg.close() }, closeLabel);
    dlg.setAttribute('aria-labelledby', 'dialog-title');
    dlg.replaceChildren(
      h('h2', { id: 'dialog-title' }, title), body,
      h('div', { class: 'dialog-actions' }, ...(closeLabel ? [close] : []), ...actions));
    if (!dlg.open) dlg.showModal();
    return { close: () => dlg.close(), root: dlg };
  }
  return { open, close: () => dlg.close(), get isOpen() { return dlg.open; } };
}

const item = (title, text, cls = '') => h('li', { class: `dlg-item ${cls}`.trim() }, h('h3', {}, title), text ? h('p', {}, text) : null);

// Journal : un récit par lieu atteint, puis les derniers records du monde.
export function journalBody(state) {
  const chapters = CHAPTERS.filter((c) => c.index <= state.stage).map((c) => item(`Chapitre ${c.index + 1} : ${c.name}`, c.text));
  const first = Math.max(1, state.records - RECENT_RECORDS + 1);
  const records = [];
  for (let n = state.records; n >= first; n -= 1) records.push(item(recordTitle(n), recordBeat(n)));
  const more = state.records > RECENT_RECORDS ? h('p', { class: 'muted' }, `… et ${formatInt(first - 1)} records plus anciens.`) : null;
  return h('div', {},
    h('ul', { class: 'dlg-list' }, ...chapters),
    records.length ? h('h3', { class: 'dlg-sub' }, 'Records du monde') : null,
    h('ul', { class: 'dlg-list' }, ...records), more);
}

// Succès : débloqués (bonus permanent) et à venir.
export function achievementsBody(state) {
  const owned = ACHIEVEMENTS.filter((a) => state.achievements[a.id]);
  const total = owned.reduce((s, a) => s + a.bonus, 0);
  const rows = ACHIEVEMENTS.map((a) => {
    const done = Boolean(state.achievements[a.id]);
    return item(done ? a.name : `${a.name} (à débloquer)`, `${a.description} · +${a.bonus} % de gains`, done ? '' : 'is-locked');
  });
  return h('div', {},
    h('p', {}, `${owned.length} succès sur ${ACHIEVEMENTS.length} : +${total} % de gains permanents (conservés après un Rebirth).`),
    h('ul', { class: 'dlg-list' }, ...rows));
}

// Classement : 20 rivaux fictifs (PNJ), toi parmi eux.
export function rivalsBody(state) {
  const lad = ladder(state.totalKg);
  const rows = [...RIVALS].reverse().map((r) => item(r.name, `${formatKg(r.score)} kg`, state.totalKg >= r.score ? 'is-locked' : ''));
  const me = item('Toi', `${formatKg(state.totalKg)} kg à vie`, 'is-me');
  const index = rows.length - (RIVALS.length - lad.rank + 1) + 1;
  const list = [...rows.slice(0, Math.max(0, index)), me, ...rows.slice(Math.max(0, index))];
  return h('div', {},
    h('p', { class: 'muted' }, 'Rivaux (PNJ) : des personnages inventés, pas de vrais joueurs. Tu les dépasses en soulevant plus de kg à vie.'),
    h('ul', { class: 'dlg-list' }, ...list));
}

// Boutique : objets fixes (jamais de tirage aléatoire), prix en euros, achat via ton serveur.
export function shopBody(state, { onBuy }) {
  const rows = SHOP_ITEMS.map((it) => {
    const owned = hasEntitlement(state, it.id);
    const btn = h('button', { type: 'button', class: 'chunky chunky-blue', disabled: owned, onclick: () => onBuy(it.id) },
      owned ? 'Déjà obtenu' : `Acheter · ${formatEuro(it.priceEuro)}`);
    return h('li', { class: 'dlg-item' }, h('h3', {}, it.name), h('p', {}, it.description), h('div', { class: 'extras' }, btn));
  });
  return h('div', {},
    h('p', { class: 'muted' }, 'Le jeu reste complet sans rien acheter. Les objets sont fixes : pas de lot surprise, pas de tirage. Le paiement se fait sur la page de ton prestataire.'),
    h('ul', { class: 'dlg-list' }, ...rows));
}
