// J1b, lisibilité (D7, D8) : game.signals() liste ce qui attend le joueur (appel, décisions, comptoir, mécontents), avec la
// position de simulation pour les indicateurs ; decisionView() donne le choix en cercle ; thoughtsSince() est le flux des
// pensées des clients (curseur numérique). Lectures pures : l'état ne change pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';

const visiteur = (id, personId, extra) => ({ id, personId, x: 5, z: 5, state: 'use', steps: [], stepIdx: -1, counterWait: 0, timeline: [], ...extra });

// Club à 18 h (etatApresQ03) peuplé à la main : deux décisions, trois clients dans la file, deux dans une file de poste,
// une hésitation sans question, un appel qui sonne.
async function salleChargee() {
  const g = await etatApresQ03(); const { ring } = await S('sim/quests.js');
  const s = g.state;
  const vs = [
    visiteur('v1', 'nora', { state: 'wait_decision', askPlayer: true, timer: 90.4, decisionInfo: { need: 'bench', wait: 600, canRotate: false }, x: 3, z: 6.5 }),
    visiteur('v2', 'malik', { state: 'wait_decision', askPlayer: true, timer: 30, decisionInfo: { need: 'dumbbells', wait: 420, canRotate: true }, x: 8, z: 7 }),
    visiteur('v3', 'lucie', { state: 'counter_wait', counterWait: 150, x: 2.8, z: 1 }),
    visiteur('v4', 'sami', { state: 'counter_return', counterWait: 0, x: 6, z: 4 }),
    visiteur('v5', 'zz', { state: 'counter_return', counterWait: 30, x: 2.05, z: 0.9 }),
    visiteur('v6', 'sami', { state: 'queued', steps: [{ need: 'bench', waitSec: 200 }], stepIdx: 0, x: 3.2, z: 6.9 }),
    visiteur('v7', 'lucie', { state: 'queued', steps: [{ need: 'bench', waitSec: 100 }], stepIdx: 0, x: 3.4, z: 7.2 }),
    visiteur('v8', 'nora', { state: 'wait_decision', askPlayer: false, timer: 20, decisionInfo: { need: 'bench', wait: 600, canRotate: false } }),
  ];
  for (const v of vs) { s.visitors[v.id] = v; s.visits[v.id] = v; }
  s.queue = ['v3', 'v4', 'v5'];
  const call = ring(s, 'marc_axial');
  return { g, call };
}

test('signals : appel, décisions (les plus pressées d’abord), comptoir (ordre de la file), mécontents', async () => {
  const { g, call } = await salleChargee(); const { PHONE_POINT } = await S('sim/places.js');
  const avant = JSON.stringify(g.state);
  const list = g.signals();
  assert.equal(JSON.stringify(g.state), avant, 'lecture pure');
  assert.ok(Object.isFrozen(list) && list.every(Object.isFrozen));
  assert.deepEqual(list.map((x) => `${x.kind}:${x.id}`), [`call:${call.id}`, 'decision:v2', 'decision:v1', 'counter:v3', 'counter:v5', 'unhappy:v6']);
  assert.deepEqual({ ...list[0] }, { kind: 'call', id: call.id, callId: 'marc_axial', name: 'Marc', label: 'le téléphone du bureau', minutes: 0, x: PHONE_POINT.x, z: PHONE_POINT.z });
  assert.deepEqual({ ...list[1] }, { kind: 'decision', id: 'v2', personId: 'malik', name: 'Malik', need: 'dumbbells', label: 'des haltères', secondsLeft: 30, realSecondsLeft: 5, x: 8, z: 7 });
  assert.equal(list[2].secondsLeft, 91, 'secondes restantes arrondies au-dessus');
  assert.equal(list[2].realSecondsLeft, 16, 'secondes réelles à ×1 (90,4 s de jeu / 6), arrondies au-dessus');
  assert.deepEqual({ ...list[3] }, { kind: 'counter', id: 'v3', personId: 'lucie', name: 'Lucie', returning: false, label: 'attend au comptoir', minutes: 2.5, x: 2.8, z: 1 });
  assert.deepEqual([list[4].returning, list[4].label, list[4].name, list[4].minutes], [true, 'revient pour s’inscrire', 'Un client', 0.5]);
  assert.deepEqual({ ...list[5] }, { kind: 'unhappy', id: 'v6', personId: 'sami', name: 'Sami', need: 'bench', label: 'le banc', minutes: 3.3, x: 3.2, z: 6.9 });
});

test('signals : rien en attente, liste vide ; l’appel compte ses minutes de sonnerie', async () => {
  const g = await etatApresQ03(); const { ring } = await S('sim/quests.js');
  assert.deepEqual(g.signals(), []);
  const c = ring(g.state, 'marc_axial');
  g.state.t += 125;
  assert.equal(g.signals()[0].minutes, 2.1);
  c.status = 'answered';
  assert.deepEqual(g.signals(), []);
});

test('decisionView : choix lisibles (Alterner seulement si possible), null dès que le client n’attend plus', async () => {
  const { g } = await salleChargee();
  const d = g.decisionView('v2');
  assert.ok(Object.isFrozen(d));
  assert.deepEqual([d.id, d.personId, d.name, d.need, d.label, d.secondsLeft, d.realSecondsLeft, d.waitMinutes], ['v2', 'malik', 'Malik', 'dumbbells', 'des haltères', 30, 5, 7]);
  assert.deepEqual(d.choices.map((c) => ({ ...c })), [
    { id: 'rotate', label: 'Alterner', hint: 'Un autre exercice en attendant des haltères' },
    { id: 'wait', label: 'Attendre', hint: 'Garder sa place pour des haltères' },
    { id: 'defer', label: 'Reporter', hint: 'Revenir demain pour des haltères' },
  ]);
  assert.deepEqual(g.decisionView('v1').choices.map((c) => c.id), ['wait', 'defer'], 'pas d’autre exercice : pas d’Alterner');
  assert.equal(g.decisionView('v8'), null, 'hésitation sans question au joueur');
  assert.equal(g.decisionView('v3'), null); assert.equal(g.decisionView('inconnu'), null);
  assert.equal(g.intervene('v2', 'rotate').ok, true);
  assert.equal(g.decisionView('v2'), null, 'décision prise : le cercle se ferme');
});

test('interactAt : viser le client qui lève la main ouvre la décision (open « decision »)', async () => {
  const { g } = await salleChargee();
  assert.deepEqual(g.interactAt('v1', { x: 4.2, z: 6.5 }), { ok: true, message: '', open: 'decision', id: 'v1' });
  assert.equal(g.interactAt('v1', { x: 9, z: 1 }).code, 'too_far');
  assert.deepEqual(g.interactAt('v8', { x: 5, z: 3.8 }), { ok: true, message: '', open: 'person', id: 'v8' }, 'sans question : sa fiche');
});

test('signals en jeu : chaque décision posée apparaît, avec son délai qui descend', async () => {
  const g = await etatApresQ03();
  let vue = null;
  for (let i = 0; i < 6 * 3600 && !vue; i += 1) {
    g.advance(1 / 6);
    for (const v of g.atCounter()) if (v.state === 'counter_wait') g.serve(v.id, { type: 'sell', payment: 'card' });
    const w = g.waitingDecision();
    if (w) vue = g.signals().find((x) => x.kind === 'decision' && x.id === w.id);
  }
  assert.ok(vue, 'la décision figure dans les signaux');
  assert.ok(vue.secondsLeft <= 120 && vue.secondsLeft > 100);
  const t0 = g.state.t;
  for (let i = 0; i < 12; i += 1) g.advance(1 / 6);
  assert.ok(g.state.t - t0 >= 11, 'le temps avance pendant la décision');
  assert.equal(g.signals().find((x) => x.id === vue.id).secondsLeft, vue.secondsLeft - (g.state.t - t0));
});

// J1B-1 : le décompte affiché est en secondes réelles. 120 s de jeu à ×1 (forcé pendant une décision) durent 20 s réelles.
test('décision en jeu : décompte affiché en secondes réelles (20 s), urgent à 10 s, puis choix d’office à l’échéance', async () => {
  const g = await etatApresQ03(); const { formatSignal } = await S('fp/indicators.js'); const { CFG } = await S('data/config.js');
  let w = null;
  for (let i = 0; i < 6 * 3600 && !w; i += 1) {
    g.advance(1 / 6);
    for (const v of g.atCounter()) if (v.state === 'counter_wait') g.serve(v.id, { type: 'sell', payment: 'card' });
    w = g.waitingDecision();
  }
  assert.ok(w, 'une décision est posée au joueur');
  const debut = w.timeline.findLast((e) => e.ev === 'wait_decision').t;
  const lire = () => g.signals().find((x) => x.kind === 'decision' && x.id === w.id);
  const premier = lire();
  const dejaJoue = g.state.t - debut;   // secondes de jeu jouées dans l'appel qui a posé la décision
  assert.equal(premier.realSecondsLeft, Math.ceil((CFG.decisionTimeoutSec - dejaJoue) / CFG.speeds.normal));
  assert.ok(premier.realSecondsLeft >= 19 && premier.realSecondsLeft <= 20, `≈ 20 s réelles (${premier.realSecondsLeft})`);
  assert.match(formatSignal(premier).text, /encore 20\u00a0s$|encore 19\u00a0s$/);
  assert.equal(g.decisionView(w.id).realSecondsLeft, premier.realSecondsLeft, 'même décompte pour le cercle');
  let reel = 0; let urgentA = null;
  while (g.waitingDecision()?.id === w.id && reel < 60) {
    g.advance(0.05); reel += 0.05;
    const s = lire();
    if (s && urgentA === null && formatSignal(s).urgent) urgentA = { reel, left: s.realSecondsLeft };
  }
  assert.notEqual(g.state.visits[w.id].state, 'wait_decision', 'tranché d’office');
  assert.ok(Math.abs(reel - (CFG.decisionTimeoutSec - dejaJoue) / CFG.speeds.normal) < 0.2, `échéance après ≈ 20 s réelles (${reel.toFixed(2)})`);
  assert.ok(urgentA && urgentA.left === 10, `urgent quand il reste 10 s réelles (${JSON.stringify(urgentA)})`);
  assert.ok(reel - urgentA.reel >= 9.5, 'le joueur a encore 10 s pour agir quand l’urgence s’affiche');
});

test('thoughtsSince : flux des pensées après un curseur, dans l’ordre, avec prénom et position', async () => {
  const g = await etatApresQ03(); const { thought } = await S('sim/visits.js');
  assert.deepEqual(g.thoughtsSince(0), []);
  const v = visiteur('v1', 'nora', { x: 4, z: 6 }); g.state.visitors.v1 = v; g.state.visits.v1 = v;
  const a = thought(g.state, v, 'COUNTER'); const b = thought(g.state, v, 'POSITIVE');
  const feed = g.thoughtsSince(0);
  assert.deepEqual(feed.map((x) => x.id), [a.id, b.id]);
  assert.ok(feed[0].seq < feed[1].seq && Number.isInteger(feed[0].seq));
  assert.deepEqual([feed[0].name, feed[0].text, feed[0].cause, feed[0].visitId, feed[0].x, feed[0].z], ['Nora', a.text, 'COUNTER', 'v1', 4, 6]);
  assert.deepEqual(g.thoughtsSince(feed[0].seq).map((x) => x.id), [b.id]);
  assert.deepEqual(g.thoughtsSince(feed[1].seq), []);
  assert.equal(g.thoughtsSince(Number.NaN).length, 2, 'curseur illisible : depuis le début');
  delete g.state.visitors.v1;
  assert.deepEqual([g.thoughtsSince(0)[0].x, g.thoughtsSince(0)[0].z], [null, null], 'client parti : plus de position');
});
