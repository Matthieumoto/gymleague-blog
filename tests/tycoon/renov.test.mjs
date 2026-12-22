// Rénovation, logique pure : drap à retirer en maintenant E, masque de saleté 128 × 128 nettoyé au balai ou au chiffon. Les mêmes attentes qu'au banc
// d'essai de J1b, sur le code que le jeu appelle : sim/renov.js (masque recréé, seuil du drap), fp/dustmask.js (trait), fp/hold.js (maintien).
// Le bruit est fixe (haché depuis une graine), jamais tiré de state.rng.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const R = () => S('sim/renov.js');
const copie = (m) => Uint8Array.from(m.data);
const propre = (m) => (m.data.reduce((n, x) => n + (x === 0 ? 1 : 0), 0) / m.data.length) * 100;
const sol = async () => { const { ZONE_BY_ID } = await S('data/renov.js'); const { createZoneMask, strokeZone, spanOf } = await S('fp/dustmask.js'); const z = ZONE_BY_ID.floor_left; return { z, neuf: createZoneMask(z), trait: (m, points, r) => strokeZone(m, z, points, r), bords: spanOf(z) }; };

test('masque neuf : 128 × 128 par défaut, toute la surface est sale, même graine même masque', async () => {
  const { maskAtPercent, MASK_SIZE } = await R();
  assert.equal(MASK_SIZE, 128);
  const a = maskAtPercent(7, 0);
  assert.equal(a.size, 128); assert.equal(a.data.length, 128 * 128);
  assert.ok(a.data.every((x) => x > 0), 'aucun texel propre au départ');
  assert.deepEqual(copie(maskAtPercent(7, 0)), copie(a), 'bruit fixe : même graine, même masque');
  assert.notDeepEqual(copie(maskAtPercent(8, 0)), copie(a), 'autre graine, autre masque');
  const vals = new Set(a.data); assert.ok(vals.size > 20, 'la saleté varie (bruit), elle n’est pas uniforme');
  assert.equal(maskAtPercent(7, 0, 16).data.length, 256, 'taille au choix');
});

test('masque : graine ou taille invalide refusée', async () => {
  const { maskAtPercent } = await R();
  assert.throws(() => maskAtPercent(Number.NaN, 0), RangeError);
  assert.throws(() => maskAtPercent(1, 0, 0), RangeError);
  assert.throws(() => maskAtPercent(1, 0, 4.5), RangeError);
});

test('trait : renvoie un NOUVEAU masque et son pourcentage, l’ancien reste intact', async () => {
  const { z, neuf, trait, bords } = await sol(); const avant = copie(neuf); const a = (bords.a0 + bords.a1) / 2; const b = (bords.b0 + bords.b1) / 2;
  const r = trait(neuf, [{ a, b }], 0.5);
  assert.notEqual(r, neuf); assert.notEqual(r.data, neuf.data); assert.equal(r.id, z.id);
  assert.deepEqual(copie(neuf), avant, 'immuable');
  assert.ok(r.percent > 0, 'des texels nettoyés'); assert.equal(r.percent, propre(r));
  const en = (x, y) => Math.floor(((y - bords.b0) / (bords.b1 - bords.b0)) * 128) * 128 + Math.floor(((x - bords.a0) / (bords.a1 - bords.a0)) * 128);
  assert.equal(r.data[en(a, b)], 0, 'centre du trait propre'); assert.equal(r.data[en(a + 0.35, b)], 0, 'propre en un passage, presque jusqu’au bord');
  assert.equal(r.data[en(a + 1.5, b)], neuf.data[en(a + 1.5, b)], 'hors du rayon : inchangé');
  assert.equal(trait(r, [{ a, b }], 0.5).percent, r.percent, 'repasser au même endroit ne nettoie rien de plus');
});

test('trait hors de la surface ou invalide : rien de nettoyé, le même masque revient', async () => {
  const { neuf, trait, bords } = await sol(); const a = (bords.a0 + bords.a1) / 2; const b = (bords.b0 + bords.b1) / 2;
  for (const [x, y, rad] of [[bords.a1 + 5, b, 0.5], [bords.a0 - 5, b, 0.5], [Number.NaN, b, 0.5], [a, b, 0], [a, b, -1], [a, Infinity, 0.5]]) assert.equal(trait(neuf, [{ a: x, b: y }], rad), neuf, `${x}, ${y}, ${rad}`);
});

test('couvrir toute la surface rend la zone propre (100 %)', async () => {
  const { neuf, trait, bords } = await sol(); let m = neuf; let vu = 0;
  for (let b = bords.b0; b <= bords.b1 + 0.3; b += 0.4) for (let a = bords.a0; a <= bords.a1 + 0.3; a += 0.4) { m = trait(m, [{ a, b }], 0.55); assert.ok(m.percent >= vu, 'jamais en baisse'); vu = m.percent; }
  assert.equal(m.percent, 100);
});

test('maskAtPercent : recrée un masque au pourcentage voulu par le même bruit seuillé (rechargement, J3)', async () => {
  const { maskAtPercent } = await R();
  for (const edge of [false, true]) {
    assert.equal(propre(maskAtPercent(9, 0, 128, { edge })), 0);
    assert.equal(propre(maskAtPercent(9, 100, 128, { edge })), 100);
    const m = maskAtPercent(9, 40, 128, { edge });
    assert.ok(Math.abs(propre(m) - 40) < 0.01, `${propre(m)} %`);
    assert.deepEqual(copie(maskAtPercent(9, 40, 128, { edge })), copie(m), 'même graine, même pourcentage : même masque');
    const base = maskAtPercent(9, 0);
    assert.ok(m.data.every((x, i) => x === 0 || x === base.data[i]), 'les texels restés sales gardent leur saleté d’origine');
    assert.equal(propre(maskAtPercent(9, 250, 128, { edge })), 100, 'borné');
    assert.equal(propre(maskAtPercent(9, Number.NaN, 128, { edge })), 0, 'illisible : rien de propre');
  }
});

test('partie reprise : la partie propre d’un sol est d’un seul tenant depuis un bord, comme un travail commencé, pas en taches éparses', async () => {
  const { ZONES } = await S('data/renov.js'); const { createZoneMask } = await S('fp/dustmask.js'); const n = 128;
  for (const z of ZONES.filter((x) => x.rect)) for (const p of [15, 40, 75]) {
    const { data } = createZoneMask(z, p); const vu = new Uint8Array(n * n); let plus = 0; let bord = false;
    // Plus grande tache propre d'un seul tenant, par remplissage.
    for (let s = 0; s < data.length; s += 1) { if (data[s] || vu[s]) continue; const pile = [s]; vu[s] = 1; let taille = 0; let touche = false; while (pile.length) { const k = pile.pop(); taille += 1; const [i, j] = [k % n, Math.floor(k / n)]; touche ||= i === 0 || j === 0 || i === n - 1 || j === n - 1; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const [x, y] = [i + di, j + dj]; const q = y * n + x; if (x >= 0 && y >= 0 && x < n && y < n && !data[q] && !vu[q]) { vu[q] = 1; pile.push(q); } } } if (taille > plus) { plus = taille; bord = touche; } }
    const total = data.reduce((a, x) => a + (x === 0 ? 1 : 0), 0); assert.ok(plus / total > 0.93, `${z.id} à ${p} % : ${(plus / total).toFixed(2)} d’un seul tenant`); assert.ok(bord, `${z.id} : part d’un bord`);
  }
});

test('drap : maintenir 1,6 s le retire, relâcher avant la moitié le laisse retomber', async () => {
  const { DRAPE_HOLD_SEC, commits } = await R(); const { IDLE_HOLD, holdSet, holdTick } = await S('fp/hold.js');
  assert.equal(DRAPE_HOLD_SEC, 1.6);
  const tenu = (sec) => { let h = holdSet(IDLE_HOLD, true, { target: 'drap', duration: DRAPE_HOLD_SEC }); for (let i = 0; i < Math.round(sec * 60); i += 1) h = holdTick(h, 1 / 60, { target: 'drap' }); return h; };
  assert.equal(tenu(0).progress, 0); assert.ok(Math.abs(tenu(0.8).progress - 0.5) < 1e-9); assert.equal(commits(tenu(0.8).progress), false, 'relâché à 50 % : il retombe');
  assert.equal(commits(tenu(1).progress), true, 'relâché à 62 % : le geste est fait'); assert.equal(commits(tenu(1).progress, 0.7), false, 'seuil au choix');
  assert.equal(tenu(1.6).event, 'done', '1,6 s à 60 images par seconde'); assert.equal(tenu(1.6).active, false);
  const h = tenu(0.5); for (const dt of [-1, Number.NaN, 0]) assert.equal(holdTick(h, dt, { target: 'drap' }).progress, h.progress, `pas ${dt} ignoré`);
});
