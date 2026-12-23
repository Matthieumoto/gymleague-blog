// J1c, C6 : cible de l'étape en cours (points d'action, PC, téléphone, comptoir, zone de pose), textes d'étape, chemin des
// chevrons au sol. Fonctions pures : chaque étape de Q01 à Q08 est vérifiée, sans aucune coordonnée écrite en dur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, POSE_SOIREE, menage } from './helpers.mjs';

const G = () => S('fp/guide.js');
const T = () => S('fp/steps.js');
const visiteur = (id, personId, extra) => ({ id, personId, x: 5, z: 5, state: 'use', steps: [], stepIdx: -1, counterWait: 0, timeline: [], ...extra });
const centre = (b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
const proche = (a, b, d = 1e-6) => Math.hypot(a.x - b.x, a.z - b.z) <= d;

test('cible de l’étape : Q01 à Q08, chaque étape a sa cible (ou aucune), prise au plan et aux points d’action', async () => {
  const { Game } = await S('game.js'); const { stepTarget } = await G(); const { HOTSPOTS } = await S('data/hotspots.js'); const { QUESTS } = await S('sim/quests.js');
  const g = Game.fresh({ dev: true }); const plan = g.plan(); const vues = new Set();
  const cible = (quest, step, opts = {}) => {
    const o = g.objective(); assert.deepEqual([o.quest, o.step], [quest, step], `étape en cours attendue ${quest}/${step}`);
    vues.add(`${quest}/${step}`); return stepTarget(g.state, { plan, ...opts });
  };
  const action = (t, id) => {
    assert.deepEqual([t.id, t.kind], [id, 'action']);
    if (HOTSPOTS[id]) { assert.ok(proche(t.point, HOTSPOTS[id]) && t.point.y === HOTSPOTS[id].y, `${id} : point d’action`); assert.ok(proche(t.stand, HOTSPOTS[id].stand), `${id} : point d’appui`); }
  };
  const pc = (t) => { assert.deepEqual([t.id, t.kind, t.label], ['pc', 'pc', 'PC du bureau']); assert.ok(proche(t.point, centre(plan.pc))); assert.ok(proche(t.stand, plan.access.find((a) => a.id === 'pc'))); };
  const reserve = (t) => { assert.deepEqual([t.id, t.kind, t.label], ['reserve', 'reserve', 'Réserve']); assert.ok(proche(t.stand, plan.access.find((a) => a.id === 'reserve'))); };
  const ok = (r) => { assert.equal(r.ok, true, r.message); return r; };

  action(cible('Q01', 'curtain'), 'curtain'); g.interact('curtain');
  action(cible('Q01', 'breaker'), 'breaker'); g.interact('breaker');
  const tel = cible('Q01', 'call'); assert.deepEqual([tel.id, tel.kind], ['phone', 'phone']); assert.ok(proche(tel.point, centre(plan.phone)));
  g.answerCall(g.ringing().id, 'equipped');
  for (const n of ['sheet_kiosk', 'sheet_counter', 'sheet_mirror']) { const t = cible('Q01', 'sheets'); assert.deepEqual([t.id, t.kind], [n, 'renov']); ok(g.cleanZone(n, 100)); }
  assert.equal(cible('Q01', 'room').kind, 'renov'); menage(g);
  action(cible('Q02', 'chassis'), 'trolley'); g.interact('trolley');
  pc(cible('Q02', 'kit')); ok(g.buy('bench_kit'));
  reserve(cible('Q02', 'place'));      // le banc est sur le chariot : on va le chercher
  const zone = cible('Q02', 'place', { placing: true }); assert.deepEqual([zone.id, zone.kind], ['zone', 'zone']);
  assert.ok(!plan.staffZones.some((z) => zone.point.x > z.x0 && zone.point.x < z.x1 && zone.point.z > z.z0 && zone.point.z < z.z1), 'zone de pose hors des pièces du personnel');
  ok(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }));
  pc(cible('Q03', 'lot')); ok(g.buy('lot_force')); pc(cible('Q03', 'lockers')); ok(g.buy('lockers_mod')); pc(cible('Q03', 'wckit')); ok(g.buy('wc_kit'));
  reserve(cible('Q03', 'install')); assert.equal(cible('Q03', 'install', { placing: true }).kind, 'zone');
  for (const [def, x, z, rot] of POSE_SOIREE) ok(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }));
  action(cible('Q03', 'water'), 'water'); g.interact('water');
  const wc = g.state.items.find((i) => i.def === 'wc');
  const cuvette = cible('Q03', 'clean'); action(cuvette, 'clean_wc');
  assert.ok(Math.hypot(cuvette.point.x - wc.x, cuvette.point.z - wc.z) < 1.2, 'point posé sur la cabine');
  assert.ok(Math.hypot(cuvette.stand.x - wc.x, cuvette.stand.z - wc.z) > Math.hypot(cuvette.point.x - wc.x, cuvette.point.z - wc.z), 'appui devant la cabine');
  g.interact('clean_wc'); action(cible('Q03', 'clean'), 'clean_sink'); g.interact('clean_sink');
  pc(cible('Q03', 'paint')); g.paint('#ff6a13', 'Les Forges');
  action(cible('Q03', 'hours'), 'hours'); g.interact('hours');
  const comptoir = cible('Q04', 'nora'); assert.deepEqual([comptoir.id, comptoir.kind], ['counter', 'counter']);
  assert.ok(proche(comptoir.point, centre(plan.counter))); assert.ok(g.behindCounter(comptoir.stand), 'côté personnel du comptoir');

  // La suite se pose dans l'état : la soirée entière est jouée ailleurs (jeu.test.mjs).
  const s = g.state;
  const etape = (quest, step) => { s.quests.active = [quest]; s.quests.step[quest] = step; };
  etape('Q05', 'serve'); assert.equal(cible('Q05', 'serve'), null, 'personne au comptoir : aucune flèche');
  s.visitors.v7 = visiteur('v7', 'malik', { state: 'counter_wait' }); s.queue = ['v7'];
  assert.equal(cible('Q05', 'serve').id, 'counter', 'un client attend : comptoir');
  delete s.visitors.v7; s.queue = [];
  etape('Q05', 'leak'); assert.equal(cible('Q05', 'leak'), null, 'pas encore de fuite');
  s.quests.flags.leakStarted = true;
  for (const [id, flag] of [['leak_close', 'leakClosed'], ['leak_clean', 'leakCleaned'], ['leak_open', 'leakFixed']]) { action(cible('Q05', 'leak'), id); s.quests.flags[flag] = true; }
  s.schedule = []; s.t = 18 * 3600 + 45 * 60;   // salle vide, plus personne attendu : le rideau peut se baisser
  etape('Q06', 'close'); action(cible('Q06', 'close'), 'curtain_down');
  etape('Q06', 'pc'); pc(cible('Q06', 'pc'));
  etape('Q06', 'ticket'); s.quests.flags.ticketFound = true; action(cible('Q06', 'ticket'), 'ticket');
  for (const step of ['next', 'review', 'buy']) { etape('Q07', step); pc(cible('Q07', step)); }
  etape('Q08', 'propose'); pc(cible('Q08', 'propose'));
  etape('Q08', 'recover'); assert.equal(cible('Q08', 'recover'), null, 'retour pas encore venu');
  s.visits.v8 = { id: 'v8', retryOf: 'v1', closed: true, state: 'gone', personId: 'lucie' }; pc(cible('Q08', 'recover'));
  s.quests.active = []; assert.equal(stepTarget(s, { plan }), null, 'journée libre');
  assert.deepEqual([...vues].sort(), QUESTS.flatMap((q) => q.steps.map((x) => `${q.id}/${x.id}`)).sort(), 'toutes les étapes vérifiées');
});

test('cible : une étape inconnue ou sans cabine WC ne donne aucune flèche', async () => {
  const { stepTarget } = await G(); const g = await etatApresQ03(); const plan = g.plan();
  g.state.quests.active = ['Q03']; g.state.quests.step.Q03 = 'clean'; Object.assign(g.state.quests.flags, { cleanWc: false, cleanSink: false });
  g.state.items = g.state.items.filter((i) => i.def !== 'wc');
  assert.equal(stepTarget(g.state, { plan }), null);
  g.state.quests.active = ['Q99'];
  assert.equal(stepTarget(g.state, { plan }), null);
});

test('chaque cible est joignable à pied depuis l’entrée (chemin du joueur)', async () => {
  const { Game } = await S('game.js'); const { stepTarget } = await G();
  const g = Game.fresh({ dev: true }); const plan = g.plan(); const from = g.spawn(); const vu = [];
  const verifie = () => { const t = stepTarget(g.state, { plan }); const p = g.playerPath(from, t.stand); assert.ok(p?.length, `${t.id} : chemin`); assert.ok(proche(p.at(-1), t.stand, 0.5), `${t.id} : finit au point d’appui`); vu.push(t.id); };
  verifie(); g.interact('curtain'); verifie(); g.interact('breaker'); verifie(); g.answerCall(g.ringing().id, 'equipped'); menage(g); verifie(); g.interact('trolley'); verifie();
  assert.deepEqual(vu, ['curtain', 'breaker', 'phone', 'trolley', 'pc']);
});

test('textes : titre court (32 signes au plus), détail d’une phrase ; le lieu vient de la pièce de la cible', async () => {
  const { STEPS, BEACONS } = await S('data/steps.js'); const { QUESTS } = await S('sim/quests.js'); const { stepText } = await T();
  for (const q of QUESTS) for (const st of q.steps) {
    const s = STEPS[q.id]?.[st.id]; assert.ok(s, `${q.id}/${st.id} : texte écrit`);
    assert.ok(s.title.length <= 32, `${s.title} : ${s.title.length} signes`);
    assert.ok(s.detail.length <= 60, `${s.detail} : ${s.detail.length} signes`);
    assert.ok(!/[—–]/.test(s.title + s.detail), 'pas de tiret long');
  }
  for (const b of Object.values(BEACONS)) assert.ok(b.label && b.icon);
  const plan = { rooms: [{ id: 'local', x0: 0, x1: 2, z0: 0, z1: 2, name: 'le local technique' }] };
  const o = { quest: 'Q03', step: 'water', title: 'Ouvrir à l’heure', text: 'Ouvre l’arrivée d’eau.', index: 5, count: 8 };
  assert.equal(stepText(o, { plan, point: { x: 1, z: 1 } }).detail, 'La vanne est dans le local technique.');
  assert.equal(stepText(o, { plan, point: { x: 9, z: 1 } }).detail, 'La vanne est dans la salle.');
  assert.equal(stepText(o, { plan, point: null }).detail, 'La vanne est dans la salle.');
  const libre = stepText(null);
  assert.deepEqual([libre.title, libre.detail, libre.count], ['Journée libre', 'Histoire à suivre. D’ici là, agrandis ta salle et entraîne-toi.', 0]);
});

test('textes : une étape absente de la table est découpée d’office (titre, puis détail)', async () => {
  const { stepText, splitText } = await T();
  assert.deepEqual({ ...splitText('Nora arrive à 18 h 12 : reçois-la au comptoir.') }, { title: 'Nora arrive à 18 h 12', detail: 'Reçois-la au comptoir.' });
  assert.deepEqual({ ...splitText('Commande le module de quatre casiers (60 €).') }, { title: 'Commande le module de quatre casiers', detail: '60 €.' });
  assert.deepEqual({ ...splitText('Un seul mot') }, { title: 'Un seul mot', detail: '' });
  assert.deepEqual({ ...splitText('') }, { title: '', detail: '' });
  const v = stepText({ quest: 'Q99', step: 'x', title: 'Mission neuve', text: 'Range la salle. Puis ferme.', index: 1, count: 2 });
  assert.deepEqual([v.mission, v.title, v.detail, v.index, v.count], ['Mission neuve', 'Range la salle', 'Puis ferme.', 1, 2]);
});

test('changement d’objectif : étape finie, mission finie, plusieurs étapes d’un coup, premier affichage', async () => {
  const { objectiveChange } = await T();
  const o = (quest, step, index, count, title = quest) => ({ quest, step, index, count, title, text: '' });
  assert.equal(objectiveChange(undefined, o('Q01', 'curtain', 1, 3)), null, 'premier affichage : aucune fête');
  assert.equal(objectiveChange(o('Q01', 'curtain', 1, 3), o('Q01', 'curtain', 1, 3)), null);
  assert.deepEqual({ ...objectiveChange(o('Q01', 'curtain', 1, 3), o('Q01', 'breaker', 2, 3)) }, { type: 'step', quest: 'Q01', step: 'curtain', done: 1, count: 3 });
  const deux = objectiveChange(o('Q03', 'lot', 1, 8), o('Q03', 'install', 4, 8));
  assert.deepEqual([deux.type, deux.step, deux.done], ['step', 'wckit', 3], 'plusieurs étapes : la dernière finie');
  const fin = objectiveChange(o('Q01', 'call', 3, 3, 'Les clés'), o('Q02', 'chassis', 1, 3, 'Le banc bleu'));
  assert.deepEqual([fin.type, fin.title, fin.next, fin.count], ['quest', 'Les clés', 'Le banc bleu', 5]);
  const derniere = objectiveChange(o('Q08', 'recover', 2, 2, 'La deuxième visite'), null);
  assert.deepEqual([derniere.type, derniere.next], ['quest', null]);
  assert.equal(objectiveChange(null, o('Q09', 'a', 1, 1)), null, 'nouvelle mission après une journée libre');
});

test('chemin : coins adoucis, chevrons réguliers comptés depuis la cible, progression du joueur', async () => {
  const { smoothCorners, pathTrack, chevronSlots, progressOn, GUIDE } = await G();
  const brut = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 5 }];
  const doux = smoothCorners(brut);
  assert.ok(doux.length > brut.length); assert.ok(proche(doux[0], brut[0]) && proche(doux.at(-1), brut[2]), 'bouts gardés');
  assert.deepEqual(smoothCorners(brut, () => false), brut, 'aucune place : le coin reste vif');
  const serre = smoothCorners(brut, (p) => Math.hypot(p.x - 4, p.z) < 0.35); assert.ok(serre.length > 3 && serre.slice(1, -1).every((p) => Math.hypot(p.x - 4, p.z) < 0.35), 'l’arc se resserre près d’un mur');
  const track = pathTrack(brut);
  assert.equal(track.total, 9);
  const slots = chevronSlots(track);
  assert.ok(slots[0].d >= GUIDE.first - 1e-9, 'premier chevron à 1,1 m du joueur');
  assert.ok(Math.abs(slots.at(-1).d - (track.total - GUIDE.stop)) < 1e-9, 'dernier à 0,62 m de la cible');
  for (let i = 1; i < slots.length; i += 1) assert.ok(Math.abs(slots[i].d - slots[i - 1].d - GUIDE.pitch) < 1e-9, 'pas régulier');
  const premier = slots[0]; assert.ok(Math.abs(premier.ux - 1) < 1e-9 && Math.abs(premier.uz) < 1e-9, 'pointe vers la cible');
  assert.ok(Math.abs(slots.at(-1).uz - 1) < 1e-9);
  const p = progressOn(track, { x: 2, z: 0.3 });
  assert.ok(Math.abs(p.s - 2) < 1e-9 && Math.abs(p.off - 0.3) < 1e-9);
  assert.deepEqual(chevronSlots(pathTrack([{ x: 0, z: 0 }, { x: 0.5, z: 0 }])), [], 'cible toute proche : aucun chevron');
  assert.equal(pathTrack([]), null); assert.equal(pathTrack([{ x: 1, z: 1 }]), null);
});

test('chemin recalculé avec mesure : cible, disposition ou écart de 0,6 m, au plus 4 fois par seconde', async () => {
  const { needsRoute, pathTrack, GUIDE } = await G();
  const track = pathTrack([{ x: 0, z: 0 }, { x: 6, z: 0 }]); const grid = {}; const target = { id: 'pc', stand: { x: 6, z: 0 } };
  const route = { key: 'pc:6:0', grid, track, at: 1000 };
  assert.equal(needsRoute(null, { target, grid, pos: { x: 0, z: 0 }, now: 0 }), true);
  assert.equal(needsRoute(route, { target, grid, pos: { x: 2, z: 0.2 }, now: 9000 }), false, 'sur le tracé : rien');
  assert.equal(needsRoute(route, { target, grid, pos: { x: 2, z: 0.9 }, now: 9000 }), true, 'écart');
  assert.equal(needsRoute(route, { target, grid, pos: { x: 2, z: 0.9 }, now: 1000 + GUIDE.everyMs - 1 }), false, 'trop tôt');
  assert.equal(needsRoute(route, { target, grid: {}, pos: { x: 2, z: 0 }, now: 9000 }), true, 'machine déplacée');
  assert.equal(needsRoute(route, { target: { id: 'phone', stand: { x: 1, z: 1 } }, grid, pos: { x: 2, z: 0 }, now: 1001 }), true, 'cible changée : tout de suite');
});

test('vague de teintes vers la cible ; fixe et orange si les animations sont réduites', async () => {
  const { waveTint, GUIDE } = await G();
  const rang = (t) => Array.from({ length: 7 }, (_, k) => waveTint(k, t));
  assert.ok(rang(0).includes(0xffc9a3), 'une crête claire'); assert.ok(rang(0).filter((c) => c === 0xff6a13).length >= 2);
  assert.deepEqual(rang(GUIDE.waveMs), rang(0), 'période 1,5 s');
  const crete = (t) => rang(t).indexOf(0xffc9a3);
  assert.equal((crete(GUIDE.waveMs / 7 + 1) + 1) % 7, crete(0) % 7, 'la crête avance vers la cible (rang compté depuis elle)');
  assert.deepEqual(new Set(Array.from({ length: 7 }, (_, k) => waveTint(k, 400, { still: true }))), new Set([0xff6a13]));
});

test('quand montrer : réglage, vue, écrans, distance, pose', async () => {
  const { guideShown } = await G();
  const base = { enabled: true, view: 'fp', busy: false, placing: false, distance: 5 };
  assert.deepEqual({ ...guideShown(base) }, { arrows: true, beacon: true });
  for (const non of [{ enabled: false }, { view: 'plan' }, { busy: true }, { distance: 1.1 }, { distance: null }]) assert.deepEqual({ ...guideShown({ ...base, ...non }) }, { arrows: false, beacon: false }, JSON.stringify(non));
  assert.deepEqual({ ...guideShown({ ...base, placing: true }) }, { arrows: true, beacon: true }, 'machine en main, hors de la salle : flèches jusqu’à elle');
  assert.deepEqual({ ...guideShown({ ...base, placing: true, arrived: true }) }, { arrows: false, beacon: false }, 'déjà dans la salle');
});

// Lignes droites entre le joueur et la cible : elles traversent les murs du bureau. Le guidage compte donc la marche restante.
test('distance de marche : le long du tracé, jamais à travers un mur', async () => {
  const { pathTrack, walkLeft } = await G();
  const track = pathTrack([{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 1 }]);
  assert.ok(Math.abs(walkLeft(track, { x: 1, z: 0 }) - 4) < 1e-9);
  assert.ok(Math.abs(walkLeft(track, { x: 4, z: 1 })) < 1e-9, 'arrivé');
  assert.ok(Math.abs(walkLeft(track, { x: 1, z: 0.3 }) - 4.3) < 1e-9, 'l’écart au tracé compte');
  assert.equal(walkLeft(null, { x: 1, z: 0 }), null, 'aucun chemin : inconnue');
});

test('chevrons : sur le sol libre du nouveau plan, coins adoucis compris, pour chaque cible et plusieurs départs', async () => {
  const { smoothCorners, pathTrack, chevronSlots, CHEVRON_CLEAR } = await G(); const { Game } = await S('game.js'); const { HOTSPOTS } = await S('data/hotspots.js'); const { circleHitsBox } = await S('sim/geometry.js');
  const g = Game.fresh({ dev: true }); const plan = g.plan(); const grid = g.playerGrid();
  const cibles = [...plan.access.map((a) => ({ id: a.id, x: a.x, z: a.z })), ...Object.entries(HOTSPOTS).map(([id, h]) => ({ id, ...h.stand }))];
  const departs = [g.spawn(), { x: 9, z: 0.65 }, { x: 10, z: 8 }, { x: 2.75, z: 3.6 }, { x: 1.4, z: 0.7 }, { x: 1.4, z: 2.6 }];
  const clear = (p) => !grid.solids.some((b) => circleHitsBox(p, CHEVRON_CLEAR, b));
  for (const c of cibles) for (const d of departs) {
    const path = g.playerPath(d, c); assert.ok(path, `${c.id} : chemin`);
    for (const s of chevronSlots(pathTrack(smoothCorners([d, ...path], clear)))) assert.ok(clear(s), `${c.id} depuis ${d.x};${d.z} : chevron dans un mur en ${s.x.toFixed(2)};${s.z.toFixed(2)}`);
  }
});

// --- câblage (ui/guidectl.js) ------------------------------------------------------------------------------------------------
async function guidage({ still = false } = {}) {
  const { Game } = await S('game.js'); const { createGuideControl } = await S('ui/guidectl.js');
  const g = Game.fresh({ dev: true }); const log = { target: null, arrows: null, slots: [], hides: 0, info: undefined };
  const view3d = { top: { x: 1, z: 1, y: 2 }, setTarget: (t, o) => { log.target = t.id; log.arrows = o.arrows; }, draw: (s) => { log.slots = s; }, hide: () => { log.hides += 1; log.target = null; log.slots = []; } };
  const beacon = { update: (i) => { log.info = i; } };
  let paths = 0; const facade = new Proxy(g, { get: (o, k) => { const v = o[k]; if (typeof v !== 'function') return v; return (...a) => { if (k === 'playerPath') paths += 1; return v.apply(o, a); }; } });
  const ctl = createGuideControl({ game: facade, view3d, beacon, still: () => still });
  const viewport = { width: 1280, height: 720 }; let now = 0;
  const image = (pos, o = {}) => { now += o.dt ?? 16; const cam = { x: pos.x, y: 1.65, z: pos.z, yaw: Math.atan2(1 - pos.x, 1 - pos.z), pitch: 0, fov: 75 }; return ctl.frame(now, { enabled: true, view: 'fp', busy: false, placing: false, pos, camera: cam, viewport, ...o }); };
  return { g, ctl, log, image, paths: () => paths };
}

test('guidage : flèches et balise vers la cible, rien si le réglage est coupé, en vue plan ou devant un écran', async () => {
  const t = await guidage(); const pos = t.g.spawn();
  t.image(pos); t.image(pos, { dt: 200 });
  assert.deepEqual([t.log.target, t.log.arrows, t.ctl.target.id], ['curtain', true, 'curtain']); assert.ok(t.log.slots.length > 0);
  for (const non of [{ enabled: false }, { view: 'plan' }, { busy: true }]) { t.image(pos, non); assert.deepEqual([t.log.target, t.log.info], [null, null], JSON.stringify(non)); }
  t.image(pos); assert.equal(t.log.target, 'curtain', 'elles reviennent');
  assert.equal(t.log.info.side, null, 'cible à l’écran');
  const cam = (yaw) => ({ x: pos.x, y: 1.65, z: pos.z, yaw, pitch: 0, fov: 75 });
  const cap = Math.atan2(1 - pos.x, 1 - pos.z);
  t.image(pos, { camera: cam(cap - 1.6) }); assert.equal(t.log.info.side, 'right'); t.image(pos, { camera: cam(cap + 1.6) }); assert.equal(t.log.info.side, 'left');
  t.image(pos, { camera: { ...cam(cap), pitch: -1.2 } }); assert.equal(t.log.info.side, null, 'juste trop haut : pas de pointe');
});

test('guidage : dans le passage, contre le mur du bureau, les flèches mènent encore à la porte', async () => {
  const t = await guidage(); const g = t.g; g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley');
  const pc = g.plan().access.find((a) => a.id === 'pc'); const wall = g.plan().rooms.find((r) => r.id === 'passage');
  const pos = { x: wall.x0 + 0.35, z: pc.z + 0.4 };
  assert.ok(Math.hypot(pos.x - pc.x, pos.z - pc.z) < 1.2, 'à vol d’oiseau, la cible est toute proche');
  t.image(pos); t.image(pos, { dt: 200 });
  assert.equal(t.log.target, 'pc'); assert.equal(t.log.arrows, true);
  assert.ok(t.log.info.distance > 1.2, `distance à pied : ${t.log.info.distance}`);
  t.image({ x: pc.x, z: pc.z }, { dt: 300 }); assert.equal(t.log.target, null, 'arrivé : plus rien');
});

test('guidage : chemin calculé une fois tant qu’on le suit, au plus quatre fois par seconde sinon', async () => {
  const t = await guidage(); const pos = t.g.spawn();
  for (let i = 0; i < 60; i += 1) t.image(pos);
  assert.equal(t.paths(), 1, 'immobile : un seul calcul');
  for (let i = 0; i < 60; i += 1) t.image({ x: 10 + (i % 2), z: 8 });
  assert.ok(t.paths() <= 1 + 4, `${t.paths()} calculs en une seconde`);
});

test('guidage : pendant une pose, la cible est la salle ; animations réduites, les chevrons sont là d’un coup', async () => {
  const t = await guidage({ still: true }); const g = t.g; const pos = g.spawn();
  t.image(pos); assert.ok(t.log.slots.length > 0 && t.log.slots.every((s) => s.size === 1));
  g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley'); g.buy('bench_kit');
  const bureau = g.plan().access.find((a) => a.id === 'pc'); t.image(bureau, { placing: true }); assert.deepEqual([t.log.target, t.log.arrows], ['zone', true]);
  assert.equal(t.ctl.isGoal({ id: 'zone' }), true); assert.equal(t.ctl.isGoal({ id: 'pc' }), false); assert.equal(t.ctl.isGoal(null), false);
});

test('guidage : à trois pas du comptoir, un client visé compte comme la cible « comptoir »', async () => {
  const t = await guidage(); const g = await etatApresQ03(); t.g.state = g.state;
  t.image({ x: 6, z: 5 }); assert.equal(t.ctl.target.id, 'counter');
  assert.equal(t.ctl.isGoal({ id: 'v1' }, ['v1']), true); assert.equal(t.ctl.isGoal({ id: 'v1' }, []), false);
});
