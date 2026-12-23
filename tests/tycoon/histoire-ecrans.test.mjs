// Écrans de l'histoire (contrat docs/jeux/J3B-HISTOIRE.md, § 4 H20 et H24, § 5, § 14) : le prénom demandé au téléphone, l'inconnu sans visage, le nom et le
// prénom dans Style, la pilule sans jour ni heure la première nuit, la barre du PC, l'écran du lendemain. Faux DOM, vraie façade Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, menage } from './helpers.mjs';
import { installFakeDocument, fakeTimers, FakeTarget } from './helpers/fake-dom.mjs';
import { bureau, kitDemande } from './helpers/bureau.mjs';

const NB = '\u00a0';
async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const bouton = (root, texte) => root.querySelectorAll('button').find((b) => b.textContent.includes(texte));
// Premier appel décroché, première réponse choisie : le champ du prénom est à l'écran.
async function appel(env, { choisir = true } = {}) {
  const { Game } = await S('game.js'); const { createSheets } = await S('ui/sheets.js'); const { plainFace } = await S('fp/face.js');
  const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); const root = env.doc.createElement('div'); root.hidden = true;
  const sheets = createSheets({ game: g, root, say: (r) => r, face: plainFace }); sheets.open('call'); if (choisir) root.querySelector('.talk').fire('keydown', { code: 'Digit1', key: '1' });
  return { g, root, sheets, champ: () => root.querySelector('#talk-name'), erreur: () => root.querySelector('.name-wrong'), fini: () => root.hidden };
}

test('inconnu au téléphone : ni nom ni visage, puis « Marc, ancien gérant » et son visage avec sa réponse', () => dom(async (env) => {
  const t = await appel(env, { choisir: false }); const panel = () => t.root.querySelector('.talk');
  assert.equal(panel().getAttribute('aria-label'), 'Quelqu’un, au téléphone'); assert.equal(t.root.querySelector('.face'), null, 'aucun portrait'); assert.ok(!/Marc/.test(t.root.textContent)); assert.ok(t.root.querySelector('.talk-nobody'));
  panel().fire('keydown', { code: 'Digit1' }); assert.equal(panel().getAttribute('aria-label'), 'Marc, ancien gérant'); assert.equal(t.root.querySelector('.face').dataset.person, 'marc'); assert.match(t.root.querySelector('.talk-said').textContent, /Je m’appelle Marc\. Et toi \?$/);
}));

test('prénom : étiquette liée, focus dans le champ, Entrée raccroche et le retient', () => dom(async (env) => {
  const t = await appel(env); const c = t.champ(); assert.equal(env.doc.activeElement, c); assert.equal(c.getAttribute('autocomplete'), 'off'); assert.equal(c.getAttribute('maxlength'), null, 'maxlength compte autrement');
  assert.equal(t.root.querySelector('label[for="talk-name"]').textContent, 'Je m’appelle'); assert.ok(c.getAttribute('aria-describedby').includes(t.erreur().getAttribute('id'))); assert.equal(t.erreur().getAttribute('role'), 'alert');
  c.value = '  Zoé '; c.fire('input'); c.fire('keyup', { key: 'é' }); c.fire('keydown', { key: 'Enter' }); assert.deepEqual([t.g.state.hero, t.fini(), t.g.paused], [{ v: 1, name: 'Zoé' }, true, false]);
}));

test('prénom : laissé vide, on raccroche sans rien écrire', () => dom(async (env) => { const t = await appel(env); bouton(t.root, 'Raccrocher').click(); assert.deepEqual([t.g.state.hero, t.fini()], [null, true]); }));

test('prénom refusé : la raison s’écrit sous le champ, l’appel reste ouvert ; corrigé, il passe', () => dom(async (env) => {
  const t = await appel(env); const c = t.champ(); assert.equal(t.erreur().hidden, true);
  c.value = 'a'.repeat(29); c.fire('input'); bouton(t.root, 'Raccrocher').click(); assert.equal(t.fini(), false); assert.equal(t.erreur().hidden, false); assert.equal(t.erreur().textContent, '28 caractères au plus.'); assert.deepEqual([c.getAttribute('aria-invalid'), t.g.state.hero], ['true', null]); assert.equal(env.doc.activeElement, c);
  c.value = 'Sa\u202emir'; c.fire('input'); assert.equal(t.erreur().hidden, true, 'la raison s’efface dès qu’on corrige'); bouton(t.root, 'Raccrocher').click(); assert.match(t.erreur().textContent, /ne peut pas servir/);
  c.value = 'Samir'; c.fire('input'); bouton(t.root, 'Raccrocher').click(); assert.deepEqual([t.g.state.hero.name, t.fini()], ['Samir', true]);
}));

test('prénom : la touche qui a choisi la réponse, encore tenue, ne raccroche pas et n’écrit rien', () => dom(async (env) => {
  const t = await appel(env); const c = t.champ();
  for (const key of ['Enter', '1']) { const e = c.fire('keydown', { key, repeat: true }); assert.equal(e.defaultPrevented, true, key); } assert.equal(t.fini(), false, 'l’appel reste ouvert');
  c.fire('keyup', { key: 'Enter' }); assert.equal(c.fire('keydown', { key: '1', code: 'Digit1' }).defaultPrevented, false, 'un vrai chiffre s’écrit'); assert.equal(t.fini(), false);
  assert.equal(c.fire('keydown', { key: 'Enter', isComposing: true }).defaultPrevented, false, 'un accent en cours de frappe'); assert.equal(t.fini(), false); c.fire('keydown', { key: 'Enter' }); assert.equal(t.fini(), true);
}));

test('prénom : tant que ses phrases arrivent, Entrée ou « Raccrocher » les montre toutes sans raccrocher ; ensuite seulement, l’appel se ferme', () => dom(async (env) => {
  for (const geste of ['Entrée', 'bouton']) {
    const t = await appel(env); const c = t.champ(); const champ = t.root.querySelector('.talk-name'); const panneau = t.root.querySelector('.talk'); champ.getAnimations = () => (panneau.dataset.meets === 'true' ? [{}] : []); const fait = () => (geste === 'bouton' ? bouton(t.root, 'Raccrocher').click() : c.fire('keydown', { key: 'Enter' }));
    assert.equal(panneau.dataset.meets, 'true'); c.fire('keyup', { key: 'Enter' }); fait(); assert.deepEqual([t.fini(), t.g.state.hero, panneau.dataset.meets], [false, null, 'seen'], geste); fait(); assert.equal(t.fini(), true, geste);
  }
  const t = await appel(env); const c = t.champ(); const panneau = t.root.querySelector('.talk'); t.root.querySelector('.talk-name').getAnimations = () => (panneau.dataset.meets === 'true' ? [{}] : []); c.value = 'Z'; c.fire('input'); assert.equal(panneau.dataset.meets, 'seen', 'il écrit déjà : tout se montre'); c.value = 'Zoé'; c.fire('input'); c.fire('keydown', { key: 'Enter' }); assert.equal(t.g.state.hero.name, 'Zoé');
}));

test('prénom : les touches tapées ne vont pas au jeu, Échap et Tab si', () => dom(async (env) => {
  const t = await appel(env); const c = t.champ(); for (const key of ['e', 't', 'p', ' ']) assert.equal(c.fire('keydown', { key }).stopped, true, key); for (const key of ['Escape', 'Tab']) assert.equal(c.fire('keydown', { key }).stopped, false, key);
}));

test('prénom : le compteur compte des points de code, et ne paraît qu’à l’approche de la limite', () => dom(async (env) => {
  const t = await appel(env); const c = t.champ(); const compte = t.root.querySelector('.name-count'); c.value = 'Zoé'; c.fire('input'); assert.equal(compte.hidden, true);
  c.value = '💪'.repeat(24); c.fire('input'); assert.deepEqual([compte.hidden, compte.textContent, compte.dataset.over], [false, '24 sur 28', 'false']); c.value = 'a'.repeat(30); c.fire('input'); assert.deepEqual([compte.textContent, compte.dataset.over], ['30 sur 28', 'true']);
}));

test('appel du soir : pas de champ, « Raccrocher » a le focus', () => dom(async (env) => {
  const { createTalk } = await S('ui/talk.js'); const root = env.doc.createElement('div'); let closed = 0; const c = { id: 'c1', callId: 'marc_close_4' }; const v = { ...c, from: 'Marc', role: 'ancien gérant', person: 'marc', stranger: false, ask: null, lines: ['Alors ?'], answers: [{ id: 'ok', label: '« 386 »' }] };
  createTalk({ game: { ringing: () => c, callView: () => v, answerCall: () => ({ ok: true, reply: ['Bien.'] }) }, root, tell: (r) => r, close: () => { closed += 1; } }).call(); root.querySelector('.talk-answer').click();
  assert.equal(root.querySelector('input'), null); assert.equal(env.doc.activeElement, bouton(root, 'Raccrocher')); bouton(root, 'Raccrocher').click(); assert.equal(closed, 1);
}));

test('Style : « Les Forges » déjà écrit et expliqué, nom trop long refusé sous le champ et jamais coupé', async () => {
  await bureau(await kitDemande(), (t) => {
    t.icone('style').click(); const champ = () => t.$('#pc-club-name'); assert.equal(champ().value, 'Les Forges'); assert.equal(champ().getAttribute('maxlength'), null); assert.match(t.win('style').textContent, /Les Forges, c’est le nom du quartier\. Garde-le ou change-le\./);
    champ().value = 'b'.repeat(29); champ().fire('input'); t.bouton('style', 'Enregistrer').click(); assert.equal(t.game.state.clubName, 'Les Forges'); assert.equal(champ().value.length, 29, 'le texte reste'); const raison = t.$('#pc-club-name-wrong'); assert.deepEqual([raison.hidden, raison.textContent], [false, '28 caractères au plus.']);
    champ().value = 'Le Hangar'; champ().fire('input'); t.bouton('style', 'Enregistrer').click(); assert.equal(t.game.state.clubName, 'Le Hangar'); assert.equal(t.$('#pc-club-name-wrong').hidden, true);
  });
});

test('Style : « Ton prénom » se change et s’enlève, sans toucher à la façade', async () => {
  await bureau(await kitDemande(), (t) => {
    t.game.nameHero('Zoé'); t.icone('style').click(); const champ = () => t.$('#pc-hero-name'); assert.equal(champ().value, 'Zoé'); assert.equal(t.$('label[for="pc-hero-name"]').textContent, 'Ton prénom'); const garder = () => t.$('[data-key="save-hero"]');
    champ().value = 'Samir'; champ().fire('input'); t.pc.draw(); assert.equal(champ().value, 'Samir', 'le brouillon survit à un nouveau dessin'); champ().fire('keydown', { key: 'Enter' }); assert.deepEqual(t.game.state.hero, { v: 1, name: 'Samir' }); assert.equal(t.game.state.quests.flags.painted, undefined, 'la façade n’a pas bougé');
    champ().value = 'x\u200b'; champ().fire('input'); garder().click(); assert.equal(t.game.state.hero.name, 'Samir'); assert.equal(t.$('#pc-hero-name-wrong').hidden, false); champ().value = ''; champ().fire('input'); garder().click(); assert.equal(t.game.state.hero, null);
  });
});

test('catalogue vide : personne ne promet d’appeler', async () => { const { createCatalog } = await S('ui/pc/apps/catalog.js'); await bureau(await kitDemande(), (t) => { const s = structuredClone(t.game.state); s.quests.flags.tutorialShop = null; s.quests.active = []; const c = createCatalog({ game: { state: s, objective: () => null }, say: () => {}, rid: () => 'x', machine: () => null, redraw() {}, announce() {}, timers: t.timers }); assert.match(c.draw()[0].textContent, /^Aucune offre pour l’instant\.$/); }); });

test('pilule : rien la première nuit, la caisse après l’appel, « Avant l’ouverture » le lendemain, puis l’heure', () => dom(async () => {
  const { Game } = await S('game.js'); const { momentOf } = await S('fp/moment.js'); const { createStatusView } = await S('fp/status.js'); const v = createStatusView({ timers: fakeTimers() }); const g = Game.fresh({ dev: true });
  const vu = () => { v.set({ ...momentOf(g.state), cashCents: g.state.cashCents, now: 0, share: 0, stopped: false }); return v.el.querySelectorAll('span').filter((e) => !e.hidden && ['fp-day', 'fp-clock', 'fp-cash'].includes(e.className)).map((e) => e.className); }; const traits = () => v.el.querySelector('.fp-status-rule').hidden;
  vu(); assert.equal(v.el.hidden, true, 'la nuit : aucune pilule'); g.interact('curtain'); g.interact('breaker'); vu(); assert.equal(v.el.hidden, true);
  g.answerCall(g.ringing().id, 'equipped'); assert.deepEqual(vu(), ['fp-cash']); assert.deepEqual([v.el.hidden, v.el.querySelector('.fp-cash').textContent, traits(), v.amount.hidden], [false, `600,00${NB}€`, true, true], 'la caisse seule, sans montant qui saute'); assert.ok(!/Heure|Jour/.test(v.el.textContent), 'rien à lire non plus');
  menage(g); assert.deepEqual(vu(), ['fp-day', 'fp-clock', 'fp-cash']); assert.equal(v.el.querySelector('.fp-clock').textContent, 'Avant l’ouverture'); assert.ok(!/Heure/.test(v.el.textContent)); assert.equal(traits(), false);
  const soir = await etatApresQ03(); v.set({ ...momentOf(soir.state), cashCents: 23500, now: 10 }); assert.equal(v.el.querySelector('.fp-clock').textContent, '18 h 00'); assert.match(v.el.textContent, /Heure/);
}));

test('barre du PC : « Un soir d’octobre », puis « Jour 1, avant l’ouverture », puis l’heure', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); const jour = (t) => { t.image(); return t.$('.pc-day').textContent; };
  await bureau(g, (t) => { assert.match(jour(t), /Un soir d’octobre$/); g.answerCall(g.ringing().id, 'equipped'); menage(g); assert.match(jour(t), /Jour 1, avant l’ouverture$/); }); await bureau(await etatApresQ03(), (t) => assert.match(jour(t), /Jour 1, 18 h 00$/));
});

test('petit écran du PC : un nom de 28 signes tient entier sur l’enseigne, en plus petit', async () => {
  const { drawDesktop } = await S('ui/pc/miniature.js'); const lu = (name) => { const out = []; const g = new Proxy({ fillText: (t) => out.push([t, g.font]) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } }); drawDesktop(g, { name, color: '#ff6a13', on: true }, 640, 400); return out; };
  const taille = (l, t) => Number(/([\d.]+)px/.exec(l.find(([x]) => x === t)[1])[1]); const long = 'Salle de sport des Forges 28'; assert.equal(Array.from(long).length, 28); assert.ok(taille(lu(long), long.toUpperCase()) < taille(lu('Les Forges'), 'LES FORGES')); assert.equal(taille(lu('Dix-huit lettres !!'.slice(0, 18)), 'DIX-HUIT LETTRES !'), taille(lu('Les Forges'), 'LES FORGES'), 'jusqu’à 18, rien ne change');
  const muscles = '💪'.repeat(28); assert.ok(lu(muscles).every(([t]) => !/[\ud800-\udbff](?![\udc00-\udfff])/.test(t)), 'aucun signe coupé en deux');
});

test('sous-titre d’histoire : affiché même sans l’option des sous-titres, lu à voix haute, puis il s’efface', () => dom(async (env) => {
  const { createHud } = await S('fp/hud.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const timers = fakeTimers(); const root = env.doc.createElement('div'); const hud = createHud({ root, settings: { ...DEFAULT_SETTINGS, captions: false }, timers }); const el = root.querySelector('.fp-subtitle');
  assert.deepEqual([el.hidden, el.getAttribute('aria-live')], [true, 'polite']); hud.subtitle('(Dedans, des clés.)', { ms: 7000 }); assert.deepEqual([el.hidden, el.textContent], [false, '(Dedans, des clés.)']); timers.run(6900); assert.equal(el.hidden, false); timers.run(200); assert.equal(el.hidden, true); hud.subtitle('a'); hud.dispose(); assert.equal(timers.size, 0);
}));

// Écran du lendemain. suite : ordre des moments, avec l'heure (ms).
async function lendemain(env, { still = false, onDark = () => {} } = {}) {
  const { createNextDay, NEXTDAY_MS } = await S('ui/nextday.js'); const timers = fakeTimers(); const win = new FakeTarget(); const suite = []; const root = env.doc.createElement('div');
  const n = createNextDay({ root, still: () => still, timers, win, onDark: () => { suite.push('noir'); onDark(); }, onDone: () => suite.push('lumière') }); return { n, el: root.querySelector('.nextday'), timers, win, suite, MS: NEXTDAY_MS };
}
test('lendemain : noir, puis la salle se prépare dessous, puis la lumière ; une phrase entre les deux', () => dom(async (env) => {
  const { COPY } = await S('data/intro.js'); const t = await lendemain(env); assert.deepEqual([t.MS.fall, t.MS.read, t.MS.rise], [600, 2400, 800]); assert.deepEqual([t.n.active, t.el.hidden], [false, true]);
  t.n.play(); assert.deepEqual([t.n.active, t.el.hidden, t.el.dataset.step, t.suite.length], [true, false, 'fall', 0], 'rien ne bouge avant le noir complet'); t.timers.run(590); assert.deepEqual(t.suite, []); t.timers.run(20); assert.deepEqual([t.suite, t.el.dataset.step], [['noir'], 'dark']); assert.equal(t.el.textContent, COPY.next); assert.equal(t.el.querySelector('p').getAttribute('aria-live'), 'polite');
  t.timers.run(2380); assert.equal(t.el.dataset.step, 'dark'); t.timers.run(20); assert.equal(t.el.dataset.step, 'rise'); assert.deepEqual(t.suite, ['noir']); t.timers.run(800); assert.deepEqual([t.suite, t.n.active, t.el.hidden, t.timers.size], [['noir', 'lumière'], false, true, 0]);
  t.n.play(); t.n.play(); assert.equal(t.suite.length, 2, 'relancé en route : une seule fois'); t.timers.run(4000); assert.deepEqual(t.suite.slice(2), ['noir', 'lumière']);
}));

test('lendemain abrégé : E, Entrée ou clic, jamais avant que la salle soit prête, et rien ne passe au jeu', () => dom(async (env) => {
  for (const [type, init] of [['keydown', { code: 'KeyE', key: 'e' }], ['keydown', { code: 'Enter', key: 'Enter' }], ['mousedown', { button: 0 }]]) {
    const t = await lendemain(env); t.n.play(); t.timers.run(700); let arret = 0; const e = t.win.fire(type, { ...init, stopImmediatePropagation: () => { arret += 1; } }); assert.deepEqual([e.defaultPrevented, arret], [true, 1], type); t.timers.run(t.MS.settle); assert.equal(t.el.dataset.step, 'rise', init.code ?? 'clic'); t.timers.run(800); assert.deepEqual(t.suite, ['noir', 'lumière']); assert.equal(t.win.count('keydown'), 0, 'plus rien d’écouté');
  }
  const tot = await lendemain(env); tot.n.play(); tot.timers.run(100); tot.n.skip(); assert.deepEqual(tot.suite, [], 'pas avant le noir'); tot.timers.run(500); assert.deepEqual(tot.suite, ['noir']); tot.timers.run(tot.MS.settle + 800); assert.deepEqual(tot.suite, ['noir', 'lumière']);
  const tenu = await lendemain(env); tenu.n.play(); tenu.timers.run(700); tenu.win.fire('keydown', { code: 'KeyE', repeat: true, stopImmediatePropagation() {} }); tenu.timers.run(1000); assert.equal(tenu.el.dataset.step, 'dark', 'une touche restée tenue n’abrège rien'); tenu.win.fire('keydown', { code: 'KeyZ' }); assert.equal(tenu.el.dataset.step, 'dark'); tenu.n.skip(); tenu.n.skip(); tenu.timers.run(900); assert.deepEqual(tenu.suite, ['noir', 'lumière']);
}));

test('lendemain : animations réduites, sans fondu ; une panne sous le noir ne laisse pas l’écran noir', () => dom(async (env) => {
  const t = await lendemain(env, { still: true }); t.n.play(); t.timers.run(0); assert.deepEqual([t.suite, t.el.dataset.step], [['noir'], 'dark']); t.timers.run(2400); assert.deepEqual(t.suite, ['noir', 'lumière']); assert.equal(t.el.hidden, true);
  const { error } = console; let dit = 0; console.error = () => { dit += 1; }; try { const p = await lendemain(env, { onDark: () => { throw new Error('panne'); } }); p.n.play(); p.timers.run(5000); assert.deepEqual([p.suite, p.el.hidden, dit], [['noir', 'lumière'], true, 1]); } finally { console.error = error; }
}));

test('carte « Partie ouverte ailleurs » : elle garde le focus quand un voile ou le menu pause paraît derrière, et elle est devant l’intro', () => dom(async (env) => {
  const { gate, gateOpen, closeGate, haltGate } = await S('ui/gate.js'); const { readFileSync } = await import('node:fs'); const lis = (f) => readFileSync(new URL(`../../static/jeux/gym-tycoon/${f}`, import.meta.url), 'utf8'); const el = env.doc.createElement('div'); el.setAttribute('id', 'gate'); el.hidden = true; env.doc.body.append(el); env.doc.getElementById = (id) => env.doc.body.querySelector(`#${id}`);
  assert.equal(gateOpen(), false); haltGate('conflict'); assert.equal(gateOpen(), true); const recharger = bouton(el, 'Recharger'); assert.equal(env.doc.activeElement, recharger); const voile = env.doc.createElement('button'); env.doc.body.append(voile); voile.focus(); env.doc.fire('focusin', { target: voile }); assert.equal(env.doc.activeElement, recharger, 'Entrée reste à « Recharger »');
  closeGate(); voile.focus(); env.doc.fire('focusin', { target: voile }); assert.equal(env.doc.activeElement, voile); gate('Connexion', 'texte'); env.doc.fire('focusin', { target: voile }); assert.equal(env.doc.activeElement, voile, 'carte sans bouton : rien à garder');
  const rang = (css, sel) => Number(new RegExp(`${sel} \\{[^}]*z-index: (\\d+)`).exec(css)[1]); assert.ok(rang(lis('tycoon.css'), '#gate') > rang(lis('js/fp/intro.css'), '\\.intro')); assert.ok(rang(lis('tycoon.css'), '#gate') > rang(lis('js/fp/story.css'), '\\.nextday'));
}));
