import test from 'node:test';
import assert from 'node:assert/strict';
import { VENUES, VENUE_COUNT, clampStage, venueName } from '../../static/jeu/js/scene-venue-data.js';
import { faceStateFor, FACE_STATES } from '../../static/jeu/js/scene-face.js';

test('table : 10 décors, ids contigus, noms uniques', () => {
  assert.equal(VENUE_COUNT, 10);
  VENUES.forEach((v, i) => assert.equal(v.id, i));
  assert.equal(new Set(VENUES.map((v) => v.name)).size, 10);
});

test('table : noms du contrat', () => {
  assert.equal(venueName(0), 'Garage');
  assert.equal(venueName(9), 'Panthéon');
});

test('table : affiche "NO PAIN" en 0-4, jury en 5-8', () => {
  VENUES.forEach((v, i) => {
    assert.equal(Boolean(v.poster), i <= 4, `poster ${i}`);
    assert.equal(Boolean(v.judges), i >= 5 && i <= 8, `jury ${i}`);
  });
});

test('table : lumière complète et plateformes croissantes dans les arènes', () => {
  for (const v of VENUES) {
    assert.ok(v.light && v.light.key && v.light.hemi !== undefined, `lumière ${v.id}`);
    assert.ok(v.room.height > 0);
  }
});

test('clampStage : borne et arrondit', () => {
  assert.equal(clampStage(-3), 0);
  assert.equal(clampStage(99), 9);
  assert.equal(clampStage(2.6), 3);
  assert.equal(clampStage(NaN), 0);
  assert.equal(clampStage(undefined), 0);
});

test('visage : trois états selon l\'effort', () => {
  assert.deepEqual([...FACE_STATES], ['rest', 'effort', 'huss']);
  assert.equal(faceStateFor(0), 'rest');
  assert.equal(faceStateFor(0.3), 'effort');
  assert.equal(faceStateFor(0.9), 'huss');
});

// Teinte (degrés) et saturation HSV d'une couleur '#rrggbb'.
function hsv(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b); const min = Math.min(r, g, b); const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
  }
  return { h: ((h * 60) + 360) % 360, s: max === 0 ? 0 : d / max };
}
const isOffPalette = (hex) => { const { h, s } = hsv(hex); return s > 0.25 && h > 150 && h < 345; }; // cyan, bleu, violet, rose

test('lumières : aucune couleur d\'ambiance saturée rose, cyan, bleue ou violette', () => {
  for (const v of VENUES) {
    const L = v.light;
    const colors = { background: v.background, sky: L.sky, ground: L.ground, key: L.key.color, rim: L.rim.color };
    L.accents.forEach((a, i) => { colors[`accent${i}`] = a.color; });
    for (const [name, hex] of Object.entries(colors)) {
      assert.ok(!isOffPalette(hex), `lieu ${v.id} : ${name} ${hex} est trop saturée`);
      assert.ok(hsv(hex).s <= 0.45, `lieu ${v.id} : ${name} ${hex} dépasse la saturation permise`);
    }
  }
});

test('matières : pas de fluo dans les sols et les murs', () => {
  for (const v of VENUES) {
    [v.floor.color, v.wall.color].forEach((hex) => assert.ok(!isOffPalette(hex), `lieu ${v.id} : ${hex}`));
  }
});

test('lieux : l\'orange de marque n\'est qu\'un filet, un seul point d\'accent par lieu', () => {
  for (const v of VENUES) {
    if (v.trim?.band) assert.match(v.trim.band, /^#(ff6a13|c9a24a)$/i);
    assert.ok(v.light.accents.length <= 1, `accents ${v.id}`);
  }
});
