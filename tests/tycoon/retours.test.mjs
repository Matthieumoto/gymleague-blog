// J1c, C5 : un message ne s'affiche que s'il apprend quelque chose. Liste des actions silencieuses, effet et son de chacune,
// montants qui bougent près de la caisse. Aucune règle de jeu : les messages de la simulation ne changent pas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';

const F = () => S('fp/feedback.js');
const SILENT = ['curtain', 'curtain_down', 'breaker', 'trolley', 'water', 'clean_wc', 'clean_sink', 'hours', 'ticket', 'leak_close', 'leak_clean', 'leak_open', 'buy', 'place', 'pickUp', 'sell', 'repair', 'paint', 'serve', 'intervene', 'readReview', 'closeCash', 'nextDay'];

test('actions silencieuses : la liste du cahier, exactement ; aucune phrase quand elles réussissent', async () => {
  const { SILENT_ACTIONS, feedbackFor } = await F();
  assert.deepEqual(Object.keys(SILENT_ACTIONS).sort(), [...SILENT].sort());
  for (const id of SILENT) {
    const f = feedbackFor(id, { ok: true, message: 'Le néon bat deux fois puis s’allume.' });
    assert.equal(f.text, null, id); assert.equal(f.heard, 'Le néon bat deux fois puis s’allume.', `${id} : lu par les lecteurs d’écran`);
  }
});

test('chaque interaction de la simulation est silencieuse et a un effet et un son', async () => {
  const { SILENT_ACTIONS } = await F(); const { INTERACTIONS } = await S('sim/interactions.js'); const { SOUNDS } = await S('fp/audio.js');
  for (const id of Object.keys(INTERACTIONS)) {
    const s = SILENT_ACTIONS[id]; assert.ok(s, id);
    assert.ok(['halo', 'check'].includes(s.effect), `${id} : effet`); assert.ok(Object.values(SOUNDS).includes(s.sound), `${id} : son ${s.sound}`);
  }
});

test('toujours dit : tout refus, une action inconnue, un message sans action', async () => {
  const { feedbackFor } = await F();
  for (const id of [...SILENT, 'inconnue', undefined]) {
    const f = feedbackFor(id, { ok: false, message: 'Ouvre d’abord l’arrivée d’eau.' });
    assert.deepEqual([f.text, f.tone, f.sound, f.effect], ['Ouvre d’abord l’arrivée d’eau.', 'refusal', 'refuse', null], String(id));
  }
  assert.deepEqual([feedbackFor('renewal', { ok: true, message: 'Inès reste : un mois de plus encaissé.' }).text, feedbackFor('renewal', { ok: true, message: 'x' }).tone], ['Inès reste : un mois de plus encaissé.', 'info']);
  assert.equal(feedbackFor(undefined, { message: 'Personne n’attend au comptoir.' }).text, 'Personne n’attend au comptoir.');
  assert.equal(feedbackFor('phone', { ok: false, code: 'not_here', message: 'Le téléphone sonne au bureau.' }).tone, 'phone', 'information, pas un refus');
  assert.equal(feedbackFor('phone', { ok: false, code: 'silent', message: 'Le téléphone ne sonne pas.' }).tone, 'phone');
});

test('rien à dire : résultat vide, action déjà faite, refus sans message', async () => {
  const { feedbackFor, NO_FEEDBACK } = await F();
  assert.equal(feedbackFor('breaker', null), NO_FEEDBACK); assert.equal(feedbackFor('breaker', { ok: true, message: '', noop: true }), NO_FEEDBACK);
  assert.equal(feedbackFor('x', { ok: true, message: '' }), NO_FEEDBACK); assert.equal(feedbackFor('x', { ok: false, message: '' }), NO_FEEDBACK);
});

test('essai proposé : la simulation ne dit rien, l’affichage le confirme', async () => {
  const { feedbackFor } = await F();
  assert.equal(feedbackFor('proposeTrial', { ok: true }).text, 'Essai prévu demain.');
  assert.equal(feedbackFor('proposeTrial', { ok: false, message: 'Un essai est déjà prévu.' }).text, 'Un essai est déjà prévu.');
});

test('déjà écrit dans le panneau : pas de second message, le son du refus reste', async () => {
  const { feedbackFor } = await F();
  const f = feedbackFor('serve', { ok: false, message: 'Rendu incorrect.' }, { written: true });
  assert.deepEqual([f.text, f.sound], [null, 'refuse']);
});

test('messages de la simulation inchangés : le courant rétabli parle encore, l’affichage se tait', async () => {
  const { feedbackFor } = await F(); const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true }); g.interact('curtain');
  const r = g.interact('breaker'); assert.equal(r.message, 'Le néon bat deux fois puis s’allume.');
  assert.equal(feedbackFor('breaker', r).text, null); assert.equal(feedbackFor('breaker', r).effect, 'halo');
  const h = await etatApresQ03(); const refus = h.buy('lat_pulldown_buy');
  assert.equal(refus.ok, false); assert.equal(feedbackFor('buy', refus).text, refus.message);
});

test('montants : signe, regroupement sous 400 ms, chiffre qui défile seulement à l’affichage', async () => {
  const { signedEur, mergeAmount, rollCents, AMOUNT } = await S('fp/amounts.js');
  const NB = '\u00a0';
  assert.equal(signedEur(4200), `+42,00${NB}€`); assert.equal(signedEur(-16000), `−160,00${NB}€`); assert.equal(signedEur(0), `0,00${NB}€`);
  const a = mergeAmount(null, 4200, 1000); assert.deepEqual([a.cents, a.at], [4200, 1000]);
  assert.equal(mergeAmount(a, 4200, 1000 + AMOUNT.mergeMs - 1).cents, 8400, 'montants proches additionnés');
  assert.equal(mergeAmount(a, -500, 1000 + AMOUNT.mergeMs + 1).cents, -500, 'plus tard : nouveau montant');
  assert.equal(mergeAmount(a, -4200, 1100).cents, 0);
  assert.equal(rollCents(1000, 2000, 0), 1000); assert.equal(rollCents(1000, 2000, 1), 2000); assert.equal(rollCents(1000, 2000, 7), 2000);
  const m = rollCents(1000, 2000, 0.5); assert.ok(Number.isInteger(m) && m > 1000 && m < 2000);
  assert.equal(rollCents(1000, 2000, Number.NaN), 2000);
});
