// La première nuit et ce qui s'en déduit (contrat docs/jeux/J3B-HISTOIRE.md, H20 à H25, H38) : affichage de l'heure et de la caisse, ciel, horloge
// du mur, fenêtre de Marc, bonnet du lendemain, pages du carnet. Tout se lit dans l'état : rien n'est sauvegardé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';

const NIGHT_SKY = 20; const PREOPEN = 17.5; const STOPPED = 18.2;      // heures décimales : nuit, 17 h 30, 18 h 12
const M = () => S('fp/moment.js');
async function neuve() { const { Game } = await S('game.js'); return Game.fresh({ dev: true }); }
const repondre = (g) => g.answerCall(g.ringing().id, 'equipped');
// Q01 finie, avant les horaires : le lendemain.
async function lendemain() { const g = await neuve(); g.interact('curtain'); g.interact('breaker'); repondre(g); menage(g); return g; }
// Partie commencée avant la rénovation : pas de salle à nettoyer.
async function partieDavant() { const { Game } = await S('game.js'); const s = JSON.parse(Game.fresh().serialize()); s.renov = null; return Game.restore(JSON.stringify(s), { dev: true }); }

test('moment : rien, puis la caisse seule, puis « Avant l’ouverture », puis l’heure', async () => {
  const { momentOf } = await M(); const g = await neuve(); const vu = () => ({ ...momentOf(g.state) });
  assert.deepEqual(vu(), { clock: '', day: null, cash: false, phrase: 'un soir d’octobre' });
  g.interact('curtain'); g.interact('breaker'); assert.equal(vu().cash, false, 'le téléphone sonne : pas encore');
  repondre(g); assert.deepEqual(vu(), { clock: '', day: null, cash: true, phrase: 'un soir d’octobre' });
  menage(g); assert.deepEqual(vu(), { clock: 'Avant l’ouverture', day: 1, cash: true, phrase: 'jour 1, avant l’ouverture' });
  const soir = await etatApresQ03(); assert.deepEqual({ ...momentOf(soir.state) }, { clock: '18 h 00', day: 1, cash: true, phrase: 'jour 1, 18 h 00' });
});

test('première nuit : de la partie neuve à la fin de Q01, quel que soit l’ordre ; la simulation ne bouge pas', async () => {
  const { firstNight } = await S('sim/evening.js'); const { skyHour, hourOf } = await S('fp/evening.js'); const g = await neuve();
  const nuit = () => [firstNight(g.state), skyHour(g.state), hourOf(g.state)]; assert.deepEqual(nuit(), [true, NIGHT_SKY, PREOPEN]);
  g.interact('breaker'); assert.equal(g.ringing(), null, 'l’appel attend aussi le rideau'); g.interact('curtain'); assert.ok(g.ringing());
  menage(g); g.interact('trolley'); assert.deepEqual(nuit(), [true, NIGHT_SKY, PREOPEN], 'salle propre, appel en attente : il fait nuit');
  repondre(g); assert.deepEqual(nuit(), [false, PREOPEN, PREOPEN]); assert.deepEqual([g.state.day, g.state.t, g.running], [1, PREOPEN * 3600, false]);
});

test('horaires : pas la première nuit, le lendemain oui ; une partie où c’est déjà fait se lit sans changement', async () => {
  const { momentOf } = await M(); const { skyHour, wallHour, phoneHour } = await S('fp/evening.js'); const g = await neuve();
  assert.equal(g.canInteract('hours'), false, 'il vient de se cacher'); assert.ok(!g.interactions().some((a) => a.id === 'hours')); assert.deepEqual(g.interact('hours'), { ok: true, message: '', noop: true }); assert.equal(g.state.quests.flags.hours, undefined);
  g.state.quests.flags.hours = true; assert.deepEqual([momentOf(g.state).phrase, skyHour(g.state), wallHour(g.state), phoneHour(g.state)], ['un soir d’octobre', NIGHT_SKY, STOPPED, 0]);
  const demain = await lendemain(); assert.equal(demain.canInteract('hours'), true); assert.deepEqual([wallHour(demain.state), phoneHour(demain.state)], [STOPPED, 0], 'le lendemain aussi');
  const soir = await etatApresQ03(); assert.deepEqual([wallHour(soir.state), phoneHour(soir.state)], [18, 18]);
});

test('partie d’avant la rénovation : jamais de nuit, ni bonnet ; elle dit « Avant l’ouverture » comme les autres', async () => {
  const { momentOf } = await M(); const { firstNight, capOnMat } = await S('sim/evening.js'); const { skyHour } = await S('fp/evening.js'); const g = await partieDavant();
  assert.deepEqual([firstNight(g.state), capOnMat(g.state), skyHour(g.state), momentOf(g.state).clock, momentOf(g.state).cash], [false, false, PREOPEN, 'Avant l’ouverture', true]);
});

test('première nuit rechargée en cours : elle reprend où elle en était, sans champ de plus dans la sauvegarde', async () => {
  const { Game } = await S('game.js'); const { momentOf } = await M(); const g = await neuve(); const cles = Object.keys(JSON.parse(g.serialize()));
  g.interact('curtain'); g.interact('breaker'); repondre(g); g.pickUpCap(); const r = Game.restore(g.serialize());
  assert.deepEqual({ ...momentOf(r.state) }, { ...momentOf(g.state) }); assert.deepEqual(Object.keys(JSON.parse(r.serialize())), cles);
});

test('fenêtre de Marc : elle s’allume avec le courant, puis chaque soir jusqu’à la clôture', async () => {
  const { windowLit } = await M(); const g = await neuve(); assert.equal(windowLit(g.state), false); g.interact('breaker'); assert.equal(windowLit(g.state), true);
  assert.equal(windowLit((await lendemain()).state), false, 'le lendemain, il fait jour'); const soir = (await etatApresQ03()).state; assert.equal(windowLit(soir), true);
  assert.equal(windowLit({ ...soir, phase: 'closed' }), true, 'rideau baissé, caisse à faire'); assert.equal(windowLit({ ...soir, phase: 'closed', closedDays: [1] }), false);
  assert.equal(windowLit({ ...soir, day: 2, closedDays: [1] }), true); assert.equal(windowLit((await partieDavant()).state), false);
});

test('bonnet : sur le paillasson de la fin de Q01 à l’ouverture', async () => {
  const { capOnMat } = await S('sim/evening.js'); assert.equal(capOnMat((await neuve()).state), false); const g = await lendemain(); assert.equal(capOnMat(g.state), true); assert.equal(g.capShown(), true);
  assert.equal(capOnMat((await etatApresQ03()).state), false); assert.equal(capOnMat({ ...g.state, day: 2 }), false);
});

test('carnet : une page dès le début, puis celles des missions finies, dans l’ordre du cahier', async () => {
  const { pagesOf } = await S('fp/notebook.js'); const { PAGES } = await S('data/notebook.js'); const ids = (s) => pagesOf(s).map((p) => p.id);
  assert.deepEqual(ids((await neuve()).state), ['garde']); assert.deepEqual(ids((await lendemain()).state), ['garde', 'miroir']);
  const soir = (await etatApresQ03()).state; assert.deepEqual(ids(soir), ['garde', 'miroir', 'banc', 'enseigne', 'porte']);
  const fini = { ...soir, quests: { ...soir.quests, done: Object.fromEntries(['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08'].map((q) => [q, 1])) } }; assert.deepEqual(ids(fini), PAGES.map((p) => p.id));
  assert.deepEqual(ids({ quests: { done: { Q09: 9 } } }), ['garde'], 'une mission inconnue n’ouvre rien');
});

test('carnet : neuve si la mission s’est finie aujourd’hui et qu’on ne l’a pas lue ; le ruban va à la première neuve, sinon à la dernière lue', async () => {
  const { isNew, newPages, ribbonOf } = await S('fp/notebook.js'); const { PAGES } = await S('data/notebook.js'); const page = (id) => PAGES.find((p) => p.id === id); const state = { day: 2, quests: { done: { Q01: 1, Q02: 2 } } };
  assert.deepEqual(['garde', 'miroir', 'banc', 'enseigne', 'porte'].map((id) => isNew(page(id), state, new Set())), [false, false, true, true, false]);
  assert.deepEqual(newPages(state, new Set()).map((p) => p.id), ['banc', 'enseigne']); assert.deepEqual(newPages(state, new Set(['banc'])).map((p) => p.id), ['enseigne']);
  assert.equal(ribbonOf(state, new Set(), 'garde'), 'banc', 'deux pages d’un coup : la première'); assert.equal(ribbonOf(state, new Set(['banc', 'enseigne']), 'enseigne'), 'enseigne');
  assert.equal(ribbonOf(state, new Set(['banc', 'enseigne']), 'porte'), 'garde', 'une page pas encore lisible ne garde pas le ruban'); assert.equal(ribbonOf({ day: 1, quests: { done: {} } }), 'garde');
});
