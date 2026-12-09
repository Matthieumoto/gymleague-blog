// Les constantes des outils doivent correspondre aux chiffres publiés dans les tableaux des articles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { NIVEAUX as NIVEAUX_DC } from '../../assets/outils/lib/niveau-developpe-couche-calc.js';
import { calculer } from '../../assets/outils/lib/proteines-par-jour-calc.js';
import { REPERES as REPERES_PROT } from '../../assets/outils/lib/proteines-par-jour-calc.js';
import { REPERES as REPERES_SEANCES, NIVEAUX as NIVEAUX_ACSM } from '../../assets/outils/lib/seances-semaine-calc.js';

const racine = fileURLToPath(new URL('../../', import.meta.url));
const lire = (chemin) => readFileSync(`${racine}content/articles/${chemin}`, 'utf8');
const article = {
  developpe: lire('musculation/developpe-couche-poids-selon-niveau.html'),
  proteines: lire('nutrition/proteines-par-jour-prise-de-muscle.html'),
  seances: lire('fitness/combien-de-seances-par-semaine.html'),
};

const decimal = (texte) => Number(texte.replace(/<[^>]*>/g, '').replace(',', '.').replace(/[^\d.]/g, ''));
const texte = (html) => html.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();

/** Tableaux d'un article : liste de tableaux, chacun liste de lignes de cellules (texte). */
function tableaux(html) {
  return [...html.matchAll(/<table>([\s\S]*?)<\/table>/g)].map(([, interieur]) => (
    [...interieur.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, ligne]) => (
      [...ligne.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, cellule]) => texte(cellule))
    ))
  ));
}

const MARQUEUR = (id) => `</table>\n<div data-outil="${id}"></div>`;

test('développé couché : seuils identiques au premier tableau de l\'article', () => {
  const [premier] = tableaux(article.developpe);
  const lignes = premier.slice(1);
  assert.equal(lignes.length, NIVEAUX_DC.length);
  lignes.forEach(([niveau, homme, femme], i) => {
    assert.equal(NIVEAUX_DC[i].label, niveau);
    assert.equal(NIVEAUX_DC[i].homme, decimal(homme), `${niveau} homme`);
    assert.equal(NIVEAUX_DC[i].femme, decimal(femme), `${niveau} femme`);
  });
});

test('développé couché : exemples chiffrés du texte (80 kg homme, 60 kg femme)', () => {
  assert.match(article.developpe, /80 × 1,25 = 100 kg/);
  assert.match(article.developpe, /60 × 0,75 = 45 kg/);
  const [, comparatif] = tableaux(article.developpe);
  // Colonnes Strength Level du second tableau = ratios × poids (80 kg homme, 60 kg femme).
  comparatif.slice(1).forEach(([niveau, homme80, , femme60], i) => {
    assert.equal(Math.round(80 * NIVEAUX_DC[i].homme), decimal(homme80), `${niveau} homme 80 kg`);
    assert.equal(Math.round(60 * NIVEAUX_DC[i].femme), decimal(femme60), `${niveau} femme 60 kg`);
  });
});

test('développé couché : outil juste après le premier tableau, formule de Brzycki et source citées', () => {
  assert.ok(article.developpe.includes(MARQUEUR('niveau-developpe-couche')));
  const avant = article.developpe.split('<div data-outil="niveau-developpe-couche">')[0];
  assert.equal((avant.match(/<table>/g) ?? []).length, 1, 'un seul tableau avant l\'outil');
  assert.match(article.developpe, /Brzycki/);
  assert.match(article.developpe, /36 ÷ \(37 − répétitions\)/);
  assert.match(article.developpe, /<li><a href="https:\/\/doi\.org\/10\.1080\/07303084\.1993\.10606684">Brzycki M\./);
});

test('protéines : tableau 60 à 90 kg identique aux calculs de l\'outil', () => {
  const tableau = tableaux(article.proteines).find((t) => t[0][0] === 'Poids de corps');
  assert.ok(tableau, 'tableau « Combien de grammes pour ton poids » introuvable');
  for (const [poids, anses, bas, morton, haut] of tableau.slice(1)) {
    const r = calculer({ poids: decimal(poids), repas: 4 });
    assert.deepEqual([r.anses, r.issnBas, r.morton, r.issnHaut], [anses, bas, morton, haut].map(decimal), poids);
  }
});

test('protéines : repères du tableau des sources et exemple 70 kg = 112 g / 4 = 28 g', () => {
  const tableau = tableaux(article.proteines)[0];
  assert.ok(tableau.some(([, repere]) => repere.startsWith(`${String(REPERES_PROT.anses).replace('.', ',')} g/kg`)));
  assert.ok(tableau.some(([, repere]) => repere.includes('1,4 à 2,0 g/kg')));
  assert.match(article.proteines, /0,25 g de protéines de haute qualité par kilo/);
  assert.match(article.proteines, /20 à 40 g/);
  assert.match(article.proteines, /112 g répartie en quatre repas donne 28 g/);
  const r = calculer({ poids: 70, repas: 4 });
  assert.deepEqual([r.morton, r.parRepas], [112, 28]);
});

test('protéines : outil juste après le tableau des grammes par poids de corps', () => {
  assert.ok(article.proteines.includes(MARQUEUR('proteines-par-jour')));
  const avant = article.proteines.split('<div data-outil="proteines-par-jour">')[0];
  assert.match(avant.slice(-700), /<td>180 g<\/td>/);
  assert.equal((avant.match(/<table>/g) ?? []).length, 2);
});

test('séances : table ACSM identique aux niveaux de l\'outil, table OMS aux repères', () => {
  const [oms, acsm] = tableaux(article.seances);
  const lignes = acsm.slice(1);
  assert.equal(lignes.length, NIVEAUX_ACSM.length);
  lignes.forEach(([niveau, plage], i) => {
    assert.equal(niveau, NIVEAUX_ACSM[i].label);
    assert.equal(plage, `${NIVEAUX_ACSM[i].min} à ${NIVEAUX_ACSM[i].max}`);
  });
  const omsParType = Object.fromEntries(oms.slice(1).map(([type, valeur]) => [type, valeur]));
  assert.equal(omsParType['Endurance d’intensité modérée'], `${REPERES_SEANCES.moderee.min} à ${REPERES_SEANCES.moderee.max} minutes par semaine`);
  assert.equal(omsParType['Endurance d’intensité soutenue'], `${REPERES_SEANCES.soutenue.min} à ${REPERES_SEANCES.soutenue.max} minutes par semaine`);
  assert.match(omsParType['Renforcement musculaire'], new RegExp(`${REPERES_SEANCES.joursMin} jours ou plus par semaine`));
});

test('séances : outil juste après le tableau ACSM', () => {
  assert.ok(article.seances.includes(MARQUEUR('seances-semaine')));
  const avant = article.seances.split('<div data-outil="seances-semaine">')[0];
  assert.equal((avant.match(/<table>/g) ?? []).length, 2);
  assert.match(avant.slice(-200), /<td>4 à 5<\/td>/);
});
