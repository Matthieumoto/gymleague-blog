// J3a : gestes du ménage (ui/cleanctl.js), avec un faux jeu, un faux son et une fausse vue. Une seule commande par geste, jamais par image.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { banc, fauxJeu } from './helpers/faux-menage.mjs';

const OEIL = { x: 8, y: 1.65, z: 2 }; const SOL = { id: 'floor_entry', kind: 'renov', label: 'le sol' }; const noms = (jeu, n) => jeu.appels.filter((a) => a[0] === n);
const objet = (o = {}) => ({ id: 'b1', def: 'bench', x: 5, z: 6, rot: 0, dirt: 0.6, status: 'ok', occ: null, ...o });

test('balayer : le masque suit le balai, une seule commande au relâchement, avec le pourcentage atteint', async () => {
  const jeu = await fauxJeu(); const { ctl, note, tool, image } = await banc({ jeu }); assert.equal(ctl.begin('renov', 'floor_entry'), true); assert.equal(tool.name, 'broom'); assert.ok(ctl.holding);
  for (let i = 0; i < 120; i += 1) image(OEIL, { x: 8 + Math.sin(i * 0.2), y: 0, z: 3.4 }, SOL); assert.equal(noms(jeu, 'cleanZone').length, 0, 'rien pendant le geste'); assert.ok(note.peint.length > 10); assert.ok(note.volutes > 1 && note.volutes < 40, `${note.volutes} volutes`); const vu = note.propre.at(-1); assert.equal(vu.label, 'Le sol de l’entrée'); assert.ok(vu.percent > 3);
  ctl.end(); assert.deepEqual(noms(jeu, 'cleanZone'), [['cleanZone', 'floor_entry', Math.floor(note.peint.at(-1)[1])]]); assert.equal(ctl.holding, false); assert.ok(note.boucles[0].arretee); assert.equal(note.boucles[0].n, 'broom'); ctl.end(); assert.equal(noms(jeu, 'cleanZone').length, 1);
  // Reprise : le masque fin est gardé, le pourcentage ne recule pas.
  const avant = note.peint.at(-1)[1]; ctl.begin('renov', 'floor_entry'); image(OEIL, { x: 9.6, y: 0, z: 3.2 }, SOL); assert.ok(note.peint.at(-1)[1] > avant); ctl.end();
});

test('sols voisins : on passe de l’un à l’autre sans relâcher, chacun garde le sien ; hors de portée ou ailleurs, rien', async () => {
  const jeu = await fauxJeu(); const { ctl, note, image } = await banc({ jeu }); const oeil = { x: 6, y: 1.65, z: 6 }; ctl.begin('renov', 'floor_left'); for (let i = 0; i < 80; i += 1) image(oeil, { x: 5 + i / 40, y: 0, z: 7.2 }, { id: i < 40 ? 'floor_left' : 'floor_right', kind: 'renov' }); ctl.end(); assert.deepEqual(noms(jeu, 'cleanZone').map((a) => a[1]).sort(), ['floor_left', 'floor_right']);
  const n = note.peint.length; ctl.begin('renov', 'floor_left'); image(oeil, { x: 1, y: 0, z: 6 }, null); image(oeil, { x: 6, y: 3, z: 9 }, null); image(oeil, { x: 5.4, y: 0, z: 7 }, { id: 'pc', kind: 'pc' }); assert.equal(note.peint.length, n); ctl.end(); assert.equal(noms(jeu, 'cleanZone').length, 2, 'rien de nettoyé : aucune commande');
});

test('touche tenue sans bouger : le geste s’explique une fois, en une ligne ; jamais si l’on bouge, ni en nettoyage assisté', async () => {
  const visibles = (note) => note.dits.filter(([, muet]) => !muet).map(([t]) => t); const immobile = (b, n) => { for (let i = 0; i < n; i += 1) b.image(OEIL, { x: 8, y: 0, z: 3.4 }, SOL); };
  const b = await banc({ jeu: await fauxJeu() }); b.ctl.begin('renov', 'floor_entry'); immobile(b, 60); assert.deepEqual(visibles(b.note), [], 'on lui laisse le temps'); immobile(b, 80); assert.deepEqual(visibles(b.note), ['Tourne la tête ou avance pour balayer plus loin.']); immobile(b, 300); b.ctl.end(); b.ctl.begin('renov', 'floor_entry'); immobile(b, 300); assert.equal(visibles(b.note).length, 1); b.ctl.end();
  const c = await banc({ jeu: await fauxJeu() }); c.ctl.begin('renov', 'floor_entry'); for (let i = 0; i < 200; i += 1) c.image(OEIL, { x: 7 + i / 100, y: 0, z: 3.4 }, SOL); assert.deepEqual(visibles(c.note), []);
  const d = await banc({ jeu: await fauxJeu(), assist: true }); d.ctl.begin('renov', 'floor_entry'); immobile(d, 200); assert.deepEqual(visibles(d.note), []);
});

test('machine déjà posée sur un sol à balayer : le balai passe dessous, la zone ne reste jamais bloquée ; un client ou un meuble l’arrête', async () => {
  const jeu = await fauxJeu({ items: [objet()] }); const { ctl, note, image } = await banc({ jeu }); const oeil = { x: 5, y: 1.65, z: 4.8 };
  ctl.begin('renov', 'floor_left'); image(oeil, { x: 5, y: 0, z: 6 }, { id: 'floor_left', kind: 'renov' }); const avant = note.peint.at(-1)[1];
  image(oeil, { x: 4.6, y: 0, z: 6.4 }, { id: 'b1', kind: 'item' }); assert.ok(note.peint.at(-1)[1] > avant, 'sous le banc aussi'); const n = note.peint.length;
  for (const cible of [{ id: 'v1', kind: 'person' }, { id: 'counter', kind: 'counter' }]) image(oeil, { x: 4.2, y: 0, z: 6.6 }, cible); assert.equal(note.peint.length, n); ctl.end();
  // La vitre, elle, ne se frotte pas à travers une machine.
  ctl.begin('renov', 'glass_left'); image({ x: 4.3, y: 1.65, z: 0.85 }, { x: 4.2, y: 1.4, z: 0 }, { id: 'b1', kind: 'item' }); assert.equal(note.peint.length, n); ctl.end();
});

test('nettoyage assisté : tenir la touche suffit ; à 97 % la zone se termine seule, une commande, une note, un éclat', async () => {
  const jeu = await fauxJeu({ zones: { sheet_counter: 100, sheet_mirror: 100 } }); const { ctl, note, image } = await banc({ jeu, assist: true }); ctl.begin('renov', 'glass_left'); const oeil = { x: 4.3, y: 1.65, z: 0.85 }; let t = 0;
  while (jeu.percent.glass_left < 100 && t < 20) { image(oeil, { x: 4.2, y: 1.4, z: 0 }, { id: 'glass_left', kind: 'renov' }); t += 1 / 60; } assert.ok(t > 7 && t < 9.2, `${t} s`); assert.deepEqual(noms(jeu, 'cleanZone'), [['cleanZone', 'glass_left', 100]]); assert.deepEqual(note.finies, ['glass_left']); assert.deepEqual(note.sons, [['note', 2]], 'troisième zone finie : troisième note'); assert.equal(note.boucles[0].n, 'glass'); assert.equal(note.propre.filter(Boolean).at(-1).done, true); ctl.end(); assert.equal(noms(jeu, 'cleanZone').length, 1);
});

test('dernière zone : l’accord de la salle, une fois, et la main qui n’a plus rien à tenir', async () => {
  const { ZONES } = await S('data/renov.js'); const jeu = await fauxJeu({ zones: Object.fromEntries(ZONES.map((z) => [z.id, z.id === 'web_3' ? 0 : 100])) }); const { ctl, note, image } = await banc({ jeu }); const oeil = { x: 1.35, y: 1.65, z: 5.65 }; assert.equal(ctl.begin('renov', 'floor_left'), false, 'déjà propre'); assert.equal(ctl.begin('renov', 'web_3'), true);
  for (let i = 0; i < 60 && ctl.holding; i += 1) image(oeil, { x: 0.3, y: 3.5, z: 4.6 }, { id: 'web_3', kind: 'renov' }); assert.deepEqual(noms(jeu, 'cleanZone'), [['cleanZone', 'web_3', 100]]); assert.equal(note.salle, 1, 'la vague d’abord'); for (let i = 0; i < 140; i += 1) image(oeil, { x: 3, y: 1, z: 5 }, null); assert.equal(note.salle, 11, 'puis la photo, une fois'); assert.deepEqual(note.sons, [['web', null], ['room_clean', null]]); assert.equal(note.arrets, 1); assert.equal(jeu.photoReady(), true);
});

test('toile : lâchée trop tôt ou regard ailleurs, elle reste', async () => {
  const jeu = await fauxJeu(); const { ctl, image } = await banc({ jeu }); const oeil = { x: 1.35, y: 1.65, z: 8.65 }; const t = { id: 'web_1', kind: 'renov' }; ctl.begin('renov', 'web_1'); for (let i = 0; i < 20; i += 1) image(oeil, { x: 0.3, y: 3.5, z: 9.7 }, t); ctl.end(); ctl.begin('renov', 'web_1'); image(oeil, { x: 0.3, y: 3.5, z: 9.7 }, t); image(oeil, { x: 3, y: 1, z: 9 }, null); assert.equal(ctl.holding, false); assert.equal(jeu.appels.length, 0);
});

test('drap : relâché avant la moitié il retombe, après il vient ; en main, on peut tourner la tête ; le miroir impose le silence', async () => {
  const jeu = await fauxJeu(); const { ctl, note, tissu, image } = await banc({ jeu }); const oeil = { x: 7.6, y: 1.65, z: 8.6 }; const t = { id: 'sheet_mirror', kind: 'renov' }; const tire = (n) => { for (let i = 0; i < n; i += 1) image(oeil, { x: 7.6, y: 1.4, z: 10 }, i % 2 ? t : null); };
  ctl.begin('renov', 'sheet_mirror'); tire(40); ctl.end(); assert.equal(jeu.appels.length, 0); assert.deepEqual(note.draps.filter((d) => typeof d === 'string'), ['prend', 'lache']);
  ctl.begin('renov', 'sheet_mirror'); assert.equal(ctl.quiet, false); tire(60); tissu.clothSpeed = 1.2; tissu.moving = true; tire(1); assert.ok(note.boucles.some((b) => b.n === 'sheet')); ctl.end(); assert.deepEqual(noms(jeu, 'cleanZone'), [['cleanZone', 'sheet_mirror', 100]]); assert.deepEqual(note.sons, [['reveal', null]]); assert.equal(ctl.quiet, true); assert.ok(note.dits.every(([, muet]) => muet), 'aucun texte à l’écran');
  tissu.clothSpeed = 0; tissu.moving = false; for (let i = 0; i < 160; i += 1) image(oeil, { x: 7.6, y: 1.4, z: 10 }, null); assert.equal(ctl.quiet, false); assert.ok(note.boucles.find((b) => b.n === 'sheet').arretee);
});

test('machine : pièce par pièce, une commande par pièce, notes qui montent, accord à la fin', async () => {
  const jeu = await fauxJeu({ items: [objet()] }); const { ctl, note, tool, image } = await banc({ jeu, assist: true }); const oeil = { x: 5, y: 1.65, z: 5 }; const t = { id: 'b1', kind: 'item', label: 'Banc bleu' }; assert.equal(ctl.begin('wipe', 'b1'), true); assert.equal(tool.name, 'cloth'); let s = 0; while (ctl.holding && s < 30) { image(oeil, { x: 5, y: 0.45, z: 6 }, t); s += 1 / 60; }
  const total = (await S('data/pieces.js')).PIECES.bench.pieces.reduce((a, p) => a + p.sec, 0); assert.ok(Math.abs(s - total) < 0.4, `${s} s pour ${total}`); assert.equal(noms(jeu, 'wipePiece').length, 4); assert.equal(new Set(noms(jeu, 'wipePiece').map((a) => a[2])).size, 4); assert.deepEqual(note.sons, [['note', 0], ['note', 1], ['note', 2], ['chord', null]]); assert.deepEqual(note.pieces.map((p) => p[1]), [false, false, false, true]); assert.ok(note.traits > 100); assert.equal(note.boucles[0].n, 'rub');
});

test('machine : un client qui s’installe passe avant, c’est dit une fois ; les pièces finies et l’élan de la pièce restent', async () => {
  const jeu = await fauxJeu({ items: [objet()] }); const { ctl, note, image } = await banc({ jeu, assist: true }); const oeil = { x: 5, y: 1.65, z: 5 }; const t = { id: 'b1', kind: 'item' }; ctl.begin('wipe', 'b1'); for (let i = 0; i < 200; i += 1) image(oeil, { x: 5, y: 0.45, z: 6 }, t); assert.equal(noms(jeu, 'wipePiece').length, 1); const entamee = note.propre.filter(Boolean).at(-1).percent; assert.ok(entamee > 20);
  jeu.wipes.b1 = { ok: false, code: 'busy', message: 'Quelqu’un s’en sert. Attends qu’il ait fini.' }; image(oeil, { x: 5, y: 0.45, z: 6 }, t); image(oeil, { x: 5, y: 0.45, z: 6 }, t); assert.equal(ctl.holding, false); assert.equal(note.dits.filter(([, muet]) => !muet).length, 1); assert.equal(note.arrets, 1); assert.equal(ctl.begin('wipe', 'b1'), false, 'occupée : le geste ne commence pas');
  delete jeu.wipes.b1; ctl.begin('wipe', 'b1'); image(oeil, { x: 5, y: 0.45, z: 6 }, t); assert.ok(note.propre.filter(Boolean).at(-1).percent >= entamee); assert.equal(noms(jeu, 'wipePiece').length, 1);
});

test('machine : trop loin, le geste attend ; en pause, rien n’avance', async () => {
  const jeu = await fauxJeu({ items: [objet()] }); const { ctl, note, image } = await banc({ jeu, assist: true }); const t = { id: 'b1', kind: 'item' }; ctl.begin('wipe', 'b1'); for (let i = 0; i < 300; i += 1) image({ x: 5, y: 1.65, z: 1 }, { x: 5, y: 0.45, z: 6 }, t); for (let i = 0; i < 300; i += 1) image({ x: 5, y: 1.65, z: 5 }, { x: 5, y: 0.45, z: 6 }, t, 1 / 60, false); assert.equal(noms(jeu, 'wipePiece').length, 0); assert.equal(note.traits, 0);
});

test('invites : le geste et la pièce, ou l’état de la machine ; rien d’inventé ailleurs', async () => {
  const jeu = await fauxJeu({ items: [objet(), objet({ id: 'c', def: 'carry_lane' }), objet({ id: 'd', dirt: 0.05 }), objet({ id: 'e' }), objet({ id: 'f' }), objet({ id: 'g', dirt: 0.05, occ: 'v' })], wipes: { d: { ok: false, code: 'clean' }, e: { ok: false, code: 'busy' }, f: { ok: false, code: 'reserved' }, g: { ok: false, code: 'busy' } } }); const { ctl } = await banc({ jeu }); const it = (id, label = 'Banc bleu') => ctl.prompt({ id, kind: 'item', label });
  assert.deepEqual(it('b1'), { text: 'Essuyer l’assise', hold: true }); assert.deepEqual(it('c'), { text: 'Balayer le début du couloir', hold: true }); assert.deepEqual(it('d'), { text: 'Banc bleu, propre', info: true }); assert.deepEqual(it('e'), { text: 'Banc bleu, occupé : à essuyer après', info: true }); assert.deepEqual(it('f'), { text: 'Banc bleu, réservé : à essuyer après', info: true }); assert.equal(it('g'), null, 'occupé et propre : l’invite ordinaire'); assert.equal(it('zz'), null);
  for (const [id, text] of [['sheet_counter', 'Retirer le drap'], ['web_2', 'Enlever la toile d’araignée'], ['glass_right', 'Nettoyer la vitrine'], ['floor_desk', 'Balayer le sol']]) assert.deepEqual(ctl.prompt({ id, kind: 'renov' }), { text, hold: true }); assert.equal(ctl.prompt({ id: 'pc', kind: 'pc' }), null); assert.equal(ctl.prompt(null), null);
});

test('outil : il reste en main trois secondes, puis descend', async () => {
  const jeu = await fauxJeu(); const { ctl, tool, image } = await banc({ jeu }); ctl.begin('renov', 'floor_entry'); image(OEIL, { x: 8, y: 0, z: 3 }, SOL); ctl.end(); for (let i = 0; i < 170; i += 1) image(OEIL, { x: 8, y: 1, z: 3 }, null); assert.equal(tool.name, 'broom'); for (let i = 0; i < 20; i += 1) image(OEIL, { x: 8, y: 1, z: 3 }, null); assert.equal(tool.name, null); ctl.dispose();
});

test('réglage et HUD : nettoyage assisté borné et rangé avec les gestes ; balai et chiffon annoncés', async () => {
  const { DEFAULT_SETTINGS, sanitizeSettings, updateSetting } = await S('fp/settings.js'); assert.equal(DEFAULT_SETTINGS.assist, false); assert.equal(updateSetting(DEFAULT_SETTINGS, 'assist', true).assist, true); assert.equal(sanitizeSettings({ assist: 'oui' }).assist, false); const { SETTINGS_TABS } = await S('fp/pause-menu.js'); assert.ok(SETTINGS_TABS.find((t) => t.id === 'mouse').items.includes('assist'));
  const { TOOLS } = await S('fp/hud-slots.js'); assert.deepEqual([TOOLS.cloth.label, TOOLS.broom.label], ['Chiffon en main', 'Balai en main']); const { ICONS } = await S('fp/icons.js'); for (const t of Object.values(TOOLS)) assert.ok(ICONS[t.icon], t.id);
});
