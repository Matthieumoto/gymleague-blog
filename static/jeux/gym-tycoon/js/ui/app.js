// Interface de Gym Tycoon : barre d'état, objectif, points d'action, comptoir, téléphone, PC. Toutes les règles restent dans la façade Game.
import { h, clear } from './dom.js';
import { createRenderer } from './render.js';
import { Game } from '../game.js';
import { DEFS, OFFERS } from '../data/catalog.js';
import { CFG, clockStr, eur } from '../data/config.js';
import { availableOffers } from '../sim/state.js';
import { validatePlacement } from '../sim/geometry.js';
import { NEED_SHORT, NEED_LABEL } from '../data/texts.js';
import { createSync } from '../../../../jeu/js/sync.js';
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { enter, unreadableScreen, GAME } from './account.js';

const $ = (id) => document.getElementById(id);
const HOTSPOTS = { curtain: [9, 0.2], breaker: [4.4, 0.25], trolley: [0.75, 2.0], water: [11.5, 1.0], hours: [6, 0.25], ticket: [3, 2.6] };
const rid = () => newOperationId();

const gate = (title, text, actions = []) => {
  const root = $('gate'); root.hidden = false;
  clear(root).append(h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gt' }, h('h2', { id: 'gt' }, title), h('p', {}, text), actions.length ? h('div', { class: 'actions' }, actions) : null));
  root.querySelector('a,button')?.focus();
};
const btn = (label, onclick, cls = 'solid') => h('button', { type: 'button', class: cls, onclick }, label);

async function boot() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('local');
  let entry;
  if (local) entry = { game: Game.fresh({ dev: true }), api: null, local: true };
  else {
    gate('Gym Tycoon', 'Connexion à ton compte…');
    // Une sauvegarde illisible ne doit pas bloquer le chargement : écran clair, aucune partie ouverte, donc aucune écriture.
    try { entry = await enter(createAccountApi()); } catch (err) { console.error('Gym Tycoon : partie impossible à ouvrir', err); entry = unreadableScreen(null, err); }
    if (entry.screen === 'version' || entry.screen === 'unreadable') return gate(entry.title, entry.text, [btn('Recharger', () => location.reload())]);
    if (entry.screen === 'login') return gate('Connecte-toi pour jouer', 'Ta partie est enregistrée sur ton compte Gym League : tu la retrouves sur n’importe quel ordinateur.', [h('a', { class: 'solid', href: loginUrl('tycoon') }, 'Se connecter'), h('a', { class: 'quiet', href: registerUrl('tycoon') }, 'Créer un compte')]);
    if (entry.screen === 'closed') return gate('Pas encore ouvert', 'Gym Tycoon est en cours de test et n’est pas encore ouvert à tous. Ta connexion est bien prise en compte.', [h('a', { class: 'quiet', href: 'https://app.gymleague.fr/mes-jeux.php' }, 'Mes jeux')]);
    if (entry.screen) return gate('Impossible de joindre ton compte', 'Le serveur ne répond pas pour l’instant. Ta partie n’est pas perdue.', [btn('Réessayer', () => location.reload())]);
  }
  $('gate').hidden = true;
  run(entry);
}

function run(entry) {
  const game = entry.game; const st = () => game.state;
  const renderer = createRenderer($('stage'));
  const sheet = $('sheet'); let sheetKind = null; let placing = null; let sync = null; let syncStatus = '';
  const hotEls = new Map();

  // --- sauvegarde ---
  function halt(info) {
    game.pause('halt');
    gate(info.status === 'conflict' ? 'Partie ouverte ailleurs' : info.status === 'expired' ? 'Session expirée' : 'Enregistrement refusé',
      info.status === 'conflict' ? 'Cette partie est maintenant jouée sur un autre écran. Recharge pour reprendre depuis ton compte : rien n’est écrasé.' : info.status === 'expired' ? 'Reconnecte-toi pour continuer : ta progression est conservée.' : 'Le serveur a refusé cet enregistrement. Recharge la page pour reprendre depuis ton compte.',
      [info.status === 'expired' ? h('a', { class: 'solid', href: loginUrl('tycoon') }, 'Se reconnecter') : btn('Recharger', () => location.reload())]);
  }
  if (!entry.local) {
    sync = createSync({ api: entry.api, game: GAME, accountRef: entry.accountRef, playSession: entry.playSession, revision: entry.revision,
      serialize: () => game.serialize(), hints: () => ({}),
      onStatus: (i) => { syncStatus = i.status; $('save').textContent = { saved: 'Enregistré', syncing: 'Enregistrement…', offline: 'Hors ligne : nouvel essai', idle: '' }[i.status] ?? ''; if (['conflict', 'expired', 'missing', 'rejected'].includes(i.status)) halt(i); } });
    game.on((kind) => { if (kind === 'cmd') sync.requestNow(); else if (game.dirty) sync.request(); });
    setInterval(() => sync.request(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync.flushQuick(); });
    window.addEventListener('pagehide', () => sync.flushQuick());
  }

  // --- barre d'état ---
  const speedBtns = ['normal', 'fast', 'calm'].map((s) => h('button', { type: 'button', class: 'chip', 'data-speed': s, onclick: () => game.setSpeed(s) }, { normal: '×1', fast: '×2', calm: 'Calme' }[s]));
  $('speeds').append(...speedBtns);
  $('pc').onclick = () => openSheet('pc');
  $('quit').onclick = async () => { if (sync) { const ok = await sync.saveAndWait(); if (!ok) return toast('Enregistrement non confirmé : tu restes dans le jeu.'); } location.href = 'https://app.gymleague.fr/mes-jeux.php'; };

  function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4200); }
  function say(r) { if (r?.message) toast(r.message); return r; }

  // --- feuilles (panneaux) ---
  function openSheet(kind) { sheetKind = kind; game.pause('sheet'); sheet.hidden = false; draw(); }
  function closeSheet() { sheetKind = null; sheet.hidden = true; clear(sheet); game.resume('sheet'); }
  const frame = (title, body, { close = true } = {}) => { clear(sheet).append(h('div', { class: 'card sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h2', {}, title), close ? btn('Fermer', closeSheet, 'quiet') : null), body)); };

  const tab = { v: 'today' };
  function pcSheet() {
    const s = st(); const tabs = [['today', 'Aujourd’hui'], ['catalog', 'Catalogue'], ['stock', 'Stock et salle'], ['reviews', 'Avis'], ['money', 'Finances'], ['club', 'Club']];
    const nav = h('div', { class: 'tabs', role: 'tablist' }, tabs.map(([id, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': tab.v === id, class: tab.v === id ? 'on' : '', onclick: () => { tab.v = id; draw(); } }, l)));
    const body = h('div', { class: 'tab-body' });
    if (tab.v === 'today') {
      const o = game.objective();
      body.append(h('p', { class: 'big' }, o ? o.text : 'Journée libre : accueille, équipe, fidélise.'),
        h('dl', { class: 'rows' }, row('Jour', `J${s.day}`), row('Trésorerie', eur(s.cashCents)), row('Membres actifs', s.activeMembers), row('Prochaine échéance', s.nextDueDay ? `J${s.nextDueDay}` : '—')));
      if (s.phase === 'closed' && !s.closedDays.includes(s.day)) body.append(btn('Clôturer la caisse', () => { const r = say(game.closeCash()); if (r.ok) { tab.v = 'money'; draw(); } }));
      if (s.closedDays.includes(s.day)) body.append(btn('Passer au jour suivant', () => { say(game.nextDay()); closeSheet(); }));
      if (s.phase !== 'closed' && !s.closedDays.includes(s.day)) body.append(h('p', { class: 'muted' }, s.phase === 'closing' ? 'Les portes sont fermées : laisse sortir les derniers clients.' : 'La caisse se clôture quand tous les clients sont sortis.'));
      body.append(...renewalsBlock());
    } else if (tab.v === 'catalog') {
      const offers = availableOffers(s);
      body.append(offers.length ? h('ul', { class: 'list' }, offers.map((o) => h('li', {}, h('div', {}, h('strong', {}, o.name), o.note ? h('div', { class: 'muted' }, o.note) : null), h('div', { class: 'right' }, h('span', {}, o.priceCents ? eur(o.priceCents) : 'Gratuit'), btn('Acheter', () => { say(game.buy(o.id, rid())); draw(); }, 'solid sm'))))) : h('p', { class: 'muted' }, 'Aucune offre disponible pour l’instant.'));
    } else if (tab.v === 'stock') {
      body.append(h('h3', {}, 'En stock'), s.inventory.length ? h('ul', { class: 'list' }, s.inventory.map((i) => h('li', {}, h('strong', {}, DEFS[i.def].name), btn('Placer', () => { closeSheet(); startPlacing({ uid: i.uid, def: i.def }); }, 'solid sm')))) : h('p', { class: 'muted' }, 'Rien en stock.'),
        s.orders.length ? h('p', { class: 'muted' }, `Livraison demain : ${s.orders.map((o) => DEFS[o.def].name).join(', ')}`) : null,
        h('h3', {}, 'Dans la salle'), h('ul', { class: 'list' }, s.items.filter((i) => !i.stored).map((i) => h('li', {}, h('strong', {}, DEFS[i.def].name), h('div', { class: 'right' }, btn('Déplacer', () => { closeSheet(); startPlacing({ itemId: i.id, def: i.def, rot: i.rot }); }, 'quiet sm'), btn('Ranger', () => { say(game.pickUp(i.id)); draw(); }, 'quiet sm'), btn(`Revendre ${eur(DEFS[i.def].resale ?? 0)}`, () => { say(game.sell(i.id)); draw(); }, 'quiet sm'))))),
        s.items.some((i) => i.stored) ? h('ul', { class: 'list' }, s.items.filter((i) => i.stored).map((i) => h('li', {}, h('strong', {}, `${DEFS[i.def].name} (réserve)`), i.serviceable ? btn('Placer', () => { closeSheet(); startPlacing({ itemId: i.id, def: i.def, rot: 0 }); }, 'solid sm') : h('span', { class: 'muted' }, 'Kit de remise en service requis')))) : null);
    } else if (tab.v === 'reviews') {
      const rs = [...s.reviews].reverse();
      body.append(rs.length ? h('ul', { class: 'list' }, rs.map((r) => {
        const p = s.people[r.personId];
        return h('li', { class: 'col' }, h('div', {}, h('strong', {}, `${p?.name ?? '—'}`), r.rating ? ` · ${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}` : '', h('span', { class: 'muted' }, ` · J${r.day}`)), h('p', {}, r.text),
          h('div', { class: 'right' }, !r.read && r.visitId ? btn('Ouvrir', () => { game.readReview(r.id); draw(); }, 'quiet sm') : null,
            r.visitId && r.read ? btn('Proposer un essai gratuit', () => { say(game.proposeTrial(r.id)); draw(); }, 'solid sm') : null,
            r.visitId && (s.callbacks ?? []).some((c) => c.retryOf === r.visitId) ? btn('Comparer', () => { const c = game.compare(r.id); if (c.ok) { compareView(c.comparison); } else say(c); }, 'quiet sm') : null));
      })) : h('p', { class: 'muted' }, 'Pas encore d’avis : ils arrivent le lendemain d’une visite.'));
    } else if (tab.v === 'money') {
      const rep = s.report?.[s.closedDays[s.closedDays.length - 1]];
      body.append(rep ? h('dl', { class: 'rows' }, row('Journée', `J${rep.day}`), row('Ouverture', eur(rep.opening)), row('Achats', eur(rep.purchases)), row('Encaissements', eur(rep.collected)), row('Frais fixes', eur(rep.fixed)), row('Consommables', eur(rep.consumables)), row('Clôture', eur(rep.closing)), row('Visites', rep.visits), row('Repartis avant badge', rep.leftBeforeBadge ?? 0)) : h('p', { class: 'muted' }, 'Aucune journée clôturée.'),
        h('h3', {}, 'Dernières écritures'), h('ul', { class: 'list tight' }, [...s.ledger].reverse().slice(0, 14).map((e) => h('li', {}, h('span', {}, e.note || e.type), h('strong', { class: e.cents < 0 ? 'neg' : '' }, eur(e.cents))))));
    } else {
      const color = h('input', { type: 'color', value: s.paint.color, 'aria-label': 'Couleur du club' }); const name = h('input', { type: 'text', maxlength: '28', value: s.clubName, 'aria-label': 'Nom du club', placeholder: 'Nom du club' });
      body.append(h('p', { class: 'muted' }, 'Gratuit et modifiable quand tu veux.'), h('label', { class: 'field' }, 'Nom de la salle', name), h('label', { class: 'field' }, 'Couleur du panneau', color), btn('Enregistrer', () => { say(game.paint(color.value, name.value)); draw(); }));
    }
    frame(`PC du bureau · ${s.clubName}`, h('div', {}, nav, body));
  }
  const row = (k, v) => h('div', {}, h('dt', {}, k), h('dd', {}, String(v)));
  // Renouvellements à demander : sans réponse avant la fin du dernier jour, le membre part (aucun débit sans son accord).
  function renewalsBlock() {
    const list = game.pendingRenewals(); if (!list.length) return [];
    const answer = (id, a) => { say(game.answerRenewal(id, a)); draw(); };
    return [h('h3', {}, 'Renouvellements à demander'), h('ul', { class: 'list', 'aria-label': 'Renouvellements à demander' }, list.map((r) => h('li', { 'data-contract': r.contractId },
      h('div', {}, h('strong', {}, r.name), h('div', { class: 'muted' }, `Hésite à renouveler. Réponds avant la fin de J${r.lastDay}.`)),
      h('div', { class: 'right' }, btn('Renouveler', () => answer(r.contractId, 'renew'), 'solid sm'), btn('Laisser partir', () => answer(r.contractId, 'release'), 'quiet sm')))))];
  }
  function compareView(c) {
    frame('Première visite et retour', h('div', {}, h('table', { class: 'cmp' }, h('thead', {}, h('tr', {}, h('th', {}, ''), h('th', {}, 'Première visite'), h('th', {}, 'Retour'))),
      h('tbody', {}, [['Programme', 'programme'], ['Exercices faits', null], ['Attente', 'waitSec'], ['Note', 'score']].map(([l, k]) => h('tr', {}, h('th', {}, l), ...['first', 'back'].map((w) => h('td', {}, k === null ? `${c[w].done}/${c[w].total}` : k === 'waitSec' ? `${Math.round(c[w].waitSec / 60)} min` : String(c[w][k]))))))),
      h('p', { class: 'big' }, c.improved ? 'Le retour s’est mieux passé : ta correction a fonctionné.' : 'Pas d’amélioration mesurée. Regarde la cause dans le journal des pensées.')));
  }

  // --- comptoir, appel, décision ---
  let counterId = null; let cash = { given: 0 };
  function counterSheet() {
    const v = game.atCounter()[0]; if (!v) { closeSheet(); return; }
    const i = game.counterInfo(v.id); const p = i.person; const price = CFG.formulas.libre.priceCents;
    const promise = h('select', { 'aria-label': 'Promesse' }, h('option', { value: '' }, 'Aucune promesse'), h('option', { value: 'reserve' }, 'Réserver le banc (5 min)'), h('option', { value: 'alt' }, 'Proposer une alternative'));
    const mode = h('select', { 'aria-label': 'Paiement' }, h('option', { value: 'card' }, 'Carte'), h('option', { value: 'cash' }, 'Espèces'));
    const given = h('select', { 'aria-label': 'Billet donné' }, [5000, 6000, 10000].map((c) => h('option', { value: c }, eur(c))));
    const change = h('input', { type: 'number', step: '0.5', min: '0', placeholder: 'Monnaie rendue (€)', 'aria-label': 'Monnaie rendue en euros' });
    const act = (a) => { const r = game.serve(v.id, a); say(r); draw(); if (!game.atCounter().length) closeSheet(); };
    frame(`Comptoir · ${p.name}`, h('div', {}, h('p', { class: 'big' }, i.returning ? `${p.name} revient et veut s’inscrire.` : `${p.name} vient s’inscrire. Formule Libre : ${eur(price)} par mois.`),
      h('ul', { class: 'list tight' }, i.coverage.lines.map((l) => h('li', {}, h('span', {}, NEED_SHORT[l.need] ?? l.need), h('strong', { class: l.how === 'missing' ? 'neg' : '' }, l.how === 'exact' ? 'disponible' : l.how === 'missing' ? 'absent' : 'alternative')))),
      h('div', { class: 'grid2' }, h('label', { class: 'field' }, 'Promesse', promise), h('label', { class: 'field' }, 'Paiement', mode)),
      h('div', { class: 'grid2' }, h('label', { class: 'field' }, 'Billet reçu (espèces)', given), h('label', { class: 'field' }, `Monnaie à rendre`, change)),
      h('div', { class: 'actions' }, btn('Encaisser et donner le badge', () => { const pay = mode.value; const g = Number(given.value); act({ type: 'sell', payment: pay, promise: promise.value || undefined, givenCents: g, changeCents: Math.round(Number(change.value || 0) * 100) }); }),
        i.trialPossible ? btn('Proposer un essai', () => act({ type: 'trial', promise: promise.value || undefined }), 'quiet') : null, btn('Congédier', () => act({ type: 'dismiss' }), 'quiet'))), { close: false });
  }
  function callSheet() {
    const c = game.ringing(); if (!c) { closeSheet(); return; }
    const v = game.callView(c);
    frame(`${v.from} · ${v.role}`, h('div', {}, v.lines.map((l) => h('p', { class: 'big' }, `« ${l} »`)), h('div', { class: 'actions col' }, v.answers.map((a) => btn(a.label, () => { const r = game.answerCall(c.id, a.id); say(r); if (r.reply?.length) { frame(v.from, h('div', {}, r.reply.map((l) => h('p', { class: 'big' }, `« ${l} »`)), btn('Raccrocher', closeSheet))); } else closeSheet(); }, 'quiet')))), { close: false });
  }
  function decisionSheet() {
    const v = game.waitingDecision(); if (!v) { closeSheet(); return; }
    const info = v.decisionInfo ?? {}; const p = game.state.people[v.personId];
    const go = (c) => { say(game.intervene(v.id, c)); closeSheet(); };
    frame(`${p.name} attend`, h('div', {}, h('p', { class: 'big' }, `${p.name} attend ${NEED_LABEL[info.need] ?? 'un poste'} depuis un moment. Que fais-tu ?`), h('div', { class: 'actions col' }, info.canRotate ? btn('Lui faire faire un autre exercice en attendant', () => go('rotate'), 'quiet') : null, btn('Lui demander d’attendre', () => go('wait'), 'quiet'), btn('Reporter cet exercice', () => go('defer'), 'quiet'))), { close: false });
  }

  function draw() {
    if (sheetKind === 'pc') pcSheet(); else if (sheetKind === 'counter') counterSheet(); else if (sheetKind === 'call') callSheet(); else if (sheetKind === 'decision') decisionSheet();
  }

  // --- placement ---
  function startPlacing(p) { placing = { ...p, rot: p.rot ?? 0, x: 6, z: 5, ok: false }; $('place-bar').hidden = false; $('place-msg').textContent = 'Clique dans la salle pour poser. R pour pivoter, Échap pour annuler.'; game.pause('place'); }
  function stopPlacing() { placing = null; $('place-bar').hidden = true; renderer.setGhost(null); game.resume('place'); }
  $('place-rot').onclick = () => { if (placing) placing.rot = (placing.rot + 1) % 4; };
  // Aimant : pas de 50 cm (alignement net) ou de 25 cm (placement fin).
  let snapStep = 0.5; let gridOn = false;
  const magnet = $('place-snap');
  const showMagnet = () => { magnet.textContent = snapStep === 0.5 ? 'Aimant : 50 cm' : 'Aimant : 25 cm'; magnet.setAttribute('aria-pressed', String(snapStep === 0.5)); renderer.setGrid(gridOn, snapStep); };
  magnet.onclick = () => { snapStep = snapStep === 0.5 ? 0.25 : 0.5; showMagnet(); }; showMagnet();
  $('view-left').onclick = () => renderer.rotate(-1); $('view-right').onclick = () => renderer.rotate(1);
  $('view-in').onclick = () => renderer.zoom(0.85); $('view-out').onclick = () => renderer.zoom(1 / 0.85);
  $('view-grid').onclick = () => { gridOn = !gridOn; $('view-grid').setAttribute('aria-pressed', String(gridOn)); renderer.setGrid(gridOn, snapStep); };
  $('place-cancel').onclick = stopPlacing;
  const canvas = $('stage');
  const tip = $('tip');
  canvas.addEventListener('pointermove', (e) => {
    if (!placing) {
      const hit = renderer.pickItem(e.clientX, e.clientY); const it = hit && st().items.find((i) => i.id === hit.id);
      if (!it || it.stored) { tip.hidden = true; return; }
      const state = it.status === 'broken' || it.closed ? ['broken', 'Hors service'] : it.occ ? ['busy', 'Occupé'] : ['free', 'Libre'];
      clear(tip).append(h('strong', {}, DEFS[it.def].name), h('small', {}, h('span', { class: `dot ${state[0]}` }), state[1]));
      const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(e.clientX - r.left + 16, r.width - 250)}px, ${Math.max(8, e.clientY - r.top - 12)}px)`; tip.hidden = false;
      return;
    }
    tip.hidden = true; const p = renderer.floorPoint(e.clientX, e.clientY, snapStep); if (p) { placing.x = p.x; placing.z = p.z; }
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); renderer.zoom(e.deltaY > 0 ? 1.08 : 1 / 1.08); }, { passive: false });
  // Fiche d'un client : clic sur sa silhouette.
  const STATE_LABEL = { entering: 'entre dans la salle', counter_wait: 'attend au comptoir', counter_return: 'revient au comptoir', to_locker: 'va aux casiers', dressing: 'se change', to_locker_back: 'repasse aux casiers', choose: 'choisit sa prochaine machine', to_station: 'va vers une machine', queued: 'attend une machine', use: 's’entraîne', wait_decision: 'attend ta décision', leaving: 's’en va' };
  let focus = null; const card = $('who');
  function showWho() {
    const s = st(); const v = focus && s.visitors[focus];
    if (!v || v.state === 'gone') { card.hidden = true; focus = null; return; }
    const p = s.people[v.personId]; const ths = (p.thoughts ?? []).slice(-3).reverse();
    clear(card); card.append(
      h('div', { class: 'who-head' }, h('strong', {}, p.name), h('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', onclick: () => { focus = null; card.hidden = true; } }, '×')),
      h('p', { class: 'muted' }, `${p.name} ${STATE_LABEL[v.state] ?? '…'}.`),
      ths.length ? h('ul', { class: 'who-th' }, ths.map((t) => h('li', {}, `« ${t.text} »`))) : h('p', { class: 'muted' }, 'Pas encore d’avis.'),
    ); card.hidden = false;
  }
  canvas.addEventListener('click', (e) => {
    if (!placing) { const id = renderer.pick(e.clientX, e.clientY); focus = id; showWho(); return; } const p = renderer.floorPoint(e.clientX, e.clientY, snapStep); if (p) { placing.x = p.x; placing.z = p.z; }
    const r = game.place({ uid: placing.uid, itemId: placing.itemId, x: placing.x, z: placing.z, rot: placing.rot }); say(r);
    if (r.ok) stopPlacing();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { if (placing) stopPlacing(); else if (sheetKind === 'pc') closeSheet(); }
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
    if ((e.key === 'r' || e.key === 'R') && placing) placing.rot = (placing.rot + 1) % 4;
    if (e.key === 'q' || e.key === 'Q') renderer.rotate(-1);
    if (e.key === 'e' || e.key === 'E') renderer.rotate(1);
    if (e.key === 'g' || e.key === 'G') $('view-grid').click();
    if ((e.key === 'm' || e.key === 'M') && placing) magnet.click();
  });

  // --- boucle ---
  new ResizeObserver(() => renderer.resize()).observe($('stage-wrap')); renderer.resize();
  let last = performance.now(); let sig = '';
  function loop(now) {
    const dt = (now - last) / 1000; last = now;
    game.advance(dt);
    const s = st();
    // ouverture automatique des feuilles de décision
    if (!sheetKind && !placing) {
      if (game.ringing()) openSheet('call'); else if (game.waitingDecision()) openSheet('decision'); else if (game.atCounter().length) openSheet('counter');
    }
    if (sheetKind === 'counter' && !game.atCounter().length) closeSheet();
    if (placing) { const c = validatePlacement(s, placing.def, placing.x, placing.z, placing.rot, placing.itemId ?? null); placing.ok = c.ok; $('place-msg').textContent = c.ok ? 'Clique pour poser ici. R pour pivoter.' : c.message; renderer.setGhost(placing.def, placing.x, placing.z, placing.rot, c.ok); }
    renderer.sync(s); renderer.draw();
    // barre d'état
    $('club').textContent = s.clubName; $('day').textContent = `J${s.day}`; $('clock').textContent = clockStr(s.t); $('cash').textContent = eur(s.cashCents);
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(game.speed === b.dataset.speed));
    const o = game.objective(); const objText = o ? `${o.title} · ${o.index}/${o.count} — ${o.text}` : 'Journée libre : accueille, équipe, fidélise.';
    if ($('objective').textContent !== objText) $('objective').textContent = objText;
    // points d'action
    const STEP_IDS = { curtain: ['curtain'], breaker: ['breaker'], chassis: ['trolley'], water: ['water'], clean: ['clean_wc', 'clean_sink'], hours: ['hours'], ticket: ['ticket'], leak: ['leak_close', 'leak_clean', 'leak_open'] };
    const wanted = o ? (STEP_IDS[o.step] ?? []) : null; const acts = game.interactions().filter((a) => !wanted || wanted.includes(a.id)); const ids = new Set(acts.map((a) => a.id));
    for (const a of acts) {
      let el = hotEls.get(a.id);
      if (!el) { el = h('button', { type: 'button', class: 'hot', onclick: () => say(game.interact(a.id)) }, a.label); hotEls.set(a.id, el); $('hots').append(el); }
      const w = s.items.find((i) => i.def === 'wc' && !i.stored); const pos = HOTSPOTS[a.id] ?? (w ? [w.x, w.z] : [6, 5]);
      const sc = renderer.screenOf(pos[0], pos[1], a.id === 'clean_sink' ? 2.0 : 1.2); el.style.transform = `translate(${sc.x}px, ${sc.y}px) translate(-50%, -50%)`;
    }
    for (const [id, el] of hotEls) if (!ids.has(id)) { el.remove(); hotEls.delete(id); }
    $('hots').dataset.n = String(acts.length);
    // visiteurs : pastilles de nom
    const people = Object.values(s.visitors).filter((v) => v.state !== 'gone'); const hints = $('names'); const have = new Map([...hints.children].map((c) => [c.dataset.id, c]));
    // Pensées récentes : la dernière de chaque visiteur reste affichée une vingtaine de secondes de jeu.
    const recent = new Map(); for (let i = s.thoughts.length - 1; i >= 0 && i > s.thoughts.length - 40; i -= 1) { const th = s.thoughts[i]; if (th.day === s.day && s.t - th.t < 25 && !recent.has(th.visitId)) recent.set(th.visitId, th); }
    for (const v of people) {
      let el = have.get(v.id);
      if (!el) { el = h('span', { class: 'name', dataset: { id: v.id } }, h('b', {}, s.people[v.personId].name), h('i', { class: 'thought', hidden: true })); hints.append(el); }
      const th = recent.get(v.id); const bubble = el.querySelector('.thought');
      if (th) { if (bubble.textContent !== th.text) bubble.textContent = th.text; bubble.hidden = false; el.dataset.mood = th.cause === 'POSITIVE' ? 'good' : 'bad'; } else if (!bubble.hidden) { bubble.hidden = true; delete el.dataset.mood; }
      el.dataset.state = v.state === 'use' ? 'use' : v.state === 'queued' || v.state === 'counter_wait' || v.state === 'wait_decision' ? 'wait' : '';
      const an = renderer.anchorOf(v.id) ?? v; const sc = renderer.screenOf(an.x, an.z, 1.85); el.style.transform = `translate(${sc.x}px, ${sc.y}px) translate(-50%, -100%)`; have.delete(v.id);
    }
    for (const el of have.values()) el.remove();
    if (focus && (now - (showWho.at ?? 0)) > 500) { showWho.at = now; showWho(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  window.__tycoon = { game, renderer };
}
boot();
