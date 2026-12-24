// Avis : ce que les clients ont écrit après leur visite. On ouvre un avis, on propose un nouvel essai gratuit, on compare la
// première visite et le retour (dans la même fenêtre, avec un retour vers la liste).
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { trialPlanned } from '../../../sim/day.js';
import { retryStage } from '../../../sim/quests.js';
import { inviteId } from '../../../sim/retry.js';
import { demandOf, reviewTag, reviewTopic } from '../../../sim/demand.js';
import { btn, createFaces, empty, note, segments, stars } from '../pieces.js';

// Retour prévu (rappel en attente, puis au programme du jour) ou déjà venu : « Comparer » reste proposé d'un bout à l'autre.
const planned = (s, visitId) => (s.callbacks ?? []).some((c) => c.retryOf === visitId);
const lastReturn = (s) => Object.values(s.visits).findLast((v) => v.retryOf && v.closed) ?? null;
const retried = (s, visitId) => planned(s, visitId) || (s.schedule ?? []).some((a) => a.callback?.retryOf === visitId) || Object.values(s.visits ?? {}).some((v) => v.retryOf === visitId);
const LINES = Object.freeze([['Programme', (c) => c.programme], ['Exercices faits', (c) => `${c.done} sur ${c.total}`], ['Attente', (c) => `${Math.round(c.waitSec / 60)}\u00a0min`], ['Note', (c) => String(c.score)]]);

const GOOD_FROM = 4;               // étoiles
export const FILTERS = Object.freeze([
  { id: 'all', label: 'Tous', has: () => true }, { id: 'good', label: 'Positifs', has: (r) => r.rating >= GOOD_FROM },
  { id: 'bad', label: 'Négatifs', has: (r) => Boolean(r.rating) && r.rating < GOOD_FROM }, { id: 'ask', label: 'Demandes', has: (r) => Boolean(r.request) },
]);
const SORTS = Object.freeze([{ id: 'recent', label: 'Plus récents' }, { id: 'worst', label: 'Moins bonnes notes' }]);
const people = (n) => `${n}\u00a0client${n > 1 ? 's' : ''}`;

export function createReviews({ game, say, face, redraw, openApp }) {
  let filter = 'all'; let sort = 'recent'; let about = null;      // about : ligne du résumé choisie { key, label }
  const pick = (f) => { f(); moved = true; redraw(); };
  let compared = null; let pinned = null; let moved = false; const faces = createFaces(face);
  const step = () => { const o = game.objective(); return o ? `${o.quest}/${o.step}` : ''; };
  // Avis visé par l'étape : le premier non lu à ouvrir, la personne à qui il a manqué quelque chose, ou celle qui est revenue.
  function goalOf(list, s) {
    const k = step();
    if (k === 'Q07/review') return list.find((r) => r.visitId && !r.read)?.id ?? null;
    if (k === 'Q08/propose') return inviteId(s);
    if (k !== 'Q08/recover') return null;
    const back = lastReturn(s); const known = back && list.find((r) => r.visitId === back.retryOf);
    return retryStage(s) === 'failed' ? inviteId(s, { keep: known?.id }) : known?.id ?? null;      // raté : elle encore, si la salle peut mieux faire
  }
  function buttons(r, s, goal) {
    if (!r.visitId) return [];
    const back = goal && step() === 'Q08/recover' && retryStage(s) !== 'failed';      // comparé sans mieux : c'est l'essai qu'on repropose
    if (!r.read) return [btn('Ouvrir', () => say(game.readReview(r.id), 'readReview'), { kind: goal ? 'goal-btn' : 'solid', key: `read:${r.id}`, aria: `Ouvrir l’avis de ${s.people[r.personId]?.name ?? 'ce client'}` }), retried(s, r.visitId) ? compareBtn(r, back) : null];
    return [trialPlanned(s, r.personId) ? h('span', { class: 'pc-set' }, icon('check'), 'Essai prévu') : btn('Proposer un essai gratuit', () => say(game.proposeTrial(r.id), 'proposeTrial'), { kind: goal && !back ? 'goal-btn' : 'quiet', key: `trial:${r.id}` }), retried(s, r.visitId) ? compareBtn(r, back) : null];
  }
  const compareBtn = (r, goal) => btn('Comparer', () => { const c = game.compare(r.id); if (c.ok) compared = { ...c.comparison, name: game.state.people[r.personId]?.name ?? '' }; say(c, 'compare'); }, { kind: goal ? 'goal-btn' : 'quiet', key: `compare:${r.id}` });
  function review(r, s, goal) {
    const name = s.people[r.personId]?.name ?? 'Client'; const fresh = Boolean(r.visitId) && !r.read; const acts = buttons(r, s, goal).filter(Boolean);
    return h('li', { class: 'pc-review', 'data-review': r.id, 'data-new': String(fresh) }, h('div', { class: 'pc-review-head' }, faces.of(r.id, r.personId, name),
      h('div', {}, h('strong', {}, name, fresh ? h('span', { class: 'sr' }, ', non lu') : null), r.rating ? stars(r.rating) : null), h('span', { class: 'pc-when' }, `Jour ${r.day}`)),
    h('p', {}, r.text), h('p', { class: 'pc-topic', 'data-tone': r.request ? 'ask' : r.rating >= GOOD_FROM ? 'good' : 'bad' }, reviewTag(s, r)), acts.length ? h('div', { class: 'pc-acts' }, acts) : null);
  }
  function comparison(c) {
    const cell = (which) => (get) => h('td', {}, get(c[which]));
    return [h('div', { class: 'pc-return' }, btn('Avis', () => { compared = null; redraw(); }, { key: 'back' })), h('h3', { class: 'pc-compare-title' }, c.name ? `Première visite et retour de ${c.name}` : 'Première visite et retour'),
      h('table', { class: 'pc-compare' }, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Première visite'), h('th', { scope: 'col' }, 'Retour'))),
        h('tbody', {}, LINES.map(([label, get]) => h('tr', {}, h('th', { scope: 'row' }, label), cell('first')(get), cell('back')(get))))),
      note(c.improved ? 'Le retour s’est mieux passé : ta correction a fonctionné.' : 'Pas d’amélioration mesurée. Propose un autre essai : la personne viendra dès l’ouverture, avant la pointe.')];
  }
  // L'avis visé par l'étape passe en tête (son bouton orange se voit sans défiler) et y reste : rien ne saute après un clic.
  function ordered(list, goal) {
    if (goal && goal !== pinned) { pinned = goal; moved = true; }
    const first = list.find((r) => r.id === pinned); return first ? [first, ...list.filter((r) => r !== first)] : list;
  }
  // « Ce que disent tes clients » : deux colonnes. Une ligne filtre les avis du sujet ; « Voir » ouvre l'offre qui y répond.
  function summary(s) {
    const { missing, good } = demandOf(s); if (!missing.length && !good.length) return [];
    const see = (m) => (m.offer ? btn('Voir', () => openApp('catalog', { show: m.offer }), { key: `see:${m.key}`, aria: `Voir au catalogue : ${m.label}` }) : m.stock ? btn('Voir', () => openApp('stock'), { key: `see:${m.key}`, aria: `Voir la salle : ${m.label}` }) : null);
    const lack = (m) => h('li', { 'data-topic': m.key, 'data-fixed': String(m.fixed) }, h('button', { type: 'button', class: 'pc-said', 'data-key': `topic:${m.key}`, 'aria-pressed': String(about?.key === m.key), onclick: () => pick(() => { about = about?.key === m.key ? null : m; filter = 'all'; }) }, h('strong', {}, `${m.label}\u00a0: ${people(m.n)}`), h('small', {}, m.hint)), see(m));
    const fine = (g) => h('li', { 'data-topic': g.key }, h('div', { class: 'pc-said' }, h('strong', {}, g.label), h('small', {}, g.detail)));
    const column = (title, cls, items, none) => h('div', { class: `pc-col ${cls}` }, h('h3', {}, title), items.length ? h('ul', {}, items) : h('p', { class: 'pc-note' }, none));
    return [h('div', { class: 'pc-summary' }, column('Ce qui manque', 'lack', missing.map(lack), 'Personne ne s’est plaint.'), column('Ce qui va bien', 'fine', good.map(fine), 'Rien encore : il faut des séances finies.'))];
  }
  const inTopic = (s, r) => !about || reviewTopic(s, r)?.key === about.key;
  function filters(s, all) {
    const count = (f) => all.filter((r) => inTopic(s, r) && f.has(r)).length;
    return [about ? h('p', { class: 'pc-about' }, h('span', {}, about.label), btn('Tout montrer', () => pick(() => { about = null; }), { key: 'about:off' })) : null,
      h('div', { class: 'pc-filters' }, segments({ label: 'Filtrer les avis', items: FILTERS.map((f) => ({ id: f.id, label: `${f.label} (${count(f)})` })), selected: filter, onSelect: (id) => pick(() => { filter = id; }) }), segments({ label: 'Trier les avis', items: SORTS, selected: sort, onSelect: (id) => pick(() => { sort = id; }) }))].filter(Boolean);
  }
  const NO_STARS = 9;      // une demande n'a pas de note : après les autres
  return {
    draw() {
      if (compared) return comparison(compared);
      const s = game.state; const all = [...s.reviews].reverse(); const goal = goalOf(all, s); const has = FILTERS.find((f) => f.id === filter).has;
      const sorted = sort === 'worst' ? [...all].sort((a, b) => (a.rating ?? NO_STARS) - (b.rating ?? NO_STARS)) : all; const list = ordered(sorted, goal).filter((r) => r.id === pinned || (has(r) && inTopic(s, r)));      // l'avis de la mission reste, quel que soit le filtre
      const top = all.length ? [...summary(s), ...filters(s, all)] : summary(s);
      if (all.length && !list.length) return [...top, note('Aucun avis ici.')];
      return list.length ? [...top, h('ul', { class: 'pc-reviews' }, list.map((r) => review(r, s, r.id === goal)))] : [...top, empty('reviews', 'Pas encore d’avis : ils arrivent le lendemain d’une visite.')];
    },
    // Vrai une fois quand l'avis de tête change : la fenêtre remonte.
    rewind() { const was = moved; moved = false; return was; },
    closed() { filter = 'all'; sort = 'recent'; about = null; compared = null; pinned = null; moved = false; faces.clear(); },
  };
}
