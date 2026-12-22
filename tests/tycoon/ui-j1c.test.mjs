// J1c, panneaux et étiquettes : conversation (appel, comptoir, décision en vue plan), noms et points d'action posés sur la scène,
// fiche d'un client. Faux DOM et faux rendu ; les règles viennent de la façade Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const visiteur = (id, personId, extra) => ({ id, personId, x: 5, z: 5, state: 'use', steps: [], stepIdx: -1, counterWait: 0, timeline: [], ...extra });
const bouton = (root, texte) => root.querySelectorAll('button').find((b) => b.textContent.includes(texte));

async function panneau(env, game) {
  const { createSheets } = await S('ui/sheets.js'); const root = env.doc.createElement('div'); root.hidden = true; const dit = [];
  const sheets = createSheets({ game, root, say: (r, action, o) => { dit.push([action, r?.ok, Boolean(o?.written)]); return r; }, rid: () => 'op', startPlacing: () => {} });
  return { sheets, root, dit };
}

test('appel : répliques sans guillemets, réponses numérotées, touche 1, puis « Raccrocher »', () => dom(async (env) => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker');
  const t = await panneau(env, g); t.sheets.open('call');
  const panel = t.root.querySelector('.talk'); assert.equal(panel.getAttribute('role'), 'dialog'); assert.match(panel.getAttribute('aria-label'), /Marc/);
  const answers = t.root.querySelectorAll('.talk-answer'); assert.ok(answers.length >= 2); assert.equal(env.doc.activeElement, answers[0], 'première réponse au focus');
  assert.deepEqual(answers.map((b) => b.querySelector('.key').textContent), answers.map((_, i) => String(i + 1)));
  assert.equal(bouton(t.root, 'Fermer'), undefined, 'un appel attend une réponse'); assert.equal(t.sheets.closable, false); assert.equal(g.paused, true);
  panel.fire('keydown', { code: 'Digit9' }); assert.equal(g.ringing()?.callId, 'marc_intro', 'touche sans réponse : rien');
  panel.fire('keydown', { code: 'Digit1' }); assert.equal(g.ringing(), null, 'décroché');
  const bye = bouton(t.root, 'Raccrocher'); assert.equal(env.doc.activeElement, bye); bye.click();
  assert.deepEqual([t.root.hidden, g.paused], [true, false]);
  t.sheets.open('call'); assert.equal(t.root.hidden, true, 'plus d’appel : le panneau se referme');
}));

test('comptoir : besoins, espèces, un refus s’écrit dans le panneau, puis l’encaissement', () => dom(async (env) => {
  const g = await etatApresQ03(); let n = 0; while (!g.atCounter().length && n++ < 9000) g.advance(1 / 6);
  const t = await panneau(env, g); t.sheets.open('counter'); const avant = g.state.cashCents;
  assert.match(t.root.querySelector('.talk-said').textContent, /42,00/); assert.ok(t.root.querySelectorAll('.talk-needs')[0].children.length >= 1);
  const cash = t.root.querySelector('.talk-cash'); assert.equal(cash.hidden, true, 'billet et monnaie : en espèces seulement');
  const especes = t.root.querySelectorAll('input[value="cash"]')[0]; especes.fire('change'); assert.equal(cash.hidden, false);
  assert.ok(!/8,00|8 €/.test(t.root.textContent), 'la monnaie à rendre ne s’affiche jamais d’avance');
  bouton(t.root, 'Encaisser').click();
  const refus = t.root.querySelector('.talk-refusal'); assert.equal(refus.hidden, false); assert.equal(refus.getAttribute('role'), 'alert'); assert.match(refus.textContent, /monnaie/);
  assert.deepEqual(t.dit.at(-1), ['serve', false, true], 'déjà écrit : pas de second message'); assert.equal(g.state.cashCents, avant);
  assert.equal(t.root.querySelector('.talk-cash').hidden, false, 'le choix « Espèces » est gardé');
  const champ = t.root.querySelector('.talk-change'); champ.value = '8'; champ.fire('input');
  bouton(t.root, 'Encaisser').click(); assert.equal(g.state.cashCents, avant + 4200); assert.equal(t.root.hidden, true);
}));

test('comptoir : montant lu en centimes, virgule ou point, texte illisible à zéro', async () => {
  const { centsOf } = await S('ui/talk.js');
  assert.deepEqual([centsOf('8'), centsOf(' 8,00 '), centsOf('8.5'), centsOf('huit'), centsOf(''), centsOf(null)], [800, 800, 850, 0, 0, 0]);
});

test('décision en vue plan : même panneau, un bouton par choix proposé', () => dom(async (env) => {
  const g = await etatApresQ03(); const v = visiteur('v1', 'nora', { state: 'wait_decision', askPlayer: true, timer: 90, decisionInfo: { need: 'bench', wait: 300, canRotate: false }, x: 3, z: 6.5 });
  g.state.visitors.v1 = v; g.state.visits.v1 = v;
  const t = await panneau(env, g); t.sheets.open('decision', { visitId: 'v1' });
  assert.equal(t.root.querySelectorAll('.talk-answer').length, 2); assert.equal(g.paused, false, 'la salle vit');
  bouton(t.root, 'attendre').click(); assert.equal(g.decisionView('v1'), null); assert.equal(t.root.hidden, true); assert.equal(t.dit.at(-1)[0], 'intervene');
}));

test('main levée : le nom passe au-dessus du « ! », puis s’efface quand on répond à la personne', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const g = await etatApresQ03();
  g.state.visitors.v1 = visiteur('v1', 'nora', { state: 'wait_decision', askPlayer: true }); g.state.visitors.v2 = visiteur('v2', 'malik', { x: 6 });
  const hauteurs = {}; const renderer = { anchorOf: () => null, screenOf: (x, z, y) => { hauteurs[x] = y; return { x: 600, y: 300, visible: true }; } };
  const namesEl = env.doc.createElement('div'); const o = createOverlay({ game: g, renderer, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {} });
  const nom = (id) => namesEl.children.find((c) => c.dataset.id === id);
  o.update(g.state, {}); assert.ok(hauteurs[5] > hauteurs[6] + 0.3); assert.deepEqual([nom('v1').hidden, nom('v2').hidden], [false, false]);
  o.update(g.state, { answering: 'v1' }); assert.deepEqual([nom('v1').hidden, nom('v2').hidden], [true, false]);
  delete g.state.visitors.v2; o.update(g.state, {}); assert.equal(nom('v2'), undefined, 'parti : plus d’étiquette');
}));

test('vue plan : une étiquette cliquable par geste de l’étape, hors des panneaux et sans se couvrir', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const g = await etatApresQ03(); const faits = [];
  g.state.quests.active = ['Q03']; g.state.quests.step.Q03 = 'clean'; Object.assign(g.state.quests.flags, { cleanWc: false, cleanSink: false });
  const hotsEl = env.doc.createElement('div'); const renderer = { anchorOf: () => null, screenOf: () => ({ x: 300, y: 150, visible: true }) };
  const o = createOverlay({ game: g, renderer, hotsEl, namesEl: env.doc.createElement('div'), onAction: (id) => faits.push(id) });
  o.update(g.state, { viewport: { width: 1280, height: 720 }, avoid: [{ x0: 20, x1: 388, y0: 20, y1: 180 }] });
  assert.deepEqual(hotsEl.children.map((b) => b.textContent), ['Nettoyer la cuvette', 'Nettoyer le lavabo']); assert.equal(new Set(hotsEl.children.map((b) => b.style.transform)).size, 2);
  assert.ok(hotsEl.children.every((b) => b.dataset.moved === 'true')); hotsEl.children[0].click(); assert.deepEqual(faits, ['clean_wc']);
  g.interact('clean_wc'); o.update(g.state, { viewport: { width: 1280, height: 720 } }); assert.equal(hotsEl.children.length, 1, 'geste fait : étiquette retirée');
}));

test('fiche d’un client : visage, ce qu’il fait, ses pensées ; elle se ferme quand il part', () => dom(async (env) => {
  const { createWhoCard } = await S('ui/whocard.js'); const g = await etatApresQ03(); const root = env.doc.createElement('aside'); root.hidden = true; let fermee = 0; let change = 0;
  const v = visiteur('v1', 'nora', { state: 'queued' }); g.state.visitors.v1 = v;
  const who = createWhoCard({ game: g, root, onClose: () => { fermee += 1; }, onChange: () => { change += 1; } });
  who.show('v1'); assert.deepEqual([who.open, root.hidden], [true, false]); assert.match(root.textContent, /Nora/); assert.match(root.textContent, /attend une machine/); assert.match(root.textContent, /Pas encore d’avis/);
  g.state.people.nora.thoughts = [{ text: 'Le banc est libre.' }]; v.state = 'use'; who.refresh(9999); assert.match(root.textContent, /« Le banc est libre. »/);
  bouton(root, 'Fermer').click(); assert.deepEqual([who.open, root.hidden, fermee], [false, true, 1]); assert.ok(change >= 3);
  who.show('v1'); v.state = 'gone'; who.refresh(99999); assert.equal(who.open, false);
  who.hide(); assert.equal(root.hidden, true);
}));

test('geste maintenu (drap, chiffon) : l’invite s’efface pendant le geste et revient après', async () => {
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true, preview: 'drap' }); const b = g.preview.bench; const invites = [];
  const fp = createFpView({ game: g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt: (p) => invites.push(p?.text ?? null) }, audio: { play() {}, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS });
  const eye = { x: b.x - 0.4, z: b.z - 1.5 }; const dx = b.x - eye.x; const dz = b.z - eye.z;
  fp.teleport({ ...eye, yaw: Math.atan2(dx, dz), pitch: Math.atan2(b.h - 1.65, Math.hypot(dx, dz)) });
  const image = (gesture) => fp.frame(0.016, { actions: {}, playing: true, visible: true, signals: [], gesture });
  image(false); image(true); image(false);
  assert.deepEqual(invites, ['Retirer le drap', null, 'Retirer le drap']);
});
