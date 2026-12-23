// Essuyer une machine depuis son côté naturel : la pièce suivante est toujours à portée de chiffon, ou le jeu dit de s'approcher.
// Vu au test de compte le 23/12/2026 : banc remis à l'endroit, l'assise finie, le geste restait suspendu sur une pièce trop loin.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const regard = (a, b) => { const v = [b.x - a.x, b.y - a.y, b.z - a.z]; const l = Math.hypot(...v); return { x: v[0] / l, y: v[1] / l, z: v[2] / l }; };
const ecart = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const OEIL = 1.65;

test('la pièce la plus proche du regard se prend parmi celles à portée ; aucune à portée : la plus proche, dite trop loin', async () => {
  const { pieceAt, BY_HAND } = await S('fp/rub.js'); const { PIECES } = await S('data/pieces.js');
  const vue = (...faites) => ({ pieces: PIECES.bench.pieces.map((p) => ({ id: p.id, done: faites.includes(p.id) })), next: PIECES.bench.pieces.find((p) => !faites.includes(p.id))?.id });
  for (const rot of [0, 1, 2, 3]) {
    const banc = { def: 'bench', x: 5, z: 5, rot }; const milieu = { x: 5, y: 0.44, z: 5 };
    for (const [dx, dz] of [[1.6, 0.6], [-1.6, 0.6], [1.6, 0], [0, 1.9], [0, -1.9], [1.2, -1.2]]) {
      const oeil = { x: 5 + dx, y: OEIL, z: 5 + dz }; const p = pieceAt(banc, vue('seat'), oeil, regard(oeil, milieu));
      const possible = ['bar', 'plates', 'posts'].some((id) => { const q = pieceAt(banc, vue('seat', ...['bar', 'plates', 'posts'].filter((o) => o !== id)), oeil, regard(oeil, milieu)); return ecart(q.point, oeil) <= BY_HAND.cloth; });
      assert.equal(ecart(p.point, oeil) <= BY_HAND.cloth, possible, `rot ${rot}, œil ${dx} ; ${dz} : ${p.id} à ${ecart(p.point, oeil).toFixed(2)} m`);
      assert.equal(Boolean(p.far), !possible);
    }
  }
});

test('toutes les machines : debout devant, une pièce finie, il en reste une à portée ou l’invite dit de s’approcher', async () => {
  const { pieceAt } = await S('fp/rub.js'); const { PIECES } = await S('data/pieces.js'); const { DEFS } = await S('data/catalog.js'); const { accessPoint } = await S('sim/geometry.js'); const { machinePrompt } = await S('ui/clean-machine.js');
  for (const [def, { pieces }] of Object.entries(PIECES)) {
    const item = { id: 'm', def, x: 5, z: 5, rot: 0, dirt: 0.5, status: 'ok' }; const a = accessPoint(DEFS[def], 5, 5, 0); const oeil = { x: a.x, y: OEIL, z: a.z }; const dir = regard(oeil, { x: 5, y: 0.5, z: 5 });
    for (const finie of pieces) {
      const w = { ok: true, tool: 'cloth', pieces: pieces.map((p) => ({ id: p.id, name: p.name, done: p.id === finie.id })), next: pieces.find((p) => p.id !== finie.id)?.id }; if (!w.next) continue;
      const p = pieceAt(item, w, oeil, dir); const dit = machinePrompt({ state: { items: [item] }, wipe: () => w }, { id: 'm', label: def }, { eye: oeil, dir });
      if (p.far) { assert.match(dit.text, /^Approche-toi : /, `${def}, ${finie.id} finie`); assert.ok(!dit.hold); } else assert.ok(dit.hold, `${def}, ${finie.id} finie`);
    }
  }
});
