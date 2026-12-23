// Garde-fou de respect : aucun texte du jeu ne se moque du corps des gens.
// Parcourt toutes les chaînes (en profondeur) des modules de données et échoue sur un mot de la liste.
// Exemption : les chaînes rangées sous une clé dont le nom commence par « intro » (textes de l'intro).
import test from 'node:test';
import assert from 'node:assert/strict';

const donnees = (fichier) => import(new URL(`../../static/jeux/gym-tycoon/js/data/${fichier}`, import.meta.url).href);
const FICHIERS = Object.freeze(['texts.js', 'calls.js', 'campaign.js', 'people.js', 'steps.js', 'renov.js', 'renov-text.js', 'pieces.js', 'notebook.js', 'intro.js', 'training.js', 'reputation.js', 'train-text.js']);

// Mots de moquerie liés au corps, écrits comme on les lit. Comparaison sans accents ni casse, en mots entiers,
// avec un « s » ou un « x » final facultatif (pluriels). D'abord la liste minimale du contrat, puis des formes voisines.
const MOTS_INTERDITS = Object.freeze([
  'obèse', 'obésité', 'surpoids', 'bouboule', 'baleine', 'gros lard', 'gros tas', 'boudin', 'bide', 'moche', 'difforme',
  'regard moqueur', 'moquerie', 'se moque',
  'moque', 'moquent', 'moquer', 'moqueur', 'moqueuse', 'mocheté', 'laideron', 'cachalot', 'grosse vache', 'grassouillet', 'grassouillette',
  'baisse les yeux', 'baisser les yeux', 'baisse la tête', 'baisse le regard',      // contrat J3b, H42 : devant la glace, « il ne baisse pas les yeux »
]);
// Nom de clé exempté (insensible à la casse, pour couvrir aussi un export INTRO…).
const EXEMPTION = /^intro/i;
const LONGUEUR_EXTRAIT = 90;

/** Minuscules, sans accents, espaces et traits d'union ramenés à une espace. */
const normaliser = (texte) => texte.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[\s\-\u2010\u2011]+/g, ' ');
const echapper = (texte) => texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const MOTIFS = MOTS_INTERDITS.map((mot) => ({
  mot,
  motif: new RegExp(String.raw`(?<![\p{L}\p{N}])${echapper(normaliser(mot))}(?:s|x)?(?![\p{L}\p{N}])`, 'gu'),
}));

/** Mots de la liste présents dans le texte ; un mot inclus dans une expression plus longue trouvée au même endroit n'est pas répété. */
function motsTrouves(texte) {
  const propre = normaliser(texte);
  const occurrences = MOTIFS.flatMap(({ mot, motif }) => [...propre.matchAll(motif)].map((m) => ({ mot, debut: m.index, fin: m.index + m[0].length })));
  const englobee = (o) => occurrences.some((p) => p !== o && p.debut <= o.debut && p.fin >= o.fin && p.fin - p.debut > o.fin - o.debut);
  const gardees = occurrences.filter((o) => !englobee(o)).sort((a, b) => a.debut - b.debut);
  return [...new Set(gardees.map((o) => o.mot))];
}

/** Toutes les chaînes d'une valeur, avec leur chemin (« CALLS.marc_intro.lines[0] »), hors clés exemptées. */
function* chaines(valeur, chemin = '', ancetres = new Set()) {
  if (typeof valeur === 'string') {
    yield { chemin, texte: valeur };
    return;
  }
  if (valeur === null || typeof valeur !== 'object' || ancetres.has(valeur)) return;
  const suivants = new Set([...ancetres, valeur]);
  const enfants = Array.isArray(valeur)
    ? valeur.map((v, i) => ({ cle: null, sousChemin: `${chemin}[${i}]`, v }))
    : Object.entries(valeur).map(([cle, v]) => ({ cle, sousChemin: chemin ? `${chemin}.${cle}` : cle, v }));
  for (const { cle, sousChemin, v } of enfants) {
    if (cle === null || !EXEMPTION.test(cle)) yield* chaines(v, sousChemin, suivants);
  }
}

function trouverMoqueries(racine) {
  return [...chaines(racine)].flatMap(({ chemin, texte }) => motsTrouves(texte).map((mot) => ({ chemin, mot, texte })));
}

const extrait = (texte) => (texte.length > LONGUEUR_EXTRAIT ? `${texte.slice(0, LONGUEUR_EXTRAIT)}…` : texte);

// ---------- Auto-test du détecteur ----------

test('respect : le détecteur trouve un mot, sans accents ni casse, en mot entier, et donne le chemin', () => {
  const trouvees = trouverMoqueries({ THOUGHTS: { FULL: ['Rien.', 'Une vraie BALEINE.'] }, AUTRE: 'Il est OBESE.' });
  assert.deepEqual(trouvees.map(({ chemin, mot }) => [chemin, mot]), [['THOUGHTS.FULL[1]', 'baleine'], ['AUTRE', 'obèse']]);
});

test('respect : pas de faux positif dans un mot plus long, pluriels et expressions trouvés', () => {
  assert.deepEqual(trouverMoqueries({ a: 'Le bidet, la baleinière, la moquette.' }), []);
  assert.deepEqual(trouverMoqueries({ a: 'Deux baleines.', b: 'Elle se\u00a0moque de lui.' }).map((t) => t.mot), ['baleine', 'se moque']);
});

test('respect : les chaînes rangées sous une clé qui commence par « intro » sont exemptées', () => {
  assert.deepEqual(trouverMoqueries({ intro: ['obèse'], CALLS: { introLines: { a: 'baleine' } }, INTRO_SCENE: 'se moque' }), []);
  assert.equal(trouverMoqueries({ marc_intro: 'obèse' }).length, 1, 'la clé doit commencer par « intro »');
});

// ---------- Garde-fou sur les données du jeu ----------

test('respect : chaque fichier de données contient des chaînes à vérifier', async () => {
  for (const fichier of FICHIERS) {
    const nombre = [...chaines(await donnees(fichier))].length;
    assert.ok(nombre > 0, `${fichier} : aucune chaîne parcourue (le garde-fou ne vérifierait rien)`);
  }
});

test(`respect : aucun mot de moquerie liée au corps dans ${FICHIERS.join(', ')} (hors clés intro…)`, async () => {
  const parFichier = await Promise.all(FICHIERS.map(async (fichier) => trouverMoqueries(await donnees(fichier)).map((t) => ({ fichier, ...t }))));
  const trouvees = parFichier.flat();
  if (trouvees.length > 0) {
    const lignes = trouvees.map(({ fichier, chemin, mot, texte }) => `${fichier} › ${chemin} : « ${mot} » dans « ${extrait(texte)} »`);
    assert.fail(`Texte moqueur envers le corps (${trouvees.length} occurrence(s)) :\n  ${lignes.join('\n  ')}`);
  }
});

// Le corps du héros se dit en gestes et en charges, jamais en mesures : ni poids, ni taille, ni tour, ni corps comparé, ni absence reprochée.
const MESURES = /\b(ton|votre|de) poids\b|\bkilos?\b|tour de (taille|bras)|\bimc\b|maigr|grossi|minceur|calorie|\bgras(se)?\b|avant.*c.était|tu as manqué|dépêche|plus que \d+ (minutes|secondes)|euros? réels?/i;
test('respect : l’entraînement et la réputation ne parlent ni de mesures du corps, ni de comparaison, ni d’absence', async () => {
  for (const fichier of ['training.js', 'reputation.js', 'train-text.js']) for (const { chemin, texte } of chaines(await donnees(fichier))) assert.doesNotMatch(texte, MESURES, `${fichier} › ${chemin}`);
});
