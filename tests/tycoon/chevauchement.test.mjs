// Aucun objet n'en recouvre un autre, couloir de portage compris (retour de Matt : « tu peux le faire glisser sous les toilettes, et du coup il est
// pas en entier »). Bord à bord reste permis à 0 cm, on marche toujours sur le couloir, et une ancienne partie superposée s'ouvre telle quelle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';
import { empriseDuModele } from './helpers/glb-course.mjs';

const ROTS = [0, 1, 2, 3]; const CM = 0.01;
const outils = async () => ({ ...(await S('sim/geometry.js')), ...(await S('sim/magnet.js')), DEFS: (await S('data/catalog.js')).DEFS });
const objet = (def, x, z, rot, id = 'a') => ({ id, def, x, z, rot, stored: false, status: 'ok', serviceable: true });
// b contre a, sur chacun des quatre côtés, écarté de jour (m, négatif : enfoncé).
function voisins(g, a, defB, rotB, jour) {
  const A = g.footprint(g.DEFS[a.def], a.x, a.z, a.rot); const B = g.footprint(g.DEFS[defB], 0, 0, rotB);
  return [{ x: A.x1 - B.x0 + jour, z: a.z }, { x: A.x0 - B.x1 - jour, z: a.z }, { x: a.x, z: A.z1 - B.z0 + jour }, { x: a.x, z: A.z0 - B.z1 - jour }];
}

test('toutes les paires du catalogue, quatre rotations chacune : un centimètre de trop est refusé, bord à bord ne l’est jamais pour cette raison', async () => {
  const g = await outils(); const ids = Object.keys(g.DEFS); let cas = 0;
  for (const a of ids) for (const ra of ROTS) {
    const pose = objet(a, 6.5, 6.5, ra); const state = { items: [pose], visitors: {} };
    for (const b of ids) for (const rb of ROTS) {
      for (const p of voisins(g, pose, b, rb, -CM)) { const r = g.validatePlacement(state, b, p.x, p.z, rb); assert.equal(r.ok, false, `${b} r${rb} sur ${a} r${ra}`); if (r.code !== 'outside') assert.deepEqual([r.code, r.with], ['overlap', 'a'], `${b} r${rb} sur ${a} r${ra}`); cas += 1; }
      for (const p of voisins(g, pose, b, rb, 0)) assert.notEqual(g.validatePlacement(state, b, p.x, p.z, rb).code, 'overlap', `${b} r${rb} touche ${a} r${ra}`);
    }
    assert.equal(g.validatePlacement(state, a, 6.5, 6.5, (ra + 1) % 4).code, 'overlap', 'l’un sur l’autre');
  }
  assert.equal(cas, ids.length ** 2 * 64);
});

test('le couloir ne passe ni sous les WC, ni sous une machine, ni sous le comptoir ou la borne ; il touche tout, et l’on marche dessus', async () => {
  const g = await outils(); const wc = objet('wc', 1.5, 8, 0, 'wc'); const s = { items: [wc], visitors: {} };
  assert.deepEqual([g.validatePlacement(s, 'carry_lane', 2.5, 8, 1).code, g.validatePlacement(s, 'carry_lane', 2.5, 8, 1).message], ['overlap', 'Superposition avec Cabine WC et lavabo.']); assert.equal(g.validatePlacement(s, 'carry_lane', 4.3, 8, 1).ok, true, 'bord à bord');
  const l = { items: [objet('carry_lane', 4.3, 8, 1, 'l')], visitors: {} }; assert.equal(g.validatePlacement(l, 'wc', 2.5, 8, 0).code, 'overlap', 'les WC sur le couloir'); assert.equal(g.validatePlacement(l, 'wc', 1.5, 8, 0).ok, true);
  const vide = { items: [], visitors: {} }; for (const [x, z, rot, sur] of [[4.3, 2.4, 0, 'counter'], [7.9, 2.6, 0, 'kiosk']]) { const r = g.validatePlacement(vide, 'carry_lane', x, z, rot); assert.deepEqual([r.code, r.with], ['overlap', sur]); } assert.equal(g.validatePlacement(vide, 'carry_lane', 4.4, 2.4, 0).ok, true, 'contre le comptoir'); assert.equal(g.validatePlacement(vide, 'carry_lane', 1, 3, 0).code, 'staff');
  assert.equal(g.playerBlockers(l.items).length, g.playerBlockers([]).length, 'on marche dessus'); assert.equal(g.buildGrid(l.items).blocked.some((v, i) => v !== g.buildGrid([]).blocked[i]), false, 'les clients aussi'); assert.equal(g.validatePlacement({ items: [objet('treadmill', 6, 6, 0)], visitors: {} }, 'carry_lane', 6, 7.55, 1).ok, true, 'devant une machine : la place reste libre');
});

test('l’aimant colle le couloir aux machines, au comptoir et aux murs, et les machines au couloir, sans jamais s’enfoncer', async () => {
  const g = await outils(); let vus = 0; const jour = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.z0 - b.z1, b.z0 - a.z1);
  for (const [fixe, mobile] of [...Object.keys(g.DEFS).filter((d) => d !== 'carry_lane').map((d) => [d, 'carry_lane']), ...Object.keys(g.DEFS).map((d) => ['carry_lane', d])]) for (const ra of ROTS) for (const rb of ROTS) {
    const a = objet(fixe, 6, 7, ra); const A = g.footprint(g.DEFS[fixe], a.x, a.z, ra);
    for (const [k, ecart] of [[0, 0.12], [1, 0.12], [2, 0.12], [3, 0.12], [0, -0.1], [1, -0.1]]) {
      const vise = voisins(g, a, mobile, rb, ecart)[k]; const f = g.footprint(g.DEFS[mobile], vise.x, vise.z, rb); if (f.x0 < 0 || f.x1 > 12 || f.z0 < 4.3 || f.z1 > 10 - Math.max(0, ecart)) continue; vus += 1; const p = g.settle(mobile, vise, rb, { step: 0.05, items: [a] }); const d = jour(A, g.footprint(g.DEFS[mobile], p.x, p.z, rb));
      assert.ok(d > -1e-3 && d < 0.21, `${mobile} r${rb} contre ${fixe} r${ra}, côté ${k} : ${(d * 100).toFixed(1)} cm`); if (ecart > 0) assert.ok(d < 1e-3, `${mobile} r${rb} colle à ${fixe} r${ra}, côté ${k} : ${(d * 100).toFixed(1)} cm`);
    }
  }
  assert.ok(vus > 800, `${vus}`); const comptoir = g.settle('carry_lane', { x: 4.5, z: 2.4 }, 0, { step: 0.05 }); assert.ok(Math.abs(comptoir.x - 4.4) < 1e-6); const borne = g.settle('carry_lane', { x: 8.05, z: 2.4 }, 0, { step: 0.05 }); assert.ok(Math.abs(borne.x - 8.15) < 1e-6, `borne : ${borne.x}`);
});

test('emprises et vrais modèles : rien ne dépasse, portes et bras en bout de course compris, sauf devant, dans la place gardée', async () => {
  const { DEFS } = await S('data/catalog.js'); const { accessSide, nudge } = await S('data/facing.js');
  for (const d of Object.values(DEFS).filter((x) => !x.comfort || ['water_fountain', 'plant'].includes(x.id))) for (const [quand, e] of Object.entries(await empriseDuModele(d.id))) {
    const n = nudge(d.id); const devant = accessSide(d.id); const place = d.use.d - d.d; const marge = 0.015; const [avant, dos] = devant < 0 ? [-e.z0 - n.z, e.z1 + n.z] : [e.z1 + n.z, -e.z0 - n.z];
    for (const [cote, v, max] of [['gauche', -e.x0 - n.x, d.w / 2], ['droite', e.x1 + n.x, d.w / 2], ['dos', dos, d.d / 2], ['devant', avant, d.d / 2 + (d.walkable ? 0 : place)]]) assert.ok(v <= max + marge, `${d.id}, ${quand}, ${cote} : ${((v - max) * 100).toFixed(1)} cm de trop`);
    if (quand === 'repos') { assert.ok(avant <= d.d / 2 + 0.01, `${d.id} devant`); assert.ok(e.x1 - e.x0 > d.w - 0.03 && e.z1 - e.z0 > d.d - 0.04, `${d.id} : emprise trop grande`); }
  }
});

test('partie déjà commencée avec un couloir sous les WC : elle s’ouvre sans rien perdre, le dit, et tout se déplace', async () => {
  const { Game } = await S('game.js'); const { relayoutMessage } = await S('sim/relayout.js'); const g = await clubEquipe({ seed: 4 }); const wc = g.state.items.find((i) => i.def === 'wc'); const vieux = { ...wc, id: 'vieux', def: 'carry_lane', x: 2.6, z: 8, rot: 1, water: undefined };
  g.state.items = [...g.state.items.filter((i) => i.def !== 'carry_lane' && (i.def === 'wc' || i.x > 5 || i.z < 6.6)), JSON.parse(JSON.stringify(vieux))]; const texte = g.serialize(); const r = Game.restore(texte, { dev: true });
  assert.equal(r.relayout.moved.length, 0, 'rien n’est rangé'); assert.deepEqual(r.state.items.map((i) => [i.id, i.x, i.z, i.rot, Boolean(i.stored)]), g.state.items.map((i) => [i.id, i.x, i.z, i.rot, Boolean(i.stored)])); assert.equal(r.serialize(), texte, 'sauvegarde inchangée');
  assert.deepEqual(r.relayout.stacked.map((p) => [p.a.id, p.b.id].sort()), [['vieux', wc.id].sort()]); assert.match(relayoutMessage(r.relayout), /Couloir de portage/); assert.match(relayoutMessage(r.relayout), /se chevauchent/); assert.match(relayoutMessage(r.relayout, { key: 'G' }), /appuie sur G pour le déplacer/); assert.equal(r.stackedWith('vieux'), wc.id === undefined ? null : 'Cabine WC et lavabo'); assert.equal(r.stackedWith('inconnu'), null);
  assert.equal(r.place({ itemId: 'vieux', x: 2.6, z: 8, rot: 1 }).code, 'overlap', 'jamais reposé sous les WC, même s’il en vient'); const { settle } = await S('sim/magnet.js'); const libre = [4.3, 5, 6, 7, 8].map((x) => ({ x, z: 8 })).concat([{ x: 6, z: 7 }, { x: 8, z: 7 }, { x: 9.9, z: 9.4 }]).map((p) => settle('carry_lane', p, 1, { step: 0.05, items: r.state.items, ignoreId: 'vieux' })).find((p) => r.canPlace('carry_lane', p.x, p.z, 1, { ignoreId: 'vieux' }).ok); assert.ok(libre, 'une place libre'); assert.equal(r.place({ itemId: 'vieux', ...libre, rot: 1 }).ok, true); assert.equal(r.stackedWith('vieux'), null, 'réglé');
});

test('couloir pris sous les WC, visé tout autour de son ancienne place : jamais vert là où il recouvre ; annuler l’y remet sans rien perdre', async () => {
  const { createPlaceControl } = await S('ui/placectl.js'); const { Game } = await S('game.js'); const g = await clubEquipe({ seed: 4 }); const wc = g.state.items.find((i) => i.def === 'wc'); const vieux = JSON.parse(JSON.stringify({ ...wc, id: 'vieux', def: 'carry_lane', x: 2.6, z: 8, rot: 1 }));
  g.state.items = [...g.state.items.filter((i) => i.def !== 'carry_lane' && (i.def === 'wc' || i.x > 5 || i.z < 6.6)), vieux]; const r = Game.restore(g.serialize(), { dev: true }); const avant = JSON.stringify(r.state.items); const { footprint, overlaps } = await S('sim/geometry.js'); const { DEFS } = await S('data/catalog.js'); const W = footprint(DEFS.wc, wc.x, wc.z, wc.rot);
  const place = createPlaceControl({ game: r, renderer: { setGhost() {} }, hud: { setPlacement() {} } }); const prendre = () => place.start({ itemId: 'vieux', def: 'carry_lane', rot: 1 }); prendre(); let refus = 0;
  for (const dx of [-0.4, -0.2, 0, 0.2, 0.4]) for (const dz of [-0.3, 0, 0.3]) { place.moveTo({ x: 2.6 + dx, z: 8 + dz }); const vu = place.frame({ view: 'plan', player: { x: 8, z: 3 } }); const { x, z } = place.state; if (vu.ok) assert.equal(overlaps(footprint(DEFS.carry_lane, x, z, 1), W), false, `${x} ; ${z}`); else { refus += 1; assert.match(vu.message, /Superposition avec Cabine WC/); assert.equal(place.commit({ x: 8, z: 3 }).ok, false); } }
  assert.ok(refus > 0 && refus < 15, `${refus} refus, et des places bord à bord`); place.cancel(); assert.equal(JSON.stringify(r.state.items), avant, 'annulé : rien n’a bougé'); prendre(); assert.equal(place.active, true, 'il se reprend');
});

test('le couloir se vise et se prend jusqu’à 2,4 m devant soi, réticule sur le sol ; une machine garde sa portée de 2 m', async () => {
  const { aimAt, REACH } = await S('sim/reach.js'); const etat = (def) => ({ items: [objet(def, 6, 7, 0)], visitors: {}, quests: { flags: {}, active: [], done: {} } }); const { DEFS } = await S('data/catalog.js'); assert.equal(REACH, 2);
  const vise = (def, loin) => { const bord = 7 - DEFS[def].d / 2; const eye = { x: 6, y: 1.65, z: bord - loin }; const but = { x: 6, y: 0.01, z: bord + 0.05 }; return aimAt(etat(def), eye, { x: 0, y: but.y - eye.y, z: but.z - eye.z })?.id ?? null; };
  for (const loin of [0.8, 1.4, 1.75, 2.3]) assert.equal(vise('carry_lane', loin), 'a', `${loin} m`); assert.equal(vise('carry_lane', 2.9), null, 'trop loin');
});
