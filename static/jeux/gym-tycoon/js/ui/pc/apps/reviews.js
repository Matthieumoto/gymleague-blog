// Avis : ce que les clients ont écrit après leur visite. On ouvre un avis, on propose un nouvel essai gratuit, on compare la
// première visite et le retour (dans la même fenêtre, avec un retour vers la liste).
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { trialPlanned } from '../../../sim/day.js';
import { retryStage } from '../../../sim/quests.js';
import { btn, createFaces, empty, note, stars } from '../pieces.js';

// Retour prévu (rappel en attente, puis au programme du jour) ou déjà venu : « Comparer » reste proposé d'un bout à l'autre.
const planned = (s, visitId) => (s.callbacks ?? []).some((c) => c.retryOf === visitId);
const lastReturn = (s) => Object.values(s.visits).findLast((v) => v.retryOf && v.closed) ?? null;
const retried = (s, visitId) => planned(s, visitId) || (s.schedule ?? []).some((a) => a.callback?.retryOf === visitId) || Object.values(s.visits ?? {}).some((v) => v.retryOf === visitId);
// Personne à inviter : la dernière à qui il a manqué quelque chose, sinon le dernier avis.
const toInvite = (list) => { const mine = list.filter((r) => r.visitId); return (mine.find((r) => r.need && r.cause !== 'OK') ?? mine[0])?.id ?? null; };
const LINES = Object.freeze([['Programme', (c) => c.programme], ['Exercices faits', (c) => `${c.done} sur ${c.total}`], ['Attente', (c) => `${Math.round(c.waitSec / 60)}\u00a0min`], ['Note', (c) => String(c.score)]]);

export function createReviews({ game, say, face, redraw }) {
  let compared = null; let pinned = null; let moved = false; const faces = createFaces(face);
  const step = () => { const o = game.objective(); return o ? `${o.quest}/${o.step}` : ''; };
  // Avis visé par l'étape : le premier non lu à ouvrir, la personne à qui il a manqué quelque chose, ou celle qui est revenue.
  function goalOf(list, s) {
    const k = step();
    if (k === 'Q07/review') return list.find((r) => r.visitId && !r.read)?.id ?? null;
    if (k === 'Q08/propose') return toInvite(list);
    if (k !== 'Q08/recover') return null;
    const back = lastReturn(s); const known = back && list.find((r) => r.visitId === back.retryOf);
    return known?.id ?? (retryStage(s) === 'failed' ? toInvite(list) : null);      // avis purgé depuis : on invite quelqu'un d'autre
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
    h('p', {}, r.text), acts.length ? h('div', { class: 'pc-acts' }, acts) : null);
  }
  function comparison(c) {
    const cell = (which) => (get) => h('td', {}, get(c[which]));
    return [h('div', { class: 'pc-return' }, btn('Avis', () => { compared = null; redraw(); }, { key: 'back' })), h('h3', { class: 'pc-compare-title' }, c.name ? `Première visite et retour de ${c.name}` : 'Première visite et retour'),
      h('table', { class: 'pc-compare' }, h('thead', {}, h('tr', {}, h('td', {}), h('th', { scope: 'col' }, 'Première visite'), h('th', { scope: 'col' }, 'Retour'))),
        h('tbody', {}, LINES.map(([label, get]) => h('tr', {}, h('th', { scope: 'row' }, label), cell('first')(get), cell('back')(get))))),
      note(c.improved ? 'Le retour s’est mieux passé : ta correction a fonctionné.' : 'Pas d’amélioration mesurée. Regarde la cause dans le journal des pensées.')];
  }
  // L'avis visé par l'étape passe en tête (son bouton orange se voit sans défiler) et y reste : rien ne saute après un clic.
  function ordered(list, goal) {
    if (goal && goal !== pinned) { pinned = goal; moved = true; }
    const first = list.find((r) => r.id === pinned); return first ? [first, ...list.filter((r) => r !== first)] : list;
  }
  return {
    draw() {
      if (compared) return comparison(compared);
      const s = game.state; const all = [...s.reviews].reverse(); const goal = goalOf(all, s); const list = ordered(all, goal);
      return list.length ? [h('ul', { class: 'pc-reviews' }, list.map((r) => review(r, s, r.id === goal)))] : [empty('reviews', 'Pas encore d’avis : ils arrivent le lendemain d’une visite.')];
    },
    // Vrai une fois quand l'avis de tête change : la fenêtre remonte.
    rewind() { const was = moved; moved = false; return was; },
    closed() { compared = null; pinned = null; moved = false; faces.clear(); },
  };
}
