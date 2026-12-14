// Bloc « Classement » entre le jeu et le texte : totaux, dix premiers, inscription par pseudo.
// Caché si le serveur ne répond pas (partie jouée hors ligne ou en local sans PHP).
import { h } from './dom.js';
import { formatKg, formatInt } from './format.js';
import { rankFor } from './ranks.js';
import { cleanName, scorePayload, loadPlayer, savePlayer, newPlayerId, callScores } from './dashboard-api.js';

const SEND_EVERY_MS = 60_000;
const MESSAGES = { 400: 'Pseudo refusé : 2 à 16 lettres ou chiffres.', 409: 'Ce pseudo est déjà pris.', 429: 'Trop d’essais, réessaie dans un moment.', 503: 'Classement complet pour l’instant.' };

const stat = (label, value) => h('div', { class: 'dash-stat' }, h('strong', { class: 'num' }, value), h('span', {}, label));

export function initDashboard({ root, getState, storage = window.localStorage }) {
  if (!root) return;
  let player = loadPlayer(storage);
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
    list.replaceChildren(...data.top.map((p) => h('li', { class: player?.name === p.name ? 'is-me' : '' },
      h('span', { class: 'dash-name' }, String(p.name)), h('span', { class: 'muted' }, rankFor(p.totalKg).name),
      h('strong', { class: 'num' }, `${formatKg(p.totalKg)} kg`))));
    if (!data.top.length) list.replaceChildren(h('li', { class: 'muted' }, 'Personne pour l’instant : sois le premier.'));
  }

  function paintForm() {
    if (player) {
      form.replaceChildren(h('p', {}, `Tu apparais sous le nom « ${player.name} ».`),
        h('button', { type: 'button', class: 'btn-quiet', onclick: leave }, 'Quitter et effacer mon score'));
      return;
    }
    const input = h('input', { type: 'text', class: 'dash-input', maxlength: '16', autocomplete: 'nickname', placeholder: 'Ton pseudo', 'aria-label': 'Pseudo pour le classement' });
    const join = () => {
      const name = cleanName(input.value);
      if (!name) { message.textContent = MESSAGES[400]; return; }
      send({ id: newPlayerId(), name });
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    form.replaceChildren(input, h('button', { type: 'button', class: 'btn-solid', onclick: join }, 'Rejoindre'),
      h('p', { class: 'muted dash-note' }, 'En rejoignant, ton pseudo et tes scores sont envoyés à gymleague.fr. Pas d’e-mail ni de compte. ', h('a', { href: '/mentions-legales/' }, 'En savoir plus')));
  }

  async function send(who) {
    const joining = player?.id !== who.id;
    const { status, data } = await callScores(scorePayload(getState(), who));
    if (status === 410) { // effacé ailleurs (autre onglet) : on oublie le pseudo
      player = null;
      savePlayer(storage, null);
      paintForm();
      return;
    }
    if (!joining && player?.id !== who.id) return; // parti pendant l'envoi
    if (status !== 200) {
      if (player !== who || status === 409) message.textContent = MESSAGES[status] ?? 'Classement injoignable.';
      return;
    }
    player = who;
    savePlayer(storage, player);
    message.textContent = '';
    paint(data);
    if (joining) paintForm();
  }

  async function leave() {
    const { status, data } = await callScores({ action: 'delete', id: player.id });
    if (status !== 200) { message.textContent = 'Impossible d’effacer pour l’instant, réessaie.'; return; }
    player = null;
    savePlayer(storage, null);
    message.textContent = 'Ton score est effacé du classement.';
    paintForm();
    paint(data);
  }

  const refresh = async () => {
    if (document.hidden) return;
    const saved = loadPlayer(storage);
    if (player && !saved) { player = null; paintForm(); } // quitté dans un autre onglet
    if (player) await send(player);
    else paint((await callScores()).data);
  };

  paintForm();
  callScores().then(({ data }) => paint(data)).then(() => { if (player) send(player); });
  setInterval(refresh, SEND_EVERY_MS);
}
