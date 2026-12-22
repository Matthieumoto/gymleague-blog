// Geste « retirer le drap » (ui/cleanctl.js) sur un rendu au tissu simulé : E prend l'étoffe, le maintien la tire, relâcher la laisse
// retomber ; le son suit la vitesse réelle du tissu. La règle (sim/renov.js, puis Game.cleanZone) reste la seule à décider que c'est fait.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { FakeAudioContext } from './helpers/fake-audio.mjs';
import { banc, fauxJeu } from './helpers/faux-menage.mjs';

const ID = 'sheet_counter'; const OEIL = { x: 5.3, y: 1.65, z: 2.4 }; const DRAP = { x: 3.6, y: 1.1, z: 2.2 }; const VISE = { id: ID, kind: 'renov' };
async function setup() {
  const jeu = await fauxJeu(); const b = await banc({ jeu });
  return { ...b, jeu, id: ID, images: (n, target = VISE) => { for (let k = 0; k < n; k += 1) b.image(OEIL, DRAP, target); }, prises: () => b.note.draps.filter((d) => typeof d === 'string'), tires: () => b.note.draps.filter(Array.isArray).map((d) => d[1]) };
}

test('geste : E prend l’étoffe, le maintien la tire de 0 à 1, la fin du maintien retire le drap au même instant', async () => {
  const { DRAPE_HOLD_SEC } = await S('sim/renov.js'); const { ctl, note, jeu, images, prises, tires } = await setup();
  assert.equal(ctl.begin('renov', ID), true); assert.deepEqual(prises(), ['prend']); images(Math.ceil(DRAPE_HOLD_SEC * 60) + 2);
  assert.ok(tires().every((p, k, l) => k === 0 || p > l[k - 1]), 'la main avance toujours'); assert.ok(tires().at(-1) > 0.95 && tires().at(-1) <= 1, `jusqu’au bout (${tires().at(-1)})`);
  assert.deepEqual(jeu.appels, [['cleanZone', ID, 100]], 'une seule commande'); assert.deepEqual([prises(), note.finies], [['prend'], [ID]], 'retiré une seule fois, sans être lâché avant');
});

test('geste : étoffe en main, tourner la tête ou reculer n’annule pas ; relâcher laisse retomber, on peut reprendre', async () => {
  const { ctl, note, tissu, jeu, images, prises, tires } = await setup();
  ctl.begin('renov', ID); images(5); images(15, null); assert.equal(ctl.holding, true, 'on tient toujours le drap');
  ctl.end(); assert.deepEqual([ctl.holding, tissu.holding, jeu.percent[ID], note.hold.at(-1)], [false, false, 0, null]); const n = tires().length;
  ctl.begin('renov', ID); images(200, null); assert.equal(jeu.percent[ID], 100); assert.deepEqual(prises(), ['prend', 'lache', 'prend']);
  assert.ok(tires()[n] < 0.05, 'la règle repart de zéro : la main aussi');
});

test('lâcher E : avant 52 %, le drap retombe et reste à retirer ; après, le geste est fait ; un second relâchement ne fait rien', async () => {
  const { DRAPE_HOLD_SEC, DRAPE_COMMIT } = await S('sim/renov.js'); assert.ok(DRAPE_COMMIT > 0.5 && DRAPE_COMMIT < 0.6);
  for (const part of [0.3, 0.4, 0.5, DRAPE_COMMIT - 0.02, 0.56, 0.6, 0.75, 0.95]) {
    const { ctl, note, tissu, jeu, images, prises } = await setup(); ctl.begin('renov', ID); images(Math.floor(part * DRAPE_HOLD_SEC * 60)); ctl.end(); const fait = part > DRAPE_COMMIT;
    assert.deepEqual([jeu.percent[ID], ctl.holding, tissu.holding, note.hold.at(-1)], [fait ? 100 : 0, false, false, null], `lâché à ${part}`);
    assert.deepEqual([prises(), note.finies], fait ? [['prend'], [ID]] : [['prend', 'lache'], []], `lâché à ${part}`);
    ctl.end(); assert.equal(jeu.appels.length, fait ? 1 : 0);
  }
});

test('drap lâché tôt mais tombé tout entier (on reculait) : l’objet est nu, il n’y a plus de drap à retirer', async () => {
  const { ctl, tissu, jeu, images, note } = await setup(); ctl.begin('renov', ID); images(30); ctl.end(); images(1); assert.equal(jeu.percent[ID], 0, 'encore sur le comptoir');
  tissu.bare = true; images(1); assert.deepEqual(jeu.appels, [['cleanZone', ID, 100]]); assert.deepEqual(note.finies, [ID]); images(5); assert.equal(jeu.appels.length, 1, 'une seule fois');
});

test('drap lâché puis repris : rien n’est décidé pendant qu’on le tient', async () => {
  const { ctl, tissu, jeu, images } = await setup(); ctl.begin('renov', ID); images(20); ctl.end(); ctl.begin('renov', ID); tissu.bare = true; images(3); assert.equal(jeu.appels.length, 0); ctl.end(); images(1); assert.equal(jeu.percent[ID], 100);
});

test('son : le glissement du drap suit la vitesse réelle du tissu, et se tait quand il dort', async () => {
  const { ctl, note, tissu, images } = await setup(); const drap = () => note.boucles.find((b) => b.n === 'sheet'); images(1); assert.equal(drap(), undefined, 'drap immobile : silence');
  ctl.begin('renov', ID); tissu.clothSpeed = 0.6; images(1); tissu.clothSpeed = 1.6; images(1); assert.equal(note.boucles.length, 1); assert.ok(drap().niveaux.at(-1) > 0.8 && drap().niveaux.at(-1) <= 1, 'plus vite, plus fort');
  images(200); assert.deepEqual(note.sons.map(([n]) => n), ['note'], 'pas de second son de drap plaqué par-dessus : la note de fin seulement');
  tissu.clothSpeed = 0.02; tissu.moving = true; images(1, null); assert.equal(drap().niveaux.at(-1), 0, 'presque immobile : inaudible'); tissu.clothSpeed = 0; images(1, null); assert.equal(drap().arretee, true);
  tissu.clothSpeed = 1; const b = await setup(); b.ctl.begin('renov', ID); b.tissu.clothSpeed = 1; b.images(1); b.ctl.dispose(); assert.equal(b.note.boucles.at(-1).arretee, true, 'dispose coupe le son');
});

test('boucle « drap » : souffle de tissu synthétisé, relié à la sortie, plus aigu et plus fort quand le tissu va vite ; arrêtée', async () => {
  const { createAudio, LOOPS, CAPTIONS } = await S('fp/audio.js');
  assert.equal(CAPTIONS[LOOPS.SHEET], 'Le drap glisse');
  let ctx = null; const captions = [];
  const audio = createAudio({ createContext: () => { ctx = new FakeAudioContext(); return ctx; }, onCaption: (c) => captions.push(c), random: () => 0.4 });
  audio.unlock();
  const slide = audio.loop(LOOPS.SHEET, { at: { x: 10, y: 0.5, z: 9 }, intensity: 0.2 });
  assert.match(captions.at(-1).text, /^Le drap glisse/);
  const src = ctx.nodes.filter((n) => n.kind === 'buffer'); const gains = ctx.nodes.filter((n) => n.kind === 'gain'); const band = ctx.nodes.find((n) => n.kind === 'filter' && n.type === 'bandpass');
  assert.ok(src.length >= 1 && src.every((s) => s.loop && ctx.reaches(s)));
  const level = () => Math.max(...gains.slice(1).map((g) => g.gain.value)); const low = level(); const freq = band.frequency.value;
  slide.set(1);
  assert.ok(level() > low); assert.ok(band.frequency.value > freq);
  slide.stop();
  assert.equal(slide.active, false); assert.ok(src.every((s) => s.stopped > s.started));
});
