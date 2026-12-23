// Q08 se finit toujours : qui la carte propose d'inviter (sim/retry.js), et à quelle heure la personne revient. Un premier essai a lieu au créneau du
// problème, en pleine pointe ; s'il rate, le suivant a lieu à l'ouverture, salle vide. Prouvé sur 120 graines, sans un tirage de plus.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';

const OUVERTURE = 17.5 * 3600; const POINTE = 18 * 3600 + 17 * 60;
const pas = (o) => ({ need: 'run', min: 20, required: true, alts: { bike: 0.75 }, status: 'missed', cause: 'MISSING', waitSec: 0, ...o });
const visite = (id, personId, steps, o = {}) => ({ id, personId, day: 1, t0: POINTE, steps, closed: true, score: 40, waitSec: 0, ...o });
const avis = (id, personId, visitId, o = {}) => ({ id, personId, visitId, day: 2, rating: 2, text: 'Pas de tapis.', need: 'run', cause: 'MISSING', read: true, ...o });
const poste = (def) => ({ id: `x-${def}`, def, stored: false, serviceable: true, x: 9, z: 2.5, rot: 0, status: 'ok', dirt: 0 });
// Partie en Q08, jour 2, avec les visites et les avis donnés (du plus ancien au plus récent) et du matériel en plus.
async function enQ08(couples, defs = []) {
  const g = await etatApresQ03(); const s = g.state; s.day = 2; s.reviews = []; s.callbacks = []; s.items.push(...defs.map(poste)); s.quests.active = ['Q08']; s.quests.step.Q08 = 'propose';
  for (const [v, r] of couples) { s.visits[v.id] = v; if (r) s.reviews.push(r); } return g;
}

test('inviter : d’abord celle pour qui la salle peut faire mieux maintenant, pas seulement le dernier avis', async () => {
  const { inviteId } = await S('sim/retry.js');
  const lucie = [visite('v1', 'lucie', [pas()]), avis('r1', 'lucie', 'v1')]; const sami = [visite('v2', 'sami', [pas({ need: 'carry', alts: {} })]), avis('r2', 'sami', 'v2', { need: 'carry' })];
  assert.equal(inviteId((await enQ08([lucie, sami], ['treadmill'])).state), 'r1', 'le tapis est là, le couloir de portage non');
  assert.equal(inviteId((await enQ08([lucie, sami], ['carry_lane'])).state), 'r2');
  assert.equal(inviteId((await enQ08([lucie, sami])).state), 'r2', 'rien de mieux à offrir : le dernier à qui il a manqué quelque chose, comme avant');
  assert.equal(inviteId((await enQ08([])).state), null);
});

test('inviter : un exercice manqué passe avant un remplacement ; une visite sortie du journal ne compte pas', async () => {
  const { inviteId } = await S('sim/retry.js'); const velo = [visite('v3', 'malik', [pas({ status: 'alt', alt: 'bike', cause: null })]), avis('r3', 'malik', 'v3', { cause: 'ALT' })]; const lucie = [visite('v1', 'lucie', [pas()]), avis('r1', 'lucie', 'v1')];
  assert.equal(inviteId((await enQ08([lucie, velo], ['treadmill'])).state), 'r1'); assert.equal(inviteId((await enQ08([velo], ['treadmill'])).state), 'r3', 'le tapis fait mieux que le vélo');
  const g = await enQ08([lucie, velo], ['treadmill']); delete g.state.visits.v1; assert.equal(inviteId(g.state), 'r3');
});

test('essai raté : la même personne est proposée tant que la salle peut faire mieux pour elle, sinon une autre', async () => {
  const { inviteId } = await S('sim/retry.js'); const lucie = [visite('v1', 'lucie', [pas()]), avis('r1', 'lucie', 'v1')]; const malik = [visite('v2', 'malik', [pas()]), avis('r2', 'malik', 'v2')]; const sami = [visite('v3', 'sami', [pas({ need: 'carry', alts: {} })]), avis('r3', 'sami', 'v3', { need: 'carry' })];
  const g = await enQ08([lucie, malik, sami], ['treadmill']); assert.equal(inviteId(g.state, { keep: 'r1' }), 'r1'); assert.equal(inviteId(g.state, { keep: 'r3' }), 'r2', 'toujours pas de couloir : inutile de la refaire venir');
  assert.equal(inviteId((await enQ08([sami])).state, { keep: 'r3' }), 'r3', 'personne d’autre');
});

test('heure de l’essai offert : le créneau du problème, puis l’ouverture après un essai raté', async () => {
  const g = await enQ08([[visite('v1', 'lucie', [pas()]), avis('r1', 'lucie', 'v1')]], ['treadmill']); const s = g.state; const rng = JSON.stringify(s.rng);
  const un = g.proposeTrial('r1'); assert.deepEqual([un.ok, un.early, s.callbacks.at(-1).t], [true, false, POINTE]);
  s.callbacks = []; s.visits.v9 = visite('v9', 'lucie', [pas({ cause: 'FULL' })], { day: 3, retryOf: 'v1' }); s.quests.flags.recoveryFailed = true;
  const deux = g.proposeTrial('r1'); assert.deepEqual([deux.ok, deux.early, s.callbacks.at(-1).t], [true, true, OUVERTURE]); assert.equal(s.quests.flags.recoveryFailed, false);
  assert.equal(JSON.stringify(s.rng), rng, 'aucun tirage');
  s.callbacks = []; s.quests.active = []; s.quests.done.Q08 = 3; assert.equal(g.proposeTrial('r1').early, false, 'mission finie : le créneau d’avant');
});

test('l’écran le dit : « Elle vient dès l’ouverture » après un essai raté', async () => {
  const { feedbackFor } = await S('fp/feedback.js');
  assert.equal(feedbackFor('proposeTrial', { ok: true, early: false }).text, 'Essai prévu demain.'); assert.equal(feedbackFor('proposeTrial', { ok: true, early: true }).text, 'Essai prévu demain, dès l’ouverture.');
});

// --- La preuve : un joueur normal finit Q08 au jour 5 au plus tard ------------------------------------------------
const LOTS = Object.freeze({ lot_force: 'dumbbell_rack', lot_cardio: 'bike_upright', lot_hybrid: 'kettlebell_rack' });
const POSE = Object.freeze({ dumbbell_rack: [8, 6, 0], bike_upright: [8, 6, 0], kettlebell_rack: [8, 6, 0], lockers: [11.75, 5, 1], wc: [1.5, 8, 0], carry_lane: [0.5, 6.5, 0], treadmill: [9, 2.5, 0] });
const doit = (r, quoi) => { assert.ok(r?.ok, `${quoi} : ${r?.message ?? ''}`); return r; };
async function ouvrir(seed, lot) {
  const { Game } = await S('game.js'); (await S('sim/visits.js')).resetPathCache(); const g = Game.fresh({ seed, dev: true }); const poser = (def) => { const [x, z, rot] = POSE[def]; doit(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }), def); };
  for (const id of ['curtain', 'breaker']) doit(g.interact(id), id); g.answerCall(g.ringing().id, 'equipped'); for (const z of g.renov().zones) g.cleanZone(z.id, 100);
  g.interact('trolley'); doit(g.buy('bench_kit'), 'kit'); doit(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'banc'); for (const o of [lot, 'lockers_mod', 'wc_kit']) doit(g.buy(o), o);
  for (const def of [LOTS[lot], 'lockers', 'wc', ...(lot === 'lot_hybrid' ? ['carry_lane'] : [])]) poser(def); for (const id of ['water', 'clean_wc', 'clean_sink']) doit(g.interact(id), id); g.paint('#ff6a13', 'Les Forges'); doit(g.interact('hours'), 'horaires');
  return { g, poser };
}
// Ce que fait le joueur au PC : l'avis visé par la mission, un tapis, l'essai offert à la personne que la carte met en avant, puis « Comparer ».
function auPc({ g, poser }, inviteId, compares) {
  const s = g.state; for (const c of s.calls.filter((x) => x.status === 'ringing')) g.answerCall(c.id, g.callView(c).answers[0].id); if (g.interactions().some((a) => a.id === 'ticket')) g.interact('ticket'); if (s.day < 2) return;
  const lu = s.reviews.findLast((r) => r.visitId); if (lu && !lu.read) g.readReview(lu.id); if (s.quests.active.includes('Q07') && !s.scenario.bought_treadmill_refurb && !s.ledger.some((e) => e.type === 'purchase' && e.day >= 2)) { doit(g.buy('treadmill_refurb'), 'tapis'); poser('treadmill'); }
  if (!s.quests.active.includes('Q08')) return; const retour = Object.values(s.visits).findLast((v) => v.retryOf && v.closed); const cite = retour && s.reviews.find((r) => r.visitId === retour.retryOf);
  if (cite && !compares.has(retour.id)) { compares.add(retour.id); doit(g.compare(cite.id), 'comparer'); } if (!s.quests.active.includes('Q08')) return;
  const prevu = [...s.callbacks, ...(s.schedule ?? []).map((a) => a.callback)].some((c) => c?.retryOf) || Object.values(s.visitors).some((v) => v.retryOf && !v.closed); const id = inviteId(s, { keep: cite?.id }); if (!prevu && id) doit(g.proposeTrial(id), 'essai');
}
async function finirQ08(seed, { lot, accueil, reponse }) {
  const { inviteId } = await S('sim/retry.js'); const partie = await ouvrir(seed, lot); const { g } = partie; const s = g.state; const compares = new Set();
  while (s.day < 8) {
    auPc(partie, inviteId, compares);
    for (let i = 0; s.phase !== 'closed'; i += 1) {
      assert.ok(i < 60000, 'soirée sans fin'); g.advance(1 / 6);
      for (const v of g.atCounter()) if ((s.day === 1 && accueil === 'trial' && v.state === 'counter_wait') || g.counterInfo(v.id).offer === 'try_first' || !g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' });
      const w = g.waitingDecision(); if (w) g.intervene(w.id, reponse === 'rotate' && !w.decisionInfo.canRotate ? 'wait' : reponse); if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); if (g.curtain().ready) g.interact('curtain_down');
    }
    doit(g.closeCash(), 'clôture'); auPc(partie, inviteId, compares); if (s.quests.done.Q08) return s.quests.done.Q08; doit(g.nextDay(), 'jour suivant');
  }
  return null;
}
const JOUEURS = Object.freeze([{ lot: 'lot_force', accueil: 'sell', reponse: 'rotate' }, { lot: 'lot_cardio', accueil: 'sell', reponse: 'wait' }, { lot: 'lot_hybrid', accueil: 'trial', reponse: 'rotate' }, { lot: 'lot_force', accueil: 'trial', reponse: 'defer' }]);
for (const joueur of JOUEURS) test(`120 graines, ${Object.values(joueur).join(', ')} : Q08 finie au jour 5 au plus tard`, async (t) => {
  const jours = {}; for (let seed = 1; seed <= 120; seed += 1) { const jour = await finirQ08(seed, joueur); assert.ok(jour !== null && jour <= 5, `graine ${seed} : jour ${jour}`); jours[jour] = (jours[jour] ?? 0) + 1; } t.diagnostic(`jours de fin : ${JSON.stringify(jours)}`);
});
