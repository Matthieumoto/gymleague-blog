// Quelqu'un attend dehors (H53) : le premier soir seulement, au pas des clients, à sa place quand la visite commence. Affichage seul : ni la
// sauvegarde, ni les numéros d'évènements, ni le hasard ne bougent.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';

const H = (h, m = 0, s = 0) => h * 3600 + m * 60 + s; const THREE = await import('three');
const crayon = new Proxy({}, { get: (o, k) => (k === 'measureText' ? () => ({ width: 40 }) : /^create/.test(String(k)) ? () => ({ addColorStop() {}, data: [] }) : () => {}), set: () => true }); const page = globalThis.document;
globalThis.document = { ...page, createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; test.after(() => { if (page === undefined) delete globalThis.document; else globalThis.document = page; });

test('de 18 h 02 à 18 h 12 : elle vient de la droite, regarde sa montre, fait trois pas, revient, et finit devant la vitre', async () => {
  const { WAITER, waiterAt } = await S('fp/lingering.js'); assert.deepEqual([WAITER.personId, WAITER.from, WAITER.to, WAITER.x, WAITER.z], ['nora', H(18, 2), H(18, 12), 8.5, -1.9]);
  assert.equal(waiterAt(H(18, 1, 59)), null); assert.equal(waiterAt(H(18, 12)), null); assert.ok(waiterAt(H(18, 2)).x > 17, 'hors de la vue depuis la salle');
  let pas = 0; let montres = 0; let avant = null; for (let t = WAITER.from; t < WAITER.to; t += 1) { const p = waiterAt(t); if (avant) { assert.ok(Math.abs(p.x - avant.x) <= 0.23 + 1e-9, `${t} : au pas des clients`); if (avant.watch === 0 && p.watch > 0) montres += 1; if (avant.x < 10.6 && p.x >= 10.6) pas += 1; } assert.ok(p.watch >= 0 && p.watch <= 1); avant = p; }
  assert.ok(montres >= 3, `${montres} regards à sa montre`); assert.equal(pas, 2, 'deux fois elle s’éloigne'); assert.deepEqual([avant.x, avant.z, avant.heading, avant.watch], [8.5, -1.9, 0, 0]);
});

test('premier soir seulement, avant sa visite', async () => {
  const { waiterNow } = await S('fp/lingering.js'); const g = await etatApresQ03(); const s = g.state; assert.equal(waiterNow(s), null, '18 h 00'); s.t = H(18, 5); assert.ok(waiterNow(s)); s.t = H(18, 12); assert.equal(waiterNow(s), null);
  const club = await clubEquipe(); club.devSkipTo(2); club.state.t = H(18, 5); assert.equal(waiterNow(club.state), null, 'jour 2');
});

test('à l’écran : un corps chargé d’avance, sans nom ni visée ; à 18 h 12 la visite reprend le même ; la partie ne bouge pas', async () => {
  const { createCrowd } = await S('ui/crowd.js'); const g = await etatApresQ03(); const s = g.state; const faits = []; const crees = [];
  const people3d = { createPerson(id, o) { const m = new THREE.Group(); m.userData = { look: {}, id, o }; crees.push(m); return m; }, updatePerson(m, v) { faits.push([m, v]); m.position.set(v.x, 0, -v.z); }, disposePerson(m) { m.removeFromParent(); } }; const foule = createCrowd(new THREE.Group(), g.plan(), { stage: { people3d }, items: { station: () => null, lend() {} } });
  const temoin = await etatApresQ03(); const image = () => { g.advance(1 / 60); temoin.advance(1 / 60); foule.update(s, 1 / 60, { poses: new Map(g.visitorPoses().map((p) => [p.id, p])), k: g.interpolation() }); };
  while (s.t < H(18, 1, 30)) image(); assert.equal(crees.length, 1); assert.equal(crees[0].visible, false, 'chargée, pas encore là'); while (s.t < H(18, 6)) image(); const [elle] = crees; assert.equal(elle.visible, true); assert.equal(elle.userData.o.name, 'Nora');
  assert.equal(foule.size, 0, 'pas un visiteur'); assert.equal(foule.pick({ x: 8.5, y: 1, z: 4 }, { x: 0, y: 0, z: -1 }), null); assert.equal(foule.near(8.5, -1.9, 3), false, 'la porte automatique ne s’ouvre pas pour elle');
  while (!Object.keys(s.visitors).length) image(); image(); assert.equal(crees.length, 1, 'le même corps'); const v = Object.values(s.visitors)[0]; assert.equal(foule.person(v.id), elle.userData); const saut = Math.hypot(faits.at(-1)[1].x - 8.5, faits.at(-1)[1].z + 1.9); assert.ok(saut < 0.8, `${saut} m : elle fait un pas, elle ne saute pas`);
  assert.equal(g.serialize(), temoin.serialize()); assert.equal(s.eventSeq, temoin.state.eventSeq); foule.dispose();
});
