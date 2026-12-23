// Le carnet de Louise à l'écran (contrat docs/jeux/J3B-HISTOIRE.md, § 8 H36 à H40, § 14 H61, H64, H65) : pages lisibles, ruban, dernière ligne, clavier, écriture
// simple gardée d'une séance à l'autre, contrastes, sifflement de la page 8. Faux DOM, vraie façade Game.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

const MISSIONS = ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08'];
const texte = (t) => t.replace(/\u00a0/g, ' ');
// Une ligne telle qu'on la lit : à la main, la phrase d'un trait pour les lecteurs d'écran, et la même mot à mot à l'écran.
function ligne(p) { const [dite, vue] = [p.querySelector('.sr'), p.querySelector('[aria-hidden="true"]')]; if (!dite) return texte(p.textContent); assert.equal(texte(vue.textContent), dite.textContent); return dite.textContent; }
// finies : { mission: jour } ; stockage : réglages du navigateur, relus comme au vrai démarrage.
async function carnet(fn, { finies = {}, jour = 1, still = true, stockage = new Map() } = {}) {
  const env = installFakeDocument(); const timers = fakeTimers();
  try {
    const { Game } = await S('game.js'); const { createSheets } = await S('ui/sheets.js'); const R = await S('fp/settings.js'); const store = { getItem: (k) => stockage.get(k) ?? null, setItem: (k, v) => stockage.set(k, v) };
    const g = Game.fresh({ dev: true }); Object.assign(g.state.quests.done, finies); g.state.day = jour; let reglages = R.loadSettings(store); const sons = []; const root = env.doc.createElement('div'); root.hidden = true; env.doc.body.append(root);
    const sheets = createSheets({ game: g, root, say: (r) => r, notebook: { timers, still: () => still, audio: { play: (nom, o) => { sons.push([nom, o?.gain ?? 1]); return true; } }, settings: () => reglages, onPlain: (v) => { reglages = R.updateSetting(reglages, 'plainHand', v); R.saveSettings(store, reglages); } } });
    const $ = (s) => root.querySelector(s); const page = () => $('.nb-text'); const cle = (key) => env.doc.activeElement.fire('keydown', { key });
    return await fn({ g, sheets, root, sons, timers, env, $, page, cle, ouvre: () => sheets.open('notebook'), date: () => $('.nb-date').textContent, compte: () => $('.nb-count').textContent, reglages: () => reglages, stockage, bouton: (t) => root.querySelectorAll('button').find((b) => b.textContent.includes(t)) });
  } finally { env.restore(); }
}

test('carnet : un écran à part, le temps s’arrête, Échap peut le fermer ; lisible dès le premier soir', () => carnet((t) => {
  t.ouvre(); assert.deepEqual([t.sheets.kind, t.sheets.closable, t.g.paused, t.root.hidden], ['notebook', true, true, false]); const d = t.$('.nb'); assert.deepEqual([d.getAttribute('role'), d.getAttribute('aria-modal'), d.getAttribute('aria-label')], ['dialog', 'true', 'Le carnet']); assert.ok(d.contains(t.env.doc.activeElement));
  assert.equal(t.date(), 'Cahier de l’accueil'); assert.match(t.compte(), /1 sur 1/); assert.match(t.page().textContent, /Tu gardes la suite pour plus tard\./); for (const nom of ['Page d’avant', 'Page d’après']) assert.equal(t.bouton(nom).getAttribute('aria-disabled'), 'true', nom);
  t.sheets.close(); assert.deepEqual([t.root.hidden, t.g.paused, t.root.children.length], [true, false, 0]);
}));

test('carnet : texte exact des dix pages, dans l’ordre, une par vue ; la dernière ligne sur la dernière page seulement', async () => {
  const { PAGES } = await S('data/notebook.js'); await carnet((t) => {
    t.ouvre(); assert.match(t.compte(), /1 sur 10/); const mots = () => t.page().querySelectorAll('.nb-line').map(ligne);
    for (const [i, p] of PAGES.entries()) { assert.equal(texte(t.date()), p.date); assert.deepEqual(mots(), p.lines); assert.equal(t.page().dataset.hand, p.hand); assert.equal(/plus tard/.test(t.page().textContent), i === PAGES.length - 1, p.id); if (i < PAGES.length - 1) t.bouton('Page d’après').click(); }
    t.bouton('Page d’après').click(); assert.match(t.compte(), /10 sur 10/, 'rien après la dernière'); t.bouton('Page d’avant').click(); assert.match(t.compte(), /9 sur 10/);
  }, { finies: Object.fromEntries(MISSIONS.map((m) => [m, 1])), jour: 3 });
});

test('carnet au clavier : flèches, Page suivante, Début, Fin ; Tab reste dedans', () => carnet(async (t) => {
  t.ouvre(); const ou = () => Number(/(\d+) sur/.exec(t.compte())[1]); for (const [key, n] of [['ArrowRight', 2], ['PageDown', 3], ['ArrowLeft', 2], ['PageUp', 1], ['ArrowLeft', 1], ['End', 5], ['ArrowRight', 5], ['Home', 1]]) { t.cle(key); assert.equal(ou(), n, key); }
  const { focusables } = await S('fp/focus.js'); const arrets = focusables(t.$('.nb')); assert.ok(arrets.includes(t.$('#nb-plain')) && arrets.includes(t.bouton('Fermer'))); assert.equal(arrets.length, 4); arrets.at(-1).focus(); t.cle('Tab'); assert.ok(t.env.doc.activeElement === arrets[0], 'Tab reste dans le carnet');
  t.bouton('Page d’après').focus(); t.cle('ArrowRight'); assert.equal(ou(), 2, 'les flèches marchent aussi depuis un bouton');
}, { finies: { Q01: 1, Q02: 1, Q03: 1 }, jour: 2 }));

test('ruban : première page neuve, puis dernière page ouverte ; la première des deux de Q02', () => carnet((t) => {
  t.g.state.quests.done.Q02 = 1; assert.equal(t.sheets.notebook.hasNew, true); t.ouvre(); assert.equal(t.date(), '11 mars, premier jour'); assert.equal(t.$('.nb-book').dataset.fresh, 'true', 'ruban orange'); assert.equal(t.bouton('Page d’après').dataset.fresh, 'true'); t.sheets.close();
  t.ouvre(); assert.equal(t.date(), '2 avril', 'la première des deux'); t.cle('ArrowRight'); assert.equal(t.date(), '20 avril'); assert.equal(t.sheets.notebook.hasNew, false); t.cle('ArrowLeft'); assert.equal(t.$('.nb-book').dataset.fresh, 'false', 'déjà lue'); t.sheets.close(); t.ouvre(); assert.equal(t.date(), '2 avril', 'la dernière ouverte');
  t.sheets.close(); t.g.state.day = 2; t.g.state.quests.done.Q03 = 2; t.ouvre(); assert.equal(t.date(), '14 octobre, première année');
}, { finies: { Q01: 1 } }));

test('ruban : une page d’un autre jour n’est pas neuve, le carnet s’ouvre au début', () => carnet((t) => { t.ouvre(); assert.equal(t.date(), 'Cahier de l’accueil'); assert.equal(t.sheets.notebook.hasNew, false); }, { finies: { Q01: 1, Q02: 1 }, jour: 4 }));

test('écriture simple : dans le carnet, gardée après relecture des réglages, même texte', async () => {
  const stockage = new Map(); const { SETTINGS_STORAGE_KEY, DEFAULT_SETTINGS, sanitizeSettings } = await S('fp/settings.js'); assert.equal(DEFAULT_SETTINGS.plainHand, false); assert.equal(sanitizeSettings({ plainHand: true }).plainHand, true); assert.equal(sanitizeSettings({ plainHand: 'oui' }).plainHand, false);
  let avant; await carnet((t) => { t.ouvre(); const c = t.$('#nb-plain'); assert.equal(c.getAttribute('role'), 'switch'); assert.equal(t.$('label[for="nb-plain"]').textContent, 'Écriture simple'); assert.deepEqual([c.checked, t.$('.nb').dataset.plain], [false, 'false']); avant = t.page().querySelectorAll('.nb-line').map(ligne).join('|'); assert.ok(t.page().querySelectorAll('.nb-word').length > 20); c.checked = true; c.fire('change'); assert.equal(t.$('.nb').dataset.plain, 'true'); assert.equal(t.page().querySelectorAll('.nb-word').length, 0, 'plus un mot penché'); }, { stockage });
  assert.equal(JSON.parse(stockage.get(SETTINGS_STORAGE_KEY)).plainHand, true); await carnet((t) => { t.ouvre(); assert.deepEqual([t.$('#nb-plain').checked, t.$('.nb').dataset.plain], [true, 'true']); assert.equal(t.page().querySelectorAll('.nb-line').map(ligne).join('|'), avant); }, { stockage });
});

test('page tournée : la feuille passe, s’en va seule, et le nouveau texte est là tout de suite', () => carnet((t) => {
  t.ouvre(); assert.ok(t.$('.nb-leaf'), 'la couverture s’ouvre'); t.timers.run(2000); assert.equal(t.$('.nb-leaf'), null); t.cle('ArrowRight'); assert.equal(t.date(), '11 mars, premier jour'); const f = t.$('.nb-leaf'); assert.equal(f.dataset.way, 'next'); assert.equal(f.getAttribute('aria-hidden'), 'true'); assert.ok(t.sons.some(([nom]) => nom === 'paper'));
  t.cle('ArrowRight'); assert.equal(t.root.querySelectorAll('.nb-leaf').length, 1, 'touches rapides : une seule feuille en l’air'); t.cle('ArrowLeft'); assert.equal(t.$('.nb-leaf').dataset.way, 'back'); t.timers.run(2000); assert.equal(t.$('.nb-leaf'), null); t.cle('ArrowRight'); t.sheets.close(); assert.equal(t.timers.size, 0, 'fermé en pleine feuille : aucun minuteur oublié');
}, { finies: { Q01: 1, Q02: 1 }, jour: 2, still: false }));

test('page 8 : le sifflement passe une fois par ouverture, très bas, avec son sous-titre', () => carnet((t) => {
  t.ouvre(); assert.equal(t.date(), 'Un mercredi, vingt-cinquième année'); const siffle = () => t.sons.filter(([nom]) => nom === 'whistle'); assert.equal(siffle().length, 1); assert.ok(siffle()[0][1] <= 0.4, 'très bas'); const st = t.$('.fp-subtitle'); assert.deepEqual([st.hidden, st.textContent, st.getAttribute('aria-live')], [false, '(Trois notes, sifflées.)', 'polite']);
  t.cle('ArrowLeft'); assert.equal(st.hidden, true, 'page quittée : le sous-titre aussi'); t.cle('ArrowRight'); assert.equal(siffle().length, 1); t.timers.run(6000); assert.equal(st.hidden, true); t.sheets.close(); t.ouvre(); assert.equal(siffle().length, 2);
}, { finies: { Q01: 1, Q02: 1, Q03: 1, Q04: 1, Q05: 1, Q06: 2 }, jour: 2 }));

test('dessins : décoratifs, un par page de Louise, aucun sur celle de Marc', async () => {
  const env = installFakeDocument(); try { const { PAGES } = await S('data/notebook.js'); const { sketch } = await S('ui/notebook-sketches.js'); for (const p of PAGES) { const d = sketch(p.id); if (p.hand === 'marc' || p.id === 'garde') assert.equal(d, null, p.id); else { assert.equal(d.getAttribute('aria-hidden'), 'true', p.id); assert.equal(d.textContent, '', 'aucun mot dans un dessin'); } } } finally { env.restore(); }
});

// Contraste d'après la feuille de style : encres sur le papier le plus sombre, sous-titre et phrase du lendemain sur leur fond.
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
test('contrastes : 7 pour 1 sur le papier, écriture simple et ligne pâle comprises', () => {
  const css = readFileSync(new URL('../../static/jeux/gym-tycoon/js/fp/story.css', import.meta.url), 'utf8'); const v = (nom) => { const m = new RegExp(`--${nom}: (#[0-9a-f]{6})`).exec(css); assert.ok(m, nom); return m[1]; };
  for (const encre of ['nb-louise', 'nb-marc', 'nb-crayon', 'nb-rouge']) for (const papier of ['nb-papier', 'nb-papier-ombre']) assert.ok(contraste(v(encre), v(papier)) >= 7, `${encre} sur ${papier} : ${contraste(v(encre), v(papier)).toFixed(2)}`);
  assert.ok(!/@font-face|url\(["']?https?:/.test(css), 'aucune police à télécharger');
});

test('la touche qui ouvre le carnet le referme aussi ; tenue, elle ne fait rien ; Espace sur un bouton reste à ce bouton', async () => {
  const { DEFAULT_KEYS } = await S('fp/keys.js'); await carnet((t) => {
    t.ouvre(); const e = t.env.doc.activeElement.fire('keydown', { key: 'e', code: DEFAULT_KEYS.interact, repeat: true }); assert.equal(e.stopped, false); assert.equal(t.sheets.kind, 'notebook', 'encore enfoncée depuis l’ouverture');
    const f = t.env.doc.activeElement.fire('keydown', { key: 'e', code: DEFAULT_KEYS.interact }); assert.equal(t.sheets.kind, null); assert.equal(f.stopped, true, 'le jeu ne la reçoit pas : il rouvrirait le carnet');
  }, { finies: { Q01: 1 } });
  const stockage = new Map(); const { SETTINGS_STORAGE_KEY } = await S('fp/settings.js'); stockage.set(SETTINGS_STORAGE_KEY, JSON.stringify({ keys: { ...DEFAULT_KEYS, interact: 'Space' } })); await carnet((t) => { t.ouvre(); assert.equal(t.reglages().keys.interact, 'Space'); t.bouton('Page d’après').fire('keydown', { key: ' ', code: 'Space' }); assert.equal(t.sheets.kind, 'notebook'); t.$('.nb').fire('keydown', { key: ' ', code: 'Space' }); assert.equal(t.sheets.kind, null); }, { finies: { Q01: 1 }, stockage });
});
