// La lampe offerte par le quartier ne s'enfonce plus dans la caisse : rien ne se recouvre sur le comptoir, d'après les vrais modèles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { sommets } from './helpers/glb-points.mjs';

const G = await S('sim/geometry.js'); const { furnishing } = await S('fp/furnishing.js'); const { giftSpots, haloOn, LAMP } = await S('fp/gift-spots.js');
const PLAN = { room: G.ROOM, door: G.DOOR, walls: G.WALLS, rooms: G.ROOMS, openings: G.OPENINGS, furniture: G.FURNITURE, counter: G.COUNTER, pc: G.PC, phone: G.PHONE, notebook: G.NOTEBOOK };
// Emprise au sol d'un meuble posé, d'après les sommets de son modèle.
function emprise(f) {
  const a = (f.rot * Math.PI) / 2 + f.turn; const [c, s] = [Math.cos(a), Math.sin(a)]; const p = sommets(f.model).map(([x, , z]) => [f.x + f.scale * (x * c + z * s), f.z - f.scale * (z * c - x * s)]);
  const [xs, zs] = [p.map((v) => v[0]), p.map((v) => v[1])]; return { id: f.id, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
}
const surComptoir = () => furnishing(PLAN).comptoir.filter((f) => f.id !== 'comptoir').map(emprise);

test('aucun cadeau posé sur le comptoir ne touche la caisse, l’imprimante, le terminal, la clochette ou la plante', () => {
  const objets = surComptoir(); assert.deepEqual(objets.map((o) => o.id).sort(), ['caisse', 'clochette', 'plante-comptoir', 'terminal']); const c = G.COUNTER; let vus = 0;
  for (const [id, { at, r }] of Object.entries(giftSpots(PLAN))) { if (!at || at.y !== c.y1) continue; vus += 1; assert.ok(at.x - LAMP.foot > c.x0 && at.x + LAMP.foot < c.x1 && at.z - LAMP.foot > c.z0 && at.z + LAMP.foot < c.z1, `${id} : le pied tient sur le plateau`);
    for (const o of objets) { const [dx, dz] = [Math.max(o.x0 - at.x, 0, at.x - o.x1), Math.max(o.z0 - at.z, 0, at.z - o.z1)]; assert.ok(Math.hypot(dx, dz) > r + 0.02, `${id} à ${((Math.hypot(dx, dz) - r) * 100).toFixed(1)} cm de ${o.id}`); } }
  assert.equal(vus, 1);
});
test('depuis le poste du joueur, la lampe ne cache ni l’écran de la caisse, ni le client d’en face, ni la clochette', () => {
  const { at, r } = giftSpots(PLAN)['lampe-comptoir']; const oeil = { x: 2.85, z: 2.4 }; const passe = (but) => { const [dx, dz] = [but.x - oeil.x, but.z - oeil.z]; const l2 = dx * dx + dz * dz; const k = Math.min(1, Math.max(0, ((at.x - oeil.x) * dx + (at.z - oeil.z) * dz) / l2)); return Math.hypot(oeil.x + dx * k - at.x, oeil.z + dz * k - at.z); };
  for (const but of [{ x: 3.55, z: 2.7 }, G.COUNTER_QUEUE, G.BELL]) assert.ok(passe(but) > r, `${JSON.stringify(but)} : ${passe(but).toFixed(2)} m`);
});
test('le halo de la lampe s’arrête au bord du plateau, sans déformer la tache de lumière', () => {
  const c = G.COUNTER; const { at } = giftSpots(PLAN)['lampe-comptoir']; const h = haloOn(at, LAMP.halo, c); assert.ok(h.x0 >= c.x0 && h.x1 <= c.x1 && h.z0 >= c.z0 && h.z1 <= c.z1); const [u, v, w, t] = h.part; const d = 2 * LAMP.halo;
  assert.ok(Math.abs(w - (h.x1 - h.x0) / d) < 1e-9 && Math.abs(t - (h.z1 - h.z0) / d) < 1e-9); assert.ok(Math.abs(u + ((at.x - h.x0) / d) - 0.5) < 1e-9 && Math.abs(v + ((h.z1 - at.z) / d) - 0.5) < 1e-9, 'le milieu de la tache est sous la lampe'); haloOn({ x: 5, z: 5 }, 0.3, { x0: 0, x1: 10, z0: 0, z1: 10 }).part.forEach((n, i) => assert.ok(Math.abs(n - [0, 0, 1, 1][i]) < 1e-9, 'loin des bords : la tache entière'));
});
