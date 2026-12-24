// J1c, constat UX-B19 : pensées, avis et écritures en bon français, lus en grand dans les fenêtres Avis et Finances. Chaque équipement
// a ses formes accordées ; aucune tournure en « (e) » ni « (s) ». Seuls les textes changent : ni règle, ni tirage, ni solde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, firstEvening } from './helpers.mjs';

const T = () => S('data/texts.js');
const besoins = ['bench', 'run', 'bike', 'dumbbells', 'carry', 'kettlebells', 'rower', 'wc', 'locker', 'lat', 'chest', 'legs', 'pull'];
// Fautes à ne jamais lire, quel que soit l'équipement et l'attente.
const FAUTES = [/\((?:e|s|es)\)/, /\{|\}/, /\bde un\b|\bde une\b|\bde des\b|\bde le\b|\bde les\b|\bà le\b|\bde [aeéiou]|\bde h/i, /\b[01] minutes\b/, /undefined|null/, /\s{2,}/, /\b(?:sont|étaient) (?:libre|prise?|occupée?)\b(?<!pris)/, /\b(?:est|était) (?:libres|prises|occupée?s)\b/, /[^.!?…»]$/];

test('formes accordées : chaque équipement a les siennes', async () => {
  const { needWords, NEED_LABEL } = await T(); assert.deepEqual(Object.keys(NEED_LABEL).sort(), [...besoins].sort());
  assert.deepEqual({ ...needWords('run') }, { le: 'le tapis de course', Le: 'Le tapis de course', un: 'un tapis de course', de: 'de tapis de course', est: 'est', libre: 'libre', pris: 'pris', occupe: 'était occupé', sport: 'de course' });
  assert.deepEqual([needWords('dumbbells').de, needWords('dumbbells').occupe, needWords('lat').pris, needWords('kettlebells').est], ['d’haltères', 'étaient occupés', 'prise', 'sont']);
  assert.equal(needWords('inconnu').le, 'cet équipement', 'référence inconnue : phrase entière quand même'); assert.equal(needWords(undefined).Le, 'Cet équipement');
});

test('attente : un chiffre à partir de trois minutes seulement ; jamais « 1 minutes » ni « 1 minute, c’est trop »', async () => {
  const { waitText } = await T(); assert.deepEqual([0, 1, 2, NaN].map(waitText), Array(4).fill('Trop long pour moi.'));
  assert.deepEqual([3, 8].map(waitText), ['3 minutes d’attente, c’est trop.', '8 minutes d’attente, c’est trop.']);
});

test('pensées et avis : une phrase correcte pour chaque équipement, avec majuscule et point', async () => {
  const { THOUGHTS, REVIEWS, needWords, phrase } = await T();
  for (const table of [THOUGHTS, REVIEWS]) for (const [cause, list] of Object.entries(table)) for (const tpl of list) for (const need of besoins) for (const min of [0, 1, 8]) {
    const t = phrase(tpl, { need, min, dur: 20 }); assert.match(t, /^[A-ZÀÉÊÎÔ«]/, `${cause} : ${t}`); for (const f of FAUTES) assert.ok(!f.test(t), `${cause}, ${f} : ${t}`);
  }
  assert.ok(phrase(REVIEWS.MISSING[1], { need: 'run' }).startsWith('Pas de tapis de course.')); assert.equal(needWords('bench').Le, 'Le banc');
  assert.deepEqual([THOUGHTS.MISSING, THOUGHTS.FULL, THOUGHTS.BLOCKED, THOUGHTS.BROKEN, REVIEWS.MISSING, REVIEWS.FULL, REVIEWS.ALT, REVIEWS.OK].map((l) => l.length), [3, 3, 2, 2, 2, 2, 2, 2], 'même nombre de variantes : même tirage, même partie');
});

test('première soirée : avis et écritures se lisent sans faute ; soldes et tirages inchangés', async () => {
  const { state, day } = await firstEvening(); day.closeDay(state); const note = state.ledger.findLast((e) => e.type === 'consumables').note; assert.equal(note, '4 visites à 0,50\u00a0€');
  const avant = state.eventSeq; day.nextDay(state); assert.ok(state.eventSeq > avant); assert.ok(state.reviews.length > 0); for (const x of [...state.reviews, ...state.thoughts]) for (const f of FAUTES) assert.ok(!f.test(x.text), `${f} : ${x.text}`);
  assert.equal(state.cashCents, 38600);
  const une = await firstEvening({ sellTo: ['nora'] }); une.state.dayStats[1].entered = 1; une.day.closeDay(une.state); assert.equal(une.state.ledger.findLast((e) => e.type === 'consumables').note, '1 visite à 0,50\u00a0€');
});
