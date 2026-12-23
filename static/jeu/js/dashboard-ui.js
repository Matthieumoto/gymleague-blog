// Bloc « Classement » entre le jeu et le texte : totaux, dix premiers, et toujours la ligne du joueur connecté.
// Caché si le serveur ne répond pas (partie jouée hors ligne ou en local sans PHP).
import { h } from './dom.js';
import { formatKg, formatInt } from './format.js';
import { rankFor } from './ranks.js';
import { cleanName, scorePayload, accountPlayerId, legacyPlayerId, forgetLegacy, callScores } from './dashboard-api.js';

const SEND_EVERY_MS = 60_000;
const UNREACHABLE = 'Classement injoignable, nouvel essai dans une minute.';
const MESSAGES = { 400: 'Pseudo refusé : 2 à 16 lettres ou chiffres.', 409: 'Ce pseudo est déjà pris.', 429: 'Trop d’essais, réessaie dans un moment.', 503: 'Classement complet pour l’instant.' };

const stat = (label, value) => h('div', { class: 'dash-stat' }, h('strong', { class: 'num' }, value), h('span', {}, label));

const line = (p, { mine = false, place = null } = {}) => h('li', { class: mine ? 'is-me' : '', 'data-place': place },
  h('span', { class: 'dash-name' }, mine ? `${p.name} (toi)` : String(p.name)), h('span', { class: 'muted' }, rankFor(p.totalKg).name),
  h('strong', { class: 'num' }, `${formatKg(p.totalKg)} kg`));

export async function initDashboard({ root, getState, accountRef, storage = window.localStorage, call = callScores, every = setInterval }) {
  if (!root) return;
  const id = await accountPlayerId(accountRef);
  let me = null; // dernière place confirmée par le serveur : { rank, name, totalKg }
  let busy = false;
  const stats = h('div', { class: 'dash-stats' });
  const list = h('ol', { class: 'dash-top' });
  const form = h('div', { class: 'dash-join' });
  const message = h('p', { class: 'dash-message muted', 'aria-live': 'polite' });
  root.append(h('h2', { id: 'dash-title' }, 'Classement'), stats, list, form, message);

  function paint(data) {
    if (!data || !Array.isArray(data.top)) return;
    root.hidden = false;
    stats.replaceChildren(
      stat('joueurs', formatInt(data.players)), stat('kg soulevés ensemble', formatKg(data.totalKg)),
      stat('caisses ouvertes', formatInt(data.crates)), stat('records battus', formatInt(data.records)));
    const rows = data.top.map((p) => line(p, { mine: me?.name === p.name }));
    // Hors des dix premiers, ou pas encore accepté par le serveur : le joueur connecté se voit quand même.
    if (id && !data.top.some((p) => p.name === me?.name)) {
      rows.push(line(me ?? { name: 'Ta partie', totalKg: getState().totalKg }, { mine: true, place: me?.rank ?? '–' }));
    }
    list.replaceChildren(...(rows.length ? rows : [h('li', { class: 'muted' }, 'Personne pour l’instant.')]));
  }

  function paintForm() {
    const input = h('input', { type: 'text', class: 'dash-input', maxlength: '16', autocomplete: 'nickname', placeholder: 'Nouveau pseudo', 'aria-label': 'Nouveau pseudo pour le classement' });
    const rename = () => {
      const name = cleanName(input.value);
      if (!name) { message.textContent = MESSAGES[400]; return; }
      send(name);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') rename(); });
    form.replaceChildren(input, h('button', { type: 'button', class: 'btn-solid', onclick: rename }, 'Changer de pseudo'),
      h('p', { class: 'muted dash-note' }, `Tu apparais sous le nom « ${me.name} ». Ce nom et tes scores de jeu sont publics, jamais ton prénom ni ton e-mail. `, h('a', { href: '/mentions-legales/' }, 'En savoir plus')));
  }

  // name : seulement quand le joueur en change. Sans lui, le serveur garde le nom connu ou en donne un.
  async function send(name) {
    if (busy) { if (name) message.textContent = 'Envoi en cours, réessaie dans un instant.'; return; }
    busy = true;
    try {
      const replaces = legacyPlayerId(storage);
      const { status, data } = await call(scorePayload(getState(), { id, name, replaces }));
      if (status !== 200 || !data?.me) {
        message.textContent = name ? MESSAGES[status] ?? UNREACHABLE : UNREACHABLE;
        if (!name) paint((await call()).data);
        return;
      }
      if (replaces) forgetLegacy(storage);
      const renamed = me?.name !== data.me.name;
      me = data.me;
      message.textContent = '';
      paint(data);
      if (renamed) paintForm();
    } finally {
      busy = false;
    }
  }

  const refresh = async () => (id ? send() : paint((await call()).data));
  every(() => { if (!document.hidden) refresh(); }, SEND_EVERY_MS);
  await refresh();
}
