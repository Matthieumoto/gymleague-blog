// Main levée : tout choix proposé est honoré. « Attendre » et « Alterner » ne se choisissent que s'ils peuvent marcher au moment où le
// joueur répond ; sinon le choix reste visible, grisé, avec la vraie raison. Un client qui accepte d'attendre attend jusqu'au poste.
// Aussi : le poste nommé dans « En attente » et dans la question est celui devant lequel la personne fait vraiment la file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, scene } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const FUITE = ['leak_close', 'leak_clean', 'leak_open'];
// Premier soir joué par la façade : tout le monde signe, la fuite est réglée. choisir(vue) : réponse donnée à chaque main levée.
async function premierSoir(choisir, { fin = () => false } = {}) {
  const g = await etatApresQ03(); const s = g.state; const reponses = [];
  for (let i = 0; i < 40000 && !g.curtain().ready && !fin(g); i += 1) {
    g.advance(1 / 6);
    for (const v of g.atCounter()) g.serve(v.id, { type: 'sell', payment: 'card' });
    for (const id of FUITE) if (s.quests.flags.leakStarted) g.interact(id);
    const w = g.waitingDecision(); if (!w || fin(g)) continue;
    const vue = g.decisionView(w.id); const choix = choisir(vue); if (!choix) continue;
    const v = s.visits[w.id]; const step = v.steps[v.stepIdx];
    assert.equal(g.intervene(w.id, choix).ok, true);
    reponses.push({ vue, choix, v, step, a: s.t });
  }
  return { g, s, reponses };
}
// Ce que « tenu » veut dire : il attend et fait l'exercice, il en fait un autre d'abord, ou il revient demain.
const TENU = {
  wait: ({ step }) => ['done', 'alt'].includes(step.status),
  rotate: ({ v, step, a }) => v.timeline.filter((e) => e.ev === 'start' && e.t >= a)[0]?.need !== step.need && ['done', 'alt'].includes(step.status),
  defer: ({ v }) => v.deferTo === v.day + 1,
};

test('premier soir : chaque choix proposé, pour chaque main levée, est honoré', async () => {
  for (const prefere of ['rotate', 'wait', 'defer']) {
    const { reponses } = await premierSoir((vue) => (vue.choices.some((c) => c.id === prefere) ? prefere : vue.choices.at(-1).id));
    assert.ok(reponses.some((r) => r.choix === prefere), `« ${prefere} » est proposé au moins une fois`);
    for (const r of reponses) assert.ok(TENU[r.choix](r), `${r.vue.name}, « ${r.choix} » : ${r.v.timeline.map((e) => e.ev).join(' > ')}`);
  }
});

test('Nora, haltères pris pour 15 min alors qu’il lui en reste 24 : « Attendre » n’est plus un choix, la raison est donnée', async () => {
  const { g } = await premierSoir((vue) => (vue.name === 'Nora' ? null : vue.choices[0].id), { fin: (x) => x.waitingDecision()?.personId === 'nora' });
  const vue = g.decisionView(g.waitingDecision().id);
  assert.deepEqual(vue.choices.map((c) => c.id), ['defer']);
  assert.deepEqual(vue.blocked.map((c) => [c.id, c.label]), [['wait', 'Attendre']]);
  assert.match(vue.blocked[0].hint, /^1[345]\u00a0min d’attente : il ne lui reste pas assez de temps$/);
  assert.ok(Object.isFrozen(vue.blocked) && vue.blocked.every(Object.isFrozen));
});

test('poser la question ne change rien : lecture pure, aucun tirage', async () => {
  const { g } = await premierSoir(() => null, { fin: (x) => Boolean(x.waitingDecision()) });
  const avant = JSON.stringify(g.state); g.decisionView(g.waitingDecision().id); g.signals();
  assert.equal(JSON.stringify(g.state), avant);
});

// Un banc occupé 15 min par a ; b arrive 2 min plus tard, patient 5 min seulement.
async function bancPris({ limitMin = 60, rotate = false, items = [['bench', 4, 6, 0]], steps = [{ need: 'bench', min: 12, required: true }] } = {}) {
  const sc = await scene({ items, people: [{ id: 'a', steps: [{ need: 'bench', min: 15, required: true }] }, { id: 'b', arriveIn: 120, patienceMin: 5, limitMin, rotate, steps }], guided: true });
  const b = () => sc.visitOf('b'); let n = 0;
  while (b()?.state !== 'wait_decision' && n++ < 2000) sc.run(1);
  b().askPlayer = true; const { decisionView } = await S('sim/signals.js'); const { intervene } = await S('sim/counter.js');
  return { sc, b, vue: () => decisionView(sc.state, b().id), repond: (c) => intervene(sc.state, b().id, c), finir: () => { let k = 0; while (!b().closed && k++ < 6000) sc.run(1); return b(); } };
}

test('« Attendre » accepté : il dépasse sa patience habituelle et fait sa séance', async () => {
  const t = await bancPris(); assert.deepEqual(t.vue().choices.map((c) => c.id), ['wait', 'defer']); assert.deepEqual([...t.vue().blocked], []);
  assert.equal(t.repond('wait').ok, true); const v = t.finir();
  assert.equal(v.steps[0].status, 'done', v.timeline.map((e) => e.ev).join(' > ')); assert.ok(v.waitSec > 5 * 60, `${v.waitSec} s : plus que ses 5 min de patience`);
  assert.equal(v.decision, null, 'la réponse a servi : l’exercice suivant repart de zéro');
});

test('« Attendre » grisé quand sa séance ne tient plus avant son heure de départ', async () => {
  const t = await bancPris({ limitMin: 25 }); assert.deepEqual(t.vue().choices.map((c) => c.id), ['defer']); assert.equal(t.vue().blocked[0].id, 'wait');
});

test('« Alterner » disparaît si l’autre exercice vient d’être pris', async () => {
  const items = [['bench', 4, 6, 0], ['dumbbell_rack', 8, 6, 0]]; const steps = [{ need: 'bench', min: 12, required: true }, { need: 'dumbbells', min: 10 }];
  const t = await bancPris({ rotate: true, items, steps }); assert.deepEqual(t.vue().choices.map((c) => c.id), ['rotate', 'wait', 'defer']);
  const lot = t.sc.state.items[1]; Object.assign(lot, { occ: 'v0', until: t.sc.state.t + 1200 }); t.sc.run(1); lot.occ = 'v0';
  assert.deepEqual(t.vue().choices.map((c) => c.id), ['wait', 'defer'], 'haltères pris pour 20 min');
});

test('Sami attend son remplacement : la liste et la question nomment les haltères, pas le couloir absent', async () => {
  const steps = [{ need: 'carry', min: 15, required: true, alts: { dumbbells: 0.75 } }];
  const sc = await scene({ items: [['dumbbell_rack', 8, 6, 0]], people: [{ id: 'a', steps: [{ need: 'dumbbells', min: 10, required: true }] }, { id: 'sami', name: 'Sami', arriveIn: 60, patienceMin: 20, limitMin: 60, steps }] });
  const { signalsOf } = await S('sim/signals.js'); let s = null;
  for (let i = 0; i < 2000 && !s; i += 1) { sc.run(1); s = signalsOf(sc.state).find((x) => x.kind === 'unhappy') ?? null; }
  assert.deepEqual([s?.name, s?.need, s?.label], ['Sami', 'dumbbells', 'des haltères']);
  // Même personne, moins patiente : la question posée au joueur nomme aussi le poste attendu ; « Reporter » garde ce qu'il venait faire.
  const q = await scene({ items: [['dumbbell_rack', 8, 6, 0]], people: [{ id: 'a', steps: [{ need: 'dumbbells', min: 10, required: true }] }, { id: 'sami', name: 'Sami', arriveIn: 60, patienceMin: 3, limitMin: 60, steps }], guided: true });
  const v = () => q.visitOf('sami'); for (let i = 0; i < 2000 && v()?.state !== 'wait_decision'; i += 1) q.run(1);
  v().askPlayer = true; const { decisionView } = await S('sim/signals.js'); const vue = decisionView(q.state, v().id);
  assert.deepEqual([vue.need, vue.label], ['carry', 'des haltères']);
  assert.deepEqual(vue.choices.map((c) => c.hint), ['Garder sa place pour des haltères', 'Revenir demain pour le couloir de portage']);
});

test('cercle : un choix grisé se lit, ne se valide ni au clic ni à la touche', async () => {
  const { openRadialFromView, radialMove, radialConfirm, radialKey, radialSync, radialAnnouncement } = await S('fp/radial.js');
  const vue = { id: 'v1', personId: 'nora', name: 'Nora', label: 'des haltères', choices: [{ id: 'defer', label: 'Reporter', hint: 'Revenir demain' }], blocked: [{ id: 'wait', label: 'Attendre', hint: '15 min d’attente' }] };
  const s = openRadialFromView(vue); assert.deepEqual([[...s.options], [...s.blocked]], [['wait', 'defer'], ['wait']]);
  const vise = radialMove(s, 40, 0); assert.equal(vise.selected, 'wait', 'visé : la raison se lit');
  assert.equal(radialConfirm(vise), vise); assert.equal(radialKey(s, 'Digit2'), s); assert.equal(radialKey(s, 'Digit3').outcome.choice, 'defer');
  assert.match(radialAnnouncement(s), /3 Reporter/); assert.match(radialAnnouncement(s), /Attendre impossible : 15 min d’attente/); assert.ok(!/2 Attendre/.test(radialAnnouncement(s)));
  assert.equal(radialSync(s, vue), s, 'rien de changé');
  const libre = radialSync(vise, { ...vue, choices: [{ id: 'wait', label: 'Attendre', hint: 'ok' }, ...vue.choices], blocked: [] }); assert.deepEqual([...libre.blocked], []); assert.equal(radialConfirm(libre).outcome.choice, 'wait');
});

test('cercle et panneau de secours : le choix impossible est grisé avec sa raison', async () => {
  const env = installFakeDocument();
  try {
    const { createRadialView, openRadialFromView, radialMove } = await S('fp/radial.js'); const { createSheets } = await S('ui/sheets.js');
    const { g } = await premierSoir((vue) => (vue.name === 'Nora' ? null : vue.choices[0].id), { fin: (x) => x.waitingDecision()?.personId === 'nora' });
    const id = g.waitingDecision().id; const vue = g.decisionView(id); const cercle = createRadialView(); const s = openRadialFromView(vue); cercle.update(s);
    const attendre = cercle.el.querySelectorAll('.fp-radial-sector').find((n) => n.dataset.choice === 'wait'); assert.deepEqual([attendre.dataset.blocked, attendre.getAttribute('aria-disabled')], ['true', 'true']);
    cercle.update(radialMove(s, 40, 0)); assert.equal(cercle.el.querySelector('.fp-radial-help').textContent, vue.blocked[0].hint);
    const root = env.doc.createElement('div'); root.hidden = true; const sheets = createSheets({ game: g, root, say: (r) => r }); sheets.open('decision', { visitId: id });
    const boutons = root.querySelectorAll('.talk-answer'); assert.deepEqual(boutons.map((b) => b.getAttribute('disabled') !== null), [true, false]); assert.ok(root.textContent.includes(vue.blocked[0].hint));
    boutons[1].click(); assert.equal(g.decisionView(id), null);
  } finally { env.restore(); }
});
