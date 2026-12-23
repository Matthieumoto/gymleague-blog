// La réserve et le geste « déplacer » (retours de la bêta) : un carton par article en stock, visible, visable et prenable ; une machine posée et libre
// se prend d'une touche, sans PC ni stock, sans coût, et revient exactement où elle était si on annule. Rien de nouveau dans la sauvegarde.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';
import { bureau } from './helpers/bureau.mjs';

const vers = (fx, fz, p, y = 1.65) => { const [dx, dy, dz] = [p.x - fx, p.y - y, p.z - fz]; return { eye: { x: fx, y, z: fz }, dir: { x: dx, y: dy, z: dz } }; };
const milieu = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 });
const stock = (g, n, def = 'dumbbell_rack') => { for (let i = 0; i < n; i += 1) g.state.inventory.push({ uid: `inv${500 + i}`, def, offer: 'dumbbell_set' }); return g; };

// --- Places ----------------------------------------------------------------------------------------------------------------
test('réserve : dix-huit places dans la pièce, jamais devant la porte, la vanne, le chariot ni dans le passage ; piles droites de six au plus', async () => {
  const { SLOTS, PILE } = await S('sim/storage.js'); const g = await S('sim/geometry.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const salle = g.ROOMS.find((r) => r.id === 'reserve'); const porte = g.OPENINGS.find((o) => o.id === 'reserve_door'); const chariot = g.FURNITURE.find((f) => f.id === 'trolley'); const etagere = g.FURNITURE.find((f) => f.id === 'shelves');
  assert.equal(SLOTS.length, 18); const libre = (b, r) => !g.overlaps(b, r);
  for (const s of SLOTS) {
    assert.ok(s.box.x0 >= salle.x0 && s.box.x1 <= salle.x1 && s.box.z0 >= salle.z0 && s.box.z1 <= salle.z1, s.id); assert.ok(s.pile ? libre(s.box, etagere) : s.box.y1 < etagere.y1, `${s.id} sur ou hors de l’étagère`);
    assert.ok(libre(s.box, { x0: porte.x0 - 1.1, x1: porte.x1, z0: porte.z0, z1: porte.z1 }), `${s.id} devant la porte`); assert.ok(libre(s.box, { x0: 0, x1: 1, z0: HOTSPOTS.water.z - 0.35, z1: HOTSPOTS.water.z + 0.35 }), `${s.id} devant la vanne`); assert.ok(libre(s.box, chariot), `${s.id} dans le chariot`);
    if (s.pile) assert.ok(s.box.y1 <= PILE * 0.3, `${s.id} trop haut`);
  }
  for (const a of SLOTS) for (const b of SLOTS) if (a.id < b.id) assert.ok(!g.overlaps(a.box, b.box) || a.box.y1 <= b.box.y0 + 1e-9 || b.box.y1 <= a.box.y0 + 1e-9, `${a.id} et ${b.id}`);
  // Les piles sont là où le joueur ne peut déjà pas marcher : aucun nouveau solide, tous les accès restent atteints.
  const grille = g.playerGrid([]); for (const s of SLOTS.filter((x) => x.pile)) assert.equal(g.cellReached(g.reachableCells(grille, g.PLAYER_SPAWN), s), false, `${s.id} dans le passage`);
});

test('réserve : chaque carton garde sa place quand on en prend un autre ; une pile se tasse ; au-delà des places, le dernier les compte', async () => {
  const { assignSlots, parcelsOf, SLOTS } = await S('sim/storage.js'); const uids = Array.from({ length: 12 }, (_, i) => `u${i}`); const un = assignSlots(new Map(), uids); assert.deepEqual([...un.values()].map((s) => s.id), SLOTS.slice(0, 12).map((s) => s.id));
  const deux = assignSlots(un, uids.filter((u) => u !== 'u1')); for (const u of ['u0', 'u2', 'u5', 'u8']) assert.equal(deux.get(u), un.get(u), u); assert.equal(assignSlots(deux, [...deux.keys(), 'neuf']).get('neuf').id, un.get('u1').id, 'la place rendue sert au suivant');
  const sans = assignSlots(un, uids.filter((u) => u !== 'u6')); const dos = [...sans].filter(([, s]) => s.pile === 'back').map(([, s]) => s.y).sort((a, b) => a - b); assert.deepEqual(dos.map((y) => Math.round(y / 0.295)), dos.map((_, k) => k), 'aucun carton en l’air');
  const inv = Array.from({ length: 21 }, (_, i) => ({ uid: `v${i}`, def: 'bench' })); const l = parcelsOf(inv, assignSlots(new Map(), inv.map((i) => i.uid))); assert.equal(l.length, 18); assert.deepEqual([l[0].more, l.at(-1).more], [0, 3]); assert.deepEqual([...parcelsOf([{ uid: 'x', def: 'inconnu' }], new Map())], []);
});

// --- Achat, livraison ------------------------------------------------------------------------------------------------------
test('achat : un carton par article, tout de suite ; la livraison de demain arrive demain ; posé ou vendu, le carton s’en va ; rien de plus dans la sauvegarde', async () => {
  const g = await clubEquipe({ seed: 7 }); g.devSkipTo(2); const s = g.state; s.cashCents = 900000; s.flags.catalogOpen = true; const cles = Object.keys(JSON.parse(g.serialize())).sort(); const avant = g.parcels().length;
  assert.equal(g.buy('dumbbell_set', 'a1').ok, true); assert.equal(g.parcels().length, avant + 1); assert.equal(g.parcels().at(-1).name, 'Support d’haltères'); assert.equal(g.parcels(), g.parcels(), 'même liste tant que rien ne bouge');
  assert.equal(g.buy('treadmill_new', 'a2').ok, true); assert.equal(g.parcels().length, avant + 1, 'pas encore livré'); for (let i = 0; s.phase !== 'closed' && i < 40000; i += 1) { g.advance(0.25); for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.curtain().ready) g.interact('curtain_down'); }
  g.closeCash(); g.nextDay(); assert.equal(g.parcels().at(-1).def, 'treadmill', 'livré le lendemain'); assert.equal(g.parcels().length, avant + 2);
  const p = g.parcels().find((x) => x.def === 'treadmill'); assert.equal(g.place({ uid: p.uid, x: 9.5, z: 8, rot: 0 }).ok, true); assert.equal(g.parcels().length, avant + 1); assert.deepEqual(Object.keys(JSON.parse(g.serialize())).sort(), cles); assert.doesNotMatch(g.serialize(), /rack-0|"slot"/);
});

test('le lot Hybride donne deux cartons, le kit du banc aucun : ses pièces vont avec le banc, sur le chariot', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.state.quests.flags.tutorialShop = 'all'; g.buy('lot_hybrid', 'h'); g.buy('bench_kit', 'k'); assert.deepEqual(g.parcels().map((p) => p.def), ['kettlebell_rack', 'carry_lane']);
});

// --- Viser et prendre ------------------------------------------------------------------------------------------------------
test('carton visé depuis la réserve, sur l’étagère comme au sol : invite « Prendre », et E le passe en main sans rien écrire dans la partie', async () => {
  const g = stock(await etatApresQ03(), 9); const { promptFor } = await S('fp/prompts.js'); const debout = { rack: [1, 2.9], pile: [1.8, 2.6] };
  for (const p of g.parcels()) {
    const [fx, fz] = debout[p.slot.pile ? 'pile' : 'rack']; const { eye, dir } = vers(fx, fz, milieu(p.slot.box)); const t = g.aim(eye, dir); if (p.slot.pile === 'back' && p.slot.y < 0.8 && g.parcels().some((o) => o.slot.pile === 'front')) continue;
    assert.equal(t?.kind, 'parcel', `${p.slot.id} : ${t?.kind}`); assert.equal(promptFor(t).text, 'Prendre le carton : Support d’haltères'); const avant = g.serialize(); const r = g.interactAt(t.id, eye); assert.deepEqual([r.ok, r.open, r.take], [true, 'take', { uid: t.id.slice(7), def: 'dumbbell_rack' }]); assert.equal(g.serialize(), avant);
  }
  const loin = vers(6, 5, milieu(g.parcels()[0].slot.box)); assert.notEqual(g.aim(loin.eye, loin.dir)?.kind, 'parcel', 'de la salle, un mur cache'); assert.equal(g.interactAt(g.parcels()[0].id, { x: 6, z: 5 }).code, 'too_far');
});

test('banc sur le chariot : sans kit, l’invite dit ce qui manque ; avec le kit, il se prend ; sous son drap, seul le chariot se vise', async () => {
  const { Game } = await S('game.js'); const { promptFor } = await S('fp/prompts.js'); const g = Game.fresh({ dev: true }); g.state.quests.flags.tutorialShop = 'all'; const { eye, dir } = vers(1.4, 2.6, { x: 1.3, y: 0.7, z: 3.5 }); assert.equal(g.aim(eye, dir).id, 'trolley'); g.interact('trolley');
  let t = g.aim(eye, dir); assert.deepEqual([t.kind, t.ready], ['stored', false]); assert.equal(promptFor(t).info, true); assert.equal(g.interactAt('i1', eye).code, 'no_kit'); g.buy('bench_kit', 'k'); t = g.aim(eye, dir); assert.equal(t.ready, true); assert.equal(promptFor(t).text, 'Prendre : Banc bleu'); assert.deepEqual(g.interactAt('i1', eye).take, { itemId: 'i1', def: 'bench', rot: 0 });
  assert.equal(g.place({ itemId: 'i1', x: 6, z: 5, rot: 0 }).ok, true); assert.notEqual(g.aim(eye, dir)?.kind, 'stored');
});

test('étape « installe ton matériel » : un carton visé porte la touche orange, comme le PC', async () => {
  const { createGuideControl } = await S('ui/guidectl.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const { menage } = await import('./helpers.mjs'); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley'); g.buy('bench_kit', 'k');
  const c = createGuideControl({ game: g, view3d: { top: null, setTarget() {}, draw() {}, hide() {} }, beacon: { update() {} } }); c.frame(0, { enabled: true, view: 'fp', busy: false, placing: false, pos: { x: 1.6, z: 2.6 } }); assert.equal(c.isGoal({ id: 'i1', kind: 'stored', ready: true }), true); assert.equal(c.isGoal({ id: 'i1', kind: 'item' }), false);
});

// --- Déplacer directement --------------------------------------------------------------------------------------------------
async function main(g, vise) {
  const { createMoveControl } = await S('ui/movectl.js'); const { createPlaceControl } = await S('ui/placectl.js'); const n = { flash: [], tell: [], carry: [], pose: 0, secoue: 0 }; const hud = { setPlacement() {}, flash: (t) => n.flash.push(t), nudgePrompt: () => { n.secoue += 1; } };
  const place = createPlaceControl({ game: g, renderer: { setGhost() {}, carry: (p) => n.carry.push(p) }, hud }); const fp = { aim: () => vise.t, interact: () => ({ target: vise.t, result: g.interactAt(vise.t.id, vise.eye) }) };
  const move = createMoveControl({ game: g, fp, hud, tell: (r, a) => { n.tell.push([r.ok, r.message ?? '', a]); return r; }, place, start: (p) => { n.pose += 1; place.start(p); }, stop: () => place.cancel() }); return { n, place, move };
}
test('déplacer : la machine visée passe en main d’une touche, garde son sens, se pose ailleurs, sans coût ni passage par le stock', async () => {
  const g = await etatApresQ03(); const caisse = g.state.cashCents; const { move, place, n } = await main(g, { t: { id: 'i1', kind: 'item' } }); move.key(); assert.equal(place.active, true); assert.deepEqual([place.state.itemId, place.state.rot], ['i1', 0]); assert.equal(g.state.inventory.length, 0); assert.equal(g.state.items.find((i) => i.id === 'i1').stored, false);
  assert.equal(g.playerSolids().some((b) => b.id === 'i1'), false, 'en main, elle ne barre plus le chemin'); place.moveTo({ x: 6, z: 6.5 }); place.frame({ view: 'plan' }); const r = place.commit({ x: 6, z: 2 }); assert.equal(r.ok, true, r.message); assert.deepEqual([g.state.cashCents, g.state.items.filter((i) => i.def === 'bench').length], [caisse, 1]); assert.equal(g.playerSolids().some((b) => b.id === 'i1'), true); assert.deepEqual(n.carry.at(-1), null);
});
test('déplacer puis annuler, ou rappuyer sur la touche : la partie est la même au caractère près', async () => {
  const g = await etatApresQ03(); const avant = g.serialize(); const { move, place, n } = await main(g, { t: { id: 'i1', kind: 'item' } }); move.key(); place.moveTo({ x: 9, z: 9 }); place.key('rotate'); place.frame({ view: 'plan' }); place.cancel(); assert.equal(g.serialize(), avant); move.key(); assert.equal(place.active, true); move.key(); assert.equal(place.active, false); assert.equal(g.serialize(), avant); assert.equal(n.pose, 2);
});
test('machine occupée, attendue ou réservée : elle reste en place, l’invite et le message le disent ; la règle vaut aussi depuis le PC', async () => {
  const g = await etatApresQ03(); const s = g.state; const { itemStatus } = await S('fp/prompts.js'); const { move, place, n } = await main(g, { t: { id: 'i1', kind: 'item' } }); const banc = s.items.find((i) => i.id === 'i1'); const poser = () => g.place({ itemId: 'i1', x: 6, z: 6.5, rot: 0 });
  assert.equal(g.moveBlock('i1'), null); const cas = { busy: (v) => { v.v1 = { id: 'v1', stationId: 'i1', state: 'use' }; }, claimed: (v) => { v.v1 = { id: 'v1', stationId: 'i1', state: 'to_station' }; } };
  for (const [code, mets] of Object.entries(cas)) { s.visitors = {}; mets(s.visitors); assert.equal(g.moveBlock('i1').code, code); move.key(); assert.equal(place.active, false, code); assert.equal(n.tell.at(-1)[0], false); assert.match(n.tell.at(-1)[1], /attends/); const r = poser(); assert.deepEqual([r.ok, r.code], [false, code]); }
  s.visitors = {}; s.reservations = [{ itemId: 'i1', personId: 'nora', from: s.t, until: s.t + 600 }]; assert.equal(g.moveBlock('i1').code, 'reserved'); assert.equal(itemStatus(banc, g.moveBlock('i1')).text, 'Réservé'); s.reservations = []; const casiers = s.items.find((i) => i.def === 'lockers'); s.visitors.v2 = { id: 'v2', lockerId: casiers.id, state: 'dressing' }; assert.equal(g.moveBlock(casiers.id).code, 'busy'); assert.equal(n.secoue, 2); s.visitors = {}; assert.equal(poser().ok, true); assert.equal(g.moveBlock('inconnu').code, 'unknown');
});
test('la touche prend aussi un carton ; rien de visé : elle dit quoi viser', async () => {
  const g = stock(await etatApresQ03(), 1); const p = g.parcels()[0]; const { eye } = vers(1, 2.9, milieu(p.slot.box)); const vise = { t: { id: p.id, kind: 'parcel' }, eye }; const { move, place, n } = await main(g, vise); move.key(); assert.equal(place.state.uid, p.uid); place.cancel(); assert.equal(g.parcels().length, 1); vise.t = null; move.key(); assert.equal(place.active, false); assert.match(n.tell.at(-1)[1], /Vise une machine/);
});
test('un article neuf dans la réserve : une ligne, une fois, les mains vides seulement', async () => {
  const g = await etatApresQ03(); const { move, n } = await main(g, { t: null }); move.frame(true); assert.deepEqual(n.flash, []); stock(g, 1); move.frame(false); assert.deepEqual(n.flash, []); move.frame(true); move.frame(true); assert.deepEqual(n.flash, ['Dans la réserve, sur l’étagère : Support d’haltères.']); g.state.inventory = []; stock(g, 4, 'bench').state.inventory.splice(0, 1); move.frame(true); assert.equal(n.flash.at(-1), '3 cartons t’attendent dans la réserve.');
});
test('touche B : réglable, sans conflit ; chez qui l’a déjà prise, la première libre ; elle s’affiche dans l’invite d’une machine libre', async () => {
  const { DEFAULT_KEYS, ACTION_LABELS, sanitizeKeys } = await S('fp/keys.js'); const { PLACE_KEYS } = await S('fp/placement.js'); assert.equal(DEFAULT_KEYS.move, 'KeyB'); assert.equal(ACTION_LABELS.move, 'Déplacer une machine'); assert.equal(new Set(Object.values(DEFAULT_KEYS)).size, Object.keys(DEFAULT_KEYS).length); assert.ok(!Object.values(PLACE_KEYS).flat().includes('KeyB'));
  const { move: _, ...avant } = DEFAULT_KEYS; assert.deepEqual(sanitizeKeys(avant), DEFAULT_KEYS, 'réglages d’avant'); assert.deepEqual(sanitizeKeys({ ...avant, interact: 'KeyB' }), { ...avant, interact: 'KeyB', move: 'KeyN' });
  const { installFakeDocument, fakeTimers } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try {
    const { createHud } = await S('fp/hud.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const root = document.createElement('div'); const hud = createHud({ root, settings: DEFAULT_SETTINGS, keyLabel: (c) => c.replace(/^Key/, ''), timers: fakeTimers(), onRebind: () => ({ ok: true }) }); hud.show({ reticle: true, veil: null, pause: false }); const el = root.querySelector('.fp-prompt-move');
    hud.setPrompt({ text: 'Banc bleu, libre', info: true, move: true }); assert.deepEqual([el.hidden, el.textContent], [false, 'BDéplacer']); hud.setPrompt({ text: 'Banc bleu, occupé', info: true }); assert.equal(el.hidden, true);
  } finally { env.restore(); }
});

// --- PC --------------------------------------------------------------------------------------------------------------------
test('PC : après l’achat, une ligne dit où aller chercher le carton ; Stock montre la même liste, avec « Placer sans marcher »', async () => {
  const g = await etatApresQ03(); g.state.flags.catalogOpen = true; g.state.cashCents = 900000;
  await bureau(g, (t) => {
    t.icone('catalog').click(); t.image(0); t.carte('dumbbell_set').querySelector('button').click(); assert.match(t.$('.pc-where').textContent, /Support d’haltères : le livreur arrive\. Va chercher le carton dans la réserve/); t.carte('treadmill_new').querySelector('button').click(); assert.match(t.$('.pc-where').textContent, /livré demain, dans la réserve/);
    t.icone('stock').click(); const texte = t.$('.pc-win[data-app="stock"]').textContent; assert.match(texte, /carton sur l’étagère de la réserve/); assert.match(texte, /Livraison demain/); assert.match(texte, /Placer sans marcher/); assert.equal(g.parcels().length, 1);
  });
});
test('Catalogue : le petit plan de chaque offre se dessine, emprise et place du client comprises, sans nombre manquant', async () => {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try {
    const { floorPlan } = await S('ui/pc/icons.js'); const { DEFS, OFFERS } = await S('data/catalog.js'); let n = 0;
    for (const o of Object.values(OFFERS)) { const defs = (o.delivers.length ? o.delivers : ['bench']).map((d) => DEFS[d]); for (const r of floorPlan(defs).querySelectorAll('rect')) for (const k of ['x', 'y', 'width', 'height']) { n += 1; assert.ok(Number.isFinite(Number(r.getAttribute(k))), `${o.id} ${k} : ${r.getAttribute(k)}`); } } assert.ok(n > 120);
  } finally { env.restore(); }
});
