// Moteur de quêtes en données. Chaque condition et chaque action est une fonction nommée et testée : aucune évaluation de chaînes de code.
// Les quêtes jugent le résultat dans l'état, pas un clic : un joueur qui a déjà acheté le bon matériel voit l'étape reconnue d'office.
import { at, eur } from '../data/config.js';
import { CALLS } from '../data/calls.js';
import { DEFS } from '../data/catalog.js';
import { emit, addEntry } from './state.js';
import { beginDay } from './day.js';
import { nextId } from './ids.js';
import { zonesLeft } from './cleaning.js';
import { updateGoals } from './goals.js';

const F = (s, k) => Boolean(s.quests.flags[k]);
const placed = (s, def) => s.items.some((i) => i.def === def && !i.stored && (def !== 'bench' || i.serviceable));
const visitOf = (s, pid) => Object.values(s.visits).filter((v) => v.personId === pid && v.day === 1)[0] ?? null;
const decided = (s, pid) => { const v = visitOf(s, pid); return Boolean(v) && !['approach', 'counter_wait'].includes(v.state); };

// --- Conditions nommées (état → booléen) ----------------------------------------
export const CONDITIONS = Object.freeze({
  flag: (s, a) => F(s, a),
  flags: (s, a) => a.every((k) => F(s, k)),
  installedAll: (s) => CONDITIONS.lotPlaced(s) && placed(s, 'lockers') && placed(s, 'wc'),
  bought: (s, a) => Boolean(s.scenario[`bought_${a}`]),
  lotChosen: (s) => Boolean(s.scenario.lot),
  placedDef: (s, a) => placed(s, a),
  lotPlaced: (s) => Object.values({ lot_force: 'dumbbell_rack', lot_cardio: 'bike_upright', lot_hybrid: 'kettlebell_rack' }).some((d) => placed(s, d) && s.scenario.lot && DEFS[d]) && placed(s, { lot_force: 'dumbbell_rack', lot_cardio: 'bike_upright', lot_hybrid: 'kettlebell_rack' }[s.scenario.lot] ?? '-'),
  callAnswered: (s, a) => s.calls.some((c) => c.callId === a && c.status === 'answered'),
  callHandled: (s, a) => s.calls.some((c) => c.callId === a && c.status !== 'ringing'),
  personDecided: (s, a) => decided(s, a),
  allDecided: (s) => ['nora', 'malik', 'lucie', 'sami'].every((p) => decided(s, p)),
  // Rideau baissé, par le joueur ou à l'heure de fermeture une fois la salle vide.
  eveningOver: (s) => s.day > 1 || s.phase === 'closed',
  // Sans cabine WC installée, la fuite du premier soir n'a pas eu lieu : dès le lendemain, elle ne retient plus la mission.
  leakSettled: (s) => F(s, 'leakFixed') || (s.day > 1 && !F(s, 'leakStarted')),
  closedDay: (s, a) => s.closedDays.includes(a),
  dayAtLeast: (s, a) => s.day >= a,
  reviewRead: (s) => F(s, 'reviewRead'),
  boughtAfterDay1: (s) => F(s, 'boughtLater') || s.ledger.some((e) => e.type === 'purchase' && e.day >= 2) || F(s, 'skipPurchase'),
  trialProposed: (s) => (s.callbacks ?? []).some((c) => c.retryOf) || F(s, 'retryDone'),
  recovered: (s) => F(s, 'firstRecovery'),
  // Salle abandonnée : plus une zone de ce genre à nettoyer (toutes sans argument). Vrai d'office dans une partie d'avant (renov null).
  zonesClean: (s, a) => zonesLeft(s, a ?? null).length === 0,
});

// Q08, où en est l'essai offert : 'planned' (prévu, ou la personne est en salle), 'back' (retour à comparer), 'failed' (comparé, pas
// mieux : à proposer de nouveau), 'none'. Lu dans les visites et les rappels : aucun champ de plus.
export function retryStage(s) {
  const planned = (s.callbacks ?? []).some((c) => c.retryOf) || (s.schedule ?? []).some((a) => a.callback?.retryOf) || Object.values(s.visitors).some((v) => v.retryOf && !v.closed);
  if (planned) return 'planned';
  if (!Object.values(s.visits).some((v) => v.retryOf && v.closed)) return 'none';
  return F(s, 'recoveryFailed') ? 'failed' : 'back';
}

// --- Actions nommées (état → effet) ---------------------------------------------
export function ring(state, callId) {
  if (state.calls.some((c) => c.callId === callId)) return null;
  const c = { id: nextId(state, 'call'), callId, status: 'ringing', t: Math.round(state.t), day: state.day, answer: null };
  state.calls.push(c); emit(state, 'CallRinging', { call: c.id, callId });
  return c;
}
export const ACTIONS = Object.freeze({
  ring: (s, a) => ring(s, a),
  flag: (s, a) => { s.quests.flags[a] = true; },
  shop: (s, a) => { s.quests.flags.tutorialShop = a; },
  openCatalog: (s) => { s.flags.catalogOpen = true; },
  startClock: (s) => { beginDay(s); s.t = at(18, 0); s.quests.flags.clockRunning = true; },
  ringClose: (s) => {
    const r = s.report?.[1]; const n = r ? Object.values(s.contracts).length : 0;
    ring(s, n >= 4 ? 'marc_close_4' : n >= 1 ? 'marc_close_some' : 'marc_close_none');
  },
});

// --- Données de quêtes Q01 à Q08 ---------------------------------------------------
// Chaque étape : texte affiché, condition nommée [nom, argument], actions à l'entrée et à la validation.
export const QUESTS = Object.freeze([
  { id: 'Q01', title: 'Les clés', requires: [], steps: [
    { id: 'curtain', text: 'Regarde s’ils sont partis : relève le rideau à moitié, pas plus.', cond: ['flag', 'curtain'] },
    { id: 'breaker', text: 'Cherche de la lumière : le tableau électrique est au mur du bureau, derrière le comptoir.', cond: ['flag', 'power'], done: [['ring', 'marc_intro']] },
    { id: 'call', text: 'Décroche le téléphone qui sonne au bureau.', cond: ['callHandled', 'marc_intro'] },
    { id: 'sheets', text: 'Retire les draps : le comptoir, le miroir et la borne.', cond: ['zonesClean', 'sheet'] },
    { id: 'room', text: 'Rends la salle propre : le sol, la vitrine et les toiles d’araignée.', cond: ['zonesClean'] },
  ] },
  { id: 'Q02', title: 'Le banc bleu', requires: ['Q01'], start: [['shop', 'bench_kit']], steps: [
    { id: 'chassis', text: 'Sors le banc bleu de la réserve avec le chariot : la porte grise, à côté du bureau.', cond: ['flag', 'chassisOut'] },
    { id: 'kit', text: 'Achète la barre et les disques du banc : le kit de remise en service (180 €), au catalogue du PC.', cond: ['bought', 'bench_kit'] },
    { id: 'place', text: 'Place le banc dans la salle (R pour pivoter, clic pour confirmer).', cond: ['placedDef', 'bench'] },
  ] },
  { id: 'Q03', title: 'Ouvrir à l’heure', requires: ['Q02'], start: [['shop', 'all']], steps: [
    { id: 'lot', text: 'Choisis ta première spécialité à 80 € : lot Force, Cardio ou Hybride (une seule fois).', cond: ['lotChosen'] },
    { id: 'lockers', text: 'Commande le module de quatre casiers (60 €).', cond: ['bought', 'lockers_mod'] },
    { id: 'wckit', text: 'Commande la remise en service des WC (45 €).', cond: ['bought', 'wc_kit'] },
    { id: 'install', text: 'Installe le lot, les casiers (contre un mur) et la cabine WC.', cond: ['installedAll'] },
    { id: 'water', text: 'Ouvre la vanne d’eau de la réserve.', cond: ['flag', 'water'] },
    { id: 'clean', text: 'Nettoie la cuvette puis le lavabo.', cond: ['flags', ['cleanWc', 'cleanSink']] },
    { id: 'paint', text: 'Choisis la couleur de la façade et le nom de la salle : garde « Les Forges » ou trouve le tien.', cond: ['flags', ['painted', 'named']] },
    { id: 'hours', text: 'Pose les horaires sur la vitrine.', cond: ['flag', 'hours'], done: [['startClock'], ['openCatalog']] },
  ] },
  { id: 'Q04', title: '18 h 12', requires: ['Q03'], steps: [
    { id: 'nora', text: 'Ta première cliente arrive à 18 h 12 : reçois-la au comptoir.', cond: ['personDecided', 'nora'] },
  ] },
  { id: 'Q05', title: 'Le premier embouteillage', requires: ['Q04'], steps: [
    { id: 'serve', text: 'Reçois les trois personnes suivantes. Décide pour chacune : vendre, essai ou refus.', cond: ['allDecided'] },
    { id: 'leak', text: 'Fuite devant les WC : ferme la cabine, nettoie, rouvre-la.', cond: ['leakSettled'] },
  ] },
  { id: 'Q06', title: 'La caisse', requires: ['Q05'], steps: [
    { id: 'close', text: 'Laisse sortir les derniers clients, puis baisse le rideau.', cond: ['eveningOver'] },
    { id: 'pc', text: 'Ouvre le PC du bureau et clôture la caisse : Marc veut savoir combien il reste.', cond: ['closedDay', 1], done: [['ringClose']] },
    { id: 'ticket', text: 'Un vieux ticket était au fond du tiroir-caisse : « 18 h 12 · repartis avant badge ». Accroche-le au mur.', cond: ['flag', 'ticketHung'] },
  ] },
  { id: 'Q07', title: '« J’ai payé pour courir »', requires: ['Q06'], start: [['openCatalog']], steps: [
    { id: 'next', text: 'Passe au jour 2 depuis le PC.', cond: ['dayAtLeast', 2], done: [['ring', 'marc_axial']] },
    { id: 'review', text: 'Ouvre le premier avis dans le PC : il met en évidence le besoin absent.', cond: ['flag', 'reviewRead'] },
    { id: 'buy', text: 'Équipe-toi pour la demande réelle (catalogue du PC).', cond: ['boughtAfterDay1'] },
  ] },
  { id: 'Q08', title: 'La deuxième visite', requires: ['Q07'], steps: [
    { id: 'propose', text: 'Dans Avis, propose un nouvel essai gratuit à la personne concernée.', cond: ['trialProposed'] },
    { id: 'recover', text: 'Observe sa deuxième visite puis compare « Première visite » et « Retour ».', cond: ['recovered'] },
  ] },
]);
export const QUEST_BY_ID = Object.freeze(Object.fromEntries(QUESTS.map((q) => [q.id, q])));

// quests.step[id] : identifiant de l'étape en cours, null quand la quête est finie (contrat v2).
// Étapes renommées : { quête: { ancien identifiant: nouveau } }. Vide tant qu'aucune étape n'a été renommée.
export const STEP_ALIASES = Object.freeze({});
// Indice de l'étape en cours ; -1 pour un identifiant inconnu (étape renommée sans alias, sauvegarde abîmée).
export function stepIndex(q, stepId, aliases = STEP_ALIASES) {
  if (stepId === null) return q.steps.length;
  const id = aliases[q.id]?.[stepId] ?? stepId;
  return q.steps.findIndex((st) => st.id === id);
}
const stepIdAt = (q, i) => q.steps[i]?.id ?? null;
const holds = (state, step) => CONDITIONS[step.cond[0]](state, step.cond[1]);
// Première étape dont la condition est encore fausse (q.steps.length si toutes sont remplies). Aucune action, aucun évènement.
const firstPendingStep = (state, q) => { const i = q.steps.findIndex((st) => !holds(state, st)); return i < 0 ? q.steps.length : i; };
// Étape inconnue : on reprend à la première étape non remplie SANS rejouer les actions des étapes passées (sonneries, horloge,
// drapeaux) ni les revalider, et on le signale par un évènement d'anomalie.
function resumeUnknownStep(state, q) {
  const i = firstPendingStep(state, q);
  emit(state, 'QuestStepUnknown', { quest: q.id, step: state.quests.step[q.id] ?? null, resumedAt: stepIdAt(q, i) });
  return i;
}

// Quête active d'identifiant inconnu (sauvegarde d'une autre version, abîmée) : retirée de la liste sans exception ni fin de quête,
// signalée par un évènement d'anomalie. Son étape reste dans quests.step : rien d'autre n'est effacé.
function dropUnknownQuest(state, id) {
  state.quests.active = state.quests.active.filter((x) => x !== id);
  emit(state, 'QuestUnknown', { quest: id, step: state.quests.step?.[id] ?? null });
}

export function initQuests(state) {
  const q = state.quests;
  q.active ??= []; q.step ??= {}; q.done ??= {}; q.flags ??= {};
  // Seule une partie neuve (aucune quête active, finie ni commencée) démarre le tutoriel : une quête inconnue retirée ne le relance pas.
  if (!q.active.length && !Object.keys(q.done).length && !Object.keys(q.step).length) activate(state, 'Q01');
  updateQuests(state);
}
function activate(state, id) {
  const q = QUEST_BY_ID[id]; if (!q || state.quests.active.includes(id) || state.quests.done[id]) return;
  state.quests.active.push(id); state.quests.step[id] = stepIdAt(q, 0);
  for (const [name, arg] of q.start ?? []) ACTIONS[name](state, arg);
  emit(state, 'QuestStarted', { quest: id });
}

// Évalue les quêtes actives. Appelée après chaque action et chaque pas de simulation visible. Idempotente : rappeler ne change rien.
// aliases : table des étapes renommées (STEP_ALIASES par défaut, remplaçable par les tests).
export function updateQuests(state, { aliases = STEP_ALIASES } = {}) {
  let moved = true; let guard = 0;
  while (moved && guard++ < 40) {
    moved = false;
    for (const id of [...state.quests.active]) {
      const q = QUEST_BY_ID[id];
      if (!q) { dropUnknownQuest(state, id); continue; }
      let i = stepIndex(q, state.quests.step[id], aliases);
      if (i < 0) i = resumeUnknownStep(state, q);
      while (i < q.steps.length && holds(state, q.steps[i])) {
        for (const [name, arg] of q.steps[i].done ?? []) ACTIONS[name](state, arg);
        emit(state, 'QuestStepDone', { quest: id, step: q.steps[i].id });
        i += 1; moved = true;
      }
      state.quests.step[id] = stepIdAt(q, i);
      if (i >= q.steps.length) {
        state.quests.active = state.quests.active.filter((x) => x !== id); state.quests.done[id] = state.day;
        emit(state, 'QuestDone', { quest: id });
        for (const nq of QUESTS) if (nq.requires.length && nq.requires.every((r) => state.quests.done[r])) activate(state, nq.id);
        moved = true;
      }
    }
  }
  const cur = objectiveOf(state);
  state.objective = cur ? cur.text : 'Journée libre : accueille, équipe, fidélise.';
  if (state.quests.done.Q08) updateGoals(state);
}

export function objectiveOf(state) {
  const id = state.quests.active.find((x) => QUEST_BY_ID[x]); if (!id) return null;   // une quête inconnue n'a pas d'objectif
  const q = QUEST_BY_ID[id]; const known = stepIndex(q, state.quests.step[id]); const i = known < 0 ? firstPendingStep(state, q) : known; const s = q.steps[i];
  return s ? { quest: id, title: q.title, step: s.id, text: s.text, index: i + 1, count: q.steps.length } : null;
}

// --- Appels --------------------------------------------------------------------------
// Mots du moment, dans une réplique, une réponse ou le mot de Marc (call null) : {caisse}, la caisse à la clôture du jour de l'appel, sinon celle du
// moment ; {toi}, « , Samir » ou rien. Une seule passe et des fonctions : un prénom comme « $& » ou « {caisse} » reste ce qu'il est.
const WORDS = Object.freeze({
  caisse: (s, call) => eur(s.report?.[call?.day]?.closing ?? s.cashCents).replace(' ', '\u00a0'),
  toi: (s) => (s.hero?.name ? `, ${s.hero.name}` : ''),
});
export const callText = (state, call, text) => text.replace(/\{(caisse|toi)\}/g, (_, word) => WORDS[word](state, call));
const repliesOf = (state, call, answer) => answer.reply.map((l) => callText(state, call, l));
const personOf = (call) => call.callId.split('_')[0];      // « marc_intro » → « marc » : son visage (data/bodies.js)

// Appel tel que l'écran le montre, textes déjà remplis : { ...call, from, role, stranger, person, ask, lines, answers: [{ id, label, reply, set }] }.
// stranger : il n'a pas encore dit son nom (from et role ne le disent pas, person vaut null) ; ask : 'name' si un champ suit la dernière réplique.
export function callView(state, call) {
  const def = CALLS[call.callId]; if (!def) return null;
  const stranger = Boolean(def.stranger) && call.status !== 'answered'; const { from, role } = stranger ? def.stranger : def;
  return { ...call, from, role, stranger, person: stranger ? null : personOf(call), ask: def.ask ?? null, lines: def.lines.map((l) => callText(state, call, l)),
    answers: def.answers.map((a) => ({ ...a, label: callText(state, call, a.label), reply: repliesOf(state, call, a) })) };
}
export function answerCall(state, callId, answerId) {
  const call = state.calls.find((c) => c.id === callId); if (!call) return { ok: false, message: 'Appel introuvable.' };
  const def = CALLS[call.callId]; const ans = def.answers.find((a) => a.id === answerId);
  if (!ans) return { ok: false, message: 'Réponse inconnue.' };
  if (call.status === 'answered') return { ok: true, replay: true, reply: repliesOf(state, call, ans) };           // rejouer ne refait aucun effet
  call.status = 'answered'; call.answer = answerId; call.answeredAt = Math.round(state.t);
  Object.assign(state.quests.flags, ans.set ?? {});
  if (ans.set?.pricesAsked) state.quests.flags.tutorialShop = state.quests.flags.tutorialShop ?? 'bench_kit';
  emit(state, 'CallAnswered', { call: call.id, answer: answerId });
  updateQuests(state);
  return { ok: true, reply: repliesOf(state, call, ans) };
}
export function ignoreCall(state, callId) { const c = state.calls.find((x) => x.id === callId); if (c && c.status === 'ringing') { c.status = 'missed'; updateQuests(state); } return { ok: Boolean(c) }; }
export { addEntry };
