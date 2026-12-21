import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

test('campagne Q09 à Q40 : schéma complet, prérequis existants, aucun cycle, statut honnête', async () => {
  const { CAMPAIGN, ARCS, ENDINGS, SECONDARY, STATUS } = await S('data/campaign.js');
  const { QUESTS } = await S('sim/quests.js');
  assert.equal(CAMPAIGN.length, 32);
  const known = new Set([...QUESTS.map((x) => x.id), ...CAMPAIGN.map((x) => x.id)]);
  assert.deepEqual(CAMPAIGN.map((x) => x.id), Array.from({ length: 32 }, (_, i) => `Q${String(i + 9).padStart(2, '0')}`));
  const arcs = new Set(ARCS.map((a) => a.id));
  const rank = new Map([...QUESTS.map((x, i) => [x.id, i]), ...CAMPAIGN.map((x, i) => [x.id, 100 + i])]);
  for (const m of CAMPAIGN) {
    for (const k of ['title', 'days', 'trigger', 'objective', 'validation', 'consequence', 'fallback']) assert.ok(typeof m[k] === 'string' && m[k].length > 5, `${m.id}.${k}`);
    assert.ok(arcs.has(m.arc), `${m.id} arc`);
    assert.ok(m.requires.length > 0);
    for (const r of m.requires) { assert.ok(known.has(r), `${m.id} requiert ${r}`); assert.ok(rank.get(r) < rank.get(m.id), `${m.id} requiert ${r} avant lui`); }
    assert.equal(m.status, STATUS.WRITTEN, `${m.id} : rien n'est branché, le statut doit le dire`);
  }
  assert.equal(ENDINGS.length, 3); assert.equal(SECONDARY.length, 8);
  assert.equal(ENDINGS[0].conditions.find((c) => c.metric === 'buyoutCents').value, 180000);
  assert.equal(ENDINGS[1].conditions.find((c) => c.metric === 'royaltyRate').value, 0.08);
});
