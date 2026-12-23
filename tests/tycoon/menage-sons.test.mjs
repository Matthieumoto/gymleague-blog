// J3a : sons du ménage (fp/sounds-clean.js), avec un faux AudioContext. Notes qui montent, accords, boucles de frottement, sous-titres.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';

const A = () => S('fp/audio.js'); const NEUFS = Object.freeze(['note', 'chord', 'room_clean', 'reveal', 'web']);
async function monte() { const { createAudio } = await A(); const ctx = new FakeAudioContext(); const lus = []; const audio = createAudio({ createContext: () => ctx, onCaption: (c) => lus.push(c), random: () => 0.5 }); audio.unlock(); return { audio, ctx, lus, joue: (nom, o) => { const n = ctx.nodes.length; audio.play(nom, o); return ctx.nodes.slice(n); } }; }
const hautes = (noeuds) => noeuds.filter((n) => n.kind === 'oscillator').map((n) => n.frequency.value);

test('quinze notes, chacune plus haute que la précédente, de do 4 à la 6 ; un rang hors gamme est ramené', async () => {
  const { noteHz, RANKS } = await S('fp/sounds-clean.js'); const l = Array.from({ length: RANKS }, (_, k) => noteHz(k)); assert.equal(RANKS, (await S('data/renov.js')).ZONES.length); for (let k = 1; k < l.length; k += 1) assert.ok(l[k] > l[k - 1] * 1.1); assert.ok(Math.abs(l[0] - 261.63) < 0.01); assert.ok(Math.abs(l[14] - 1760) < 1); assert.equal(noteHz(99), l[14]); assert.equal(noteHz(-3), l[0]); assert.equal(noteHz(undefined), l[0]);
  const { joue } = await monte(); assert.ok(Math.min(...hautes(joue('note', { note: 6 }))) > Math.min(...hautes(joue('note', { note: 5 }))), 'le rang donné arrive jusqu’au son');
});

test('dernière pièce : un accord de quatre notes ; salle entière : un accord plus large ; tous reliés à la sortie et arrêtés', async () => {
  const { joue, ctx } = await monte(); const graves = (n) => new Set(hautes(n).filter((f, i, l) => i % 3 === 0).map((f) => Math.round(f))); const [c, s] = [graves(joue('chord')), graves(joue('room_clean'))]; assert.equal(c.size, 4); assert.ok(s.size > c.size && Math.min(...s) < Math.min(...c)); for (const n of ctx.nodes.filter((x) => ['oscillator', 'buffer'].includes(x.kind))) assert.ok(n.started !== null && n.stopped > n.started);
});

test('miroir découvert : 1,4 s où l’on n’entend qu’un souffle, puis deux notes sans attaque', async () => {
  const { joue, ctx } = await monte(); const n = joue('reveal').filter((x) => x.kind === 'oscillator'); assert.ok(Math.min(...n.map((x) => x.started)) >= ctx.currentTime + 1.4); assert.equal(new Set(n.map((x) => x.started)).size, 2);
});

test('balai et chiffon sur la vitre : boucles réglées sur la vitesse, coupées net au relâchement', async () => {
  const { LOOPS } = await A(); assert.equal(LOOPS.BROOM, 'broom'); assert.equal(LOOPS.GLASS, 'glass'); for (const nom of ['broom', 'glass']) { const { audio, ctx } = await monte(); const b = audio.loop(nom, { at: { x: 5, y: 0, z: 5 }, intensity: 0.2 }); const niveaux = () => ctx.nodes.filter((n) => n.kind === 'gain').flatMap((n) => n.gain.events.filter((e) => e[0] === 'target').map((e) => e[1])); b.set(1); const fort = Math.max(...niveaux()); assert.ok(fort > 0.05 && fort < 0.4, nom); b.move({ x: 6, y: 0, z: 5 }); b.stop(); assert.equal(b.active, false); assert.ok(ctx.nodes.filter((n) => ['buffer', 'oscillator'].includes(n.kind)).every((n) => n.stopped !== null)); }
});

test('sous-titres : chaque son a le sien, sans point d’exclamation ni moquerie ; les frottements sont mineurs', async () => {
  const { CAPTIONS } = await A(); const { audio, lus } = await monte(); for (const n of [...NEUFS, 'broom', 'glass']) { assert.ok(CAPTIONS[n]?.length > 5, n); assert.doesNotMatch(CAPTIONS[n], /[!?]/); } audio.play('note', { note: 3 }); audio.loop('broom'); assert.deepEqual(lus.map((c) => c.minor), [false, true]);
});
