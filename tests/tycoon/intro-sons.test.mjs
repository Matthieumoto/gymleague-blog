// Sons de l'intro et du lendemain (contrat docs/jeux/J3B-HISTOIRE.md, H16, H42, H64) : notes sifflées, bruits courts, filtre de la rue, souffle du
// miroir. Aucun son n'est écouté ici : on vérifie ce qui se calcule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';

const NEUFS = Object.freeze(['pave', 'breath', 'whistle', 'sole', 'cloth', 'keys']);
async function monte() { const { createAudio } = await S('fp/audio.js'); const ctx = new FakeAudioContext({ state: 'running' }); const lus = []; const audio = createAudio({ createContext: () => ctx, onCaption: (c) => lus.push(c), random: () => 0.5 }); audio.unlock(); return { audio, ctx, lus, joue: (nom, o) => { const n = ctx.nodes.length; audio.play(nom, o); return ctx.nodes.slice(n); } }; }
const sources = (l) => l.filter((n) => ['oscillator', 'buffer'].includes(n.kind)); const tons = (l) => l.filter((n) => n.kind === 'oscillator');
const demis = (hz) => 12 * Math.log2(hz / 440);

test('trois notes : do dièse, fa dièse, fa, à leur durée ; deux notes : il reste suspendu en haut', async () => {
  const { joue } = await monte(); const trois = tons(joue('whistle', { note: 3 })); assert.deepEqual(trois.map((o) => o.frequency.events.find((e) => e[0] === 'exp')[1]), [1109, 1480, 1397]); const longs = trois.map((o) => o.stopped - o.started); assert.ok(longs[2] > longs[0] * 1.6); assert.ok(trois[1].started > trois[0].started + 0.15 && trois[2].started > trois[1].started + 0.15);
  const deux = tons(joue('whistle', { note: 2 })); assert.equal(deux.length, 2); assert.equal(deux[1].frequency.events.find((e) => e[0] === 'exp')[1], 1480); assert.ok(deux[1].stopped - deux[1].started > longs[1] * 1.5);
});

test('les notes sifflées ne sont ni celles du ménage, ni l’air de la moquerie des enfants', async () => {
  const { WHISTLE } = await S('fp/sounds-intro.js'); const { noteHz, RANKS } = await S('fp/sounds-clean.js'); const menage = new Set(Array.from({ length: RANKS }, (_, k) => ((Math.round(demis(noteHz(k))) % 12) + 12) % 12)); const notes = WHISTLE.map(([hz]) => Math.round(demis(hz)));
  assert.ok(!menage.has(((notes[0] % 12) + 12) % 12) && !menage.has(((notes[1] % 12) + 12) % 12)); assert.notDeepEqual([notes[1] - notes[0], notes[2] - notes[1]], [-3, 5], 'sol, mi, la, à aucune hauteur');
});

test('chaque bruit : court, relié à la sortie, arrêté, avec une légende sobre', async () => {
  const { CAPTIONS } = await S('fp/audio.js'); for (const nom of NEUFS) { const { joue, ctx } = await monte(); const l = joue(nom, { note: nom === 'whistle' ? 3 : 0.5 }); for (const n of sources(l)) { assert.ok(n.stopped > n.started && n.stopped - n.started < 1.3, nom); assert.ok(ctx.reaches(n), nom); } assert.ok(Math.max(...sources(l).map((n) => n.stopped)) < 2.2, nom); assert.ok(CAPTIONS[nom].length > 5); assert.doesNotMatch(CAPTIONS[nom], /[!?]/); assert.doesNotMatch(CAPTIONS[nom], /pleur|rire|essouffl|gros|lourd/i, nom); }
});

test('souffle : plus l’effort est grand, plus il est court et fort ; calme, il dure plus d’une seconde', async () => {
  const mesure = async (note) => { const { joue } = await monte(); const l = joue('breath', { note }); const s = sources(l); return { sec: Math.max(...s.map((n) => n.stopped)) - Math.min(...s.map((n) => n.started)), fort: Math.max(...l.filter((n) => n.kind === 'gain').flatMap((n) => n.gain.events.filter((e) => e[0] === 'linear').map((e) => e[1]))) }; }; const [calme, fuite] = [await mesure(0), await mesure(1)]; assert.ok(calme.sec > 1.3 && fuite.sec < 1.1); assert.ok(fuite.fort > calme.fort * 2);
});

test('miroir : un souffle dans le silence, puis les deux notes à 1,4 s', async () => {
  const { joue, ctx } = await monte(); const l = joue('reveal'); const air = l.filter((n) => n.kind === 'buffer'); assert.equal(air.length, 1, 'un seul souffle'); const notes = tons(l).map((n) => n.started); assert.ok(Math.abs(Math.min(...notes) - ctx.currentTime - 1.41) < 0.02); assert.ok(air[0].started > ctx.currentTime + 0.1 && air[0].stopped < Math.min(...notes), 'il finit avant la première note');
});

test('la rue s’étouffe : ses sons passent par un filtre, le reste non ; il se rouvre à la fin', async () => {
  const { audio, joue, ctx } = await monte(); const filtre = () => ctx.nodes.find((n) => n.kind === 'filter' && n.outputs.some((o) => o.kind === 'gain' && o.outputs.some((x) => x.kind === 'compressor'))); assert.equal(filtre(), undefined, 'créé seulement s’il sert'); audio.muffle(500); const dehors = joue('pave', { at: { x: 0, y: 0, z: -2 }, street: true }); const f = filtre(); assert.equal(f.frequency.value, 500); assert.ok(sources(dehors).every((n) => ctx.reaches(n, f)));
  const dedans = joue('breath', { note: 0.5 }); assert.ok(sources(dedans).every((n) => !ctx.reaches(n, f) && ctx.reaches(n))); audio.muffle(); assert.ok(f.frequency.value > 15000); audio.muffle(NaN); assert.ok(f.frequency.value > 15000);
});

test('pause : le son entier s’arrête et reprend ; sans contexte, rien ne casse', async () => {
  const { audio, ctx } = await monte(); const vus = []; ctx.suspend = () => { vus.push('arrêt'); return Promise.resolve(); }; ctx.resume = () => { vus.push('reprise'); return Promise.resolve(); }; audio.hold(true); audio.hold(false); assert.deepEqual(vus, ['arrêt', 'reprise']); const { createAudio } = await S('fp/audio.js'); const muet = createAudio({ createContext: () => { throw new Error('absent'); } }); muet.hold(true); muet.muffle(800);
});

test('fond de la rue : plus présent que derrière la vitrine, bien plus bas que les pas ; arrêté proprement', async () => {
  const { audio, ctx } = await monte(); const n = ctx.nodes.length; const b = audio.loop('outdoor', { intensity: 1, street: true }); const force = (l) => Math.max(...l.filter((x) => x.kind === 'gain').flatMap((x) => x.gain.events.filter((e) => e[0] === 'target').map((e) => e[1]))); const dehors = force(ctx.nodes.slice(n)); const m = ctx.nodes.length; audio.loop('street', { intensity: 1 }); assert.ok(dehors > force(ctx.nodes.slice(m)) * 1.5 && dehors < 0.12); b.set(0.3); b.stop(); assert.equal(b.active, false);
});
