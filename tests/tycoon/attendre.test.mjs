// « Laisser passer le temps » (H52) : la même partie qu'à ×1, au caractère près ; arrêt à la seconde de jeu dès que quelqu'un a besoin du joueur ; le
// premier soir, jamais après 18 h 11 ; une journée reste assez longue pour le serveur. Et la touche F, même chez qui l'a déjà prise.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';

const H = (h, m = 0) => h * 3600 + m * 60;
const agir = (g) => { for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.curtain().ready) g.interact('curtain_down'); };
// Une soirée jouée image par image. Renvoie les secondes réelles et l'heure de chaque appel au joueur.
function soir(g, attend, dt = 1 / 60) { let s = 0; const heures = []; while (g.state.phase !== 'closed') { g.setWaiting(attend); g.advance(dt); s += dt; if (g.signals().some((x) => ['counter', 'curtain', 'decision'].includes(x.kind))) { heures.push(g.state.t); agir(g); } } return { s, heures }; }

test('la touche ne change pas la partie : même hasard, même caisse, mêmes heures d’appel, sur 6 graines et 3 soirs', async () => {
  for (const seed of [1812, 5, 7, 42, 99, 777]) {
    const [a, b] = [await clubEquipe({ seed }), await clubEquipe({ seed })]; a.devSkipTo(4); b.devSkipTo(4);
    for (let k = 0; k < 3; k += 1) { const x = soir(a, false); const y = soir(b, true); assert.deepEqual(y.heures, x.heures, `graine ${seed}`); assert.ok(y.s < x.s * 0.6, `${y.s} s contre ${x.s} s`); for (const g of [a, b]) { g.closeCash(); g.nextDay(); } assert.equal(b.serialize(), a.serialize(), `graine ${seed}, soir ${k + 1}`); }
  }
});

test('premier soir : permis avant 18 h 11, plus après ; la première cliente arrive à la même heure, après 50 s au lieu de 120', async () => {
  const g = await etatApresQ03(); assert.equal(g.setWaiting(true), true); assert.equal(g.effectiveSpeed, 'wait'); let s = 0; while (g.state.t < H(18, 11)) { g.advance(1 / 60); s += 1 / 60; }
  assert.equal(g.canWait(), false); assert.equal(g.effectiveSpeed, 'normal'); while (!g.visitorPoses().length) { g.advance(1 / 60); s += 1 / 60; } assert.equal(g.state.t, H(18, 12)); assert.ok(s < 50, `${s} s`);
  const temoin = await etatApresQ03(); while (!temoin.visitorPoses().length) temoin.advance(1 / 60); assert.equal(g.serialize(), temoin.serialize());
});

test('premier soir : de nouveau permis dès que la première cliente est arrivée, sauf quand quelqu’un, la fuite ou le rideau attend le joueur', async () => {
  const g = await etatApresQ03(); const s = g.state; const servis = new Set(); let libre = null; let reel = 0; let coule = 0; const fuite = () => { if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); };
  while (s.t < H(18, 11)) g.advance(1 / 6); for (let i = 0; s.phase !== 'closed' && i < 200000; i += 1) {
    const permis = g.canWait(); if (permis) { assert.ok(s.t >= H(18, 12), 'elle est arrivée'); assert.ok(!s.quests.flags.leakStarted || s.quests.flags.leakFixed, 'pas pendant la fuite'); assert.equal(g.waitingDecision(), null); assert.equal(g.atCounter().filter((v) => v.counterWait > 0).length, 0); libre ??= s.t; } else if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) coule += 1;
    g.setWaiting(true); g.advance(1 / 30); if (libre) reel += 1 / 30; for (const v of g.atCounter()) servis.add(v.personId); agir(g); if (coule > 30) fuite();
  }
  assert.equal(servis.size, 4); assert.ok(coule > 30, 'l’eau coule : le temps garde son pas'); assert.ok(libre && libre < H(18, 13), `${libre}`); assert.ok(reel < 150, `${reel.toFixed(0)} s de soirée au lieu de 290`); assert.equal(g.closeCash().ok, true); assert.equal(s.cashCents, 38600);
  const { leaking } = await S('sim/evening.js'); assert.equal(leaking(s), false, 'réglée'); assert.equal(leaking((await etatApresQ03()).state), false); assert.equal(leaking({ ...s, quests: { ...s.quests, flags: { ...s.quests.flags, leakFixed: false } } }), true);
});

test('premier soir, touche tenue tout du long : 386 € à la clôture', async () => {
  const g = await etatApresQ03(); const s = g.state; for (let i = 0; s.phase !== 'closed' && i < 200000; i += 1) { g.setWaiting(true); g.advance(1 / 30); agir(g); if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); }
  assert.equal(g.closeCash().ok, true); assert.equal(s.cashCents, 38600);
});

test('quelqu’un au comptoir : la vitesse redevient normale à la seconde de jeu près, le reste de l’image est abandonné', async () => {
  for (const base of ['normal', 'fast']) { const g = await clubEquipe(); g.devSkipTo(3); g.setSpeed(base); g.setWaiting(true); let n = 0; while (!g.signals().some((x) => x.kind === 'counter') && n++ < 1e5) g.advance(0.25); assert.notEqual(g.effectiveSpeed, 'wait'); assert.ok(g.atCounter()[0].counterWait <= 2, `${base} : ${g.atCounter()[0].counterWait} s`); }
});

test('continue : client mécontent ou machine sale ; s’arrête : appel, main levée, comptoir, rideau ; jamais en pause ni avant l’ouverture', async () => {
  const g = await clubEquipe(); g.devSkipTo(3); const { signals } = g; const avec = (kind) => { g.signals = () => (kind ? [{ kind, id: 'x' }] : []); return g.canWait(); }; assert.equal(avec(null), true); assert.equal(avec('unhappy'), true);
  for (const kind of ['call', 'decision', 'counter', 'curtain']) assert.equal(avec(kind), false, kind); g.signals = signals; g.state.items[0].dirt = 1; assert.equal(g.canWait(), true); g.state.phase = 'closed'; assert.equal(g.canWait(), false);
  const { Game } = await S('game.js'); assert.equal(Game.fresh({ dev: true }).setWaiting(true), false); g.setSpeed('wait'); assert.notEqual(g.speed, 'wait', 'jamais une vitesse choisie');
});

test('journée la plus courte, tout refusé, touche tenue du début à la fin : au moins 150 s réelles', async (t) => {
  let min = Infinity; for (let seed = 1; seed <= 30; seed += 1) { const g = await clubEquipe({ seed }); g.devSkipTo(2); for (let k = 0; k < 6; k += 1) { let s = 0; while (g.state.phase !== 'closed') { g.setWaiting(true); g.advance(0.05); s += 0.05; for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); if (g.curtain().ready) g.interact('curtain_down'); } min = Math.min(min, s); g.closeCash(); g.nextDay(); } }
  assert.ok(min >= 150, `${min} s`); t.diagnostic(`journée la plus courte : ${min.toFixed(1)} s`);
});

// --- Touche F ---------------------------------------------------------------------------------------------
test('F par défaut ; un joueur qui l’a déjà prise garde toutes ses touches, l’action nouvelle prend la première libre', async () => {
  const { ACTIONS, ACTION_LABELS, DEFAULT_KEYS, sanitizeKeys } = await S('fp/keys.js'); assert.ok(ACTIONS.includes('wait')); assert.equal(DEFAULT_KEYS.wait, 'KeyF'); assert.equal(ACTION_LABELS.wait, 'Laisser passer le temps');
  const { wait: _, ...avant } = DEFAULT_KEYS; assert.deepEqual(sanitizeKeys(avant), DEFAULT_KEYS, 'réglages d’avant');
  assert.deepEqual(sanitizeKeys({ ...avant, interact: 'KeyF' }), { ...avant, interact: 'KeyF', wait: 'KeyH' }); assert.deepEqual(sanitizeKeys({ ...avant, interact: 'KeyF', phone: 'KeyH', run: 'KeyJ' }).wait, 'KeyK');
  assert.deepEqual(sanitizeKeys({ ...DEFAULT_KEYS, phone: 'KeyF' }), DEFAULT_KEYS, 'un vrai doublon remet tout, comme avant'); assert.equal(sanitizeKeys({ ...avant, wait: 'pas une touche !' }).wait, 'KeyF');
});

test('la touche se tient, ou bascule ; elle se relâche quand la souris est libérée', async () => {
  const { bindInput } = await S('fp/input.js'); const { DEFAULT_KEYS } = await S('fp/keys.js');
  const poste = (holdMode) => { const noeud = () => { const l = {}; return { l, addEventListener(t, f) { (l[t] ??= []).push(f); }, removeEventListener() {}, fire(t, e = {}) { for (const f of l[t] ?? []) f({ preventDefault() {}, ...e }); } }; }; const [target, doc, win] = [noeud(), noeud(), noeud()]; const recus = []; const input = bindInput({ target, doc, win, getSettings: () => ({ keys: DEFAULT_KEYS, holdMode }), onAction: (a, p) => recus.push(`${a} ${p}`) }); input.emulateLock(); return { win, input, recus }; };
  const a = poste('hold'); a.win.fire('keydown', { code: 'KeyF' }); a.win.fire('keydown', { code: 'KeyF', repeat: true }); assert.equal(a.input.pressing, false, 'aucun geste de la main'); a.win.fire('keyup', { code: 'KeyF' }); assert.deepEqual(a.recus, ['wait start', 'wait end']);
  a.win.fire('keydown', { code: 'KeyF' }); a.input.openSheet(); assert.deepEqual(a.recus.slice(2), ['wait start', 'wait end'], 'un écran s’ouvre');
  const b = poste('toggle'); b.win.fire('keydown', { code: 'KeyF' }); b.win.fire('keyup', { code: 'KeyF' }); assert.deepEqual(b.recus, ['wait start']); b.win.fire('keydown', { code: 'KeyF' }); assert.deepEqual(b.recus, ['wait start', 'wait end']); b.win.fire('keyup', { code: 'KeyF' }); b.win.fire('keydown', { code: 'KeyF' }); b.input.drop('wait'); b.win.fire('keyup', { code: 'KeyF' }); b.win.fire('keydown', { code: 'KeyF' }); assert.equal(b.recus.at(-1), 'wait start', 'arrêtée d’elle-même : l’appui suivant relance');
});
