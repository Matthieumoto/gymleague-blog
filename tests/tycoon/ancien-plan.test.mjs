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
