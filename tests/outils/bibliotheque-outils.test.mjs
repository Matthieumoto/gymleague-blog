// Bibliothèques communes des outils à mémoire locale : journal, graphique, exports, mesure.
import test from 'node:test';
import assert from 'node:assert/strict';
import { creerJournal, MAX_ENTREES } from '../../assets/outils/lib/journal.js';
import { echelle, projeter } from '../../assets/outils/lib/graphique.js';
import { versCsv, cellule, construirePdf } from '../../assets/outils/lib/export.js';
import { evenement } from '../../assets/outils/lib/mesure.js';
import { dateIsoValide, formaterDate, dateIsoLocale } from '../../assets/outils/lib/commun.js';

const faux = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k), m };
};
const normaliser = (b) => (b && typeof b.id === 'string' && Number.isFinite(b.v) ? { id: b.id, v: b.v } : null);

test('dates : validation du calendrier et formats', () => {
  assert.equal(dateIsoValide('2026-02-28'), true);
  assert.equal(dateIsoValide('2028-02-29'), true);
  assert.equal(dateIsoValide('2026-02-29'), false);
  assert.equal(dateIsoValide('2026-13-01'), false);
  assert.equal(dateIsoValide('26-12-01'), false);
  assert.equal(dateIsoValide(20261201), false);
  assert.equal(formaterDate('2026-12-09'), '09/12/2026');
  assert.equal(formaterDate('2026-12-09', true), '09/12');
  assert.equal(dateIsoLocale(new Date(2026, 0, 5)), '2026-01-05');
});

test('journal : ajout, lecture, suppression, effacement', () => {
  const s = faux();
  const j = creerJournal({ cle: 'k', normaliser, stockage: s });
  assert.deepEqual(j.lire(), []);
  assert.equal(j.ajouter({ id: 'a', v: 1 }).ok, true);
  j.ajouter({ id: 'b', v: 2 });
  assert.deepEqual(j.lire().map((e) => e.id), ['a', 'b']);
  j.supprimer('a');
  assert.deepEqual(j.lire().map((e) => e.id), ['b']);
  j.vider();
  assert.deepEqual(j.lire(), []);
  assert.equal(j.persistant, true);
});

test('journal : un stockage corrompu ou modifié à la main ne casse rien', () => {
  const s = faux();
  const j = creerJournal({ cle: 'k', normaliser, stockage: s });
  s.setItem('k', '{pas du json');
  assert.deepEqual(j.lire(), []);
  s.setItem('k', JSON.stringify({ version: 99, entrees: [{ id: 'a', v: 1 }] }));
  assert.deepEqual(j.lire(), []);
  s.setItem('k', JSON.stringify({ version: 1, entrees: [{ id: 'a', v: 1 }, { id: 5, v: 1 }, null, { id: 'c', v: 'x' }] }));
  assert.deepEqual(j.lire(), [{ id: 'a', v: 1 }]);
});

test('journal : au plus MAX_ENTREES entrées conservées', () => {
  const j = creerJournal({ cle: 'k', normaliser, stockage: faux(), max: 3 });
  for (let i = 0; i < 5; i += 1) j.ajouter({ id: `e${i}`, v: i });
  assert.deepEqual(j.lire().map((e) => e.id), ['e2', 'e3', 'e4']);
  assert.equal(MAX_ENTREES, 500);
});

test('journal : stockage indisponible ou plein, on continue en mémoire et on le signale', () => {
  const sans = creerJournal({ cle: 'k', normaliser, stockage: null });
  assert.equal(sans.persistant, false);
  assert.deepEqual(sans.ajouter({ id: 'a', v: 1 }), { ok: true, persistant: false });
  assert.deepEqual(sans.lire().map((e) => e.id), ['a']);
  const plein = { getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); }, removeItem() {} };
  const j = creerJournal({ cle: 'k', normaliser, stockage: plein });
  assert.equal(j.ajouter({ id: 'a', v: 1 }).persistant, false);
  assert.deepEqual(j.lire().map((e) => e.id), ['a']);
});

test('graphique : échelle ronde', () => {
  assert.deepEqual(echelle(0, 100).graduations, [0, 25, 50, 75, 100]);
  const e = echelle(97.2, 104.9);
  assert.ok(e.min <= 97.2 && e.max >= 104.9);
  assert.ok(e.graduations.length >= 3 && e.graduations.length <= 8);
  const plat = echelle(80, 80);
  assert.ok(plat.min < 80 && plat.max > 80);
});

test('graphique : projection dans le cadre, un seul point centré, dates proportionnelles', () => {
  const cadre = { largeur: 360, hauteur: 240, marge: { haut: 10, bas: 30, gauche: 40, droite: 10 } };
  const un = projeter([{ date: '2026-12-01', valeur: 80 }], cadre);
  assert.equal(un.points.length, 1);
  assert.equal(un.points[0].x, 195);
  const p = projeter([{ date: '2026-12-01', valeur: 80 }, { date: '2026-12-11', valeur: 90 }, { date: '2026-12-21', valeur: 85 }], cadre);
  assert.equal(p.points[0].x, 40);
  assert.equal(p.points[2].x, 350);
  assert.equal(p.points[1].x, 195);
  assert.ok(p.points.every((pt) => pt.y >= 10 && pt.y <= 210));
  assert.ok(p.points[1].y < p.points[0].y, 'une valeur plus haute est plus haut sur la page');
  assert.match(p.chemin, /^M[\d. ]+L/);
});

test('CSV : virgule décimale, séparateur point-virgule, protection des formules', () => {
  assert.equal(cellule(82.5), '82,5');
  assert.equal(cellule(null), '');
  assert.equal(cellule(NaN), '');
  assert.equal(cellule('=1+1'), "'=1+1");
  assert.equal(cellule('+cmd'), "'+cmd");
  assert.equal(cellule('@x'), "'@x");
  assert.equal(cellule('-1'), "'-1");
  assert.equal(cellule('a;b'), '"a;b"');
  assert.equal(cellule('dit "oui"'), '"dit ""oui"""');
  assert.equal(cellule('ligne1\nligne2'), 'ligne1 ligne2');
  assert.equal(versCsv(['Date', 'Charge (kg)'], [['2026-12-01', 82.5]]), 'Date;Charge (kg)\r\n2026-12-01;82,5\r\n');
});

test('PDF : structure valide, accents encodés, plusieurs pages si besoin', () => {
  const lignes = Array.from({ length: 120 }, (_, i) => [`2026-12-${String((i % 28) + 1).padStart(2, '0')}`, `${80 + i / 10}`, '8', '3']);
  const pdf = construirePdf({
    titre: 'Suivi du développé couché', lignesResume: ['120 entrées, de 2026-12-01 à 2026-12-28.'],
    courbe: { points: [{ x: 60, y: 20 }, { x: 300, y: 100 }], graduations: [{ texte: '80', y: 20 }, { texte: '100', y: 100 }], etiquettesX: [{ texte: '01/12', x: 60 }], legende: '1RM estimé (kg)', largeur: 495, hauteur: 140, margeGauche: 40 },
    colonnes: ['Date', 'Charge', 'Rép.', 'Séries'], lignes, pied: 'Gym League',
  });
  const texte = Array.from(pdf, (o) => String.fromCharCode(o)).join('');
  assert.ok(texte.startsWith('%PDF-1.4'));
  assert.ok(texte.trimEnd().endsWith('%%EOF'));
  const pages = (texte.match(/\/Type \/Page /g) ?? []).length;
  assert.ok(pages >= 2, `pages : ${pages}`);
  assert.match(texte, new RegExp(`/Count ${pages}`));
  assert.ok(texte.includes('d\\351velopp\\351'), 'é en octal WinAnsi (351)');
  const debutXref = Number(/startxref\n(\d+)\n%%EOF/.exec(texte)[1]);
  assert.equal(texte.slice(debutXref, debutXref + 4), 'xref');
  const decalages = [...texte.slice(debutXref).matchAll(/(\d{10}) 00000 n /g)].map((m) => Number(m[1]));
  decalages.forEach((d, i) => assert.equal(texte.slice(d, d + `${i + 1} 0 obj`.length), `${i + 1} 0 obj`));
});

test('PDF : parenthèses, antislash et caractères hors Latin-1 neutralisés', () => {
  const pdf = construirePdf({ titre: 'a (b) \\ c ≈ 日本', lignesResume: [], courbe: null, colonnes: ['x'], lignes: [['(1)']], pied: 'p' });
  const texte = Array.from(pdf, (o) => String.fromCharCode(o)).join('');
  assert.ok(texte.includes('a \\(b\\) \\\\ c ~ ??'));
});

test('mesure : sans Ahrefs rien ne se passe ; avec, un événement sans donnée saisie, une fois si « unique »', () => {
  const vu = [];
  assert.equal(evenement('x_test'), false);
  globalThis.AhrefsAnalytics = { sendEvent: (...args) => vu.push(args) };
  assert.equal(evenement('x_a', { unique: true }), true);
  assert.equal(evenement('x_a', { unique: true }), false);
  assert.equal(evenement('x_b'), true);
  assert.equal(evenement('x_b'), true);
  assert.deepEqual(vu, [['x_a'], ['x_b'], ['x_b']]);
  globalThis.AhrefsAnalytics = { sendEvent() { throw new Error('boom'); } };
  assert.equal(evenement('x_c'), false);
  delete globalThis.AhrefsAnalytics;
});
