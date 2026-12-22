// Rénovation, logique pure (sim/renov.js) : drap à retirer en maintenant E, masque de saleté 128 × 128 nettoyé au chiffon.
// Réutilisée en J3. Le bruit est fixe (haché depuis une graine), jamais tiré de state.rng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const R = () => S('sim/renov.js');
const copie = (m) => Uint8Array.from(m.data);

test('createDirtMask : 128 × 128 par défaut, toute la surface est sale, même graine même masque', async () => {
  const { createDirtMask, MASK_SIZE } = await R();
  assert.equal(MASK_SIZE, 128);
  const a = createDirtMask(7);
  assert.equal(a.size, 128); assert.equal(a.data.length, 128 * 128);
  assert.ok(a.data.every((x) => x > 0), 'aucun texel propre au départ');
  assert.deepEqual(copie(createDirtMask(7)), copie(a), 'bruit fixe : même graine, même masque');
  assert.notDeepEqual(copie(createDirtMask(8)), copie(a), 'autre graine, autre masque');
  const vals = new Set(a.data); assert.ok(vals.size > 20, 'la saleté varie (bruit), elle n’est pas uniforme');
  assert.equal(createDirtMask(7, 16).data.length, 256, 'taille au choix');
});

test('createDirtMask : graine ou taille invalide refusée', async () => {
  const { createDirtMask } = await R();
  assert.throws(() => createDirtMask(Number.NaN), RangeError);
  assert.throws(() => createDirtMask(1, 0), RangeError);
  assert.throws(() => createDirtMask(1, 4.5), RangeError);
});

test('cleanPercent et isClean : 0 % au départ, propre à partir de 99 %', async () => {
  const { createDirtMask, cleanPercent, isClean, CLEAN_THRESHOLD } = await R();
  assert.equal(CLEAN_THRESHOLD, 99);
  const m = createDirtMask(3, 10);
  assert.equal(cleanPercent(m), 0); assert.equal(isClean(m), false);
  const presque = { ...m, data: Uint8Array.from(m.data, (x, i) => (i < 98 ? 0 : x)) };
  assert.equal(cleanPercent(presque), 98); assert.equal(isClean(presque), false);
  const seuil = { ...m, data: Uint8Array.from(m.data, (x, i) => (i < 99 ? 0 : x)) };
  assert.equal(cleanPercent(seuil), 99); assert.equal(isClean(seuil), true, '99 % suffit');
});

test('applyStroke : renvoie un NOUVEAU masque et le nombre de texels nettoyés, l’ancien reste intact', async () => {
  const { createDirtMask, applyStroke, cleanPercent } = await R();
  const m = createDirtMask(11);
  const avant = copie(m);
  const r = applyStroke(m, 0.5, 0.5, 0.1);
  assert.notEqual(r.mask, m); assert.notEqual(r.mask.data, m.data);
  assert.deepEqual(copie(m), avant, 'immuable');
  assert.ok(r.cleaned > 0, 'des texels nettoyés');
  assert.equal(r.mask.data.filter((x) => x === 0).length, r.cleaned);
  assert.ok(cleanPercent(r.mask) > 0);
  const n = m.size; const at = (u, v) => r.mask.data[Math.floor(v * n) * n + Math.floor(u * n)];
  assert.equal(at(0.5, 0.5), 0, 'centre du trait propre');
  assert.equal(at(0.53, 0.5), 0, 'moitié intérieure du rayon : propre en un passage');
  assert.equal(at(0.8, 0.8), m.data[Math.floor(0.8 * n) * n + Math.floor(0.8 * n)], 'hors du rayon : inchangé');
  const again = applyStroke(r.mask, 0.5, 0.5, 0.1);
  assert.ok(again.cleaned < r.cleaned, 'repasser au même endroit nettoie surtout les bords');
});

test('applyStroke : trait hors de la surface ou invalide, rien de nettoyé', async () => {
  const { createDirtMask, applyStroke } = await R();
  const m = createDirtMask(2, 32);
  for (const [u, v, rad] of [[2, 2, 0.1], [-1, 0.5, 0.2], [Number.NaN, 0.5, 0.1], [0.5, 0.5, 0], [0.5, 0.5, -1], [0.5, Infinity, 0.1]]) {
    const r = applyStroke(m, u, v, rad);
    assert.equal(r.cleaned, 0, `${u}, ${v}, ${rad}`);
    assert.deepEqual(copie(r.mask), copie(m));
  }
});

test('applyStroke : couvrir toute la surface rend le masque propre (100 %)', async () => {
  const { createDirtMask, applyStroke, cleanPercent, isClean } = await R();
  let m = createDirtMask(5, 32); let total = 0;
  for (let v = 0; v <= 1; v += 0.05) for (let u = 0; u <= 1; u += 0.05) { const r = applyStroke(m, u, v, 0.08); m = r.mask; total += r.cleaned; }
  assert.equal(cleanPercent(m), 100); assert.equal(isClean(m), true);
  assert.equal(total, 32 * 32, 'chaque texel compté une seule fois');
});

test('maskAtPercent : recrée un masque au pourcentage voulu par le même bruit seuillé (rechargement, J3)', async () => {
  const { maskAtPercent, cleanPercent, createDirtMask } = await R();
  assert.equal(cleanPercent(maskAtPercent(9, 0)), 0);
  assert.equal(cleanPercent(maskAtPercent(9, 100)), 100);
  const m = maskAtPercent(9, 40);
  assert.ok(Math.abs(cleanPercent(m) - 40) < 0.01, `${cleanPercent(m)} %`);
  assert.deepEqual(copie(maskAtPercent(9, 40)), copie(m), 'même graine, même pourcentage : même masque');
  const base = createDirtMask(9);
  assert.ok(m.data.every((x, i) => x === 0 || x === base.data[i]), 'les texels restés sales gardent leur saleté d’origine');
  assert.equal(cleanPercent(maskAtPercent(9, 250)), 100, 'borné');
  assert.equal(cleanPercent(maskAtPercent(9, Number.NaN)), 0, 'illisible : rien de propre');
});

test('drap : maintenir 1,6 s le retire, relâcher avant remet la progression à zéro', async () => {
  const { createDrape, holdStep, releaseHold, removeDrape, DRAPE_HOLD_SEC } = await R();
  assert.equal(DRAPE_HOLD_SEC, 1.6);
  const d0 = createDrape();
  assert.deepEqual({ ...d0 }, { covered: true, progress: 0 });
  const d1 = holdStep(d0, 0.8);
  assert.notEqual(d1, d0); assert.deepEqual({ ...d0 }, { covered: true, progress: 0 }, 'immuable');
  assert.equal(d1.covered, true); assert.ok(Math.abs(d1.progress - 0.5) < 1e-12);
  assert.deepEqual({ ...releaseHold(d1) }, { covered: true, progress: 0 });
  assert.deepEqual({ ...releaseHold(holdStep(d0, 1)) }, { covered: false, progress: 1 }, 'relâché à 62 % : le geste est fait');
  assert.deepEqual({ ...releaseHold(holdStep(d0, 1), 0.7) }, { covered: true, progress: 0 }, 'seuil au choix');
  let d = d0;
  for (let i = 0; i < 96; i += 1) d = holdStep(d, 1 / 60);   // 1,6 s à 60 images par seconde
  assert.deepEqual({ ...d }, { covered: false, progress: 1 });
  assert.equal(holdStep(d, 1), d, 'déjà retiré : rien ne change');
  assert.equal(releaseHold(d), d, 'déjà retiré : relâcher ne le remet pas');
  for (const dt of [-1, Number.NaN, 0, Infinity]) assert.equal(holdStep(d0, dt), d0, `pas ${dt} ignoré`);
  assert.deepEqual({ ...holdStep(d0, 1, 2) }, { covered: true, progress: 0.5 }, 'durée au choix');
  assert.deepEqual({ ...removeDrape(d0) }, { covered: false, progress: 1 });
});
