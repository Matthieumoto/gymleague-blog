// Voix à l'écran : téléphone, carnet, lendemain, réglages ; et la clochette du comptoir, qu'on sonne autant de fois qu'on veut sans rien changer à la partie.
// Faux DOM, vraie façade Game, une fausse voix qui note ce qu'on lui demande.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const bouton = (root, texte) => root.querySelectorAll('button').find((b) => b.textContent.includes(texte));
// Voix d'essai. suites : ce qui a été demandé ; passe(rang) : la réplique commence ; finit() : la suite est dite.
function parole({ on = true } = {}) {
  const p = { suites: [], tus: 0, rendus: [], on, speaking: false, dite: null }; let how = null;
  return Object.assign(p, { recite(noms, o = {}) { p.suites.push([...noms]); how = o; p.speaking = noms.length > 0; }, say(nom) { p.dite = nom; p.speaking = true; return { active: true }; }, hush() { p.tus += 1; p.speaking = false; how = null; }, preload() {}, forget(l) { p.rendus.push(...l); }, passe: (i) => how?.onLine?.(i), finit: () => { p.speaking = false; how?.onEnd?.(); } });
}
const son = (speech) => { const sons = []; return { sons, speech, play: (n) => { sons.push(n); return true; } }; };
async function appel(env, audio) {
  const { Game } = await S('game.js'); const { createSheets } = await S('ui/sheets.js'); const { plainFace } = await S('fp/face.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); const root = env.doc.createElement('div'); root.hidden = true;
  const sheets = createSheets({ game: g, root, say: (r) => r, face: plainFace, notebook: { audio } }); sheets.open('call'); return { g, root, sheets, touche: (code) => root.querySelector('.talk').fire('keydown', { code, key: code.slice(-1) }), dites: () => root.querySelector('.talk-said').children.map((x) => x.dataset.spoken === 'true') };
}

test('téléphone : Marc dit ses répliques à la suite, la phrase dite se voit, on répond sans attendre', () => dom(async (env) => {
  const v = parole(); const a = son(v); const t = await appel(env, a); assert.deepEqual(v.suites, [['appel-marc_intro-1', 'appel-marc_intro-2', 'appel-marc_intro-3']]); v.passe(1); assert.deepEqual(t.dites(), [false, true, false]);
  assert.match(t.root.querySelector('.talk-said').textContent, /six cents euros/, 'tout le texte est là tout de suite'); t.touche('Digit2'); assert.deepEqual(v.suites[1], ['appel-marc_intro-prices-1', 'appel-loyer', 'appel-last']); v.passe(2); assert.deepEqual(t.dites(), [false, false, true]); v.finit(); assert.deepEqual(t.dites(), [false, false, false]);
  assert.ok(!a.sons.includes('phone_hangup')); bouton(t.root, 'Raccrocher').click(); assert.deepEqual([a.sons.filter((s) => s === 'phone_hangup').length, v.speaking, t.root.hidden], [1, false, true]); assert.ok(v.rendus.includes('appel-loyer'), 'sa mémoire est rendue');
}));

test('téléphone : sans son, l’appel se passe comme avant', () => dom(async (env) => { const t = await appel(env, undefined); t.touche('Digit1'); bouton(t.root, 'Raccrocher').click(); assert.equal(t.root.hidden, true); }));

async function carnet(env, v, { still = true } = {}) {
  const { Game } = await S('game.js'); const { createSheets } = await S('ui/sheets.js'); const R = await S('fp/settings.js'); const g = Game.fresh({ dev: true }); Object.assign(g.state.quests.done, { Q01: 1, Q02: 1 }); const root = env.doc.createElement('div'); root.hidden = true; env.doc.body.append(root); const a = son(v);
  const sheets = createSheets({ game: g, root, say: (r) => r, notebook: { timers: fakeTimers(), still: () => still, audio: a, settings: () => R.DEFAULT_SETTINGS, onPlain() {} } }); return { a, sheets, root, cle: (key) => env.doc.activeElement.fire('keydown', { key }) };
}
test('carnet : Louise lit la page ouverte, tourner la page change de voix, « Relire » recommence, fermer la fait taire', () => dom(async (env) => {
  const v = parole(); const t = await carnet(env, v); t.sheets.open('notebook'); assert.deepEqual(v.suites, [['carnet-miroir']], 'il s’ouvre à la première page pas encore lue'); t.cle('ArrowLeft'); assert.deepEqual(v.suites.at(-1), ['carnet-garde']); const relire = bouton(t.root, 'Relire'); assert.equal(relire.tagName.toLowerCase(), 'button'); relire.click(); assert.deepEqual(v.suites.map((s) => s[0]), ['carnet-miroir', 'carnet-garde', 'carnet-garde']);
  assert.equal(v.tus, 0); t.sheets.close(); assert.deepEqual([v.tus, v.speaking], [1, false]); assert.ok(v.rendus.includes('carnet-miroir'));
}));
test('carnet, voix coupées : pas de bouton qui ne ferait rien', () => dom(async (env) => { const t = await carnet(env, parole({ on: false })); t.sheets.open('notebook'); assert.equal(bouton(t.root, 'Relire').hidden, true); }));

test('lendemain : la phrase est dite, la lumière attend la fin de la voix, sans dépasser une limite', () => dom(async (env) => {
  const { NEXTDAY_MS, createNextDay } = await S('ui/nextday.js'); const lire = NEXTDAY_MS.fall + NEXTDAY_MS.read; for (const dure of [300, 100000]) {
    const timers = fakeTimers(); const v = parole(); let fini = 0; const root = env.doc.createElement('div'); const j = createNextDay({ root, speech: v, timers, win: env.win ?? globalThis.window, onDone: () => { fini += 1; } }); j.play(); timers.run(NEXTDAY_MS.fall + 10); assert.equal(v.dite, 'intro-next'); timers.run(NEXTDAY_MS.read); assert.equal(j.rising, false, 'elle parle encore'); if (dure < 1000) { timers.run(dure); v.speaking = false; timers.run(130); assert.equal(j.rising, true); } timers.run(lire + 4000); assert.equal(fini, 1);
  }
}));

test('réglages : volume des voix et voix coupées, bornés, gardés, dans l’onglet Son ; une ancienne sauvegarde de réglages reste bonne', async () => {
  const { DEFAULT_SETTINGS, sanitizeSettings, updateSetting } = await S('fp/settings.js'); const { SETTINGS_TABS } = await S('fp/pause-menu.js'); assert.deepEqual([DEFAULT_SETTINGS.voices, DEFAULT_SETTINGS.voice], [true, 1]); const vieux = sanitizeSettings({ volume: 0.5 }); assert.deepEqual([vieux.volume, vieux.voices, vieux.voice], [0.5, true, 1]);
  assert.equal(updateSetting(DEFAULT_SETTINGS, 'voice', 7).voice, 1); assert.equal(updateSetting(DEFAULT_SETTINGS, 'voice', 0.4).voice, 0.4); assert.equal(updateSetting(DEFAULT_SETTINGS, 'voices', false).voices, false); assert.equal(sanitizeSettings({ voices: 'non', voice: 'fort' }).voices, true); if (SETTINGS_TABS) assert.deepEqual([...SETTINGS_TABS.find((x) => x.id === 'sound').items], ['volume', 'voices', 'voice']);
});

test('clochette : sous le drap au début, puis visée des deux côtés du comptoir ; E la fait sonner sans rien changer à la partie', async () => {
  const { Game } = await S('game.js'); const { aimAt, aimTargets } = await S('sim/reach.js'); const { BELL, COUNTER } = await S('sim/geometry.js'); const { bellSpot } = await S('fp/layout.js'); const { promptFor } = await S('fp/prompts.js'); const vise = (g) => aimTargets(g.state).find((t) => t.kind === 'bell');
  const g = Game.fresh({ dev: true }); assert.equal(vise(g), undefined, 'elle est sous le drap'); g.interact('curtain'); g.interact('breaker'); menage(g); assert.ok(vise(g)); const l = bellSpot({ counter: COUNTER }); assert.ok(Math.hypot(l.x - BELL.x, l.z - BELL.z) < 0.02, 'là où est l’objet');
  for (const x of [COUNTER.x0 - 0.5, COUNTER.x1 + 0.6]) { const oeil = { x, y: 1.65, z: BELL.z }; const d = { x: BELL.x - x, y: BELL.y - 1.65, z: BELL.z - oeil.z }; const n = Math.hypot(d.x, d.y, d.z); const vu = aimAt(g.state, oeil, { x: d.x / n, y: d.y / n, z: d.z / n }); assert.equal((vu?.target ?? vu)?.kind, 'bell', `depuis x = ${x.toFixed(2)}`); }
  const avant = g.serialize(); for (let i = 0; i < 25; i += 1) assert.deepEqual(g.interactAt('bell', { x: COUNTER.x1 + 0.6, z: BELL.z }), { ok: true, message: '', open: 'bell' }); assert.equal(typeof avant === 'string' ? g.serialize() === avant : JSON.stringify(g.serialize()) === JSON.stringify(avant), true, 'aucun effet sur la partie'); assert.equal(g.interactAt('bell', { x: 12, z: 9 }).code, 'too_far'); assert.match(JSON.stringify(promptFor(vise(g))), /Faire sonner la clochette/);
});

test('clochette : au comptoir, viser la caisse ou un client marche comme avant', async () => {
  const { state } = await etatApresQ03().then((r) => (r.state ? r : { state: r })); const { aimTargets } = await S('sim/reach.js'); const { BELL } = await S('sim/geometry.js'); const cibles = aimTargets(state); assert.ok(cibles.some((t) => t.kind === 'counter')); assert.equal(cibles.filter((t) => t.kind === 'bell').length, 1); assert.ok(BELL.r <= 0.07, 'une petite cible : elle ne vole pas le comptoir');
});
