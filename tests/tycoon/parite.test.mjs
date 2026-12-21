// Parité des montants entre le jeu (js/data/catalog.js, js/data/config.js) et le serveur de l'app (includes/games.php).
// Contrat : docs/jeux/etat-v2.md §4. Lancer avec GL_APP_DIR=<dossier du dépôt de l'app> :
//   GL_APP_DIR=../gymleague-jeux node --test tests/tycoon/parite.test.mjs
// Sans GL_APP_DIR, ou si includes/games.php manque, les tests de parité échouent : ils ne sont jamais ignorés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const donnees = (fichier) => import(new URL(`../../static/jeux/gym-tycoon/js/data/${fichier}`, import.meta.url).href);
const CONTRAT = new URL('../../docs/jeux/etat-v2.md', import.meta.url);
const GAMES_PHP = join('includes', 'games.php');
const FONCTION_REGISTRE = 'gl_games_check_ledger_entry';

// ---------- Lecture du PHP par expressions régulières ----------

// Commentaires et chaînes PHP, dans l'ordre du source : une chaîne qui contient « // » n'est pas prise pour un commentaire.
const JETONS_PHP = /\/\*[\s\S]*?(?:\*\/|$)|(?:\/\/|#)[^\n]*|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"/g;
const ENTIER = String.raw`-?\d[\d_]*`;
const VALEUR = String.raw`-?\s*(?:\d[\d_]*|[A-Z_][A-Z0-9_]*)`;
const blanc = (texte) => texte.replace(/[^\n]/g, ' ');
const estChaine = (jeton) => jeton[0] === "'" || jeton[0] === '"';
const entier = (texte) => Number(texte.replace(/[\s_]/g, ''));

/**
 * Deux vues de même longueur que le source : `code` sans commentaires (chaînes gardées),
 * `squelette` sans commentaires ni contenu de chaînes (pour compter accolades et parenthèses).
 */
function analyserPhp(source) {
  return {
    code: source.replace(JETONS_PHP, (jeton) => (estChaine(jeton) ? jeton : blanc(jeton))),
    squelette: source.replace(JETONS_PHP, blanc),
  };
}

/** `const NOM = ['clé' => entier, …];` → { clé: entier }. Toute entrée non littérale fait échouer avec un message clair. */
function constanteTableau(code, nom) {
  const m = new RegExp(String.raw`\bconst\s+${nom}\s*=\s*(?:\[([^\]]*)\]|array\s*\(([^)]*)\))\s*;`).exec(code);
  if (!m) assert.fail(`games.php : constante ${nom} introuvable (attendu : const ${nom} = ['clé' => centimes, …];).`);
  const entrees = (m[1] ?? m[2]).split(',').map((e) => e.trim()).filter((e) => e !== '');
  const paires = entrees.map((entree) => {
    const p = new RegExp(String.raw`^(['"])([A-Za-z0-9_]+)\1\s*=>\s*(${ENTIER})$`).exec(entree);
    if (!p) assert.fail(`games.php : ${nom}, entrée non littérale « ${entree} » (attendu : 'clé' => centimes).`);
    return [p[2], entier(p[3])];
  });
  const doublons = paires.map(([cle]) => cle).filter((cle, i, cles) => cles.indexOf(cle) !== i);
  if (doublons.length > 0) assert.fail(`games.php : ${nom}, clé(s) en double : ${doublons.join(', ')}.`);
  return Object.fromEntries(paires);
}

/** Valeur d'un littéral entier ou d'une constante scalaire `const NOM = entier;` du même fichier. */
function resoudre(code, texte) {
  const brut = texte.replace(/\s/g, '');
  if (/^-?\d/.test(brut)) return entier(brut);
  const signe = brut.startsWith('-') ? -1 : 1;
  const nom = brut.replace(/^-/, '');
  const m = new RegExp(String.raw`\bconst\s+${nom}\s*=\s*(${ENTIER})\s*;`).exec(code);
  if (!m) assert.fail(`games.php : constante ${nom} introuvable ou non entière.`);
  return signe * entier(m[1]);
}

/** Corps (entre accolades) de la fonction `nom`, dans les deux vues. */
function corpsFonction(analyse, nom) {
  const m = new RegExp(String.raw`\bfunction\s+${nom}\s*\(`).exec(analyse.squelette);
  if (!m) assert.fail(`games.php : fonction ${nom} introuvable.`);
  const debut = analyse.squelette.indexOf('{', m.index);
  let profondeur = 0;
  for (let i = debut; i >= 0 && i < analyse.squelette.length; i += 1) {
    if (analyse.squelette[i] === '{') profondeur += 1;
    if (analyse.squelette[i] === '}' && --profondeur === 0) {
      return { code: analyse.code.slice(debut + 1, i), squelette: analyse.squelette.slice(debut + 1, i) };
    }
  }
  return assert.fail(`games.php : fin de la fonction ${nom} introuvable.`);
}

/** Expression de la branche `'type' => …` (jusqu'à la virgule ou l'accolade de même niveau). */
function brancheMatch(corps, type) {
  const m = new RegExp(String.raw`(['"])${type}\1\s*=>`).exec(corps.code);
  if (!m) assert.fail(`games.php : ${FONCTION_REGISTRE}, branche '${type}' introuvable.`);
  const debut = m.index + m[0].length;
  let profondeur = 0;
  for (let i = debut; i < corps.squelette.length; i += 1) {
    const c = corps.squelette[i];
    if ('([{'.includes(c)) profondeur += 1;
    if (')]}'.includes(c)) profondeur -= 1;
    if (profondeur < 0 || (profondeur === 0 && (c === ',' || c === ';'))) return corps.code.slice(debut, i);
  }
  return corps.code.slice(debut);
}

/** Montant comparé par `$x === montant` (ou `montant === $x`) dans une branche. */
function montantEgal(code, branche, type) {
  const m = new RegExp(String.raw`\$\w+\s*===\s*(${VALEUR})|(${VALEUR})\s*===\s*\$\w+`).exec(branche);
  if (!m) assert.fail(`games.php : ${FONCTION_REGISTRE}, montant introuvable pour '${type}' dans « ${branche.trim()} ».`);
  return resoudre(code, m[1] ?? m[2]);
}

/** Pas d'un test de multiple (`$x % pas`) dans une branche. */
function pasModulo(code, branche, type) {
  const m = new RegExp(String.raw`%\s*(${VALEUR})`).exec(branche);
  if (!m) assert.fail(`games.php : ${FONCTION_REGISTRE}, pas (« % ») introuvable pour '${type}' dans « ${branche.trim()} ».`);
  return resoudre(code, m[1]);
}

// Montants du serveur, extraits de games.php : une fonction par groupe, pour qu'un groupe absent n'empêche pas de vérifier les autres.
const offresServeur = (source) => constanteTableau(analyserPhp(source).code, 'GL_TYCOON_OFFERS');
const reventeServeur = (source) => constanteTableau(analyserPhp(source).code, 'GL_TYCOON_RESALE');

function registreServeur(source) {
  const analyse = analyserPhp(source);
  const corps = corpsFonction(analyse, FONCTION_REGISTRE);
  const branche = (type) => brancheMatch(corps, type);
  return {
    opening_float: montantEgal(analyse.code, branche('opening_float'), 'opening_float'),
    subscription: montantEgal(analyse.code, branche('subscription'), 'subscription'),
    fixed_costs: montantEgal(analyse.code, branche('fixed_costs'), 'fixed_costs'),
    consumables_pas: pasModulo(analyse.code, branche('consumables'), 'consumables'),
  };
}

function lireGamesPhp() {
  const dossier = process.env.GL_APP_DIR;
  if (!dossier) {
    assert.fail(`GL_APP_DIR n'est pas défini : impossible de lire ${GAMES_PHP} du dépôt de l'app. `
      + 'Lancer avec GL_APP_DIR=<dossier du dépôt de l\'app> (le test de parité n\'est jamais ignoré).');
  }
  const fichier = join(dossier, GAMES_PHP);
  if (!existsSync(fichier)) assert.fail(`Fichier introuvable : ${fichier} (GL_APP_DIR = ${dossier}). Vérifier le chemin du dépôt de l'app.`);
  return readFileSync(fichier, 'utf8');
}

// ---------- Comparaison ----------

const afficher = (v) => (v === undefined ? 'absent' : String(v));

/** Écarts clé par clé entre deux tables, dans les deux sens, avec la valeur de chaque côté. */
function ecarts(client, serveur, { nomClient, nomServeur }) {
  const cles = [...new Set([...Object.keys(client), ...Object.keys(serveur)])].sort();
  return cles
    .filter((cle) => client[cle] !== serveur[cle])
    .map((cle) => `« ${cle} » : ${nomClient(cle)} = ${afficher(client[cle])}, ${nomServeur(cle)} = ${afficher(serveur[cle])}`);
}

function sansEcart(liste, titre) {
  if (liste.length > 0) assert.fail(`${titre} (${liste.length} écart(s)) :\n  ${liste.join('\n  ')}`);
}

const table = (objet, champ) => Object.fromEntries(Object.entries(objet).map(([id, v]) => [id, v[champ]]));

async function montantsClient() {
  const { CFG } = await donnees('config.js');
  return {
    opening_float: { valeur: CFG.startCash, nom: 'config.js CFG.startCash' },
    subscription: { valeur: CFG.formulas.libre.priceCents, nom: 'config.js CFG.formulas.libre.priceCents' },
    fixed_costs: { valeur: -CFG.fixedCostPerDay, nom: '-config.js CFG.fixedCostPerDay' },
    consumables_pas: { valeur: CFG.visitCost, nom: 'config.js CFG.visitCost' },
  };
}

// ---------- Auto-test de l'extraction (source PHP fictif, en mémoire) ----------

const PHP_FICTIF = String.raw`<?php
// const GL_TYCOON_OFFERS = ['leurre' => 1];
const GL_TYCOON_OFFERS = [
    'bench_kit' => 18000, # commentaire
    'treadmill_demo' => 0, /* 'faux' => 3 */ 'gros' => 60_000,
];
const GL_TYCOON_RESALE_MAX = 18000;
const GL_TYCOON_RESALE = ['bench' => 6000];
const FONDS = 60000;
function gl_games_check_ledger_entry(array $e): void
{
    $c = $e['cents'];
    $ok = match ($e['type'] ?? null) {
        'opening_float' => $c === FONDS,
        'subscription' => 4200 === $c,
        'fixed_costs' => $c === -1500,
        'consumables' => $c <= 0 && $c % 50 === 0 && $c >= -50000,
        default => false,
    };
    if (!$ok) { throw new RuntimeException('refusé : { // pas un commentaire'); }
}
`;

test('parité : l\'extraction lit les constantes et les montants, sans se laisser tromper par les commentaires', () => {
  assert.deepEqual(offresServeur(PHP_FICTIF), { bench_kit: 18000, treadmill_demo: 0, gros: 60000 });
  assert.deepEqual(reventeServeur(PHP_FICTIF), { bench: 6000 });
  assert.deepEqual(registreServeur(PHP_FICTIF), { opening_float: 60000, subscription: 4200, fixed_costs: -1500, consumables_pas: 50 });
});

test('parité : constante absente, entrée non littérale ou montant introuvable, échec qui le dit', () => {
  assert.throws(() => reventeServeur(PHP_FICTIF.replace("const GL_TYCOON_RESALE = ['bench' => 6000];", '')), /GL_TYCOON_RESALE introuvable/);
  assert.throws(() => reventeServeur(PHP_FICTIF.replace("'bench' => 6000", "'bench' => 60 * 100")), /entrée non littérale « 'bench' => 60 \* 100 »/);
  assert.throws(() => registreServeur(PHP_FICTIF.replace('$c === -1500', '$c < 0')), /montant introuvable pour 'fixed_costs'/);
});

test('parité : un écart nomme la clé et la valeur des deux côtés', () => {
  const noms = { nomClient: (k) => `catalog.js ${k}`, nomServeur: (k) => `games.php ${k}` };
  assert.deepEqual(ecarts({ a: 1, b: 2 }, { a: 1, b: 3, c: 4 }, noms), [
    '« b » : catalog.js b = 2, games.php b = 3',
    '« c » : catalog.js c = absent, games.php c = 4',
  ]);
});

// ---------- Parité jeu ↔ serveur (exige GL_APP_DIR) ----------

test('parité : prix des offres, OFFERS[].priceCents (catalog.js) = GL_TYCOON_OFFERS (games.php)', async () => {
  const serveur = offresServeur(lireGamesPhp());
  const { OFFERS } = await donnees('catalog.js');
  sansEcart(ecarts(table(OFFERS, 'priceCents'), serveur, {
    nomClient: (id) => `catalog.js OFFERS.${id}.priceCents`,
    nomServeur: (id) => `games.php GL_TYCOON_OFFERS['${id}']`,
  }), 'Prix des offres différents entre le jeu et le serveur');
});

test('parité : valeurs de revente, DEFS[].resale (catalog.js) = GL_TYCOON_RESALE (games.php)', async () => {
  const serveur = reventeServeur(lireGamesPhp());
  const { DEFS } = await donnees('catalog.js');
  sansEcart(ecarts(table(DEFS, 'resale'), serveur, {
    nomClient: (def) => `catalog.js DEFS.${def}.resale`,
    nomServeur: (def) => `games.php GL_TYCOON_RESALE['${def}']`,
  }), 'Valeurs de revente différentes entre le jeu et le serveur');
});

test(`parité : montants du registre, ${FONCTION_REGISTRE} (games.php) = CFG (config.js)`, async () => {
  const registre = registreServeur(lireGamesPhp());
  const client = await montantsClient();
  const liste = Object.entries(client)
    .filter(([type, { valeur }]) => registre[type] !== valeur)
    .map(([type, { valeur, nom }]) => `${type} : games.php ${FONCTION_REGISTRE} = ${registre[type]}, ${nom} = ${valeur}`);
  sansEcart(liste, 'Montants du registre différents entre le jeu et le serveur');
});

// ---------- Contrat ↔ jeu (sans l'app) ----------

test('parité : valeurs de revente du contrat etat-v2.md §4 = DEFS[].resale (catalog.js)', async () => {
  const texte = readFileSync(CONTRAT, 'utf8');
  const ligne = texte.split('\n').find((l) => l.startsWith('Valeurs de revente'));
  if (!ligne) assert.fail('docs/jeux/etat-v2.md : ligne « Valeurs de revente … » introuvable au §4.');
  const contrat = Object.fromEntries([...ligne.matchAll(/`([a-z_]+)` (\d+)/g)].map(([, def, cents]) => [def, Number(cents)]));
  const { DEFS } = await donnees('catalog.js');
  sansEcart(ecarts(table(DEFS, 'resale'), contrat, {
    nomClient: (def) => `catalog.js DEFS.${def}.resale`,
    nomServeur: (def) => `etat-v2.md §4 ${def}`,
  }), 'Valeurs de revente différentes entre le jeu et le contrat');
});
