// Phrases des clients à l'écran : le temps réel de les lire, quelle que soit la vitesse du jeu (ui/bubbles.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const DT = 1 / 60; const COURTE = 'Pas de casier.'; const LONGUE = 'Bonne séance, mais aucun casier libre. J’ai gardé mon sac avec moi pendant tout l’entraînement.';
async function lecteur(o = {}) { const { createBubbles } = await S('ui/bubbles.js'); let ms = 0; const b = createBubbles({ now: () => ms, ...o }); return { b, image: (latest, t, x = {}) => { ms += DT * 1000; return b.frame(latest, { t, ...x }); } }; }
const th = (text, t = 0) => ({ visitId: 'v1', text, t });

for (const vitesse of [6, 48, 400]) test(`à ${vitesse} s de jeu par seconde : 4 s réelles au moins, plus pour une longue phrase, puis elle s’efface`, async () => {
  const duree = async (text) => { const { image } = await lecteur(); const latest = new Map([['v1', th(text)]]); let n = 0; while (image(latest, n * DT * vitesse).has('v1') && n < 5000) n += 1; return n * DT; };
  const courte = await duree(COURTE); const longue = await duree(LONGUE); assert.ok(courte >= 3.95 && courte < 4.2, `${courte}`); assert.ok(longue > 7 && longue < 10, `${longue}`);
});
test('deux phrases d’affilée : la première finit d’être lue avant la seconde ; en pause, le temps de lecture attend', async () => {
  const { b, image } = await lecteur(); const un = th('Un.'); const deux = th('Deux.', 3); image(new Map([['v1', un]]), 0); for (let k = 0; k < 120; k += 1) assert.equal(image(new Map([['v1', deux]]), 3).get('v1'), un);
  for (let k = 0; k < 600; k += 1) assert.equal(image(new Map([['v1', deux]]), 3, { stopped: true }).get('v1'), un); for (let k = 0; k < 130; k += 1) image(new Map([['v1', deux]]), 3); assert.equal(image(new Map([['v1', deux]]), 3).get('v1'), deux); assert.equal(b.unread('v1'), true);
});
test('partie rechargée : une vieille pensée ne revient pas ; un adieu reste jusqu’à la porte', async () => {
  const a = await lecteur(); assert.equal(a.image(new Map([['v1', th(COURTE)]]), 100).size, 0); const c = await lecteur({ stays: () => true }); const adieu = new Map([['v1', th(COURTE)]]); let r; for (let k = 0; k < 900; k += 1) r = c.image(adieu, 10); assert.equal(r.size, 1); assert.equal(c.b.unread('v1'), false, 'lue : le temps peut filer');
});
