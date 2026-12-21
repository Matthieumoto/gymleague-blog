// Feuilles (panneaux) de l'interface : PC du bureau, comptoir, appel, décision, comparaison de visites.
// Toutes les règles restent dans la façade Game. Une feuille s'affiche en superposition (#sheet) ou dans l'écran du PC assis
// (open(kind, { into })). Le PC, le comptoir et l'appel mettent le temps en pause (dialogues, D2) ; la décision non (D3).
import { h, clear } from './dom.js';
import { DEFS } from '../data/catalog.js';
import { CFG, eur } from '../data/config.js';
import { availableOffers } from '../sim/state.js';
import { NEED_SHORT, NEED_LABEL } from '../data/texts.js';

const btn = (label, onclick, cls = 'solid') => h('button', { type: 'button', class: cls, onclick }, label);
// Feuilles qui se ferment d'elles-mêmes (bouton Fermer, Échap) ; les autres attendent une réponse.
// Écrans que le joueur peut refermer sans répondre. Le comptoir s'ouvre d'un simple E (J1b) : le refermer laisse le client
// au comptoir, son signal reste dans « En attente ».
const CLOSABLE = new Set(['pc', 'counter']);
// Feuilles qui laissent courir le temps : une décision attend à ×1, elle ne gèle plus la salle (D3).
const NO_PAUSE = new Set(['decision']);

// root : élément #sheet ; say(r) affiche r.message ; startPlacing(p) lance une pose ; rid() fabrique un identifiant
// d'opération ; onChange() est appelé à chaque ouverture ou fermeture (la souris suit l'écran ouvert).
// Essai gratuit prévu (rappel en attente, puis au programme du jour du retour) ou retour déjà venu (visite retryOf) :
// « Comparer » reste proposé d'un bout à l'autre (Q08), même après que le rappel a été consommé au matin.
const retryOf = (s, visitId) => (s.callbacks ?? []).some((c) => c.retryOf === visitId)
  || (s.schedule ?? []).some((a) => a.callback?.retryOf === visitId)
  || Object.values(s.visits ?? {}).some((v) => v.retryOf === visitId);

export function createSheets({ game, root: sheet, say, startPlacing, rid, onChange = () => {} }) {
  const st = () => game.state;
  let sheetKind = null; let mount = null; let visitId = null;
  // into : élément où monter la feuille (écran du PC assis) ; visitId : client visé (décision). Une décision déjà tranchée
  // ne s'ouvre pas.
  function openSheet(kind, { into = null, visitId: vid = null } = {}) {
    if (kind === 'decision' && !decisionVisit(vid)) return;
    sheetKind = kind; mount = into; visitId = vid;
    if (!NO_PAUSE.has(kind)) game.pause('sheet');
    sheet.hidden = Boolean(mount); draw(); onChange();
  }
  function closeSheet() {
    const was = mount;
    sheetKind = null; mount = null; visitId = null; sheet.hidden = true; clear(sheet); if (was) clear(was);
    game.resume('sheet'); onChange();
  }
  // Dans l'écran du moniteur, pas de boîte de dialogue ni de bouton Fermer : le moniteur est la boîte, « Se lever » le ferme.
  const frame = (title, body, { close = true } = {}) => {
    if (mount) { clear(mount).append(h('div', { class: 'sheet sheet-screen', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h2', {}, title)), body)); return; }
    clear(sheet).append(h('div', { class: 'card sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { class: 'sheet-head' }, h('h2', {}, title), close ? btn('Fermer', closeSheet, 'quiet') : null), body));
  };
  const decisionVisit = (vid) => (vid ? (game.decisionView(vid) ? game.state.visitors[vid] : null) : game.waitingDecision());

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
            r.visitId && retryOf(s, r.visitId) ? btn('Comparer', () => { const c = game.compare(r.id); if (c.ok) { compareView(c.comparison); } else say(c); }, 'quiet sm') : null));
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
        i.trialPossible ? btn('Proposer un essai', () => act({ type: 'trial', promise: promise.value || undefined }), 'quiet') : null, btn('Congédier', () => act({ type: 'dismiss' }), 'quiet'))));
  }
  function callSheet() {
    const c = game.ringing(); if (!c) { closeSheet(); return; }
    const v = game.callView(c);
    frame(`${v.from} · ${v.role}`, h('div', {}, v.lines.map((l) => h('p', { class: 'big' }, `« ${l} »`)), h('div', { class: 'actions col' }, v.answers.map((a) => btn(a.label, () => { const r = game.answerCall(c.id, a.id); say(r); if (r.reply?.length) { frame(v.from, h('div', {}, r.reply.map((l) => h('p', { class: 'big' }, `« ${l} »`)), btn('Raccrocher', closeSheet))); } else closeSheet(); }, 'quiet')))), { close: false });
  }
  function decisionSheet() {
    const v = decisionVisit(visitId); if (!v) { closeSheet(); return; }
    const info = v.decisionInfo ?? {}; const p = game.state.people[v.personId];
    const go = (c) => { say(game.intervene(v.id, c)); closeSheet(); };
    frame(`${p.name} attend`, h('div', {}, h('p', { class: 'big' }, `${p.name} attend ${NEED_LABEL[info.need] ?? 'un poste'} depuis un moment. Que fais-tu ?`), h('div', { class: 'actions col' }, info.canRotate ? btn('Lui faire faire un autre exercice en attendant', () => go('rotate'), 'quiet') : null, btn('Lui demander d’attendre', () => go('wait'), 'quiet'), btn('Reporter cet exercice', () => go('defer'), 'quiet'))), { close: false });
  }

  const VIEWS = { pc: pcSheet, counter: counterSheet, call: callSheet, decision: decisionSheet };
  function draw() { VIEWS[sheetKind]?.(); }

  return {
    open: openSheet, close: closeSheet, draw,
    get kind() { return sheetKind; },
    get mounted() { return Boolean(mount); },
    get visitId() { return visitId; },
    get closable() { return CLOSABLE.has(sheetKind); },
  };
}
