import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const V = () => S('fp/view.js');
const P = () => S('fp/prompts.js');

test('vue : première personne au départ ; Tab bascule vers la vue plan et revient', async () => {
  const { INITIAL_VIEW, nextView, VIEWS } = await V();
  assert.equal(INITIAL_VIEW.view, VIEWS.FP);
  const plan = nextView(INITIAL_VIEW, 'toggle');
  assert.equal(plan.view, VIEWS.PLAN);
  assert.equal(nextView(plan, 'toggle').view, VIEWS.FP);
  assert.ok(Object.isFrozen(plan));
  assert.equal(nextView(plan, 'inconnu'), plan, 'évènement inconnu : état inchangé');
});

test('vue : poser une machine bascule en vue plan, puis revient en première personne', async () => {
  const { INITIAL_VIEW, nextView, VIEWS } = await V();
  const placing = nextView(INITIAL_VIEW, 'placeStart');
  assert.deepEqual({ ...placing }, { view: VIEWS.PLAN, returnTo: VIEWS.FP, placing: true });
  assert.equal(nextView(placing, 'toggle'), placing, 'Tab ne quitte pas la vue plan pendant une pose');
  const done = nextView(placing, 'placeEnd');
  assert.deepEqual({ ...done }, { view: VIEWS.FP, returnTo: null, placing: false });
});

test('vue : une pose lancée depuis la vue plan y reste', async () => {
  const { INITIAL_VIEW, nextView, VIEWS } = await V();
  const plan = nextView(INITIAL_VIEW, 'toggle');
  const placing = nextView(plan, 'placeStart');
  assert.deepEqual({ ...placing }, { view: VIEWS.PLAN, returnTo: null, placing: true });
  assert.deepEqual({ ...nextView(placing, 'placeEnd') }, { view: VIEWS.PLAN, returnTo: null, placing: false });
  assert.equal(nextView(plan, 'placeEnd'), plan, 'fin de pose sans pose : inchangé');
});

test('curseur : vue plan, feuille, pose ou fiche client (en première personne) libèrent la souris', async () => {
  const { wantsCursor } = await V();
  assert.equal(wantsCursor({ view: 'fp' }), false);
  assert.equal(wantsCursor({ view: 'plan' }), true);
  assert.equal(wantsCursor({ view: 'fp', sheet: 'pc' }), true);
  assert.equal(wantsCursor({ view: 'fp', placing: true }), true);
  assert.equal(wantsCursor({ view: 'fp', card: true }), true);
  assert.equal(wantsCursor({ view: 'fp', sheet: null, placing: false, card: false }), false);
});

test('curseur : action à envoyer à l’automate des entrées pour suivre l’écran voulu', async () => {
  const { cursorAction } = await V();
  assert.equal(cursorAction(false, true), 'openSheet');
  assert.equal(cursorAction(true, false), 'closeSheet');
  assert.equal(cursorAction(true, true), null);
  assert.equal(cursorAction(false, false), null);
});

test('Échap : ferme l’écran du dessus (pose, feuille fermable, fiche, vue plan), jamais une feuille qui attend une réponse', async () => {
  const { escapeTarget } = await V();
  assert.equal(escapeTarget({ view: 'plan', placing: true, sheet: null }), 'placing');
  assert.equal(escapeTarget({ view: 'fp', sheet: 'pc', sheetClosable: true, card: true }), 'sheet');
  assert.equal(escapeTarget({ view: 'fp', sheet: 'counter', sheetClosable: false, card: true }), null);
  assert.equal(escapeTarget({ view: 'fp', card: true }), 'card');
  assert.equal(escapeTarget({ view: 'plan' }), 'plan');
  assert.equal(escapeTarget({ view: 'fp' }), null);
});

test('invites : texte selon la cible visée', async () => {
  const { promptFor } = await P();
  assert.equal(promptFor(null), null);
  assert.deepEqual(promptFor({ kind: 'action', label: 'Lever le rideau à moitié' }), { text: 'Lever le rideau à moitié' });
  assert.equal(promptFor({ kind: 'pc', label: 'PC du bureau' }).text, 'Utiliser le PC du bureau');
  assert.equal(promptFor({ kind: 'counter', label: 'Comptoir' }, { counterBusy: true }).text, 'Servir le client au comptoir');
  assert.equal(promptFor({ kind: 'counter', label: 'Comptoir' }).text, 'Comptoir (personne n’attend)');
  assert.equal(promptFor({ kind: 'item', label: 'Banc bleu' }, { status: { tone: 'free', text: 'Libre' } }).text, 'Banc bleu, libre', 'J1c : l’état se lit dans l’invite, sans touche ni infobulle');
  assert.equal(promptFor({ kind: 'person', label: 'Nora' }).text, 'Voir la fiche de Nora');
  assert.equal(promptFor({ kind: 'person' }).text, 'Voir la fiche du client');
  assert.equal(promptFor({ kind: 'inconnu', label: 'x' }), null);
});

test('invites : état d’une machine en une ligne (libre, occupée, hors service)', async () => {
  const { itemStatus } = await P();
  assert.deepEqual(itemStatus({ status: 'ok' }), { tone: 'free', text: 'Libre' });
  assert.deepEqual(itemStatus({ status: 'ok', occ: 'v3' }), { tone: 'busy', text: 'Occupé' });
  assert.deepEqual(itemStatus({ status: 'broken' }), { tone: 'broken', text: 'Hors service' });
  assert.deepEqual(itemStatus({ status: 'ok', closed: true }), { tone: 'broken', text: 'Hors service' });
  assert.equal(itemStatus(null), null);
});
