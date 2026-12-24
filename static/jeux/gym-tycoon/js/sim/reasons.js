// Pourquoi un client signe après son essai, ou s'en va sans signer : la vraie cause, relue dans sa visite. Lectures pures.
// La tournure dépend de l'identité de la visite : relire ou recharger redonne la même phrase, sans toucher à l'aléa sauvegardé.
import { CFG } from '../data/config.js';
import { COUNTER_LINES, WHY_SIGN, WHY_LEAVE, WHY_LEAVE_CASE, WHY_ALSO, minutesText, needWords, phrase } from '../data/texts.js';
import { hasAccess } from './contracts.js';

const W = CFG.satisfaction;
export const WAIT_NOTICED = 60;            // s : en dessous, le client n'a pas l'impression d'avoir attendu
const CLEAN_ENOUGH = 0.85;          // propreté moyenne (0 à 1) à partir de laquelle il la remarque en bien
export const DIRTY_BELOW = 0.6;            // en dessous, il la remarque en mal

// Tournure d'une liste, choisie par un texte d'identité (visite, personne) : hachage FNV-1a.
export function variantOf(list, identity) {
  let h = 0x811c9dc5;
  for (const c of String(identity)) h = Math.imul(h ^ c.codePointAt(0), 0x01000193) >>> 0;
  return list[h % list.length];
}

const minutesOf = (sec) => Math.round((sec ?? 0) / 60);
export const cleanOf = (v) => (v.cleanSamples?.length ? v.cleanSamples.reduce((a, b) => a + b, 0) / v.cleanSamples.length : 1);
const longestWait = (v) => v.steps.reduce((a, s) => ((s.waitSec ?? 0) > (a?.waitSec ?? 0) ? s : a), null);
// Exercice manqué à cause de l'attente : poste pris, poste réservé, ou file si longue qu'il ne restait plus le temps de le faire.
const lostWaiting = (s) => ['FULL', 'RESERVATION'].includes(s.cause) || (s.cause === 'TIME' && (s.waitSec ?? 0) >= WAIT_NOTICED);
// Poste devant lequel il a attendu : le demandé, ou le remplacement pris à sa place.
const waitedFor = (s) => s?.chosen ?? s?.need ?? null;
// Attente d'un poste : sa vraie durée en minutes, ou « trop de monde » quand le client n'a pas fait la file.
const waitFact = (step) => { const minutes = minutesOf(step?.waitSec); return { cause: minutes >= 1 ? 'WAITED' : 'FULL', need: waitedFor(step), minutes, step }; };
// Poste absent alors que son remplacement était pris (other) : dire « trop de monde » cacherait ce qui manque.
const stepFact = (s) => (lostWaiting(s) ? waitFact(s) : { cause: s.cause, need: s.need, step: s, other: s.cause === 'MISSING' && s.chosen && s.chosen !== s.need ? s.chosen : null });

function signFact(v) {
  const missed = v.steps.find((s) => s.status === 'missed');
  if (missed) return { cause: missed.cause === 'MISSING' ? 'MISSING' : 'SKIPPED', need: missed.need };
  const alt = v.steps.find((s) => s.status === 'alt');
  if (alt) return { cause: 'ALT', need: alt.need };
  const waited = longestWait(v);
  if ((waited?.waitSec ?? 0) >= WAIT_NOTICED) return waitFact(waited);
  return { cause: cleanOf(v) >= CLEAN_ENOUGH ? variantOf(['NO_WAIT', 'CLEAN'], `${v.id}:atout`) : 'NO_WAIT' };
}

// Séance finie mais sous le seuil : ce qui a coûté le plus de points à la note (parts gardées dans la visite, sim/satisfaction.js).
function heaviestLoss(state, v, { wait = true } = {}) {
  const parts = v.scoreParts ?? {}; const lost = (key, weight) => weight - (parts[key] ?? weight);
  const gap = v.steps.find((s) => s.status === 'missed') ?? v.steps.find((s) => s.status === 'alt');
  const facts = [
    { points: wait ? lost('wait', W.weightWait) : 0, ...waitFact(longestWait(v) ?? v.steps[0]) },
    { points: lost('clean', W.weightClean), cause: 'DIRTY' },
    { points: gap ? lost('program', W.weightProgram) : 0, ...(gap?.status === 'missed' ? stepFact(gap) : { cause: 'ALT', need: gap?.need, step: gap }) },
    { points: v.noLocker ? lost('service', W.weightService) : 0, cause: 'NO_LOCKER' },
    { points: !v.noLocker && v.service <= CFG.wcClosedService ? lost('service', W.weightService) : 0, cause: 'WC_CLOSED' },
    { points: !v.noLocker && v.service === CFG.wcBusyService ? lost('service', W.weightService) : 0, cause: 'WC_BUSY' },
    { points: v.promiseResult === 'broken' ? -W.promiseBroken : 0, cause: 'PROMISE', need: state.promises?.[v.promiseId]?.need ?? v.steps[0]?.need },
  ];
  return facts.reduce((a, f) => (f.points > a.points ? f : a));
}

// Avis d'un client qui a tout fait : { key, cause, need }. key : la liste de REVIEWS. Une mauvaise note dit toujours pourquoi.
const NOTICED_POINTS = 6;           // en dessous, une bonne note ne s'attarde pas sur ce détail
const LOW_SCORE = 70;               // trois étoiles ou moins (arrondi de score / 20)
export function doneReview(state, v) {
  const low = v.score < LOW_SCORE; const loss = heaviestLoss(state, v, { wait: Math.max(v.waitSec ?? 0, longestWait(v)?.waitSec ?? 0) >= WAIT_NOTICED }); const need = loss.need ?? v.steps[0]?.need;
  if (loss.points >= (low ? 1 : NOTICED_POINTS)) { const waited = ['WAITED', 'FULL', 'TIME'].includes(loss.cause); return { key: waited ? 'WAITED' : loss.cause, cause: waited ? 'WAITED' : loss.cause, need }; }
  if (low) return { key: 'PRICE', cause: 'PRICE', need };
  return { key: (v.waitSec ?? 0) >= WAIT_NOTICED ? 'FINE' : 'OK', cause: 'OK', need };
}

function leaveFact(state, v) {
  if (v.deferTo) return { cause: 'DEFERRED', need: v.steps.find((s) => s.cause === 'FULL')?.need };         // le poste attendu, reporté comme « pris »
  if (v.willingToSign) return v.left === 'no_sale' ? null : { cause: 'COUNTER' };       // congédié à son retour : il n'a rien à expliquer
  const blocked = v.steps.find((s) => s.required && s.status === 'missed');
  if (blocked) return stepFact(blocked);
  return v.score >= W.signThreshold ? { cause: 'PRICE' } : heaviestLoss(state, v);
}
function alsoOf(v, cause) {
  if (v.noLocker && cause !== 'NO_LOCKER') return 'NO_LOCKER';
  return cause !== 'DIRTY' && cleanOf(v) < DIRTY_BELOW ? 'DIRTY' : null;
}

// La même cause se dit autrement selon la séance : 'done' il a fini par faire l'exercice, 'extra' ce n'était qu'un exercice en plus, 'rest'
// il a fait le reste mais pas l'exercice pour lequel il venait, 'replaced' poste absent et remplacement pris. null : phrase ordinaire.
function caseOf(v, { cause, step, need, other }) {
  if (other) return 'replaced';
  if (!step) return null;
  if (cause !== 'ALT' && (step.status !== 'missed' || need !== step.need)) return 'done';
  if (!step.required) return 'extra';
  return cause !== 'ALT' && v.steps.some((s) => s.status !== 'missed') ? 'rest' : null;
}
const leaveList = (v, fact) => WHY_LEAVE_CASE[caseOf(v, fact)]?.[fact.cause] ?? WHY_LEAVE[fact.cause];
const line = (v, list, salt, vars) => phrase(variantOf(list, `${v.id}:${salt}`), vars);

function reason(v, kind, fact, also = null) {
  const { cause, need = null, minutes = 0 } = fact; const other = needWords(fact.other);
  const vars = { need, minutes: minutesText(minutes), autre: other.le, autreOccupe: other.occupe };
  const main = line(v, kind === 'sign' ? WHY_SIGN[cause] : leaveList(v, fact), cause, vars);
  return Object.freeze({ kind, cause, need, minutes, also, text: also ? `${main} ${line(v, WHY_ALSO[also], also, vars)}` : main });
}

// Raison d'une visite d'essai terminée : { kind: 'sign' | 'leave', cause, need, minutes, also, text }, ou null (visite inconnue ou
// en cours, abonné, client qui n'a pas fait de séance ou que le joueur a congédié à son retour).
export function reasonOf(state, visitId) {
  const v = state.visits[visitId];
  if (!v) return null;
  if (v.state === 'counter_return' || (v.willingToSign && v.contractSigned)) return reason(v, 'sign', signFact(v));
  if (!v.closed || !v.trial || v.score === null || hasAccess(state, v.personId)) return null;
  const fact = leaveFact(state, v);
  return fact && reason(v, 'leave', fact, ['DEFERRED', 'COUNTER', 'PRICE'].includes(fact.cause) ? null : alsoOf(v, fact.cause));
}

// « Reporter » : ce qu'il répond tout de suite, le premier soir aussi. La même phrase que la raison de son départ.
export const comeBackLine = (v, need) => ({ cause: 'DEFERRED', need, text: line(v, WHY_LEAVE.DEFERRED, 'DEFERRED', { need }) });

// Ce que dit un inconnu en arrivant au comptoir, à partir du jour 2 : il demande à essayer. Déjà venu : il le rappelle.
export function askLine(v, person) {
  const list = (person.visits?.length ?? 0) > 1 ? COUNTER_LINES.AGAIN : COUNTER_LINES.ASK;   // un rappel peut être une première venue (demande d'essai)
  return phrase(variantOf(list, `${v.id}:ASK`), { need: (person.steps.find((s) => s.required) ?? person.steps[0])?.need });
}
export const counterLine = (key, v) => variantOf(COUNTER_LINES[key], `${v.id}:${key}`);
