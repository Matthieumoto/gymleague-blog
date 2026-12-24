// Ce que disent les clients : ce qui manque, ce qui va bien. Calculé à l'ouverture de l'écran Avis, sur les visites d'hier et les avis des sept
// derniers jours ; rien n'est ajouté à la sauvegarde. Un client compte une fois par sujet et par jour. Lectures pures.
import { CFG } from '../data/config.js';
import { DEFS, OFFERS } from '../data/catalog.js';
import { DEMAND_TEXT as TEXT, NEED_NAME, NEED_SHORT, fmt } from '../data/texts.js';
import { cabinTrouble } from './cabins.js';
import { cleanOf, DIRTY_BELOW, WAIT_NOTICED } from './reasons.js';
import { availableOffers, tutorialBlock } from './state.js';

export const DAYS = 7;
export const LINES = 5;
const CLEAN_AGAIN = 0.85;           // propreté moyenne des machines : la saleté est réglée
const WAIT_LONG = 2 * WAIT_NOTICED; // s devant un poste : le client s'en souvient, même s'il a fini sa séance

const gives = (def, need) => Boolean(DEFS[def]?.provides[need]);
const placedFor = (state, need) => state.items.filter((i) => !i.stored && gives(i.def, need));
// Exemplaires achetés après ce jour-là, d'après la caisse.
const boughtAfter = (state, need, day) => state.ledger.filter((e) => e.day > day && ['purchase', 'gift'].includes(e.type)).flatMap((e) => (e.offer ? OFFERS[e.offer]?.delivers ?? [] : [e.def])).filter((d) => gives(d, need)).length;
const hadOne = (state, need, day) => placedFor(state, need).length > boughtAfter(state, need, day);
const inner = (need) => { const n = NEED_NAME[need] ?? ''; return need === 'wc' ? n : n.charAt(0).toLowerCase() + n.slice(1); };      // au milieu d'une phrase
const topic = (kind, need = null) => Object.freeze({ kind, need, key: need ? `${kind}:${need}` : kind });

// Sujet d'une cause, telle qu'elle est écrite dans une visite ou un avis ; null : rien à redire.
export function topicOf(state, { cause, need, day, had }) {
  if (!cause || ['OK', 'REQUEST', 'PRICE'].includes(cause)) return null;
  if (cause === 'NO_LOCKER') return topic('locker', 'locker');
  if (cause === 'DIRTY') return topic('dirty');
  if (cause === 'WC_CLOSED' || cause === 'WC_BUSY') return topic(cause === 'WC_BUSY' ? 'wcbusy' : 'wc', 'wc');
  if (!need) return null;
  if (cause === 'BROKEN' || cause === 'BLOCKED') return topic(cause.toLowerCase(), need);
  return topic(cause === 'MISSING' || (cause === 'ALT' && !(had ?? hadOne(state, need, day))) ? 'none' : 'wait', need);
}
export const reviewTopic = (state, r) => topicOf(state, { cause: r.cause, need: r.need, day: r.forDay ?? r.day - 1, had: r.had });
// Avant qu'un mois se referme : ce que le registre dit encore d'un vieil avis (« remplacé » : la machine manquait-elle, ou était-elle prise ?) s'écrit sur l'avis.
export const stampReviews = (state, through) => state.reviews.map((r) => (r.cause === 'ALT' && r.had === undefined && (r.forDay ?? r.day - 1) < through ? { ...r, had: hadOne(state, r.need, r.forDay ?? r.day - 1) } : r));
// Étiquette sous un avis.
export function reviewTag(state, r) {
  if (r.request) return TEXT.tags.request;
  const t = reviewTopic(state, r); return t ? fmt(TEXT.tags[t.kind], { nom: NEED_SHORT[t.need] ?? '' }) : r.cause === 'PRICE' ? TEXT.tags.price : TEXT.tags.ok;
}
function visitTopics(state, v) {
  const steps = v.steps.map((s) => (s.status === 'missed' || s.status === 'alt' ? topicOf(state, { cause: s.cause ?? 'ALT', need: s.need, day: v.day }) : (s.waitSec ?? 0) >= WAIT_LONG ? topic('wait', s.chosen ?? s.need) : null));
  const wc = !v.noLocker && v.service <= CFG.wcClosedService ? topic('wc', 'wc') : !v.noLocker && v.service === CFG.wcBusyService ? topic('wcbusy', 'wc') : null;
  return [...steps, v.noLocker ? topic('locker', 'locker') : null, cleanOf(v) < DIRTY_BELOW ? topic('dirty') : null, wc].filter(Boolean);
}

// Offre qui répond au besoin : la moins chère de celles qu'on peut acheter en ce moment.
function offerFor(state, need) { const list = availableOffers(state).filter((o) => !o.demo && !tutorialBlock(state, o) && o.delivers.some((d) => gives(d, need))); return list.sort((a, b) => a.priceCents - b.priceCents)[0]?.id ?? null; }
// Déjà achetée, pas encore posée : c'est au stock qu'il faut aller, pas au catalogue.
const waiting = (state, need) => [...state.inventory, ...state.items.filter((i) => i.stored)].some((i) => gives(i.def, need));
function solved(state, { kind, need }, last) {
  if (kind === 'dirty') { const all = state.items.filter((i) => !i.stored); return all.length > 0 && all.reduce((a, i) => a + 1 - Math.min(1, i.dirt), 0) / all.length >= CLEAN_AGAIN; }
  if (kind === 'wc') return cabinTrouble(state) === null && placedFor(state, 'wc').length > 0;
  if (kind === 'broken') return !placedFor(state, need).some((i) => i.status === 'broken');
  if (kind === 'none') return placedFor(state, need).length > 0;
  if (kind === 'blocked') return false;
  return boughtAfter(state, need, last) > 0 && !waiting(state, need);      // toujours pris : un exemplaire de plus, et posé
}

const finished = (state) => Object.values(state.visits).filter((v) => v.day === state.day - 1 && v.score !== null && v.score !== undefined);
// Où aller : au stock si la machine y attend ou si elle est mal placée, sinon à l'offre du catalogue.
function way(state, { kind, need }, fixed) {
  const buys = ['none', 'wait', 'locker', 'wcbusy', 'wc'].includes(kind) && !(kind === 'wc' && placedFor(state, 'wc').length);
  const stock = !fixed && (kind === 'blocked' || (buys && waiting(state, need)));
  return { offer: fixed || stock || !buys ? null : offerFor(state, need), stock };
}
function missingOf(state, visits) {
  const seen = new Map();
  const add = (t, person, day) => { const e = seen.get(t.key) ?? { topic: t, who: new Set(), last: 0 }; e.who.add(`${person}|${day}`); e.last = Math.max(e.last, day); seen.set(t.key, e); };
  for (const v of visits) for (const t of visitTopics(state, v)) add(t, v.personId, v.day);
  for (const r of state.reviews) { const day = r.forDay ?? r.day - 1; const t = day >= state.day - DAYS && !r.request ? reviewTopic(state, r) : null; if (t) add(t, r.personId, day); }
  return [...seen.values()].map(({ topic: t, who, last }) => ({ t, n: who.size, last, fixed: solved(state, t, last) }))
    .filter((e) => !e.fixed || e.last >= state.day - 1).sort((a, b) => a.fixed - b.fixed || b.n - a.n).slice(0, LINES)
    .map(({ t, n, fixed }) => Object.freeze({ key: t.key, n, fixed, label: fmt(TEXT.topics[t.kind], { nom: t.kind === 'none' ? NEED_NAME[t.need] ?? '' : inner(t.need) }), hint: fixed ? TEXT.fixed : TEXT.hints[t.kind] ?? '',
      ...way(state, t, fixed) }));
}
// Seulement ce que des clients ont vraiment utilisé hier, et dont aucun ne s'est plaint.
function goodOf(state, visits) {
  if (!visits.length) return [];
  const bad = new Set(visits.flatMap((v) => visitTopics(state, v)).map((t) => t.key)); const done = new Map();
  for (const v of visits) for (const s of v.steps) if (s.status === 'done') done.set(s.need, (done.get(s.need) ?? 0) + 1);
  const used = [...done].sort((a, b) => b[1] - a[1]).filter(([need]) => !bad.has(`wait:${need}`)).map(([need, n]) => ({ key: `use:${need}`, label: NEED_NAME[need] ?? need, detail: fmt(n > 1 ? TEXT.good.many : TEXT.good.one, { n }) }));
  const extra = [bad.has('dirty') ? null : { key: 'clean', label: TEXT.good.clean, detail: TEXT.good.cleanDetail },
    placedFor(state, 'wc').length && !bad.has('wc:wc') && !bad.has('wcbusy:wc') ? { key: 'wc', label: 'WC', detail: TEXT.good.wc } : null,
    placedFor(state, 'locker').length && !bad.has('locker:locker') ? { key: 'locker', label: NEED_NAME.locker, detail: TEXT.good.locker } : null].filter(Boolean);
  return [...used.slice(0, Math.max(0, LINES - extra.length)), ...extra].map((g) => Object.freeze(g));
}
// { missing : [{ key, n, label, hint, fixed, offer, stock }], good : [{ key, label, detail }] }
export function demandOf(state) { const visits = finished(state); return Object.freeze({ missing: missingOf(state, visits), good: goodOf(state, visits) }); }
