// Employés : candidats, embauche, travail seconde par seconde, paie du soir et niveaux. Règles pures sur state.equipe = { v, gens }, absent tant que
// personne n'est embauché : la partie est alors la même au caractère près. Aucun tirage : le profil d'une personne se déduit de son jour d'embauche.
// Le joueur passe toujours avant : une tâche s'abandonne dès qu'il s'en occupe, qu'un client arrive ou que l'objet bouge.
import { CFG } from '../data/config.js';
import { FIRST_NAMES } from '../data/people.js';
import { PIECES } from '../data/pieces.js';
import { BONUSES, CANDIDATES, FASTER, JOBS, LEVEL_AT, STAFF, STAFF_TEXT, STAFF_V, TRAITS, WORK } from '../data/staff.js';
import { hashOf } from './rng.js';
import { addEntry, announce, buyOffer } from './state.js';
import { wipeBlock } from './cleaning.js';
import { offerAt, serve } from './counter.js';
import { arrivedAtCounter, firstArrived } from './places.js';

const NAME_STEP = 67;                // écart entre les prénoms des trois candidats
const euros = (cents) => `${(cents / 100).toFixed(cents % 100 ? 2 : 0).replace('.', ',')}\u00a0€`;
const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, k) => values[k]);
const refuse = (code) => ({ ok: false, code, message: STAFF_TEXT[code] });
const crew = (state) => state.equipe?.gens ?? [];
const say = (state, key, values) => announce(state, 'StaffNews', { news: key, text: fill(STAFF_TEXT[key], values) });

// --- Qui ---------------------------------------------------------------------------------------------------------------------
// Prénom, trait, salaire et vitesse de base : rien de tout cela n'est sauvegardé.
export function profileOf(state, { metier, depuis, cand }) {
  const spec = CANDIDATES[cand]; const at = (what) => hashOf(state.seed, 'equipe', metier, depuis, what);
  return Object.freeze({ look: `equipe-${metier}-${depuis}-${cand}`, name: FIRST_NAMES[(at('nom') + cand * NAME_STEP) % FIRST_NAMES.length], trait: TRAITS[(at('trait') + cand) % TRAITS.length], pay: spec.pay, speed: (spec.from + at(`vitesse${cand}`) % (spec.to - spec.from + 1)) / 100 });
}
export const speedOf = (state, p) => profileOf(state, p).speed * (1 + FASTER * p.bonus.filter((b) => b === 'vite').length);
export const hiringOpen = (state) => STAFF.on && Boolean(state.quests.done.Q08);
// Les trois candidats du jour pour un métier : [{ cand, name, trait, pay, speed }].
export const candidates = (state, metier) => CANDIDATES.map((_, cand) => Object.freeze({ cand, ...profileOf(state, { metier, depuis: state.day, cand }) }));
export const bonusChoices = (p) => JOBS[p.metier].bonus.filter((b) => !BONUSES[b].once || !p.bonus.includes(b));
export const bonusWaiting = (p) => p.bonus.length < p.niveau - 1;

// --- Embaucher, choisir un bonus, se quitter ---------------------------------------------------------------------------------
export function hire(state, metier, cand, { requestId = null } = {}) {
  const job = Object.hasOwn(JOBS, metier ?? '') ? JOBS[metier] : null; if (!job || !CANDIDATES[cand]) return refuse('unknown');
  if (!hiringOpen(state)) return refuse('closed');
  const paid = requestId !== null && state.ledger.some((e) => e.id === `purchase:${requestId}`); if (paid) return { ok: true, duplicate: true, message: '' };
  if (crew(state).some((p) => p.metier === metier)) return refuse('taken');
  const r = buyOffer(state, job.offer, { requestId }); if (!r.ok || r.duplicate) return r;
  const id = `s${1 + Math.max(0, ...crew(state).map((p) => Number(p.id.slice(1))))}`;
  const person = { id, metier, cand, depuis: state.day, soirs: 0, niveau: 1, bonus: [], conge: false, tache: null };
  state.equipe = { v: STAFF_V, gens: [...crew(state), person] }; const who = profileOf(state, person);
  return { ok: true, id, message: fill(STAFF_TEXT.hired, { nom: who.name, salaire: euros(who.pay) }) };
}
export function release(state, id) {
  const p = crew(state).find((x) => x.id === id); if (!p) return refuse('unknown');
  state.equipe = { ...state.equipe, gens: crew(state).filter((x) => x !== p) }; return { ok: true, message: fill(STAFF_TEXT.left, { nom: profileOf(state, p).name }) };
}
export function chooseBonus(state, id, bonus) {
  const p = crew(state).find((x) => x.id === id); if (!p) return refuse('unknown');
  if (!bonusWaiting(p) || !bonusChoices(p).includes(bonus)) return refuse('noBonus');
  p.bonus = [...p.bonus, bonus]; return { ok: true, message: '' };
}

// --- Travailler --------------------------------------------------------------------------------------------------------------
const dirtFrom = (p) => (p.bonus.includes('soigneux') ? WORK.dirtCareful : WORK.dirt);
const wipeSeconds = (it) => PIECES[it.def].pieces.reduce((a, x) => a + x.sec, 0);
// going : la tâche est commencée, seul un client qui s'installe l'arrête.
const cleanable = (state, it, p, held, going) => !it.stored && Object.hasOwn(PIECES, it.def) && it.dirt > dirtFrom(p) && !held.includes(it.id) && wipeBlock(state, it, going) === null;
const dirtiest = (a, b) => b.dirt - a.dirt || (a.id < b.id ? -1 : 1);
const CLEANER = Object.freeze({
  next(state, p, held) { const it = state.items.filter((i) => cleanable(state, i, p, held, false)).sort(dirtiest)[0]; return it ? { item: it.id, sec: WORK.walk + (WORK.slow * wipeSeconds(it)) / speedOf(state, p) } : null; },
  still(state, p, held) { const it = state.items.find((i) => i.id === p.tache.item); return Boolean(it) && cleanable(state, it, p, held, true); },
  finish(state, p) { state.items.find((i) => i.id === p.tache.item).dirt = 0; },
});
// Première venue : il fait essayer. De retour après sa séance : il inscrit, par carte, et repasse une carte refusée une fois.
function welcome(state, p, v) {
  if (offerAt(state, v) !== 'sign') { if (!serve(state, v.id, { type: 'trial' }).ok) serve(state, v.id, { type: 'dismiss' }); return; }
  const sell = () => serve(state, v.id, { type: 'sell', payment: 'card' }); let r = sell(); if (r.declined) r = sell(); if (r.ok) return;
  serve(state, v.id, { type: 'dismiss' }); say(state, 'refused', { nom: profileOf(state, p).name, client: state.people[v.personId].name });
}
const CASHIER = Object.freeze({
  next(state, p) { const v = firstArrived(state); return v ? { item: v.id, sec: WORK.desk / speedOf(state, p) } : null; },
  still: (state, p) => arrivedAtCounter(state.visitors[p.tache.item]),
  finish(state, p) { welcome(state, p, state.visitors[p.tache.item]); },
});
const WORKERS = Object.freeze({ cleaner: CLEANER, cashier: CASHIER });

// Une seconde de travail. held : objets que le joueur a en main, essuie ou utilise.
export function staffTick(state, { held = [] } = {}) {
  if (!state.equipe || !['open', 'closing'].includes(state.phase)) return;
  for (const p of crew(state)) {
    if (p.conge) continue; const worker = WORKERS[p.metier];
    if (p.tache && !worker.still(state, p, held)) p.tache = null;
    if (p.tache) { if (state.t < p.tache.fin) continue; worker.finish(state, p); p.tache = null; }
    const task = worker.next(state, p, held); if (task) p.tache = { item: task.item, fin: Math.ceil(state.t + task.sec) };
  }
}
export function restStaff(state) { for (const p of crew(state)) p.tache = null; }

// --- Paie et matin -----------------------------------------------------------------------------------------------------------
function levelUp(state, p) {
  const niveau = 1 + LEVEL_AT.filter((n) => p.soirs >= n).length; if (niveau === p.niveau) return; p.niveau = niveau;
  const choices = bonusChoices(p); if (choices.length === 1) while (bonusWaiting(p)) p.bonus = [...p.bonus, choices[0]];
  say(state, bonusWaiting(p) ? 'levelPick' : 'level', { nom: profileOf(state, p).name, n: niveau });
}
// Le soir, une seule écriture pour toute l'équipe. Qui n'est pas payé ne perd rien et ne réclame rien. Renvoie le total, en centimes (négatif ou nul).
export function payStaff(state) {
  restStaff(state); let left = state.cashCents; let total = 0; const paid = [];
  for (const p of crew(state)) {
    if (p.conge) continue; const { pay, name } = profileOf(state, p);
    if (pay > left) { say(state, 'unpaid', { nom: name }); continue; } left -= pay; total -= pay; paid.push(p);
  }
  if (total < 0) addEntry(state, { type: 'salary', cents: total, ref: 'equipe', note: paid.length > 1 ? 'Salaires de l’équipe' : `Salaire : ${profileOf(state, paid[0]).name}` });
  for (const p of paid) { p.soirs += 1; levelUp(state, p); } return total;
}
// Le matin : qui vient ce soir ? Celui que la caisse ne pourrait pas payer après les frais fixes prend sa soirée.
export function staffMorning(state) {
  restStaff(state); let left = state.cashCents - CFG.fixedCostPerDay;
  for (const p of crew(state)) { const { pay, name } = profileOf(state, p); p.conge = pay > left; if (p.conge) say(state, 'off', { nom: name }); else left -= pay; }
}

// Lecture pour le PC et la 3D : { open, jobs: [{ id, name, does, cost, person, candidates }] }.
export function teamView(state, { priceOf }) {
  const person = (p) => ({ id: p.id, ...profileOf(state, p), speed: speedOf(state, p), nights: p.soirs, level: p.niveau, nextAt: LEVEL_AT[p.niveau - 1] ?? null, bonus: [...p.bonus], choices: bonusWaiting(p) ? bonusChoices(p) : [], off: p.conge, task: p.tache });
  return { open: hiringOpen(state), jobs: Object.values(JOBS).map((job) => { const p = crew(state).find((x) => x.metier === job.id); return { ...job, cost: priceOf(job.offer), person: p ? person(p) : null, candidates: p ? [] : candidates(state, job.id) }; }) };
}
