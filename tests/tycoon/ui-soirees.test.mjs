// Interface des soirées resserrées : le comptoir où l'on essaie d'abord, le client qui repart en disant pourquoi, le rideau que le
// joueur baisse (invite, geste maintenu, lames, lumière), et ce que disent la carte d'objectif, les flèches et le PC en fin de
// soirée, avec ou sans mission. Faux DOM ; les règles viennent de la façade Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';
import { installFakeDocument, fakeTimers, FakeTarget } from './helpers/fake-dom.mjs';
import { bureau } from './helpers/bureau.mjs';

const H = (h, m = 0) => h * 3600 + m * 60;
const LEAK = ['leak_close', 'leak_clean', 'leak_open'];
const VUE = { width: 1280, height: 720 };
async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const bouton = (root, texte) => root.querySelectorAll('button').find((b) => b.textContent.includes(texte));
const coureur = (o = {}) => ({ id: 'ana', name: 'Ana', limitMin: 60, patienceMin: 8, refMin: 12, acceptAlt: false, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: [{ need: 'run', min: 20, required: true }], ...o });

// Soir du jour 2, salle équipée (banc, haltères, casiers, WC), sans autre visite que celles demandées. tapis : un tapis posé.
async function soir({ people = [coureur()], tapis = false, mission = false } = {}) {
  const g = await clubEquipe(); assert.equal(g.devSkipTo(2).ok, true); const s = g.state; const { makePerson } = await S('sim/visits.js');
  s.schedule = []; s.visitors = {}; s.queue = []; s.callbacks = []; if (!mission) s.quests.active = [];
  Object.assign(s.quests.flags, { curtain: true, power: true, water: true, cleanWc: true, cleanSink: true, hours: true, ticketHung: true }); g.events();   // gestes du premier soir faits, évènements d'hier lus
  if (tapis) s.items.push({ id: 'tapis', def: 'treadmill', stored: false, serviceable: true, x: 9, z: 2.5, rot: 0, level: 1, wear: 0, dirt: 0.05, status: 'ok' });
  for (const sp of people) { s.people[sp.id] = makePerson(sp); s.schedule.push({ t: s.t + (sp.arriveIn ?? 0), personId: sp.id }); }
  const visite = (id = 'ana') => Object.values(s.visits).findLast((v) => v.personId === id);
  const jusqua = (fin, chaque = () => {}) => { for (let i = 0; i < 20000 && !fin(); i += 1) { g.advance(1 / 6); chaque(); } assert.ok(fin(), `attendu (${s.t}, ${s.phase})`); };
  const essayer = () => { for (const v of g.atCounter()) if (v.state === 'counter_wait') assert.equal(g.serve(v.id, { type: 'trial' }).ok, true); };
  return { g, s, visite, jusqua, essayer, comptoir: () => jusqua(() => g.atCounter().length > 0), vide: () => { s.schedule = []; s.visitors = {}; s.queue = []; s.t = Math.max(s.t, H(18, 45)); } };
}
async function panneau(env, game) {
  const { createSheets } = await S('ui/sheets.js'); const root = env.doc.createElement('div'); root.hidden = true; const dit = [];
  const sheets = createSheets({ game, root, say: (r, action, o) => { dit.push([action, r?.ok, r?.message ?? '']); return r; } });
  return { sheets, root, dit, dites: () => root.querySelectorAll('.talk-said')[0].children.map((p) => p.textContent), boutons: () => root.querySelector('.actions').querySelectorAll('button').map((b) => [b.textContent, b.classList.contains('goal-btn')]) };
}

// ---------- 1. Comptoir ----------

test('comptoir, jour 2 : on l’envoie essayer, ou on lui dit ce qui manque ; aucun bouton de vente, aucun paiement', () => dom(async (env) => {
  const t = await soir(); t.comptoir(); const p = await panneau(env, t.g); p.sheets.open('counter'); const v = t.visite(); const info = t.g.counterInfo(v.id);
  assert.deepEqual(p.dites(), [info.line], 'une seule phrase : la sienne');
  assert.deepEqual(p.boutons(), [['L’envoyer essayer', true], ['Dire qu’il manque un tapis de course', false]]);
  assert.equal(bouton(p.root, 'Encaisser'), undefined); assert.equal(p.root.querySelectorAll('input').length, 0, 'ni promesse, ni paiement pour un tapis'); assert.ok(!/Formule|42,00/.test(p.root.textContent));
  assert.match(p.root.querySelector('.talk-needs').textContent, /Tapis absent/);
  bouton(p.root, 'essayer').click(); assert.deepEqual([v.state, v.trial, p.root.hidden], ['to_locker', true, true]); assert.deepEqual(p.dit.at(-1).slice(0, 2), ['serve', true]);
}));

test('comptoir, jour 2 : franc, il remercie et repart ; sa réponse s’affiche', () => dom(async (env) => {
  const t = await soir(); t.comptoir(); const p = await panneau(env, t.g); p.sheets.open('counter'); const v = t.visite();
  bouton(p.root, 'il manque').click(); assert.deepEqual([v.state, p.root.hidden], ['leaving', true]);
  const [action, ok, message] = p.dit.at(-1); assert.equal(ok, true); assert.match(message, /^Ana : « Merci/);
  const { feedbackFor } = await S('fp/feedback.js'); assert.equal(feedbackFor(action, { ok, message }).text, message, 'une réponse de client se lit');
}));

test('comptoir, jour 2 : rien ne manque, « Laisser partir » ; le banc se promet seulement à qui vient pour lui', () => dom(async (env) => {
  const t = await soir({ people: [coureur({ steps: [{ need: 'bench', min: 20, required: true }] })] }); t.comptoir(); const p = await panneau(env, t.g); p.sheets.open('counter');
  assert.deepEqual(p.boutons().map((b) => b[0]), ['L’envoyer essayer', 'Laisser partir']);
  assert.deepEqual(p.root.querySelectorAll('input').map((i) => i.getAttribute('value')), ['', 'reserve', 'alt']);
  p.root.querySelectorAll('input')[1].fire('change'); bouton(p.root, 'essayer').click(); assert.ok(t.s.reservations.some((r) => r.personId === 'ana'), 'promesse tenue par la salle');
}));

test('comptoir, retour d’essai : il dit pourquoi il signe, puis on encaisse', () => dom(async (env) => {
  const t = await soir({ tapis: true }); t.jusqua(() => t.visite()?.state === 'counter_return' && t.g.atCounter().length > 0, t.essayer); const p = await panneau(env, t.g); p.sheets.open('counter'); const v = t.visite();
  const { reason } = t.g.counterInfo(v.id); assert.equal(p.dites()[0], reason.text); assert.match(p.dites()[1], /^Formule Libre : 42,00\u00a0€ par mois\.$/); assert.equal(p.dites().length, 2);
  assert.deepEqual(p.boutons(), [['Encaisser et donner le badge', true], ['Laisser partir', false]]); assert.match(p.root.textContent, /revient de son essai/);
  assert.equal(p.root.querySelectorAll('.talk-needs').length, 0, 'sa séance est faite : plus de liste'); assert.deepEqual(p.root.querySelectorAll('input[name="talk-payment"]').length, 2); assert.equal(p.root.querySelectorAll('input[name="talk-promise"]').length, 0);
  const avant = t.s.cashCents; bouton(p.root, 'Encaisser').click(); assert.equal(t.s.cashCents, avant + 4200); assert.equal(p.root.hidden, true);
}));

test('comptoir, déjà venu : « de retour », pas « première visite »', () => dom(async (env) => {
  const t = await soir(); t.s.people.ana.visits = ['v0']; t.comptoir(); const p = await panneau(env, t.g); p.sheets.open('counter');
  assert.match(p.root.querySelector('.talk-who').textContent, /de retour/); assert.ok(!/première visite/.test(p.root.textContent));
}));

test('comptoir, jour 1 : rien n’a changé (vente directe, essai, congédier, promesse et paiement)', () => dom(async (env) => {
  const g = await etatApresQ03(); while (!g.atCounter().length) g.advance(1 / 6); const p = await panneau(env, g); p.sheets.open('counter');
  assert.deepEqual(p.dites(), ['Nora vient s’inscrire. Formule Libre : 42,00\u00a0€ par mois.']);
  assert.deepEqual(p.boutons(), [['Encaisser et donner le badge', true], ['Proposer un essai', false], ['Congédier', false]]);
  assert.equal(p.root.querySelectorAll('input[name="talk-promise"]').length, 3); assert.equal(p.root.querySelectorAll('input[name="talk-payment"]').length, 2); assert.equal(p.root.querySelectorAll('.talk-needs').length, 1);
  const v = g.atCounter()[0]; v.state = 'counter_return'; p.sheets.draw(); assert.deepEqual(p.dites(), ['Nora revient et veut s’inscrire. Formule Libre : 42,00\u00a0€ par mois.']);
}));

// ---------- 2. Départ expliqué ----------

test('départ : une ligne courte par cause, dite avec le prénom, sans faute', async () => {
  const { WHY_LEAVE, LEAVE_SHORT, NEED_LABEL } = await S('data/texts.js'); const { leaveNote, NO_FEEDBACK } = await S('fp/feedback.js');
  assert.deepEqual(Object.keys(LEAVE_SHORT).sort(), Object.keys(WHY_LEAVE).sort(), 'chaque cause a sa ligne');
  for (const cause of Object.keys(LEAVE_SHORT)) for (const need of Object.keys(NEED_LABEL)) for (const minutes of [1, 6]) {
    const f = leaveNote('Ana', { kind: 'leave', cause, need, minutes }); assert.match(f.text, /^Ana (s’en va|revient)/); assert.equal(f.tone, 'leave');
    for (const faute of [/\{|\}/, /\bde (?:un|une|des|le|les)\b/, /\bde [aeéiou]/i, /\b1 minutes\b/, /undefined|null/, /\s{2,}/, /[^.]$/]) assert.ok(!faute.test(f.text), `${cause} : ${f.text}`);
    assert.ok(f.text.length <= 72, `${f.text} : ${f.text.length} signes`);
  }
  assert.equal(leaveNote('Ana', { kind: 'leave', cause: 'WAITED', need: 'bench', minutes: 6 }).text, 'Ana s’en va : 6\u00a0minutes d’attente pour le banc.');
  assert.equal(leaveNote('Ana', { kind: 'sign', cause: 'NO_WAIT' }), NO_FEEDBACK); assert.equal(leaveNote('Ana', null), NO_FEEDBACK);
});

test('signaux : un client qui parle, un rideau qui tombe tout seul (pas celui que le joueur vient de baisser)', async () => {
  const { cueSnapshot, cuesBetween } = await S('fp/cues.js'); const s = cueSnapshot({});
  assert.deepEqual(cuesBetween(s, s, [{ type: 'ThoughtCreated', id: 4, visit: 'v2', person: 'ana', cause: 'MISSING' }]), [{ cue: 'said', id: 'v2' }]);
  assert.deepEqual(cuesBetween(s, s, [{ type: 'DoorsClosed', id: 5 }]), [], 'portes fermées, clients encore là : le rideau attend');
  assert.deepEqual(cuesBetween(s, s, [{ type: 'ReadyToClose', id: 6 }]), [{ cue: 'shutter', id: 6 }]);
  assert.deepEqual(cuesBetween(s, s, [{ type: 'DoorsClosed', id: 5 }, { type: 'ReadyToClose', id: 6 }, { type: 'Interacted', id: 7, target: 'curtain_down' }]), [], 'son déjà joué par le geste');
});

test('départ : un message à la fois ; il attend la fin d’un écran ou d’un autre message, puis s’oublie', async () => {
  const { createLeaveNotes, NOTE_MS, STALE_MS } = await S('ui/leavenotes.js'); const dits = []; const flashEl = { hidden: true };
  const raisons = { v1: 'MISSING', v2: 'DIRTY', v3: 'PRICE' }; const game = { state: { visits: { v1: { personId: 'a' }, v2: { personId: 'b' }, v3: { personId: 'c' }, v4: { personId: 'd' } }, people: { a: { name: 'Ana' }, b: { name: 'Bob' }, c: { name: 'Cléo' }, d: { name: 'Dan' } }, thoughts: ['v1', 'v2', 'v3', 'v4'].map((visitId) => ({ visitId, text: 'Je m’en vais.' })) }, visitReason: (id) => ({ kind: raisons[id] ? 'leave' : 'sign', cause: raisons[id] ?? 'CLEAN', need: 'run', minutes: 0, text: 'Je m’en vais.' }) };
  const n = createLeaveNotes({ game, hud: { flashEl, flash: (text, o) => { dits.push([text, o.tone, o.ms]); flashEl.hidden = false; } } });
  n.said('v4'); n.update(0); assert.deepEqual(dits, [], 'il signe : rien à dire'); game.state.thoughts[0].text = 'Tout était à sa place.'; n.said('v1'); n.update(50); assert.deepEqual(dits, [], 'premier soir : il part sans dire sa raison'); game.state.thoughts[0].text = 'Je m’en vais.';
  n.said('v1'); n.said('v1'); n.update(100, { busy: true }); assert.equal(dits.length, 0, 'écran ouvert'); n.update(200); assert.deepEqual(dits, [['Ana s’en va : pas de tapis de course ici.', 'leave', NOTE_MS]]);
  n.said('v2'); n.update(300); assert.equal(dits.length, 1, 'un message est déjà là'); flashEl.hidden = true; n.update(400); assert.equal(dits.length, 2); assert.match(dits[1][0], /^Bob/);
  n.said('v3'); n.update(500); flashEl.hidden = true; n.update(500 + STALE_MS + 1); assert.equal(dits.length, 2, 'trop tard : on ne ressort pas une vieille nouvelle');
});

test('départ : sa bulle reste au-dessus de lui jusqu’à la porte, plus grande', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const t = await soir(); const { g, s } = t; t.jusqua(() => t.visite()?.state === 'leaving', t.essayer); const v = t.visite();
  const namesEl = env.doc.createElement('div'); const o = createOverlay({ game: g, renderer: { anchorOf: () => null, screenOf: () => ({ x: 600, y: 300, visible: true }) }, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {} });
  const nom = () => namesEl.children.find((c) => c.dataset.id === v.id); const raison = g.visitReason(v.id).text; let vues = 0;
  while (s.visitors[v.id]) { o.update(s, {}); assert.equal(nom().querySelector('.thought').textContent, raison); assert.equal(nom().querySelector('.thought').hidden, false, `à ${s.t}`); assert.equal(nom().dataset.farewell, 'true'); vues += 1; g.advance(1 / 6); }
  assert.ok(vues > 26, `${vues} s de jeu : plus longtemps qu’une pensée ordinaire`); o.update(s, {}); assert.equal(nom(), undefined);
}));

test('première personne : les paroles et le rideau tombé seul passent par les signaux', async () => {
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { SOUNDS, CAPTIONS } = await S('fp/audio.js'); const t = await soir(); const dits = []; const sons = [];
  const fp = createFpView({ game: t.g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt() {} }, audio: { play: (n) => sons.push(n), ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS, onSaid: (id) => dits.push(id) });
  const image = () => fp.frame(0.016, { actions: {}, playing: true, visible: true }); image(); t.jusqua(() => t.visite()?.state === 'leaving', () => { t.essayer(); image(); }); image();
  assert.equal(dits.at(-1), t.visite().id); t.s.t = H(19, 31); t.jusqua(() => t.s.phase === 'closed', image); image();
  assert.equal(sons.filter((n) => n === SOUNDS.SHUTTER_DOWN).length, 1); assert.equal(CAPTIONS[SOUNDS.SHUTTER_DOWN], 'Le rideau se baisse'); assert.equal(CAPTIONS[SOUNDS.SHUTTER], 'Le rideau se lève');
});

// ---------- 3. Rideau ----------

test('rideau : levé, à moitié, baissé d’après la partie ; baissé à la fin de la soirée, relevé le lendemain', async () => {
  const { shutterLevel } = await S('fp/closing.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true });
  assert.equal(shutterLevel(g.state), 'down'); g.interact('curtain'); assert.equal(shutterLevel(g.state), 'half');
  const h = await etatApresQ03(); assert.equal(shutterLevel(h.state), 'up'); h.state.phase = 'closing'; assert.equal(shutterLevel(h.state), 'up', 'des clients sont encore là');
  const t = await soir(); assert.equal(shutterLevel(t.s), 'up'); t.vide(); assert.equal(t.g.interact('curtain_down').ok, true); assert.equal(shutterLevel(t.s), 'down');
  assert.equal(t.g.closeCash().ok, true); assert.equal(shutterLevel(t.s), 'down'); assert.equal(t.g.nextDay().ok, true); assert.equal(shutterLevel(t.s), 'up', 'au matin');
});

test('lumière : l’anneau suit la fenêtre du jour, la rue s’assombrit, les néons baissent avec le rideau', async () => {
  const { eveningShare, lampsOf } = await S('fp/closing.js'); const { skyHour } = await S('fp/evening.js'); const at = (day, t, phase = 'open') => ({ day, t, phase });
  assert.deepEqual([at(1, H(17, 30)), at(1, H(18, 15)), at(1, H(19))].map(eveningShare), [0, 0.5, 1], 'premier soir : jusqu’à 19 h'); assert.deepEqual([at(2, H(17, 30)), at(2, H(18, 30)), at(2, H(19, 30)), at(2, H(20))].map(eveningShare), [0, 0.5, 1, 1]);
  assert.equal(eveningShare(at(2, H(18, 35), 'closed')), 1, 'rideau baissé : la soirée est finie');
  const soirs = [H(17, 30), H(18), H(18, 20), H(18, 40), H(19)].map((t) => skyHour(at(2, t))); assert.equal(soirs[0], 17.5); assert.equal(soirs.at(-1), 19); for (let i = 1; i < soirs.length; i += 1) assert.ok(soirs[i] >= soirs[i - 1]);
  assert.equal(skyHour(at(2, H(17, 40), 'closed')), 20, 'la nuit tombe avec le rideau'); assert.equal(lampsOf(at(2, H(18))), 1); assert.ok(lampsOf(at(2, H(18, 40), 'closed')) < 0.8 && lampsOf(at(2, H(18, 40), 'closed')) > 0.3, 'on y voit encore pour aller au bureau');
});

test('rideau visé : la raison tant qu’il ne se baisse pas, puis « maintenir »', async () => {
  const { curtainPrompt } = await S('fp/closing.js'); const t = await soir({ people: [coureur({ arriveIn: 60 })] });
  assert.deepEqual(curtainPrompt(t.g.curtain()), { text: 'Quelqu’un est encore attendu ce soir', info: true }); t.comptoir(); assert.deepEqual(curtainPrompt(t.g.curtain()), { text: 'Un client est encore là', info: true });
  t.vide(); assert.deepEqual(curtainPrompt(t.g.curtain()), { text: 'Baisser le rideau', hold: true });
});

test('rideau visé en première personne : l’invite suit la salle, la cible est la commande en façade', async () => {
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const t = await soir({ people: [coureur({ arriveIn: 600 })] }); const invites = [];
  const fp = createFpView({ game: t.g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt: (p) => invites.push(p) }, audio: { play() {}, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS });
  const c = HOTSPOTS.curtain; fp.teleport({ ...c.stand, yaw: Math.PI, pitch: Math.atan2(c.y - 1.65, c.stand.z - c.z) }); const image = () => { fp.frame(0.016, { actions: {}, playing: true, visible: true, isGoal: (x) => x.id === 'curtain_down' }); return invites.at(-1); };
  assert.deepEqual(image(), { text: 'Quelqu’un est encore attendu ce soir', info: true }); assert.equal(fp.target.id, 'curtain_down'); t.vide(); assert.deepEqual(image(), { text: 'Baisser le rideau', hold: true, goal: true });
});

test('rideau : maintenir jusqu’au bout le baisse, une seule fois ; relâcher ou regarder ailleurs annule', async () => {
  const { createCurtainControl } = await S('ui/curtainctl.js'); const { HOLD_SECONDS } = await S('fp/hold.js'); const t = await soir({ people: [coureur({ arriveIn: 600 })] }); const anneaux = []; let faits = 0;
  const c = createCurtainControl({ game: t.g, hud: { setHold: (h) => anneaux.push(h) }, onDone: () => { faits += 1; } }); const tenir = (sec, vise = 'curtain_down') => { for (let i = 0; i < Math.round(sec / 0.05); i += 1) c.tick(0.05, vise); };
  assert.equal(c.begin('curtain_down'), false, 'encore attendu : le geste ne commence pas'); t.vide(); assert.equal(c.begin('pc'), false); assert.equal(c.begin(null), false); assert.deepEqual(anneaux, []);
  assert.equal(c.begin('curtain_down'), true); assert.equal(c.holding, true); tenir(HOLD_SECONDS.curtain / 2); assert.ok(anneaux.at(-1).progress > 0.4 && anneaux.at(-1).progress < 0.6); assert.equal(anneaux.at(-1).label, 'Baisser le rideau');
  c.end(); assert.deepEqual([c.holding, anneaux.at(-1), faits], [false, null, 0], 'relâché'); tenir(2); assert.equal(faits, 0);
  c.begin('curtain_down'); tenir(0.2); c.tick(0.05, 'hours'); assert.deepEqual([c.holding, anneaux.at(-1), faits], [false, null, 0], 'regardé ailleurs');
  c.begin('curtain_down'); tenir(HOLD_SECONDS.curtain + 0.5); c.end(); assert.deepEqual([c.holding, anneaux.at(-1), faits], [false, null, 1]);
  assert.ok(HOLD_SECONDS.curtain >= 0.8 && HOLD_SECONDS.curtain <= 1.6);
});

test('réglage « basculer » : un geste fini ou immédiat ne mange pas l’appui suivant', () => dom(async (env) => {
  const { bindInput } = await S('fp/input.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); 
  const win = new FakeTarget(); const target = env.doc.createElement('canvas'); const actions = []; const input = bindInput({ target, doc: env.doc, win, getSettings: () => ({ ...DEFAULT_SETTINGS, holdMode: 'toggle' }), onAction: (a, p) => actions.push(`${a}:${p}`) });
  input.emulateLock(); const e = () => { win.fire('keydown', { code: 'KeyE' }); win.fire('keyup', { code: 'KeyE' }); };
  e(); input.drop('interact'); e(); assert.deepEqual(actions, ['interact:start', 'interact:start']); e(); assert.equal(actions.at(-1), 'interact:end', 'sans lâcher, il bascule toujours');
}));

test('son et effet : le rideau baissé ne dit rien, il s’entend et se voit', async () => {
  const { feedbackFor } = await S('fp/feedback.js'); const { SOUNDS } = await S('fp/audio.js'); const { RECIPES } = await S('fp/sounds.js'); const t = await soir(); t.vide();
  const f = feedbackFor('curtain_down', t.g.interact('curtain_down')); assert.deepEqual([f.text, f.effect, f.sound], [null, 'halo', SOUNDS.SHUTTER_DOWN]); assert.match(f.heard, /Rideau baissé/); assert.equal(RECIPES[SOUNDS.SHUTTER_DOWN], RECIPES[SOUNDS.SHUTTER], 'le son existant');
  const u = await soir({ people: [coureur({ arriveIn: 600 })] }); assert.equal(feedbackFor('curtain_down', u.g.interact('curtain_down')).tone, 'refusal');
});

test('fin de soirée sans mission : flèches et carte mènent au rideau, puis à la caisse, puis au jour suivant', async () => {
  const { guideNow } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const t = await soir({ people: [coureur({ arriveIn: 600 })] }); const plan = t.g.plan();
  const vue = () => { const n = guideNow(t.s, { plan }); const x = stepText(t.g.objective(), { plan, closing: n.closing }); return [n.target?.id ?? null, x.title, x.detail, x.count]; };
  assert.equal(t.g.objective(), null); assert.deepEqual(vue(), [null, 'Journée libre', 'Histoire à suivre. D’ici là, agrandis ta salle et entraîne-toi.', 0]);
  t.vide(); assert.deepEqual(vue(), ['curtain_down', 'Baisse le rideau', 'Plus personne n’est attendu. Commande près de la porte.', 0]); assert.equal(stepText(null, { closing: guideNow(t.s, { plan }).closing }).mission, 'Fin de soirée');
  assert.deepEqual(guideNow(t.s, { plan, placing: true }), { target: null, closing: null }, 'machine en main : la pose d’abord');
  t.g.interact('curtain_down'); assert.deepEqual(vue(), ['pc', 'Clôture la caisse', 'Au PC, dans Aujourd’hui.', 0]); t.g.closeCash(); assert.deepEqual(vue(), ['pc', 'Passe au jour suivant', 'Au PC, dans Aujourd’hui.', 0]);
  t.g.nextDay(); assert.equal(vue()[1], 'Journée libre');
});

test('salle vide mais trop tôt : la carte le dit, avec l’heure, sans compte à rebours ni flèche', async () => {
  const { guideNow } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const t = await soir({ people: [] }); t.s.t = H(18, 5); const { target, closing } = guideNow(t.s, { plan: t.g.plan() });
  assert.equal(target, null); const x = stepText(null, { closing }); assert.equal(x.title, 'Journée libre'); assert.equal(x.detail, t.g.curtain().message); assert.match(x.detail, /18 h 30/);
});

test('fin de soirée avec une mission : le rideau passe devant, puis la mission reprend', async () => {
  const { guideNow } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const t = await soir({ mission: true, people: [coureur({ arriveIn: 600 })] }); const plan = t.g.plan(); const o = () => t.g.objective();
  t.s.quests.active = ['Q07']; t.s.quests.step.Q07 = 'buy'; const titre = () => stepText(o(), { plan, closing: guideNow(t.s, { plan }).closing }).title;
  assert.equal(titre(), 'Équipe-toi pour la demande'); t.vide(); assert.equal(titre(), 'Baisse le rideau'); assert.equal(guideNow(t.s, { plan }).target.id, 'curtain_down');
  t.s.phase = 'closed'; assert.equal(titre(), 'Clôture la caisse', 'rideau baissé : la caisse passe devant une mission du PC'); t.s.quests.active = ['Q08']; t.s.quests.step.Q08 = 'recover'; assert.equal(titre(), 'Clôture la caisse', 'mission en attente : la journée se finit quand même');
});

test('Q06, premier soir : flèche vers le rideau seulement quand la salle est vide ; la carte garde sa mission et son rang', async () => {
  const { guideNow, stepTarget } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const g = await etatApresQ03(); const s = g.state; const plan = g.plan(); s.quests.active = ['Q06']; s.quests.step.Q06 = 'close'; Object.assign(s.quests.flags, { leakStarted: true, leakClosed: true, leakCleaned: true, leakFixed: true });
  const vue = () => { const n = guideNow(s, { plan }); return [n.target?.id ?? null, stepText(g.objective(), { plan, closing: n.closing })]; };
  assert.equal(stepTarget(s, { plan }), null, 'des clients sont encore attendus'); assert.deepEqual([vue()[0], vue()[1].detail], [null, 'Quand le dernier client est sorti.']);
  s.schedule = []; s.t = H(18, 32); assert.equal(vue()[0], null); assert.match(vue()[1].detail, /18 h 40/, 'encore un peu tôt : dit sur la carte');
  s.t = H(18, 41); const [id, x] = vue(); assert.equal(id, 'curtain_down'); assert.deepEqual([x.title, x.index, x.count], ['Baisse le rideau', 1, 3]); assert.match(x.detail, /Plus personne n’est attendu/); assert.equal(x.mission, g.objective().title);
});

test('guidage câblé : la flèche apparaît au bout d’un quart de seconde quand la salle se vide, la carte la suit', () => dom(async (env) => {
  const { createGuideControl } = await S('ui/guidectl.js'); const { createObjectiveCard } = await S('fp/objective-card.js'); const t = await soir({ people: [coureur({ arriveIn: 600 })] }); const vu = { id: null };
  const view3d = { top: { x: 1, z: 1, y: 2 }, setTarget: (x) => { vu.id = x.id; }, draw() {}, hide: () => { vu.id = null; } }; const ctl = createGuideControl({ game: t.g, view3d, beacon: { update() {} } }); const el = env.doc.createElement('section'); const carte = createObjectiveCard({ el, timers: fakeTimers() }); let now = 0;
  const image = () => { now += 300; ctl.frame(now, { enabled: true, view: 'fp', busy: false, placing: false, pos: { x: 6, z: 5 }, camera: null, viewport: VUE }); carte.update(t.g.objective(), { plan: t.g.plan(), point: ctl.target?.point ?? null, closing: ctl.closing }); return [vu.id, el.querySelector('.goal-title').textContent]; };
  assert.deepEqual(image(), [null, 'Journée libre']); t.vide(); assert.deepEqual(image(), ['curtain_down', 'Baisse le rideau']); assert.equal(ctl.isGoal({ id: 'curtain_down', kind: 'action' }), true); assert.match(el.textContent, /Fin de soirée/);
  t.g.interact('curtain_down'); assert.deepEqual(image(), ['pc', 'Clôture la caisse']);
}));

test('partie reprise en fin de soirée : le joueur arrive face aux flèches du rideau', async () => {
  const { guideNow } = await S('fp/guide.js'); const { startPose } = await S('fp/start.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const { Game } = await S('game.js'); const t = await soir({ people: [] }); t.vide(); const g = Game.restore(t.g.serialize(), { dev: true });
  const { target } = guideNow(g.state, { plan: g.plan() }); assert.equal(target.id, 'curtain_down'); const p = startPose({ spawn: g.spawn(), target, path: (a, b) => g.playerPath(a, b) }); const { stand } = HOTSPOTS.curtain;
  const d = Math.hypot(p.x - stand.x, p.z - stand.z); assert.ok(d > 3 && d < 5, `à ${d.toFixed(1)} m`); assert.ok(Math.sin(p.yaw) * (stand.x - p.x) + Math.cos(p.yaw) * (stand.z - p.z) > d * 0.9, 'il regarde vers la commande');
});

test('vue plan : la pastille du rideau paraît seulement quand il peut se baisser, même pendant une mission', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const t = await soir({ people: [coureur({ arriveIn: 600 })] }); const hotsEl = env.doc.createElement('div'); const faits = [];
  const o = createOverlay({ game: t.g, renderer: { anchorOf: () => null, screenOf: () => ({ x: 600, y: 300, visible: true }) }, hotsEl, namesEl: env.doc.createElement('div'), onAction: (id) => faits.push(id) }); const vues = () => { o.update(t.s, { viewport: VUE }); return hotsEl.children.map((b) => b.textContent); };
  assert.deepEqual(vues(), [], 'quelqu’un est attendu'); t.vide(); assert.deepEqual(vues(), ['Baisser le rideau']); t.s.quests.active = ['Q08']; t.s.quests.step.Q08 = 'propose'; assert.deepEqual(vues(), ['Baisser le rideau']); hotsEl.children[0].click(); assert.deepEqual(faits, ['curtain_down']);
  t.g.interact('curtain_down'); assert.deepEqual(vues(), []);
}));

// ---------- 4. PC ----------

test('PC : la page Aujourd’hui dit où en est le rideau ; sans mission, la carte mène à la clôture', async () => {
  const t = await soir({ people: [coureur({ arriveIn: 600 })] });
  await bureau(t.g, (b) => {
    const note = () => { b.pc.draw(); b.image(); return b.win('today').textContent; }; b.icone('today').click(); assert.match(note(), /La caisse se clôture quand tous les clients sont sortis et le rideau baissé\./);
    t.s.phase = 'closing'; assert.match(note(), /Les portes sont fermées : laisse sortir les derniers clients\./); t.s.phase = 'open'; t.vide(); assert.match(note(), /Plus personne n’est attendu : tu peux baisser le rideau\./); assert.match(b.$('.pc-goal').textContent, /Baisse le rideau/); assert.equal(b.$('.pc-goal').querySelector('.goal-btn').hidden, true, 'il se baisse dans la salle');
    t.g.interact('curtain_down'); note(); assert.match(b.$('.pc-goal').textContent, /Clôture la caisse/); assert.equal(b.$('.pc-goal').querySelector('.goal-btn').textContent, 'Ouvrir Aujourd’hui'); assert.ok(b.bouton('today', 'Clôturer la caisse'));
    b.bouton('today', 'Clôturer la caisse').click(); note(); assert.match(b.$('.pc-goal').textContent, /Passe au jour suivant/);
  });
});

test('PC : une mission qui se fait au PC garde sa pastille, même quand le rideau attend', async () => {
  const { stepApp, pcClosing } = await S('ui/pc/notify.js'); const t = await soir({ mission: true }); const plan = t.g.plan(); t.s.quests.active = ['Q07']; t.s.quests.step.Q07 = 'buy'; t.vide();
  assert.equal(stepApp(t.s, plan), 'catalog'); assert.equal(pcClosing(t.s, plan), null); t.s.quests.active = []; assert.equal(stepApp(t.s, plan), null); assert.equal(pcClosing(t.s, plan).id, 'curtain'); t.s.phase = 'closed'; assert.equal(stepApp(t.s, plan), 'today');
});

// ---------- 5. Relecture ----------

test('comptoir, jour 2 : une promesse refusée s’écrit dans le panneau, le client reste là', () => dom(async (env) => {
  const banc = (id, name) => coureur({ id, name, steps: [{ need: 'bench', min: 12, required: true }] }); const t = await soir({ people: [banc('ana', 'Ana'), banc('bob', 'Bob')] }); t.jusqua(() => t.g.atCounter().length > 1);
  const p = await panneau(env, t.g); p.sheets.open('counter'); const alerte = () => p.root.querySelector('.talk-refusal'); assert.equal(alerte().hidden, true);
  const reserver = () => { p.root.querySelectorAll('input').find((i) => i.getAttribute('value') === 'reserve').fire('change'); bouton(p.root, 'essayer').click(); };
  reserver(); assert.equal(t.visite('ana').state, 'to_locker'); assert.equal(alerte(), null, 'Bob avance jusqu’au comptoir : pas de panneau');
  for (let i = 0; i < 40 && p.root.hidden; i += 1) { t.g.advance(0.1); p.sheets.tick(0.1); } assert.equal(alerte().hidden, true); reserver(); assert.equal(t.visite('bob').state, 'counter_wait');
  assert.equal(alerte().hidden, false); assert.match(alerte().textContent, /déjà réservé/); assert.equal(alerte().getAttribute('role'), 'alert');
  bouton(p.root, 'Laisser partir').click(); assert.equal(t.visite('bob').state, 'leaving');
}));

test('comptoir, jour 2 : poste facultatif absent, aucun bouton « il manque » ; poste remplaçable, « absent, tapis possible »', () => dom(async (env) => {
  const t = await soir({ people: [coureur({ steps: [{ need: 'bench', min: 12, required: true }, { need: 'lat', min: 8 }, { need: 'dumbbells', min: 10 }] })] }); t.comptoir(); const p = await panneau(env, t.g); p.sheets.open('counter');
  assert.deepEqual(p.boutons().map((b) => b[0]), ['L’envoyer essayer', 'Laisser partir']); assert.deepEqual(p.root.querySelector('.talk-needs').children.map((l) => l.textContent), ['Banc disponible', 'Poulie absente', 'Haltères disponibles']);
  const u = await soir({ tapis: true, people: [coureur({ steps: [{ need: 'bike', min: 20, required: true, alts: { run: 1 } }] })] }); u.comptoir(); const q = await panneau(env, u.g); q.sheets.open('counter');
  assert.match(q.root.querySelector('.talk-needs').textContent, /Vélo absent, tapis possible/); assert.deepEqual(q.boutons().map((b) => b[0]), ['L’envoyer essayer', 'Laisser partir']);
}));

// Mission en cours, et ce que disent la carte, les flèches et le PC.
async function ecrans(t, quete, etape) {
  const { guideNow } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const { stepNow } = await S('fp/stepnow.js'); const { stepApp } = await S('ui/pc/notify.js'); const { retryStage } = await S('sim/quests.js'); const plan = t.g.plan(); t.s.quests.active = [quete]; t.s.quests.step[quete] = etape;
  return { etat: () => { const { target, closing } = guideNow(t.s, { plan }); const x = stepText(t.g.objective(), { plan, closing, spec: stepNow(t.s)?.spec }); return [x.title, target?.id ?? null, stepApp(t.s, plan)]; }, stade: () => retryStage(t.s) };
}
const finir = (t) => { t.vide(); assert.equal(t.g.interact('curtain_down').ok, true); };

test('après le rideau, la caisse passe devant une mission du PC, puis le jour suivant devant un achat qui peut attendre', async () => {
  const t = await soir({ mission: true, people: [] }); const e = await ecrans(t, 'Q07', 'buy'); assert.deepEqual(e.etat(), ['Équipe-toi pour la demande', 'pc', 'catalog']);
  finir(t); assert.deepEqual(e.etat(), ['Clôture la caisse', 'pc', 'today']); t.g.closeCash(); assert.deepEqual(e.etat(), ['Passe au jour suivant', 'pc', 'today']);
  t.g.nextDay(); t.s.schedule = []; assert.deepEqual(e.etat().slice(0, 2), ['Équipe-toi pour la demande', 'pc'], 'le lendemain, la mission reprend');
});

test('après la caisse, ce qui se fait ce soir passe avant le jour suivant : ouvrir un avis, proposer un essai, comparer un retour', async () => {
  const t = await soir({ mission: true, people: [] }); t.s.reviews = [{ id: 'r1', day: 2, personId: 'nora', visitId: 'v1', rating: 2, text: 'Pas de tapis.', need: 'run', cause: 'MISSING' }]; finir(t); t.g.closeCash(); const app = async (q, s) => (await ecrans(t, q, s)).etat();
  assert.deepEqual(await app('Q07', 'review'), ['Ouvre le premier avis', 'pc', 'reviews']); assert.deepEqual(await app('Q08', 'propose'), ['Propose un nouvel essai gratuit', 'pc', 'reviews']);
  t.s.visits.v9 = { id: 'v9', personId: 'nora', day: 2, steps: [], retryOf: 'v1', closed: true }; assert.deepEqual(await app('Q08', 'recover'), ['Compare les deux visites', 'pc', 'reviews']);
});

test('Q08, essai raté : la carte propose un autre essai au lieu de comparer encore ; proposé, la soirée se finit', async () => {
  const t = await soir({ mission: true, people: [] }); const { s, g } = t; const v1 = Object.values(s.visits).find((v) => v.closed && v.score !== null); s.reviews = [{ id: 'r1', day: 2, personId: v1.personId, visitId: v1.id, rating: 2, text: 'Pas de tapis.', need: 'run', cause: 'MISSING', read: true }]; s.callbacks = [];
  s.visits.v900 = { ...v1, id: 'v900', day: 2, retryOf: v1.id, closed: true, score: 1, waitSec: 9999, steps: v1.steps.map((x) => ({ ...x, status: 'missed', cause: 'FULL' })) }; const e = await ecrans(t, 'Q08', 'recover'); finir(t); assert.equal(e.etat()[0], 'Clôture la caisse'); g.closeCash();
  assert.deepEqual(e.etat(), ['Compare les deux visites', 'pc', 'reviews']); assert.equal(g.compare('r1').comparison.improved, false); assert.equal(e.stade(), 'failed'); assert.deepEqual(e.etat(), ['Propose un autre essai', 'pc', 'reviews']);
  await bureau(g, (b) => { b.icone('reviews').click(); b.image(); assert.match(b.$('.pc-goal').textContent, /Propose un autre essai/); const essai = b.bouton('reviews', 'Proposer un essai gratuit'); assert.ok(essai.classList.contains('goal-btn'), 'le bouton orange est celui de l’essai'); assert.ok(!b.bouton('reviews', 'Comparer').classList.contains('goal-btn')); essai.click(); b.image(); assert.match(b.win('reviews').textContent, /Essai prévu/); assert.match(b.$('.pc-goal').textContent, /Passe au jour suivant/); });
  assert.deepEqual(e.etat(), ['Passe au jour suivant', 'pc', 'today']);
});

test('Avis : « Essai prévu » vaut pour la personne, sur chacun de ses avis', async () => {
  const t = await soir({ people: [] }); const { s, g } = t; const v1 = Object.values(s.visits).find((v) => v.closed && v.score !== null); s.visits.v800 = { ...v1, id: 'v800' }; const avis = (id, visitId) => ({ id, day: 2, personId: v1.personId, visitId, rating: 2, text: 'Pas de tapis.', need: 'run', cause: 'MISSING', read: true }); s.reviews = [avis('r1', v1.id), avis('r2', 'v800')]; s.callbacks = [];
  await bureau(g, (b) => { b.icone('reviews').click(); const w = () => b.win('reviews'); assert.equal(w().querySelectorAll('button').filter((x) => x.textContent.includes('Proposer un essai')).length, 2); b.bouton('reviews', 'Proposer un essai').click(); b.image(); assert.equal(w().querySelectorAll('button').filter((x) => x.textContent.includes('Proposer un essai')).length, 0); assert.equal(w().querySelectorAll('.pc-set').length, 2); });
});

test('premier soir, le geste en salle garde sa place : la fuite avant la caisse, le ticket avant le jour suivant ; « Clôture la caisse » garde son rang', async () => {
  const t = await soir({ mission: true, people: [] }); t.s.phase = 'closed'; Object.assign(t.s.quests.flags, { leakStarted: true, leakClosed: false, leakCleaned: false, leakFixed: false }); const { guideNow } = await S('fp/guide.js'); const plan = t.g.plan();
  assert.equal((await ecrans(t, 'Q05', 'leak')).etat()[0], 'Arrête la fuite des WC'); t.s.quests.flags.leakFixed = true;
  assert.equal((await ecrans(t, 'Q06', 'pc')).etat()[0], 'Clôture la caisse'); assert.equal(guideNow(t.s, { plan }).closing, null, 'la mission La caisse, étape 2 sur 3');
  t.g.closeCash(); Object.assign(t.s.quests.flags, { ticketFound: true, ticketHung: false }); assert.deepEqual((await ecrans(t, 'Q06', 'ticket')).etat().slice(0, 2), ['Accroche le vieux ticket', 'ticket']);
  assert.equal((await ecrans(t, 'Q07', 'next')).etat()[0], 'Passe au jour 2'); assert.equal(guideNow(t.s, { plan }).closing, null);
});

test('jour 2 sans aucun avis (tout le monde refusé la veille) : pas de flèche vers une fenêtre vide, la carte dit quoi faire', async () => {
  const t = await soir({ mission: true, people: [coureur({ arriveIn: 600 })] }); t.s.reviews = [{ id: 'r0', day: 2, personId: 'ana', visitId: null, text: 'Demande d’essai.', request: true }]; const e = await ecrans(t, 'Q07', 'review');
  assert.deepEqual(e.etat(), ['Fais essayer un client', null, null]); const { badgesOf } = await S('ui/pc/notify.js'); assert.equal(badgesOf(t.g, null).reviews, undefined, 'aucune pastille'); t.vide(); finir(t); assert.equal(e.etat()[0], 'Clôture la caisse');
  t.s.reviews.push({ id: 'r1', day: 3, personId: 'ana', visitId: 'v1', text: 'Pas de tapis.' }); t.g.closeCash(); assert.deepEqual(e.etat(), ['Ouvre le premier avis', 'pc', 'reviews']);
});

test('premier soir, trop tôt pour le rideau : le grand titre le dit, pas « Baisse le rideau »', async () => {
  const { guideNow } = await S('fp/guide.js'); const { stepText } = await S('fp/steps.js'); const g = await etatApresQ03(); const s = g.state; const plan = g.plan(); s.quests.active = ['Q06']; s.quests.step.Q06 = 'close'; Object.assign(s.quests.flags, { leakStarted: true, leakFixed: true }); s.schedule = []; s.t = H(18, 32);
  const vue = () => stepText(g.objective(), { plan, closing: guideNow(s, { plan }).closing }); assert.equal(vue().title, 'Reste ouvert jusqu’à 18 h 40'); assert.match(vue().detail, /Encore un peu tôt/); assert.deepEqual([vue().index, vue().count], [1, 3]); s.t = H(18, 40); assert.equal(vue().title, 'Baisse le rideau');
});

test('bulles : seul un adieu sans signature grandit ; un abonné content garde la sienne ; au comptoir, seul le client servi a une bulle, sans son nom (le panneau le donne)', () => dom(async (env) => {
  const { createOverlay } = await S('ui/overlay.js'); const t = await soir({ people: [coureur(), coureur({ id: 'bob', name: 'Bob', arriveIn: 900 })] }); const { g, s } = t; let ms = 0; const namesEl = env.doc.createElement('div');
  const o = createOverlay({ game: g, renderer: { anchorOf: () => null, screenOf: () => ({ x: 600, y: 300, visible: true }) }, hotsEl: env.doc.createElement('div'), namesEl, onAction: () => {}, now: () => ms }); const lue = () => { for (let k = 0; k < 60; k += 1) { ms += 100; o.update(s, {}); } }; const nom = (id) => namesEl.children.find((c) => c.dataset.id === id);
  t.jusqua(() => t.visite()?.state === 'leaving', () => { for (const v of g.atCounter()) if (v.personId === 'ana') g.serve(v.id, { type: 'trial' }); }); const ana = t.visite(); o.update(s, {}); assert.equal(nom(ana.id).dataset.farewell, 'true');
  const { say } = await S('sim/thoughts.js'); say(s, ana, { cause: 'POSITIVE', text: 'Tout était à sa place. Je reviens demain.' }); o.update(s, {}); assert.equal(nom(ana.id).dataset.farewell, 'true', 'l’adieu finit d’être lu'); lue(); assert.equal(nom(ana.id).dataset.farewell, 'false', 'une autre pensée n’est pas un adieu');
  t.jusqua(() => t.visite('bob')?.state === 'counter_wait'); s.visitors[ana.id] = Object.assign(ana, { state: 'leaving' }); const bob = t.visite('bob');      // elle sort pendant qu'on sert Bob
  o.update(s, {}); assert.deepEqual([nom(ana.id).hidden, nom(bob.id).hidden], [false, false]); o.update(s, { serving: bob.id }); assert.deepEqual([nom(ana.id).hidden, nom(bob.id).hidden], [true, true]);
  say(s, bob, { cause: 'COUNTER', text: 'Enfin quelqu’un.' }); o.update(s, { serving: bob.id }); assert.deepEqual([nom(ana.id).hidden, nom(bob.id).hidden], [true, false], 'il parle : sa bulle');
}));

test('rideau : lâché trop tôt, on dit de maintenir ; annulé en regardant ailleurs, l’appui suivant repart (réglage « basculer »)', () => dom(async (env) => {
  const { createCurtainControl } = await S('ui/curtainctl.js'); const { bindInput } = await S('fp/input.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { holdText } = await S('fp/closing.js'); const t = await soir({ people: [] }); t.vide();
  for (const holdMode of ['hold', 'toggle']) {
    let vise = 'curtain_down'; let courts = 0; let faits = 0; const win = new FakeTarget(); let input = null; const lache = () => { input.drop('interact'); input.drop('use'); };
    const c = createCurtainControl({ game: t.g, hud: { setHold() {} }, onDone: () => { faits += 1; lache(); }, onShort: () => { courts += 1; }, onAway: lache });
    input = bindInput({ target: env.doc.createElement('canvas'), doc: env.doc, win, getSettings: () => ({ ...DEFAULT_SETTINGS, holdMode }), onAction: (a, phase) => { if (phase === 'end') { c.end(); return; } if (phase === 'start') { c.begin(vise); if (!c.holding) input.drop(a); } } }); input.emulateLock();
    const bas = () => win.fire('keydown', { code: 'KeyE' }); const haut = () => win.fire('keyup', { code: 'KeyE' }); const images = (n) => { for (let i = 0; i < n; i += 1) c.tick(0.05, vise); };
    bas(); images(3); if (holdMode === 'toggle') { haut(); bas(); } haut(); assert.deepEqual([courts, faits, c.holding], [1, 0, false], `${holdMode} : lâché trop tôt`);
    bas(); if (holdMode === 'toggle') haut(); images(3); vise = null; images(1); assert.equal(c.holding, false); if (holdMode === 'hold') haut(); assert.equal(courts, 1, 'regarder ailleurs n’est pas lâcher'); vise = 'curtain_down';
    bas(); if (holdMode === 'toggle') haut(); assert.equal(c.holding, true, `${holdMode} : l’appui suivant repart`); images(40); assert.equal(faits, 1);
  }
  assert.equal(holdText('E'), 'Maintiens E pour baisser le rideau.');
}));

test('rideau baissé : le regard glisse vers la porte ; bouger la souris le rend aussitôt', async () => {
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { shutterSpot } = await S('fp/layout.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const t = await soir({ people: [] }); const plan = t.g.plan(); const porte = shutterSpot(plan); assert.ok(porte.x > plan.door.x0 && porte.x < plan.door.x1 && porte.z === 0);
  const fp = createFpView({ game: t.g, renderer: { setFp() {}, anchorOf: () => null }, hud: { setPrompt() {} }, audio: { play() {}, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS }); const { stand } = HOTSPOTS.curtain; const image = (o = {}) => fp.frame(0.05, { actions: {}, playing: true, visible: true, ...o });
  const vers = () => { const a = Math.atan2(porte.x - fp.body.x, porte.z - fp.body.z) - fp.body.yaw; return Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); };
  fp.teleport({ ...stand, yaw: Math.PI, pitch: 0 }); const debut = vers(); assert.ok(debut > 1); fp.turnTo(porte); image(); assert.ok(vers() < debut && vers() > debut / 2, 'sans à-coup'); for (let i = 0; i < 60; i += 1) image(); assert.ok(vers() < 0.02, `${vers()}`);
  fp.teleport({ ...stand, yaw: Math.PI, pitch: 0 }); fp.turnTo(porte); image(); fp.look(4, 0); const { yaw } = fp.body; image(); assert.equal(fp.body.yaw, yaw, 'la souris reprend la main'); fp.turnTo(porte); image({ actions: { forward: true } }); const apres = fp.body.yaw; image(); assert.equal(fp.body.yaw, apres, 'un pas aussi');
});

test('« Reporter », premier soir : une ligne brève dit qu’il revient demain, avant même qu’il sorte', async () => {
  const { createLeaveNotes } = await S('ui/leavenotes.js'); const g = await etatApresQ03(); for (let i = 0; i < 20000 && !g.waitingDecision(); i += 1) { g.advance(1 / 6); for (const v of g.atCounter()) g.serve(v.id, { type: 'trial' }); }
  const w = g.waitingDecision(); const dits = []; const n = createLeaveNotes({ game: g, hud: { flashEl: { hidden: true }, flash: (text) => dits.push(text) } }); g.intervene(w.id, 'defer'); g.advance(1 / 6); n.said(w.id); n.update(0); assert.equal(dits.length, 1); assert.match(dits[0], new RegExp(`^${g.state.people[w.personId].name} revient demain pour `)); n.said(w.id); n.update(10); assert.equal(dits.length, 1);
});
