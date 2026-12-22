// Nouveau plan du local (J1a) et sauvegardes d'avant : au chargement, les objets posés qu'un ancien plan acceptait mais que le
// nouveau refuse (mur, pièce du personnel, poste devenu injoignable, file coupée) sont rangés dans le stock, avec un message.
// Rien de nouveau dans la sauvegarde : la vérification est refaite à chaque chargement (une disposition valide ne bouge pas).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';

const placed = (s) => s.items.filter((i) => !i.stored).map((i) => `${i.def}@${i.x},${i.z},${i.rot}`).sort();
// Sauvegarde d'avant J1a : la pose de la première soirée, puis des objets déplacés là où l'ancien plan les acceptait.
async function ancienneSauvegarde(edit) {
  const g = await etatApresQ03(); const s = JSON.parse(g.serialize());
  edit(s);
  return JSON.stringify(s);
}

test('chargement : un objet dans une pièce du personnel ou sur le comptoir est rangé dans le stock, et nommé', async () => {
  const { Game } = await S('game.js');
  const json = await ancienneSauvegarde((s) => {
    Object.assign(s.items.find((i) => i.def === 'wc'), { x: 1, z: 3, rot: 0 });                 // la réserve d'aujourd'hui
    Object.assign(s.items.find((i) => i.def === 'dumbbell_rack'), { x: 3.2, z: 3.6, rot: 0 });  // le passage derrière le comptoir
  });
  const g = Game.restore(json, { dev: true });
  assert.deepEqual(g.relayout.moved.map((m) => [m.def, m.code]).sort(), [['dumbbell_rack', 'staff'], ['wc', 'staff']]);
  assert.ok(g.relayout.moved.every((m) => typeof m.name === 'string' && m.name.length > 2));
  assert.deepEqual(g.relayout.stuck, []);
  assert.deepEqual(placed(g.state), ['bench@3,5,0', 'lockers@11.75,5,1']);
  assert.deepEqual(g.state.inventory.map((i) => i.def).sort(), ['dumbbell_rack', 'wc'], 'rangés dans le stock, à reposer depuis le PC');
  assert.ok(g.cashCheck(), 'aucun mouvement d’argent');
  assert.equal(g.canPlace('treadmill', 9.5, 8, 0).ok, true, 'les autres poses ne sont plus refusées à tort');
});

test('chargement : une disposition valide ne bouge pas (sans message), et deux chargements donnent le même état', async () => {
  const { Game } = await S('game.js');
  const json = await ancienneSauvegarde(() => {});
  const g = Game.restore(json, { dev: true });
  assert.deepEqual(g.relayout, { moved: [], stuck: [] });
  assert.deepEqual(JSON.parse(g.serialize()).items, JSON.parse(json).items);
  const moved = Game.restore(await ancienneSauvegarde((s) => { Object.assign(s.items.find((i) => i.def === 'wc'), { x: 1, z: 3 }); }), { dev: true });
  const again = Game.restore(moved.serialize(), { dev: true });
  assert.deepEqual(again.relayout, { moved: [], stuck: [] }, 'idempotent');
  assert.equal(again.serialize(), Game.restore(again.serialize(), { dev: true }).serialize());
});

test('chargement : un objet mal placé dont quelqu’un se sert reste en place, signalé (rangé à un prochain chargement)', async () => {
  const { Game } = await S('game.js');
  const json = await ancienneSauvegarde((s) => {
    const rack = s.items.find((i) => i.def === 'dumbbell_rack'); Object.assign(rack, { x: 3.2, z: 3.6 });
    s.visits.v900 = s.visitors.v900 = { id: 'v900', personId: 'nora', x: 3.2, z: 4.5, state: 'use', stationId: rack.id, steps: [] };
  });
  const g = Game.restore(json, { dev: true });
  assert.deepEqual(g.relayout.moved, []);
  assert.deepEqual(g.relayout.stuck.map((m) => [m.def, m.code]), [['dumbbell_rack', 'staff']]);
  assert.ok(placed(g.state).includes('dumbbell_rack@3.2,3.6,0'));
});

test('chargement : un poste devenu injoignable, puis une place de la file coupée, sont rangés jusqu’à une disposition valide', async () => {
  const { Game } = await S('game.js'); const geo = await S('sim/geometry.js');
  const json = await ancienneSauvegarde((s) => {
    const inv = (def, x, z, rot, id) => ({ id, def, stored: false, serviceable: true, x, z, rot, level: 1, wear: 0, dirt: 0.05, status: 'ok', offer: 'test', water: true, demo: false });
    s.items.push(inv('bike_upright', 10.3, 9.2, 3, 'i90'), inv('dumbbell_rack', 11.2, 8.4, 2, 'i91'), inv('dumbbell_rack', 10.3, 9.75, 2, 'i92'));   // vélo muré
    s.items.push(inv('bike_upright', 4.45, 1.1, 0, 'i93'));                                                                                     // sur la file, devant le muret
  });
  const g = Game.restore(json, { dev: true });
  assert.ok(g.relayout.moved.some((m) => m.id === 'i93' && m.code === 'queue'), JSON.stringify(g.relayout));
  assert.ok(g.relayout.moved.some((m) => ['i90', 'i92'].includes(m.id) && m.code === 'unreachable'), JSON.stringify(g.relayout));
  assert.equal(geo.stationIssue(g.state.items), null, 'chaque poste restant est atteint');
  assert.deepEqual(geo.queueReach(g.state.items).filter((x) => !x), [], 'chaque place de la file est atteinte');
});

// Clients en marche dans une sauvegarde d'avant l'aile actuelle : leur chemin suivait l'ancien plan.
const segmentIn = (a, b, r) => { for (let k = 0; k <= 200; k += 1) { const x = a.x + ((b.x - a.x) * k) / 200; const z = a.z + ((b.z - a.z) * k) / 200; if (x > r.x0 + 0.02 && x < r.x1 - 0.02 && z > r.z0 + 0.02 && z < r.z1 - 0.02) return true; } return false; };
async function enMarche(edit) {
  const { clubEquipe } = await import('./helpers.mjs'); const vis = await S('sim/visits.js'); const { signContract } = await S('sim/contracts.js');
  const g = await clubEquipe({ seed: 1812 }); const s = g.state; s.quests.flags.clockRunning = true; s.phase = 'open';
  const p = vis.makePerson({ id: 'mia', name: 'Mia', limitMin: 60, patienceMin: 8, refMin: 12, budgetCents: 4500, steps: [{ need: 'dumbbells', min: 5, required: true }] });
  s.people.mia = p; signContract(s, p); const v = vis.spawnVisit(s, p);
  edit(v, s);
  return { json: g.serialize(), id: v.id };
}

test('chargement : l’abonné en route vers l’ancien point de badge va à la borne', async () => {
  const { Game } = await S('game.js'); const g = await S('sim/geometry.js'); const { stepAll, atKiosk } = await S('sim/visits.js');
  const { json, id } = await enMarche((v) => Object.assign(v, { x: 6, z: 0.5, path: [{ x: 6, z: -1 }, { x: 6, z: 2.4 }], pathI: 1 }));
  const r = Game.restore(json, { dev: true }); const v = r.state.visitors[id]; let stopped = null;
  for (let i = 0; i < 40 && !stopped; i += 1) { stepAll(r.state, 1); if (atKiosk(v)) stopped = { x: v.x, z: v.z }; }
  assert.deepEqual(stopped, { x: g.BADGE_SPOT.x, z: g.BADGE_SPOT.z });
});

test('chargement : un chemin qui traverse le nouveau comptoir est refait vers la même arrivée, sans prendre un second casier', async () => {
  const { Game } = await S('game.js'); const g = await S('sim/geometry.js'); const { stepAll } = await S('sim/visits.js');
  let goal = null;
  const { json, id } = await enMarche((v, s) => {
    const lk = s.items.find((i) => i.def === 'lockers'); goal = { x: lk.x - 0.7, z: lk.z };
    lk.slots = [v.id];
    Object.assign(v, { state: 'to_locker', x: 3.2, z: 4.6, lockerId: lk.id, path: [{ x: 3, z: 5 }, { x: 4.4, z: 0.9 }, goal], pathI: 1 });
  });
  const r = Game.restore(json, { dev: true }); const v = r.state.visitors[id]; const lk = r.state.items.find((i) => i.def === 'lockers');
  let p = { x: v.x, z: v.z };
  for (const q of v.path.slice(v.pathI)) { for (const b of [g.COUNTER, g.KIOSK, ...g.STAFF_ZONES]) assert.equal(segmentIn(p, q, b), false, `traverse ${b.id}`); p = q; }
  assert.deepEqual([v.path.at(-1).x, v.path.at(-1).z], [goal.x, goal.z]);
  for (let i = 0; i < 90 && v.state === 'to_locker'; i += 1) stepAll(r.state, 1);
  assert.equal(v.state, 'dressing'); assert.deepEqual(lk.slots, [id], 'un seul casier');
});

test('chargement : une partie du plan actuel garde ses chemins, au point près', async () => {
  const { Game } = await S('game.js'); const { clubEquipe } = await import('./helpers.mjs'); const day = await S('sim/day.js');
  const g = await clubEquipe({ seed: 7 }); g.devSkipTo(3); const s = g.state; let seen = 0;
  for (let i = 0; i < 9000 && s.phase !== 'closed'; i += 1) {
    day.tick(s, 1); if (i % 11 || !Object.values(s.visitors).some((v) => v.path?.length)) continue;
    const json = g.serialize(); const back = Game.restore(json, { dev: true }); seen += 1;
    assert.deepEqual(JSON.parse(back.serialize()).visitors, JSON.parse(json).visitors, `à ${s.t}`);
  }
  assert.ok(seen > 50, `${seen} sauvegardes`);
});

test('planIssue : défaut d’une pose vis-à-vis du plan seul (sans les autres machines)', async () => {
  const geo = await S('sim/geometry.js');
  assert.equal(geo.planIssue('bench', 3, 5, 0), null);
  assert.equal(geo.planIssue('wc', 1, 3, 0).code, 'staff');
  assert.equal(geo.planIssue('wc', 1, 5.5, 0), null, 'l’ancienne réserve est rendue à la salle (J1c)');
  assert.equal(geo.planIssue('bench', 11.9, 5, 0).code, 'outside');
  assert.equal(geo.planIssue('dumbbell_rack', 6, 0.5, 0).code, 'door');
  assert.equal(geo.planIssue('nimporte', 6, 5, 0).code, 'unknown');
  assert.equal(geo.planIssue('bench', Number.NaN, 5, 0).code, 'outside', 'coordonnée illisible');
});

test('relayoutMessage : un message clair pour les objets rangés et ceux restés en place ; rien sans objet', async () => {
  const { relayoutMessage, NO_RELAYOUT } = await S('sim/relayout.js');
  assert.equal(relayoutMessage(NO_RELAYOUT), '');
  assert.equal(relayoutMessage(undefined), '');
  const one = relayoutMessage({ moved: [{ id: 'i4', def: 'wc', name: 'Cabine WC', code: 'staff' }], stuck: [] });
  assert.match(one, /Nouveau plan du local/); assert.match(one, /Cabine WC/); assert.match(one, /stock/); assert.match(one, /PC/);
  const both = relayoutMessage({ moved: [{ name: 'Cabine WC' }, { name: 'Banc' }], stuck: [{ name: 'Support' }] });
  assert.match(both, /Cabine WC, Banc/); assert.match(both, /Support/); assert.match(both, /libre/);
});
