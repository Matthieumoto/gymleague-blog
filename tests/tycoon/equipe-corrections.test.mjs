// Employés : place d'attente libre, collision avec le joueur, bloc abîmé refusé au chargement.
import test from 'node:test'; import assert from 'node:assert/strict'; import { S, clubEquipe } from './helpers.mjs';
const [{ createStaff }, G, P, { DEFS }, { Game }, { readSaveVersion, migrate }, { soundCrew }, { insideSite, siteOf }] = await Promise.all(['ui/staff.js', 'sim/geometry.js', 'sim/player.js', 'data/catalog.js', 'game.js', 'sim/migrate.js', 'sim/duty.js', 'sim/terrain.js'].map(S));
const people3d = { createPerson: (id) => ({ id }), updatePerson() {}, disposePerson() {} };
const agent = (extra = {}) => ({ id: 's1', metier: 'cleaner', cand: 1, depuis: 1, soirs: 0, niveau: 1, bonus: [], conge: false, tache: null, ...extra });
const caissier = agent({ id: 's2', metier: 'cashier' });
const salle = (items, gens = [agent()]) => ({ seed: 5, phase: 'open', visitors: {}, items: items.map(([def, x, z, rot], i) => ({ id: `i${i + 1}`, def, x, z, rot, stored: false })), equipe: { v: 1, gens } });
const PLEINE = [['wall_mirror', 4.5, 4.5, 2], ['wait_bench', 5.5, 4, 3], ['bike_upright', 6.75, 4.5, 2], ['wc', 8, 2.75, 2], ['bin', 6.75, 2, 0]];      // les cinq places d'attente prises
const joue = (e, s, n) => { for (let i = 0; i < n; i += 1) e.update(s, 0.1); };
const libre = (items, p) => G.spotHolder(items, p, { frames: G.narrowed(items) }) === null;

test('repos : jamais dans une machine, même les cinq places prises ; la place de secours ne se couvre pas', () => {
  const vide = createStaff({ add() {} }, { people3d }); const s0 = salle([]); joue(vide, s0, 10); assert.deepEqual(vide.at.s1, { x: 4.4, z: 4.2 });
  const s1 = salle(PLEINE.slice(0, 1)); const e1 = createStaff({ add() {} }, { people3d }); joue(e1, s1, 10); assert.deepEqual(e1.at.s1, { x: 5.4, z: 4.4 });
  const s2 = salle(PLEINE); const e2 = createStaff({ add() {} }, { people3d }); joue(e2, s2, 10); assert.deepEqual(e2.at.s1, { x: 5.05, z: 0.35 }); assert.ok(libre(s2.items, e2.at.s1));
  for (const def of Object.keys(DEFS)) { if (DEFS[def].walkable) continue; for (let x = 3.75; x <= 6.5; x += 0.25) for (let z = 0; z <= 1.75; z += 0.25) for (let rot = 0; rot < 4; rot += 1) if (!libre([{ id: 'a', def, x, z, rot, stored: false }], { x: 5.05, z: 0.35 })) assert.equal(G.validatePlacement({ items: [], visitors: {} }, def, x, z, rot).ok, false, `${def} ${x} ${z} ${rot}`); }
});

test('machine posée sur lui, au repos ou en marche : il en sort et va attendre ailleurs', () => {
  for (const avance of [1, 14]) {
    const s = salle([['bin', 9.25, 6.25, 0]]); const e = createStaff({ add() {} }, { people3d }); joue(e, s, 1);
    if (avance > 1) { s.equipe.gens[0].tache = { item: 'i1', fin: 9e4 }; joue(e, s, avance); s.equipe.gens[0].tache = null; }
    const at = e.at.s1; const it = { id: 'i9', def: 'incline_bench', x: Math.round(at.x * 4) / 4, z: Math.round(at.z * 4) / 4, rot: 0, stored: false }; assert.ok(!libre([it], at)); s.items = [...s.items, it];
    let dedans = 0; for (let i = 0; i < 300; i += 1) { e.update(s, 1 / 60); if (!libre(s.items, e.at.s1)) dedans += 1; } assert.ok(dedans <= 120); assert.ok(libre(s.items, e.at.s1));
  }
});

test('caissier : contre le comptoir, hors des murs ; le joueur passe derrière lui à pied, en courant, à toutes les places du personnel', () => {
  const s = salle([], [caissier]); const e = createStaff({ add() {} }, { people3d }); joue(e, s, 1); const c = e.at.s2; assert.equal(e.solid.length, 1); const solides = P.playerSolids([]);
  assert.ok(solides.every((b) => !G.circleHitsBox(c, 0.2, b)), 'ni mur, ni comptoir, ni muret'); assert.ok(Math.hypot(c.x - 2.875, c.z - 2.375) > P.APART, 'la place du joueur reste libre');
  for (const v of [2.3, 4.2]) for (const fps of [60, 30, 10]) for (const [de, a] of [[2.375, 0.9], [0.75, 2.375]]) for (let x = 2.5; x <= 3.0001; x += 0.05) {
    let p = { x, z: de }; let t = 0; while (Math.sign(a - de) * (a - p.z) > 0 && t < 3) { p = P.stepPlayer(p, { x: 0, z: Math.sign(a - de) * v / fps }, solides, { among: e.solid }); t += 1 / fps; } assert.ok(t < 3, `bloqué à x ${x}, ${v} m/s, ${fps} i/s`);
  }
});

test('bloc equipe abîmé : refusé, sauvegarde intacte, jamais pris pour une version récente ; sans équipe, rien ne change', async () => {
  const g = await clubEquipe({ seed: 5 }); const base = JSON.parse(JSON.stringify(g.state)); delete base.equipe; const avec = (equipe) => ({ ...base, equipe });
  assert.equal(JSON.stringify(migrate(base)), JSON.stringify(migrate(JSON.parse(JSON.stringify(base))))); assert.ok(!Object.hasOwn(migrate(base), 'equipe')); assert.ok(Game.restore(base)); assert.ok(Game.restore(avec({ v: 1, gens: [] }))); assert.ok(Game.restore(avec({ v: 1, gens: [agent()] })));
  const { bonus, ...sansBonus } = agent(); void bonus;
  const mauvais = [{ v: 1 }, { v: 1, gens: null }, { v: 1, gens: {} }, { v: 1, gens: [null] }, { v: 1, gens: [agent({ metier: 'chef' })] }, { v: 1, gens: [agent({ cand: 3 })] }, { v: 1, gens: [agent({ cand: -1 })] }, { v: 1, gens: [sansBonus] }, { v: 1, gens: [agent({ bonus: ['fort'], niveau: 2 })] }, { v: 1, gens: [agent({ bonus: ['vite'] })] }, { v: 1, gens: [agent({ depuis: base.day + 1 })] }, { v: 1, gens: [agent(), agent()] }, { v: 1, gens: [agent({ tache: { item: 'i1' } })] }, { v: 1, gens: [agent({ id: 's0' })] }, { v: 1, gens: [], x: 1 }, 0, false, ''];
  for (const m of mauvais) { const src = avec(m); const avant = JSON.stringify(src); assert.throws(() => readSaveVersion(src), (err) => /équipe/.test(err.message) && err.code !== 'save_version', JSON.stringify(m)); assert.equal(JSON.stringify(src), avant); assert.equal(soundCrew(m, base.day), false); }
  for (const m of [{ v: 2, gens: [] }, { gens: [] }, []]) assert.throws(() => readSaveVersion(avec(m)), { code: 'save_version' });
});

test('première personne : on contourne un employé ; arrivé sur le joueur, il ne le coince pas ; sans équipe, mêmes pas', async () => {
  const { createFpView } = await S('ui/fpview.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const g = Game.fresh({ dev: true }); g.state.items = [];
  const vue = (staff) => createFpView({ game: g, renderer: { setFp() {}, anchorOf: () => null, ...(staff === undefined ? {} : { staff }) }, hud: { setPrompt() {} }, audio: { play() {}, ring: () => ({ stop() {} }), setListener() {} }, getSettings: () => DEFAULT_SETTINGS });
  const marche = (staff, n = 150) => { const fp = vue(staff); fp.teleport({ x: 7, z: 3, yaw: 0, pitch: 0 }); const pas = []; for (let i = 0; i < n; i += 1) { fp.frame(1 / 60, { actions: { forward: true }, playing: true, visible: true }); pas.push([fp.body.x, fp.body.z]); } return pas; };
  const seul = marche(undefined); assert.deepEqual(marche(null), seul); assert.deepEqual(marche({ solid: [] }), seul); assert.ok(seul.at(-1)[1] > 7, 'il avance');
  const gene = { x: 7.05, z: 4.5 }; const autour = marche({ solid: [gene] }); assert.ok(autour.every(([x, z]) => Math.hypot(x - gene.x, z - gene.z) > 0.43), 'jamais dans lui'); assert.ok(autour.at(-1)[1] > 6, 'et il passe');
  for (const [x, z] of [[7, 3], [7, 3.2], [7.2, 3.1]]) assert.ok(marche({ solid: [{ x, z }] })[60][1] > 4, `arrivé sur lui en ${x}, ${z}`);
});

test('coach : jamais dans un mur ni hors de la salle, même au bord ; les places des parcelles attendent la parcelle', () => {
  const coach = agent({ metier: 'coach', tache: { item: 'v1', fin: 9e4 } }); const dedans = (s, p) => insideSite(siteOf(s), { x0: p.x - 0.2, x1: p.x + 0.2, z0: p.z - 0.2, z1: p.z + 0.2 }) && P.playerSolids(s.items, siteOf(s)).every((b) => !G.circleHitsBox(p, 0.2, b));
  const va = (terrain, x, z) => { const s = { ...salle([], [coach]), day: 9, ...(terrain ? { terrain } : {}), visitors: { v1: { id: 'v1', x, z } } }; const e = createStaff({ add() {} }, { people3d }); joue(e, s, 400); const at = e.at.s1; assert.ok(dedans(s, at), JSON.stringify([x, z, at])); return Math.hypot(at.x - x, at.z - z); };
  for (const [x, z] of [[11.7, 9.7], [11.7, 5], [0.3, 9.7], [6, 9.7], [0.3, 5]]) assert.ok(va(null, x, z) < 1, 'à côté de lui');
  const murs = [[1, 14, 2, 0], [1, 14, 3, 0]]; assert.ok(va({ v: 1, lots: ['d1'], murs }, 14.75, 3) < 1); assert.ok(va({ v: 1, lots: ['d1'], murs: [] }, 12.4, 9.5) < 1);
  const huit = ['cleaner', 'cleaner', 'cleaner', 'coach', 'coach', 'coach', 'technician', 'technician'].map((metier, i) => agent({ id: `s${i + 1}`, metier, cand: i % 3, depuis: i + 1 })); const s = salle([...PLEINE, ['bin', 8.5, 1.5, 0], ['bin', 5.5, 3, 0], ['bin', 8.5, 3.5, 0], ['bin', 9.5, 2.5, 0], ['bin', 7.5, 5, 0]], huit); const e = createStaff({ add() {} }, { people3d }); joue(e, s, 40); for (const p of Object.values(e.at)) assert.ok(dedans(s, p), JSON.stringify(p));
});

test('repos : salle pleine, chacun sa place, second caissier compris ; la porte reste libre ; plus une seule place : pas montré', () => {
  const equipe = (metiers) => metiers.map((metier, i) => agent({ id: `s${i + 1}`, metier, cand: i % 3, depuis: i + 1 })); const porte = (p) => p.x > 4.6 && p.x < 7.4 && p.z < 1.6;
  const plein = [...PLEINE, ['bin', 8.5, 1.5, 0], ['bin', 5.5, 3, 0], ['bin', 8.5, 3.5, 0], ['bin', 9.5, 2.5, 0], ['bin', 7.5, 5, 0]]; const separes = (ici) => ici.every((a, i) => ici.slice(i + 1).every((b) => Math.hypot(a.x - b.x, a.z - b.z) > 0.5));
  for (const metiers of [['cashier', 'cashier', 'cleaner', 'cleaner', 'cleaner', 'coach', 'coach', 'technician'], ['cleaner', 'cashier', 'coach', 'cashier']]) {
    const s = salle(plein, equipe(metiers)); const e = createStaff({ add() {} }, { people3d }); joue(e, s, 40); const ici = Object.values(e.at); assert.equal(ici.length, metiers.length); assert.ok(separes(ici), JSON.stringify(ici)); assert.equal(ici.filter(porte).length, 1, 'le second caissier seul');
    s.equipe.gens = s.equipe.gens.map((p) => ({ ...p, conge: p.metier === 'cashier' })); joue(e, s, 400); assert.ok(separes(Object.values(e.at))); s.equipe.gens = s.equipe.gens.map((p) => ({ ...p, conge: false })); joue(e, s, 400); assert.ok(separes(Object.values(e.at)), 'le second caissier revient, la place de secours se libère');
  }
  const cases = []; for (let x = 0.25; x < 12; x += 0.5) for (let z = 0.25; z < 10; z += 0.5) if (!porte({ x, z })) cases.push(['bin', x, z, 0]); const s = salle(cases, equipe(['cashier', 'cashier', 'cleaner', 'coach'])); const e = createStaff({ add() {} }, { people3d }); joue(e, s, 5); assert.deepEqual(Object.keys(e.at), ['s1', 's2']); s.items = []; joue(e, s, 5); assert.equal(Object.keys(e.at).length, 4, 'une place se libère : ils reviennent');
});
