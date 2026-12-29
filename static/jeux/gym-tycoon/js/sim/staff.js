// Employés : candidats, embauche, travail seconde par seconde, paie du soir et niveaux. Règles pures sur state.equipe = { v, gens }, absent tant que
// personne n'est embauché : la partie est alors la même au caractère près. Aucun tirage : le profil d'une personne se déduit de son jour d'embauche.
// Le joueur passe toujours avant : une tâche s'abandonne dès qu'il s'en occupe, qu'un client arrive ou que l'objet bouge.
import { CFG } from '../data/config.js';
import { FIRST_NAMES } from '../data/people.js';
import { PIECES } from '../data/pieces.js';
import { EXERCISES } from '../data/training.js';
import { BONUSES, CANDIDATES, COACH, FAR, FASTER, JOBS, LEVEL_AT, PLACES, STAFF, STAFF_TEXT, STAFF_V, TRAITS, TUNE, WORK } from '../data/staff.js';
import { hashOf } from './rng.js';
import { addEntry, announce, buyOffer, repairItem } from './state.js';
import { ROOM } from './plan.js';
import { wipeBlock } from './cleaning.js';
import { offerAt, serve } from './counter.js';
import { arrivedAtCounter } from './places.js';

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
const already = (state, metier, cand) => crew(state).some((p) => p.metier === metier && p.depuis === state.day && p.cand === cand);
// Les candidats du jour pour un métier, sans ceux qu'on vient d'embaucher : [{ cand, name, trait, pay, speed }].
export const candidates = (state, metier) => CANDIDATES.map((_, cand) => Object.freeze({ cand, ...profileOf(state, { metier, depuis: state.day, cand }) })).filter((c) => !already(state, metier, c.cand));
export const placesOf = (state) => Math.min(PLACES.most, PLACES.base + PLACES.lot * (state.terrain?.lots.length ?? 0));
// Ce qui empêche d'embaucher dans ce métier : un code, ou null.
export function hireBlock(state, metier) {
  const n = crew(state).length; if (n >= PLACES.most) return 'max'; if (n >= placesOf(state)) return 'full';
  return crew(state).filter((p) => p.metier === metier).length >= JOBS[metier].most ? 'jobFull' : null;
}
export const bonusChoices = (p) => JOBS[p.metier].bonus.filter((b) => !BONUSES[b].once || !p.bonus.includes(b));
export const bonusWaiting = (p) => p.bonus.length < p.niveau - 1;

// --- Embaucher, choisir un bonus, se quitter ---------------------------------------------------------------------------------
export function hire(state, metier, cand, { requestId = null } = {}) {
  const job = Object.hasOwn(JOBS, metier ?? '') ? JOBS[metier] : null; if (!job || !CANDIDATES[cand]) return refuse('unknown');
  if (!hiringOpen(state)) return refuse('closed');
  const paid = requestId !== null && state.ledger.some((e) => e.id === `purchase:${requestId}`); if (paid) return { ok: true, duplicate: true, message: '' };
  const block = hireBlock(state, metier) ?? (already(state, metier, cand) ? 'taken' : null); if (block) return refuse(block);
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
// Aller jusque-là : plus long dans les parcelles que dans la salle d'origine.
const walkTo = (o, base = WORK.walk) => base + FAR * (Math.max(0, o.x - ROOM.w) + Math.max(0, o.z - ROOM.d));
const dirtiest = (a, b) => b.dirt - a.dirt || (a.id < b.id ? -1 : 1);
const CLEANER = Object.freeze({
  next(state, p, held) { const it = state.items.filter((i) => cleanable(state, i, p, held, false)).sort(dirtiest)[0]; return it ? { item: it.id, sec: walkTo(it) + (WORK.slow * wipeSeconds(it)) / speedOf(state, p) } : null; },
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
  next(state, p, held) { const v = state.queue.map((id) => state.visitors[id]).find((x) => arrivedAtCounter(x) && !held.includes(x.id)); return v ? { item: v.id, sec: WORK.desk / speedOf(state, p) } : null; },
  still: (state, p) => arrivedAtCounter(state.visitors[p.tache.item]),
  finish(state, p) { welcome(state, p, state.visitors[p.tache.item]); },
});
// Coach : d'abord qui attend une machine depuis le plus longtemps, puis qui s'entraîne et peut encore y gagner. À celui qui a manqué un exercice faute de
// place, il en montre un autre sur la machine où il est : il compte comme un remplacement. Une machine absente ou en panne, elle, manque toujours.
// Un exercice promis pour ce soir se juge sans lui : tant que la promesse est ouverte, il n'y touche pas.
const waits = (v) => v.state === 'queued' && v.waitSec >= COACH.from;
const CAUGHT_UP = Object.freeze(['FULL', 'RESERVATION', 'TIME']);
const promised = (state, v, need) => Object.values(state.promises).some((x) => x.status === 'open' && x.day === state.day && x.personId === v.personId && x.need === need);
const skipped = (state, v) => v.steps.find((x) => x.status === 'missed' && CAUGHT_UP.includes(x.cause) && !promised(state, v, x.need));
const swapped = (state, v) => { const now = v.steps[v.stepIdx]; return Boolean(now.alt) && !promised(state, v, now.need); };
const learns = (state, v) => v.state === 'use' && (Boolean(skipped(state, v)) || swapped(state, v) || (v.service >= FEELS_FINE && v.service < COACH.service));
const FEELS_FINE = 0.8;              // en dessous, il lui est arrivé quelque chose (WC, casier) : le coach ne l'efface pas
const longest = (state) => (a, b) => (b.state === 'queued') - (a.state === 'queued') || Boolean(skipped(state, b)) - Boolean(skipped(state, a)) || b.waitSec - a.waitSec || (a.id < b.id ? -1 : 1);
const COACHING = Object.freeze({
  next(state, p, held) { const v = Object.values(state.visitors).filter((x) => !held.includes(x.id) && (waits(x) || learns(state, x))).sort(longest(state))[0]; return v ? { item: v.id, sec: walkTo(v, COACH.walk) + COACH.sec / speedOf(state, p) } : null; },
  still(state, p) { const v = state.visitors[p.tache.item]; return Boolean(v) && (waits(v) || learns(state, v)); },
  finish(state, p) {
    const v = state.visitors[p.tache.item]; if (v.state === 'queued') { v.waitSec = Math.max(0, v.waitSec - COACH.calm * (p.bonus.includes('patient') ? 2 : 1)); return; }
    const now = v.steps[v.stepIdx]; const late = skipped(state, v);
    if (late) Object.assign(late, { status: 'alt', alt: now.chosen ?? now.need, cause: null }); else if (swapped(state, v)) now.alt = null;
    if (v.service >= FEELS_FINE) v.service = COACH.service;
  },
});
// Technicien : la machine la plus usée d'abord, quand personne ne s'en sert.
const tunable = (state, it, held, going) => !it.stored && Object.hasOwn(EXERCISES, it.def) && (it.status === 'broken' || it.wear > TUNE.at) && !held.includes(it.id) && wipeBlock(state, it, going) === null;
const mostWorn = (a, b) => (b.status === 'broken') - (a.status === 'broken') || b.wear - a.wear || (a.id < b.id ? -1 : 1);
const TECHNICIAN = Object.freeze({
  next(state, p, held) { const it = state.items.filter((i) => tunable(state, i, held, false)).sort(mostWorn)[0]; return it ? { item: it.id, sec: walkTo(it) + TUNE.sec / speedOf(state, p) } : null; },
  still(state, p, held) { const it = state.items.find((i) => i.id === p.tache.item); return Boolean(it) && tunable(state, it, held, true); },
  finish(state, p) { const it = state.items.find((i) => i.id === p.tache.item); if (it.status === 'broken') repairItem(state, it.id); else it.wear = 0; },
});
const WORKERS = Object.freeze({ cleaner: CLEANER, cashier: CASHIER, coach: COACHING, technician: TECHNICIAN });

// Une seconde de travail. held : objets que le joueur a en main, essuie ou utilise. Deux employés ne prennent jamais la même machine ni le même client.
export function staffTick(state, { held = [] } = {}) {
  if (!state.equipe || !['open', 'closing'].includes(state.phase)) return;
  for (const p of crew(state)) {
    if (p.conge) continue; const worker = WORKERS[p.metier];
    if (p.tache && !worker.still(state, p, held)) p.tache = null;
    if (p.tache) { if (state.t < p.tache.fin) continue; worker.finish(state, p); p.tache = null; }
    const others = crew(state).flatMap((x) => (x !== p && x.tache ? [x.tache.item] : [])); const task = worker.next(state, p, others.length ? [...held, ...others] : held); if (task) p.tache = { item: task.item, fin: Math.ceil(state.t + task.sec) };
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

// Lecture pour le PC : { open, count, places, jobs: [{ id, name, does, cost, people, block, candidates }] }. block : pourquoi on n'embauche plus dans ce métier.
export function teamView(state, { priceOf }) {
  const person = (p) => ({ id: p.id, ...profileOf(state, p), speed: speedOf(state, p), nights: p.soirs, level: p.niveau, nextAt: LEVEL_AT[p.niveau - 1] ?? null, bonus: [...p.bonus], choices: bonusWaiting(p) ? bonusChoices(p) : [], off: p.conge, task: p.tache });
  return { open: hiringOpen(state), count: crew(state).length, places: placesOf(state), jobs: Object.values(JOBS).map((job) => {
    const block = hireBlock(state, job.id); return { ...job, cost: priceOf(job.offer), people: crew(state).filter((p) => p.metier === job.id).map(person), block, candidates: block ? [] : candidates(state, job.id) };
  }) };
}
