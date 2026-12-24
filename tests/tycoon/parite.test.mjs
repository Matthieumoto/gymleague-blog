// Parité entre le jeu (js/data/catalog.js, js/data/config.js, js/data/renov.js) et le serveur de l'app (includes/games.php, qui charge
// includes/games_tycoon.php et includes/games_tycoon_renov.php) : montants, livraisons, zones de la salle abandonnée. Noms : parite-noms.test.mjs.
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
const TYCOON_PHP = join('includes', 'games_tycoon.php');   // facultatif : les règles Tycoon sorties de games.php
const EQUIPE_PHP = join('includes', 'games_tycoon_equipe.php');   // prix, reventes, livraisons
const RENOV_PHP = join('includes', 'games_tycoon_renov.php');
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

/** `const NOM = ['clé' => true, 'autre' => false];` → { clé: true, autre: false }. Toute autre valeur échoue avec un message clair. */
function constanteBooleens(analyse, nom) {
  const m = new RegExp(String.raw`\bconst\s+${nom}\s*=\s*\[([^\]]*)\]\s*;`).exec(analyse.code);
  if (!m) assert.fail(`games_tycoon_renov.php : constante ${nom} introuvable (attendu : const ${nom} = ['zone' => true, …];).`);
  const paires = m[1].split(',').map((e) => e.trim()).filter((e) => e !== '').map((entree) => {
    const p = /^(['"])([a-z0-9_]+)\1\s*=>\s*(true|false)$/.exec(entree);
    if (!p) assert.fail(`games_tycoon_renov.php : ${nom}, entrée non littérale « ${entree} » (attendu : 'zone' => true ou false).`);
    return [p[2], p[3] === 'true'];
  });
  const doublons = paires.map(([cle]) => cle).filter((cle, i, cles) => cles.indexOf(cle) !== i);
  if (doublons.length > 0) assert.fail(`games_tycoon_renov.php : ${nom}, clé(s) en double : ${doublons.join(', ')}.`);
  return Object.fromEntries(paires);
}

/** Morceaux de premier niveau d'une liste PHP (séparés par des virgules hors crochets, parenthèses et chaînes), vides retirés. */
function morceaux(analyse, debut, fin) {
  const sortie = []; let profondeur = 0; let depuis = debut;
  for (let i = debut; i <= fin; i += 1) {
    const c = analyse.squelette[i];
    if ('([{'.includes(c)) profondeur += 1;
    if (')]}'.includes(c)) profondeur -= 1;
    if ((c === ',' && profondeur === 0) || i === fin) { sortie.push(analyse.code.slice(depuis, c === ',' ? i : i + 1).trim()); depuis = i + 1; }
  }
  return sortie.filter((m) => m !== '');
}

/** `const NOM = ['clé' => ['a', 'b'], 'autre' => [], …];` → { clé: ['a', 'b'], autre: [] }. Toute entrée non littérale échoue. */
function constanteListes(analyse, nom) {
  const m = new RegExp(String.raw`\bconst\s+${nom}\s*=\s*\[`).exec(analyse.squelette);
  if (!m) assert.fail(`games.php : constante ${nom} introuvable (attendu : const ${nom} = ['offre' => ['référence', …], …];).`);
  const ouvre = m.index + m[0].length - 1;
  let profondeur = 0; let ferme = -1;
  for (let i = ouvre; i < analyse.squelette.length && ferme < 0; i += 1) {
    if (analyse.squelette[i] === '[') profondeur += 1;
    if (analyse.squelette[i] === ']' && --profondeur === 0) ferme = i;
  }
  if (ferme < 0) assert.fail(`games.php : fin de la constante ${nom} introuvable.`);
  const paires = morceaux(analyse, ouvre + 1, ferme - 1).map((entree) => {
    const p = /^(['"])([A-Za-z0-9_]+)\1\s*=>\s*\[([^\]]*)\]$/.exec(entree);
    if (!p) assert.fail(`games.php : ${nom}, entrée non littérale « ${entree} » (attendu : 'offre' => ['référence', …]).`);
    const refs = p[3].split(',').map((r) => r.trim()).filter((r) => r !== '').map((r) => {
      const q = /^(['"])([a-z_]+)\1$/.exec(r);
      if (!q) assert.fail(`games.php : ${nom}['${p[2]}'], référence non littérale « ${r} ».`);
      return q[2];
    });
    return [p[2], refs];
  });
  const doublons = paires.map(([cle]) => cle).filter((cle, i, cles) => cles.indexOf(cle) !== i);
  if (doublons.length > 0) assert.fail(`games.php : ${nom}, clé(s) en double : ${doublons.join(', ')}.`);
  return Object.fromEntries(paires);
}

/** `const NOM = 'texte';` → 'texte'. Toute autre forme (expression, concaténation, constante) échoue avec un message clair. */
function constanteTexte(code, nom) {
  const m = new RegExp(String.raw`\bconst\s+${nom}\s*=\s*([^;]*);`).exec(code);
  if (!m) assert.fail(`games.php : constante ${nom} introuvable (attendu : const ${nom} = 'texte';).`);
  const t = /^(['"])([A-Za-z0-9_]+)\1$/.exec(m[1].trim());
  if (!t) assert.fail(`games.php : ${nom}, valeur non littérale « ${m[1].trim()} » (attendu : 'texte').`);
  return t[2];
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
const livraisonsServeur = (source) => constanteListes(analyserPhp(source), 'GL_TYCOON_OFFER_DELIVERS');
const zonesServeur = (source) => constanteBooleens(analyserPhp(source), 'GL_TYCOON_RENOV_ZONES');
const demoServeur = (source) => constanteTexte(analyserPhp(source).code, 'GL_TYCOON_DEMO_OFFER');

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
  // Les constantes et la fonction du registre sont cherchées dans games.php puis dans games_tycoon.php s'il existe. Un fichier PHP
  // valide ferme ses commentaires et ses chaînes : mis bout à bout, aucun ne déborde sur le suivant.
  return [fichier, join(dossier, TYCOON_PHP), join(dossier, EQUIPE_PHP), join(dossier, RENOV_PHP)].filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n');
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
// const GL_TYCOON_OFFER_DELIVERS = ['leurre' => ['x']];
const GL_TYCOON_OFFER_DELIVERS = [
    'bench_kit' => [], 'lot_hybrid' => ['kettlebell_rack', "carry_lane"], # deux références
    'treadmill_demo' => [ /* ['faux'] */ 'treadmill' ], 'bench_2' => ['bench',],
];
// const GL_TYCOON_DEMO_OFFER = 'leurre';
const GL_TYCOON_DEMO_OFFER = 'treadmill_demo'; # offre exclue des exemplaires possédés
const FONDS = 60000;
const GL_TYCOON_RENOV_ZONES = ['drap' => true, /* 'leurre' => true, */ 'sol' => false,];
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
  assert.deepEqual(livraisonsServeur(PHP_FICTIF), { bench_kit: [], lot_hybrid: ['kettlebell_rack', 'carry_lane'], treadmill_demo: ['treadmill'], bench_2: ['bench'] });
  assert.equal(demoServeur(PHP_FICTIF), 'treadmill_demo');
  assert.deepEqual(zonesServeur(PHP_FICTIF), { drap: true, sol: false });
});

test('parité : offre de démonstration absente ou non littérale, échec qui le dit', () => {
  assert.throws(() => demoServeur(PHP_FICTIF.replace("const GL_TYCOON_DEMO_OFFER = 'treadmill_demo';", '')), /GL_TYCOON_DEMO_OFFER introuvable/);
  assert.throws(() => demoServeur(PHP_FICTIF.replace("= 'treadmill_demo';", "= 'treadmill' . '_demo';")), /GL_TYCOON_DEMO_OFFER, valeur non littérale/);
});

test('parité : livraisons par offre, constante absente ou entrée non littérale, échec qui le dit', () => {
  const sans = PHP_FICTIF.replace(/^const GL_TYCOON_OFFER_DELIVERS = \[[\s\S]*?\n\];\n/m, '');
  assert.notEqual(sans, PHP_FICTIF);
  assert.throws(() => livraisonsServeur(sans), /GL_TYCOON_OFFER_DELIVERS introuvable/);
  assert.throws(() => livraisonsServeur(PHP_FICTIF.replace("'bench_2' => ['bench',]", "'bench_2' => gl_bench()")), /entrée non littérale « 'bench_2' => gl_bench\(\) »/);
  assert.throws(() => livraisonsServeur(PHP_FICTIF.replace("['bench',]", '[BENCH]')), /référence non littérale « BENCH »/);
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

// Règle 12 : GL_TYCOON_OFFER_DELIVERS est la copie exacte de OFFERS[].delivers, démonstration comprise ; le serveur exclut la
// démonstration des exemplaires possédés par GL_TYCOON_DEMO_OFFER. L'ordre des références ne compte pas.
const OFFRE_DEMO_CONTRAT = 'treadmill_demo';   // contrat etat-v2 §4 (tableau du registre, règles 12 et 15)
const listeTriee = (l) => (l === undefined ? undefined : [...l].sort().join(' + ') || '(aucune)');
const tableTriee = (objet) => Object.fromEntries(Object.entries(objet).map(([k, l]) => [k, listeTriee(l)]));

test('parité : livraisons par offre, OFFERS[].delivers (catalog.js) = GL_TYCOON_OFFER_DELIVERS (games.php), démonstration comprise', async () => {
  const serveur = livraisonsServeur(lireGamesPhp());
  const { OFFERS } = await donnees('catalog.js');
  sansEcart(ecarts(tableTriee(table(OFFERS, 'delivers')), tableTriee(serveur), {
    nomClient: (id) => `catalog.js OFFERS.${id}.delivers`,
    nomServeur: (id) => `games.php GL_TYCOON_OFFER_DELIVERS['${id}']`,
  }), 'Livraisons par offre différentes entre le jeu et le serveur');
});

test(`parité : offre de démonstration, GL_TYCOON_DEMO_OFFER (games.php) = DEMO_OFFER (catalog.js) = '${OFFRE_DEMO_CONTRAT}' (contrat)`, async () => {
  const serveur = demoServeur(lireGamesPhp());
  const { DEMO_OFFER } = await donnees('catalog.js');
  assert.equal(serveur, OFFRE_DEMO_CONTRAT, 'games.php GL_TYCOON_DEMO_OFFER');
  assert.equal(DEMO_OFFER, OFFRE_DEMO_CONTRAT, 'catalog.js DEMO_OFFER');
});

// Règle 18 : même liste fermée de zones des deux côtés ; true = 0 ou 100 seulement (drap, toile).
const zonesClient = async () => { const { ZONES, isBinary } = await donnees('renov.js'); return Object.fromEntries(ZONES.map((z) => [z.id, isBinary(z)])); };
test('parité : zones de la salle abandonnée, ZONES (renov.js) = GL_TYCOON_RENOV_ZONES (games_tycoon_renov.php), dans le même ordre', async () => {
  const serveur = zonesServeur(lireGamesPhp()); const client = await zonesClient();
  sansEcart(ecarts(client, serveur, { nomClient: (id) => `renov.js ${id}, 0 ou 100 seulement`, nomServeur: (id) => `games_tycoon_renov.php GL_TYCOON_RENOV_ZONES['${id}']` }), 'Zones différentes entre le jeu et le serveur');
  assert.deepEqual(Object.keys(serveur), Object.keys(client));
});

test('parité : zones absentes, en double ou non littérales côté serveur, échec qui le dit', () => {
  assert.throws(() => zonesServeur(PHP_FICTIF.replace(/const GL_TYCOON_RENOV_ZONES[^;]*;/, '')), /GL_TYCOON_RENOV_ZONES introuvable/);
  assert.throws(() => zonesServeur(PHP_FICTIF.replace("'sol' => false", "'sol' => 0")), /entrée non littérale « 'sol' => 0 »/);
  assert.throws(() => zonesServeur(PHP_FICTIF.replace("'sol' => false", "'drap' => false")), /en double : drap/);
});

// ---------- Contrat ↔ jeu (sans l'app) ----------

test('parité : zones du contrat etat-v2.md §4 règle 18 = ZONES (renov.js)', async () => {
  const texte = readFileSync(CONTRAT, 'utf8'); const ligne = (debut) => texte.split('\n').find((l) => l.trimStart().startsWith(debut)) ?? assert.fail(`docs/jeux/etat-v2.md : ligne « ${debut} » introuvable (règle 18).`);
  const noms = (l) => [...l.matchAll(/`([a-z]+_[a-z0-9]+)`/g)].map(([, id]) => id); const client = await zonesClient();
  assert.deepEqual(noms(ligne('- 0 ou 100 seulement')), Object.keys(client).filter((id) => client[id])); assert.deepEqual(noms(ligne('- entier de 0 à 100')), Object.keys(client).filter((id) => !client[id]));
});

test('parité : une seule source des livraisons (OFFERS[].delivers) ; la démonstration est la seule offre marquée demo', async () => {
  const cat = await donnees('catalog.js');
  assert.equal('OWNED_DELIVERS' in cat, false, 'catalog.js n’exporte plus de table dérivée : le serveur copie OFFERS[].delivers tel quel');
  assert.deepEqual(Object.values(cat.OFFERS).filter((o) => o.demo).map((o) => o.id), [OFFRE_DEMO_CONTRAT]);
  assert.deepEqual(cat.OFFERS[OFFRE_DEMO_CONTRAT].delivers, ['treadmill'], 'la démonstration livre un tapis (règle 12 : « un seul tapis de démonstration »)');
  assert.equal(cat.OFFERS[OFFRE_DEMO_CONTRAT].priceCents, 0);
});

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
