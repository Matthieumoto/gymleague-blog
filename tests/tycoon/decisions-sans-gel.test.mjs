// J1b, décisions sans gel (D3) : le temps continue pendant qu'une décision attend le joueur, mais à la vitesse normale (×1),
// même si ×2 ou Calme est choisi. Délai de 120 s de jeu (CFG.decisionTimeoutSec), puis le profil décide (« auto »).
// Une hésitation sans question au joueur (jours suivants) garde son délai court (CFG.hesitationSec).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, scene } from './helpers.mjs';

// Avance la première soirée seconde par seconde (vitesse normale), vend au comptoir, jusqu'à la première décision posée au joueur.
function jusquaDecision(g, max = 6 * 3600) {
  for (let i = 0; i < max && !g.waitingDecision(); i += 1) {
    g.advance(1 / 6);
    for (const v of g.atCounter()) if (v.state === 'counter_wait') g.serve(v.id, { type: 'sell', payment: 'card' });
  }
  return g.waitingDecision();
}
const debutDecision = (v) => v.timeline.findLast((e) => e.ev === 'wait_decision').t;

test('CFG : délai de décision de 120 s de jeu, hésitation sans question de 45 s', async () => {
  const { CFG } = await S('data/config.js');
  assert.equal(CFG.decisionTimeoutSec, 120);
  assert.equal(CFG.hesitationSec, 45);
});

test('une décision attend : le temps avance quand même, à ×1 même si ×2 est choisi', async () => {
  const g = await etatApresQ03();
  const w = jusquaDecision(g);
  assert.ok(w, 'une décision est posée au joueur pendant la première soirée');
  g.setSpeed('fast');
  assert.equal(g.speed, 'fast', 'le choix du joueur est gardé');
  assert.equal(g.decisionPending, true);
  assert.equal(g.effectiveSpeed, 'normal', 'vitesse forcée à ×1 tant qu’une décision attend');
  const t0 = g.state.t; let ticks = 0;
  for (let i = 0; i < 20; i += 1) ticks += g.advance(0.25);   // 5 s réelles
  const dt = g.state.t - t0;
  assert.ok(dt >= 29 && dt <= 31, `5 s réelles à ×1 : environ 30 s de jeu (${dt})`);
  assert.equal(ticks, dt, 'advance renvoie le nombre de secondes jouées');
  assert.equal(g.waitingDecision()?.id, w.id, 'toujours en attente');
  assert.equal(g.intervene(w.id, 'wait').ok, true);
  assert.equal(g.decisionPending, false);
  assert.equal(g.effectiveSpeed, 'fast', 'décision prise : ×2 revient');
  const t1 = g.state.t;
  for (let i = 0; i < 4; i += 1) g.advance(0.25);
  if (!g.decisionPending) assert.ok(g.state.t - t1 >= 11, `×2 : environ 12 s de jeu par seconde réelle (${g.state.t - t1})`);
});

test('sans réponse, le profil décide au bout de 120 s de jeu exactement (choix « auto »)', async () => {
  const g = await etatApresQ03();
  const w = jusquaDecision(g);
  const t0 = debutDecision(w);
  let vu = 0;
  for (let i = 0; i < 2000 && g.waitingDecision()?.id === w.id; i += 1) {
    assert.ok(g.advance(1 / 6) <= 1);
    vu = g.state.t - t0;
    if (vu === 119) assert.equal(g.state.visits[w.id].state, 'wait_decision', 'encore en attente à 119 s');
  }
  assert.equal(vu, 120, `fin de l’attente à ${vu} s`);
  const v = g.state.visits[w.id];
  assert.notEqual(v.state, 'wait_decision'); assert.equal(v.askPlayer, false);
});

test('Calme : accepté salle vide, refusé (×1) dès qu’un client est là', async () => {
  const g = await etatApresQ03();
  g.setSpeed('calm');
  assert.equal(g.effectiveSpeed, 'calm', '18 h, personne avant 18 h 12');
  assert.equal(g.decisionPending, false);
  for (let i = 0; i < 6 * 3600 && Object.keys(g.state.visitors).length === 0; i += 1) g.advance(0.05);
  assert.ok(Object.keys(g.state.visitors).length > 0);
  assert.equal(g.effectiveSpeed, 'normal');
});

test('jours suivants : une hésitation sans question au joueur dure 45 s, le temps n’est pas touché', async () => {
  const sc = await scene({ items: [['bench', 6, 5, 0]], guided: true, people: [
    { id: 'a', name: 'Ana', steps: [{ need: 'bench', min: 20 }] },
    { id: 'b', name: 'Bea', steps: [{ need: 'bench', min: 20 }], arriveIn: 30 },
  ] });
  let debut = null; let fin = null;
  for (let s = 0; s < 1200 && fin === null; s += 1) {
    sc.run(1);
    const b = sc.visitOf('b');
    if (b?.state === 'wait_decision') { assert.equal(Boolean(b.askPlayer), false, 'aucune question au joueur le jour 2'); debut ??= sc.state.t; }
    else if (debut !== null) fin = sc.state.t;
  }
  assert.ok(debut !== null, 'Bea hésite devant le banc occupé');
  assert.equal(fin - debut, 45, 'hésitation de 45 s');
});
