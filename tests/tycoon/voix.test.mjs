// Voix et vrais bruits : fichiers à la demande (fp/samples.js), voix (fp/speech.js), sorties du mixage (fp/audio.js), minutage de l'intro.
// Personne n'écoute un test : on compte les demandes, les nœuds et les niveaux. Le mixage rendu de l'intro se mesure à part, dans un navigateur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';
import { fakeTimers } from './helpers/fake-dom.mjs';

const RACINE = fileURLToPath(new URL('../../', import.meta.url)); const ASSETS = join(RACINE, 'static/jeux/gym-tycoon/assets'); const JS = join(RACINE, 'static/jeux/gym-tycoon/js');
const { fichiers } = JSON.parse(readFileSync(join(RACINE, 'tools/voix/manifeste.json'), 'utf8')); const fiche = (f) => fichiers.find((x) => x.fichier === `assets/${f}.mp3`);
const laisse = async (n = 12) => { for (let i = 0; i < n; i += 1) await Promise.resolve(); };
const reponse = (nom) => ({ ok: true, arrayBuffer: async () => Object.assign(new ArrayBuffer(8), { nom }) });

// Un contexte qui sait décoder : la durée vient du manifeste. absents : fichiers introuvables ; panne : le réseau est tombé.
class Decodeur extends FakeAudioContext { decodes = 0; async decodeAudioData() { this.decodes += 1; return { duration: 2, length: 96000, sampleRate: 48000, numberOfChannels: 1 }; } }
async function banc({ absents = [], panne = false, volume = 0.8 } = {}) {
  const { createSamples } = await S('fp/samples.js'); const { createAudio } = await S('fp/audio.js'); const timers = fakeTimers(); const demandes = []; const ctx = new Decodeur();
  const samples = createSamples({ base: '', fetchFile: async (url) => { demandes.push(url.replace('.mp3', '')); if (panne) throw new TypeError('réseau'); return absents.some((a) => url.startsWith(a)) ? { ok: false } : reponse(url); } });
  const audio = createAudio({ createContext: () => ctx, volume, random: () => 0.5, timers, samples }); const lus = () => ctx.nodes.filter((n) => n.kind === 'buffer' && n.buffer?.length === 96000);
  return { audio, samples, ctx, demandes, timers, lus, maitre: () => ctx.nodes.find((n) => n.kind === 'gain') };
}

test('fichiers : rien n’est demandé au chargement ; lus d’avance avant le premier geste, décodés après', async () => {
  const b = await banc(); await laisse(); assert.deepEqual(b.demandes, []); b.audio.speech.preload(['intro-01-louise']); await laisse(); assert.deepEqual([b.demandes, b.ctx.decodes], [['voix/intro-01-louise'], 0]);
  b.audio.unlock(); await laisse(40); assert.ok(b.samples.get('voix/intro-01-louise')); const { DAILY } = await S('fp/samples.js'); assert.deepEqual([...b.demandes].sort(), ['voix/intro-01-louise', ...DAILY].sort(), 'une seule demande par fichier'); assert.equal(b.ctx.decodes, b.demandes.length);
  b.samples.forget(['voix/intro-01-louise']); assert.equal(b.samples.get('voix/intro-01-louise'), null);
});

test('fichiers : absents ou réseau tombé, le son synthétisé joue, aucune erreur, et on n’insiste pas', async () => {
  for (const o of [{ absents: ['sons/', 'voix/'] }, { panne: true }]) {
    const b = await banc(o); b.audio.unlock(); await laisse(40); const avant = b.ctx.count('oscillator'); assert.equal(b.audio.play('bell'), true); assert.ok(b.ctx.count('oscillator') > avant, 'la recette de synthèse'); assert.equal(b.lus().length, 0); let fini = 0;
    for (let i = 0; i < 6; i += 1) { b.audio.speech.say('intro-next', { onEnd: () => { fini += 1; } }); await laisse(40); } assert.equal(fini, 6, 'l’appelant continue'); assert.equal(b.audio.speech.speaking, false); assert.equal(b.demandes.filter((d) => d === 'voix/intro-next').length, 2);
  }
});

test('fichiers : chaque son et chaque voix cités existent, sont au manifeste, et aucun n’est oublié', async () => {
  const { BEDS, TAKES } = await S('fp/samples.js'); const { LINES, VOICES } = await S('data/intro.js'); const { CALL_VOICES, callVoices, pageVoice } = await S('data/voices.js'); const { PAGES } = await S('data/notebook.js');
  const voix = [...LINES.map((l) => l.voice).filter(Boolean), ...Object.values(VOICES), ...Object.keys(CALL_VOICES).flatMap((id) => callVoices(id)), ...PAGES.map((p) => pageVoice(p.id))].map((v) => `voix/${v}`); const sons = [...Object.values(TAKES).map((t) => t.file), ...Object.values(BEDS)]; const cites = new Set([...voix, ...sons]);
  for (const f of cites) { assert.ok(existsSync(join(ASSETS, `${f}.mp3`)), f); assert.ok(fiche(f), `${f} au manifeste`); }
  for (const d of ['voix', 'sons']) for (const f of readdirSync(join(ASSETS, d))) assert.ok(cites.has(`${d}/${f.replace('.mp3', '')}`), `${d}/${f} ne sert à rien`);
  for (const [nom, t] of Object.entries(TAKES)) { const { duree_s: d } = fiche(t.file); for (const c of t.cuts ?? []) assert.ok(c.from + c.length <= d + 0.05, `${nom} : un morceau sort du fichier`); } assert.deepEqual([callVoices('constructor'), callVoices(null), callVoices('marc_axial', 'ok')], [[], [], []]);
});

// Le texte entendu est celui qu'on lit : à la ponctuation, aux guillemets et au prénom près.
const mots = (t) => t.replace(/\{toi\}/g, '').replace(/\[[^\]]*\]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().toLowerCase();
test('voix : elles disent exactement le texte affiché', async () => {
  const { COPY, LINES, VOICES } = await S('data/intro.js'); const { CALLS } = await S('data/calls.js'); const { CALL_VOICES } = await S('data/voices.js'); const dit = (v) => mots(fiche(`voix/${v}`).texte); const vaut = (v, t) => assert.equal(dit(v), mots(t), v);
  for (const l of LINES.filter((x) => x.voice)) vaut(l.voice, l.text); assert.ok(LINES.filter((l) => l.who).every((l) => l.voice), 'toute parole de l’intro a sa voix'); vaut(VOICES.skipped, COPY.skipped); vaut(VOICES.next, [COPY.next].flat().join(' ')); assert.ok(mots(COPY.keys).includes(dit(VOICES.keys)), 'le mot de Marc');
  for (const [id, c] of Object.entries(CALLS)) { const v = CALL_VOICES[id]; assert.equal(v.lines.length, c.lines.length, id); c.lines.forEach((t, i) => vaut(v.lines[i], t)); for (const a of c.answers) { assert.equal((v[a.id] ?? []).length, a.reply.length, `${id} ${a.id}`); a.reply.forEach((t, i) => vaut(v[a.id][i], t)); } }
});

test('voix : une à la fois, le reste baisse et revient, couper se fait net et ne rappelle personne', async () => {
  const b = await banc(); b.audio.unlock(); await laisse(40); b.audio.speech.preload(['a', 'b']); await laisse(40); const plein = b.maitre().gain.value; const fins = [];
  const a = b.audio.speech.say('a', { onEnd: () => fins.push('a') }); const [prise] = b.lus().slice(-1); assert.equal(b.maitre().gain.value, plein * 0.5, '−6 dB sous la voix'); assert.equal(a.duration, 2);
  const c = b.audio.speech.say('b', { at: { x: 1, y: 1.6, z: 2 }, behind: true, onEnd: () => fins.push('b') }); assert.deepEqual([a.active, c.active], [false, true]); assert.ok(prise.stopped < 0.1, 'la première se tait'); prise.end(); assert.deepEqual(fins, []); assert.equal(b.maitre().gain.value, plein * 0.5);
  b.lus().slice(-1)[0].end(); assert.deepEqual([fins, c.active, b.audio.speech.speaking, b.maitre().gain.value], [['b'], false, false, plein]);
  b.audio.speech.say('a', { onEnd: () => fins.push('a') }); b.audio.speech.hush(0.02); assert.deepEqual([b.audio.speech.speaking, b.maitre().gain.value, fins], [false, plein, ['b']]);
});

test('voix : une suite s’enchaîne avec un silence, et s’arrête d’un coup', async () => {
  const b = await banc(); b.audio.unlock(); await laisse(40); const { speech } = b.audio; speech.preload(['a', 'b', 'c']); await laisse(40); const rangs = []; let fin = 0; const suite = (o = {}) => speech.recite(['a', 'b', 'c'], { onLine: (i) => rangs.push(i), onEnd: () => { fin += 1; }, ...o });
  suite({ lead: 0.5 }); b.timers.run(400); assert.deepEqual(rangs, []); b.timers.run(200); assert.deepEqual(rangs, [0]); for (const i of [1, 2]) { b.lus().slice(-1)[0].end(); assert.equal(speech.speaking, false, 'il reprend son souffle'); b.timers.run(400); assert.deepEqual(rangs.at(-1), i); } b.lus().slice(-1)[0].end(); b.timers.run(1); assert.equal(fin, 1);
  rangs.length = 0; suite(); b.lus().slice(-1)[0].end(); speech.hush(); b.timers.run(5000); assert.deepEqual([rangs, fin], [[0], 1], 'coupée entre deux répliques : la suivante ne part pas');
});

test('voix coupées, ou à zéro : rien n’est lu ni joué, et tout continue', async () => {
  for (const reglage of [{ on: false, volume: 1 }, { on: true, volume: 0 }]) {
    const b = await banc(); b.audio.setVoice(reglage); b.audio.unlock(); await laisse(40); const deja = b.demandes.length; let fin = 0; b.audio.speech.preload(['a']); b.audio.speech.recite(['a', 'b'], { lead: 1, onEnd: () => { fin += 1; } }); b.audio.speech.say('a', { onEnd: () => { fin += 1; } }); b.timers.run(1); await laisse(); assert.deepEqual([fin, b.demandes.length, b.lus().length, b.audio.speech.on], [2, deja, 0, false]);
  }
  const b = await banc(); b.audio.unlock(); await laisse(40); b.audio.speech.preload(['a']); await laisse(40); b.audio.speech.say('a'); b.audio.setVoice({ on: false }); assert.equal(b.audio.speech.speaking, false, 'coupées en pleine phrase');
});

test('voix : un fichier trop lent n’arrête personne', async () => {
  const { createSpeech } = await S('fp/speech.js'); const timers = fakeTimers(); const ctx = new Decodeur(); let fin = 0; const s = createSpeech({ timers, engine: () => ({ ctx, into: ctx.destination }), samples: { get: () => null, load: () => new Promise(() => {}), preload() {} } });
  s.say('a', { onEnd: () => { fin += 1; } }); timers.run(1100); assert.deepEqual([fin, s.speaking], [0, true]); timers.run(200); assert.deepEqual([fin, s.speaking], [1, false]);
});

test('clochette et téléphone : au-dessus du mixage, ni étouffés quand le temps file ni baissés sous une voix ; portée de toute la salle', async () => {
  const b = await banc(); b.audio.unlock(); await laisse(40); b.audio.soften(true); b.audio.play('bell', { at: { x: 5, y: 1.1, z: 2 } }); const son = b.lus().slice(-1)[0]; assert.equal(b.ctx.reaches(son), true); assert.equal(b.ctx.reaches(son, b.maitre()), false, 'hors du filtre et de la baisse');
  const p = b.ctx.nodes.filter((n) => n.kind === 'panner').slice(-1)[0]; assert.ok(p.refDistance >= 5); const { ROOM } = await S('sim/geometry.js'); const loin = Math.hypot(ROOM.width ?? 15, ROOM.depth ?? 12); assert.ok(p.refDistance / (p.refDistance + (Math.max(loin, p.refDistance) - p.refDistance)) > 0.2, 'à l’autre bout, il en reste plus d’un cinquième');
  b.audio.play('step_rubber'); const pas = b.ctx.nodes.filter((n) => n.kind === 'buffer').slice(-1)[0]; assert.equal(b.ctx.reaches(pas, b.maitre()), true);
});

test('intro : chaque voix tient dans son temps ; sinon l’horloge attend la fin avant la phrase suivante', async () => {
  const { LINES } = await S('data/intro.js'); const I = await S('fp/intro.js'); const dites = LINES.filter((l) => l.voice); dites.forEach((l, i) => { const fin = l.t + fiche(`voix/${l.voice}`).duree_s; if (dites[i + 1]) assert.ok(fin + 0.2 < dites[i + 1].t, `${l.voice} chevauche la suivante`); });
  let c = { ...I.START, t: 23 }; const suivante = I.nextLine(23); for (let i = 0; i < 300; i += 1) c = I.tick(c, 0.05, { until: suivante - 1e-4 }); assert.ok(c.t < suivante && c.t > suivante - 0.01, 'retenue juste avant'); assert.ok(I.tick(c, 0.05, {}).t > suivante);
});

test('intro : la rue s’étouffe quand le rideau tombe, le souffle se retient, la salle reste seule', async () => {
  const { bedsAt, breathAt, fallAt, holdsBreath, END } = await S('fp/intro.js'); const n = (t) => bedsAt(t).night; assert.ok(n(10) > n(21) && n(21) > n(31.5) * 2, 'la rue recule, puis tombe à la bousculade'); assert.equal(n(58.3), 0); assert.ok(bedsAt(57).hushed > bedsAt(58.5).hushed * 3, 'un creux net quand le rideau touche le sol');
  const fin = bedsAt(END - 1); assert.ok(fin.still > fin.hushed * 5 && fin.night === 0); assert.deepEqual([57, 58.5, 61, 64].map(holdsBreath), [false, true, false, true]); assert.ok(breathAt(58.5), 'il respire encore, il se retient'); assert.equal(fallAt(50), null); assert.ok(fallAt(57) > 1 && fallAt(58.2) > fallAt(57)); assert.equal(fallAt(58.4), null);
});

test('poids : les voix et les bruits restent hors du départ ; ceux de tous les jours tiennent dans 250 Ko', async () => {
  const { DAILY } = await S('fp/samples.js'); assert.ok(DAILY.reduce((s, f) => s + statSync(join(ASSETS, `${f}.mp3`)).size, 0) < 250 * 1024); const page = readFileSync(join(JS, '../index.html'), 'utf8'); assert.doesNotMatch(page, /assets\/(voix|sons)/);
  for (const f of readdirSync(join(JS, 'ui')).filter((x) => x.startsWith('assets-'))) assert.doesNotMatch(readFileSync(join(JS, 'ui', f), 'utf8'), /'(voix|sons)\//, f);
});
