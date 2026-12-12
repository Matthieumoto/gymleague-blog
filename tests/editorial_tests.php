<?php

declare(strict_types=1);

// Tests de la mémoire éditoriale (editorial/registre.json et editorial/sujets.md).
// Le registre doit rester synchrone avec content/articles/ : les tâches automatiques l'alimentent à chaque
// publication, et ces tests échouent si elles l'oublient ou si elles écrivent une entrée incohérente.
// Toutes les fonctions et constantes portent le préfixe editorial_ (espace de noms global partagé).

const EDITORIAL_DIR = PROJECT_DIR . '/editorial';
const EDITORIAL_REGISTRY_FILE = EDITORIAL_DIR . '/registre.json';
const EDITORIAL_BACKLOG_FILE = EDITORIAL_DIR . '/sujets.md';
const EDITORIAL_REQUIRED_FILES = ['registre.json', 'sujets.md', 'charte.md', 'revue-articles.md'];

const EDITORIAL_TEXT_FIELDS = ['slug', 'rubrique', 'titre', 'intention', 'angle', 'audience', 'format', 'date'];
const EDITORIAL_LIST_FIELDS = ['mots_cles', 'ce_que_le_lecteur_apprend', 'sources'];
// outil : identifiant ou null. La clé doit exister, même quand la valeur est null.
const EDITORIAL_ALL_FIELDS = [...EDITORIAL_TEXT_FIELDS, ...EDITORIAL_LIST_FIELDS, 'outil'];

const EDITORIAL_MIN_LEARNINGS = 3;
const EDITORIAL_MAX_LEARNINGS = 5;
const EDITORIAL_MIN_LEARNING_LENGTH = 20;
const EDITORIAL_MIN_KEYWORDS = 5;
const EDITORIAL_MAX_KEYWORDS = 8;
// Deux articles qui partagent autant de mots-clés (ou davantage) se chevauchent.
const EDITORIAL_SHARED_KEYWORDS_LIMIT = 3;
const EDITORIAL_BACKLOG_MIN_OPEN = 30;
const EDITORIAL_BACKLOG_LABELS = [
    'Intention', 'Angle', 'Format', 'Audience', 'Mots-clés', 'Pas de chevauchement',
    'Outil', 'Sources à vérifier', 'Statut',
];

// --- Outils de lecture ---------------------------------------------------------------------------

/** Minuscules, sans accents ni ponctuation, espaces réduits : sert à comparer intentions et mots-clés. */
function editorial_normalize(string $text): string
{
    $lower = mb_strtolower(trim($text), 'UTF-8');
    $plain = strtr($lower, [
        'à' => 'a', 'â' => 'a', 'ä' => 'a', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'ë' => 'e',
        'î' => 'i', 'ï' => 'i', 'ô' => 'o', 'ö' => 'o', 'ù' => 'u', 'û' => 'u', 'ü' => 'u',
        'ç' => 'c', 'œ' => 'oe', 'æ' => 'ae',
    ]);

    return trim(preg_replace('/[^a-z0-9]+/', ' ', $plain) ?? $plain);
}

/** Titre comparable : apostrophes typographiques et espaces insécables (admis par le README) ramenés à la forme simple. */
function editorial_title_key(string $title): string
{
    $simple = strtr($title, ['’' => "'", "\u{00A0}" => ' ', "\u{202F}" => ' ']);

    return trim(preg_replace('/\s+/u', ' ', $simple) ?? $simple);
}

/** @return array{entries: ?list<mixed>, error: ?string} */
function editorial_decode_registry(string $json): array
{
    try {
        $data = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        return ['entries' => null, 'error' => 'JSON invalide : ' . $error->getMessage()];
    }
    if (!is_array($data) || !array_is_list($data)) {
        return ['entries' => null, 'error' => 'le registre doit être une liste JSON d\'entrées'];
    }

    return ['entries' => $data, 'error' => null];
}

/**
 * Faits de chaque article publié, par slug : rubrique (dossier), titre, date, marqueurs d'outils, domaines des sources.
 *
 * @return array<string, array{rubrique: string, titre: string, date: string, outils: list<string>, sources: list<string>}>
 */
function editorial_read_articles(string $articlesDir): array
{
    $articles = [];
    foreach (list_entries($articlesDir) as $rubrique) {
        foreach (list_entries($articlesDir . '/' . $rubrique) as $file) {
            if (!str_ends_with($file, '.html')) {
                continue;
            }
            $document = parse_document(read_file_contents($articlesDir . '/' . $rubrique . '/' . $file), $file);
            // Article d'annonceur : hors mémoire éditoriale (charte, section 7).
            if (is_sponsored($document['meta'])) {
                continue;
            }
            $body = $document['body'];
            preg_match_all('/<div data-outil="([a-z0-9-]+)"><\/div>/', $body, $markers);
            $articles[substr($file, 0, -5)] = [
                'rubrique' => $rubrique,
                'titre' => $document['meta']['title'] ?? '',
                'date' => $document['meta']['date'] ?? '',
                'outils' => $markers[1],
                'sources' => editorial_source_hosts($body),
            ];
        }
    }

    return $articles;
}

/** Domaines (sans www., triés, uniques) des liens de la liste <ol class="sources">. */
function editorial_source_hosts(string $body): array
{
    if (preg_match('/<ol class="sources">(.*?)<\/ol>/s', $body, $list) !== 1) {
        return [];
    }
    preg_match_all('/href="(https?:\/\/[^"]+)"/', $list[1], $links);
    $hosts = array_map(
        static fn(string $url): string => preg_replace('/^www\./', '', strtolower((string) parse_url($url, PHP_URL_HOST))) ?? '',
        $links[1],
    );
    $unique = array_values(array_unique(array_filter($hosts, static fn(string $host): bool => $host !== '')));
    sort($unique, SORT_STRING);

    return $unique;
}

/** Contexte réel du projet : registre décodé, articles publiés, config. */
function editorial_real_context(): array
{
    static $context = null;
    if ($context === null) {
        $json = is_file(EDITORIAL_REGISTRY_FILE) ? read_file_contents(EDITORIAL_REGISTRY_FILE) : null;
        $config = require PROJECT_DIR . '/config.php';
        $context = [
            'registry' => $json === null
                ? ['entries' => null, 'error' => 'editorial/registre.json introuvable']
                : editorial_decode_registry($json),
            'articles' => editorial_read_articles(PROJECT_DIR . '/content/articles'),
            'outils' => array_keys($config['outils']),
            'rubriques' => array_keys($config['rubriques']),
        ];
    }

    return $context;
}

// --- Validation (fonctions pures, testées sur des données réelles et fabriquées) -----------------

function editorial_error(string $code, string $message): array
{
    return ['code' => $code, 'message' => $message];
}

/** @return list<array{code: string, message: string}> */
function editorial_registry_errors(array $entries, array $articles, array $outilIds, array $rubriques): array
{
    $errors = [];
    $knownSlugs = [];
    foreach ($entries as $index => $entry) {
        $label = 'entrée ' . $index . (is_array($entry) && is_string($entry['slug'] ?? null) ? ' (' . $entry['slug'] . ')' : '');
        if (!is_array($entry)) {
            $errors[] = editorial_error('structure', "{$label} : doit être un objet");
            continue;
        }
        array_push($errors, ...editorial_entry_errors($entry, $label, $outilIds, $rubriques));
        if (is_string($entry['slug'] ?? null)) {
            $knownSlugs[] = $entry['slug'];
        }
    }
    array_push(
        $errors,
        ...editorial_duplicate_errors($entries),
        ...editorial_slug_sync_errors($knownSlugs, array_keys($articles)),
        ...editorial_article_consistency_errors($entries, $articles),
    );

    return $errors;
}

/** @return list<array{code: string, message: string}> */
function editorial_entry_errors(array $entry, string $label, array $outilIds, array $rubriques): array
{
    $errors = [];
    foreach (EDITORIAL_ALL_FIELDS as $field) {
        if (!array_key_exists($field, $entry)) {
            $errors[] = editorial_error('champ_manquant', "{$label} : champ « {$field} » manquant");
        }
    }
    foreach (array_diff(array_keys($entry), EDITORIAL_ALL_FIELDS) as $field) {
        $errors[] = editorial_error('champ_inconnu', "{$label} : champ « {$field} » inconnu");
    }
    foreach (EDITORIAL_TEXT_FIELDS as $field) {
        if (array_key_exists($field, $entry) && (!is_string($entry[$field]) || trim($entry[$field]) === '')) {
            $errors[] = editorial_error('champ_vide', "{$label} : « {$field} » doit être un texte non vide");
        }
    }
    foreach (EDITORIAL_LIST_FIELDS as $field) {
        if (array_key_exists($field, $entry) && !editorial_is_text_list($entry[$field])) {
            $errors[] = editorial_error('champ_vide', "{$label} : « {$field} » doit être une liste non vide de textes non vides");
        }
    }
    array_push(
        $errors,
        ...editorial_format_errors($entry, $label, $rubriques),
        ...editorial_learning_errors($entry, $label),
        ...editorial_keyword_count_errors($entry, $label),
        ...editorial_tool_errors($entry, $label, $outilIds),
    );

    return $errors;
}

function editorial_is_text_list(mixed $value): bool
{
    return is_array($value) && $value !== [] && array_is_list($value)
        && array_reduce($value, static fn(bool $ok, mixed $item): bool => $ok && is_string($item) && trim($item) !== '', true);
}

function editorial_format_errors(array $entry, string $label, array $rubriques): array
{
    $errors = [];
    if (is_string($entry['slug'] ?? null) && preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $entry['slug']) !== 1) {
        $errors[] = editorial_error('format', "{$label} : slug invalide");
    }
    if (is_string($entry['rubrique'] ?? null) && !in_array($entry['rubrique'], $rubriques, true)) {
        $errors[] = editorial_error('format', "{$label} : rubrique « {$entry['rubrique']} » absente de config.php");
    }
    $date = $entry['date'] ?? null;
    $isDate = is_string($date) && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $date, $parts) === 1
        && checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1]);
    if (is_string($date) && $date !== '' && !$isDate) {
        $errors[] = editorial_error('format', "{$label} : date « {$date} » invalide (attendu AAAA-MM-JJ)");
    }

    return $errors;
}

function editorial_learning_errors(array $entry, string $label): array
{
    $items = $entry['ce_que_le_lecteur_apprend'] ?? null;
    if (!is_array($items)) {
        return [];
    }
    $errors = [];
    if (count($items) < EDITORIAL_MIN_LEARNINGS || count($items) > EDITORIAL_MAX_LEARNINGS) {
        $errors[] = editorial_error(
            'apprend',
            "{$label} : ce_que_le_lecteur_apprend doit compter " . EDITORIAL_MIN_LEARNINGS . ' à ' . EDITORIAL_MAX_LEARNINGS . ' éléments (' . count($items) . ' trouvés)',
        );
    }
    foreach ($items as $item) {
        if (is_string($item) && trim($item) !== '' && mb_strlen(trim($item)) < EDITORIAL_MIN_LEARNING_LENGTH) {
            $errors[] = editorial_error('apprend', "{$label} : apprentissage trop court pour être concret : « {$item} »");
        }
    }

    return $errors;
}

function editorial_keyword_count_errors(array $entry, string $label): array
{
    $keywords = $entry['mots_cles'] ?? null;
    if (!is_array($keywords)) {
        return [];
    }
    $errors = [];
    if (count($keywords) < EDITORIAL_MIN_KEYWORDS || count($keywords) > EDITORIAL_MAX_KEYWORDS) {
        $errors[] = editorial_error(
            'mots_cles',
            "{$label} : mots_cles doit compter " . EDITORIAL_MIN_KEYWORDS . ' à ' . EDITORIAL_MAX_KEYWORDS . ' expressions (' . count($keywords) . ' trouvées)',
        );
    }
    $normalized = editorial_normalized_keywords($keywords);
    if (count($normalized) !== count(array_unique($normalized))) {
        $errors[] = editorial_error('mots_cles', "{$label} : mots_cles contient un doublon");
    }

    return $errors;
}

/** @return list<string> */
function editorial_normalized_keywords(array $keywords): array
{
    return array_values(array_map(
        'editorial_normalize',
        array_filter($keywords, static fn(mixed $keyword): bool => is_string($keyword) && trim($keyword) !== ''),
    ));
}

function editorial_tool_errors(array $entry, string $label, array $outilIds): array
{
    if (!array_key_exists('outil', $entry) || $entry['outil'] === null) {
        return [];
    }
    if (!is_string($entry['outil']) || !in_array($entry['outil'], $outilIds, true)) {
        return [editorial_error('outil', "{$label} : outil « " . (is_string($entry['outil']) ? $entry['outil'] : gettype($entry['outil'])) . ' » absent de la liste « outils » de config.php')];
    }

    return [];
}

/** Intentions identiques, slugs en double et chevauchement de mots-clés entre deux entrées. */
function editorial_duplicate_errors(array $entries): array
{
    $errors = [];
    $valid = array_values(array_filter($entries, 'is_array'));
    $count = count($valid);
    for ($i = 0; $i < $count; $i++) {
        for ($j = $i + 1; $j < $count; $j++) {
            array_push($errors, ...editorial_pair_errors($valid[$i], $valid[$j]));
        }
    }

    return $errors;
}

function editorial_pair_errors(array $first, array $second): array
{
    $errors = [];
    $names = (string) ($first['slug'] ?? '?') . ' / ' . (string) ($second['slug'] ?? '?');
    if (is_string($first['slug'] ?? null) && ($first['slug'] ?? null) === ($second['slug'] ?? null)) {
        $errors[] = editorial_error('slug_double', "{$names} : slug en double");
    }
    $intentionA = is_string($first['intention'] ?? null) ? editorial_normalize($first['intention']) : '';
    if ($intentionA !== '' && $intentionA === (is_string($second['intention'] ?? null) ? editorial_normalize($second['intention']) : null)) {
        $errors[] = editorial_error('intention', "{$names} : même intention");
    }
    $keywordsA = editorial_normalized_keywords(is_array($first['mots_cles'] ?? null) ? $first['mots_cles'] : []);
    $keywordsB = editorial_normalized_keywords(is_array($second['mots_cles'] ?? null) ? $second['mots_cles'] : []);
    $shared = array_values(array_intersect($keywordsA, $keywordsB));
    if (count($shared) >= EDITORIAL_SHARED_KEYWORDS_LIMIT) {
        $errors[] = editorial_error('chevauchement', "{$names} : " . count($shared) . ' mots-clés partagés (' . implode(', ', $shared) . ')');
    }
    foreach ([[$keywordsA, $keywordsB], [$keywordsB, $keywordsA]] as [$own, $other]) {
        if ($own !== [] && in_array($own[0], $other, true)) {
            $errors[] = editorial_error('chevauchement', "{$names} : le mot-clé principal « {$own[0]} » est déjà un mot-clé de l'autre article");
        }
    }

    return $errors;
}

function editorial_slug_sync_errors(array $registrySlugs, array $articleSlugs): array
{
    $errors = [];
    foreach (array_diff($articleSlugs, $registrySlugs) as $slug) {
        $errors[] = editorial_error('article_sans_entree', "article « {$slug} » publié sans entrée dans le registre");
    }
    foreach (array_diff($registrySlugs, $articleSlugs) as $slug) {
        $errors[] = editorial_error('entree_sans_article', "entrée « {$slug} » sans article dans content/articles/");
    }

    return $errors;
}

/** Rubrique, titre, date, outil et domaines du registre égaux à ceux de l'article. */
function editorial_article_consistency_errors(array $entries, array $articles): array
{
    $errors = [];
    foreach ($entries as $entry) {
        $slug = is_array($entry) && is_string($entry['slug'] ?? null) ? $entry['slug'] : null;
        if ($slug === null || !isset($articles[$slug])) {
            continue;
        }
        $article = $articles[$slug];
        foreach (['rubrique', 'titre', 'date'] as $field) {
            $key = $field === 'titre' ? 'editorial_title_key' : 'strval';
            if (is_string($entry[$field] ?? null) && $key($entry[$field]) !== $key($article[$field])) {
                $errors[] = editorial_error('coherence', "{$slug} : « {$field} » du registre ({$entry[$field]}) diffère de l'article ({$article[$field]}) ; copier la valeur du front matter, sans changer les mots ni les chiffres");
            }
        }
        $tool = $entry['outil'] ?? null;
        $toolMismatch = $tool === null ? $article['outils'] !== [] : (is_string($tool) && !in_array($tool, $article['outils'], true));
        if (array_key_exists('outil', $entry) && $toolMismatch) {
            $errors[] = editorial_error('coherence', "{$slug} : « outil » du registre incohérent avec les marqueurs data-outil de l'article");
        }
        $declared = is_array($entry['sources'] ?? null) ? $entry['sources'] : null;
        if ($declared !== null) {
            $sorted = array_values($declared);
            sort($sorted, SORT_STRING);
            if ($sorted !== $article['sources']) {
                $errors[] = editorial_error('coherence', "{$slug} : « sources » du registre ne correspond pas aux domaines de la liste Sources de l'article (" . implode(', ', $article['sources']) . ')');
            }
        }
    }

    return $errors;
}

/** @param list<string> $codes */
function editorial_assert_no_errors(array $codes): void
{
    $context = editorial_real_context();
    if ($context['registry']['error'] !== null) {
        fail($context['registry']['error']);
    }
    $errors = editorial_registry_errors($context['registry']['entries'], $context['articles'], $context['outils'], $context['rubriques']);
    $relevant = array_filter($errors, static fn(array $error): bool => in_array($error['code'], $codes, true));
    if ($relevant !== []) {
        fail(implode(' | ', array_map(static fn(array $error): string => $error['message'], $relevant)));
    }
}

// --- Données fabriquées ---------------------------------------------------------------------------

function editorial_sample_entry(string $slug, array $override = []): array
{
    return $override + [
        'slug' => $slug,
        'rubrique' => 'fitness',
        'titre' => 'Titre de ' . $slug,
        'intention' => 'Question du lecteur pour ' . $slug . ' ?',
        'angle' => 'Angle propre à ' . $slug . '.',
        'audience' => 'adulte en bonne santé',
        'mots_cles' => ['alpha ' . $slug, 'beta ' . $slug, 'gamma ' . $slug, 'delta ' . $slug, 'epsilon ' . $slug],
        'ce_que_le_lecteur_apprend' => [
            'Premier apprentissage concret et vérifiable de ' . $slug,
            'Deuxième apprentissage concret et vérifiable de ' . $slug,
            'Troisième apprentissage concret et vérifiable de ' . $slug,
        ],
        'format' => 'guide chiffré',
        'outil' => null,
        'sources' => ['doi.org'],
        'date' => '2026-12-08',
    ];
}

function editorial_sample_article(string $slug, array $override = []): array
{
    return $override + [
        'rubrique' => 'fitness',
        'titre' => 'Titre de ' . $slug,
        'date' => '2026-12-08',
        'outils' => [],
        'sources' => ['doi.org'],
    ];
}

function editorial_sample_codes(array $entries, array $articles): array
{
    $errors = editorial_registry_errors($entries, $articles, ['seances-semaine'], ['musculation', 'fitness', 'nutrition']);

    return array_values(array_unique(array_map(static fn(array $error): string => $error['code'], $errors)));
}

function editorial_without(array $entry, string $field): array
{
    return array_diff_key($entry, [$field => true]);
}

// --- Tests sur le projet réel ----------------------------------------------------------------------

test('éditorial : les fichiers de la mémoire éditoriale existent et ne sont pas vides', function (): void {
    foreach (EDITORIAL_REQUIRED_FILES as $name) {
        $path = EDITORIAL_DIR . '/' . $name;
        assert_true(is_file($path) && filesize($path) > 0, "editorial/{$name} absent ou vide");
    }
});

test('éditorial : registre.json est un JSON valide (liste d\'entrées)', function (): void {
    $registry = editorial_real_context()['registry'];
    assert_same(null, $registry['error'], 'registre.json :');
    assert_true(is_array($registry['entries']) && $registry['entries'] !== [], 'registre.json ne contient aucune entrée');
});

test('éditorial : chaque article publié a une entrée de registre et inversement', function (): void {
    editorial_assert_no_errors(['article_sans_entree', 'entree_sans_article', 'slug_double']);
    assert_true(editorial_real_context()['articles'] !== [], 'aucun article trouvé dans content/articles/');
});

test('éditorial : tous les champs obligatoires sont présents et non vides', function (): void {
    editorial_assert_no_errors(['structure', 'champ_manquant', 'champ_vide', 'champ_inconnu', 'format']);
});

test('éditorial : ce_que_le_lecteur_apprend compte au moins 3 éléments concrets (5 au plus)', function (): void {
    editorial_assert_no_errors(['apprend']);
});

test('éditorial : deux articles ne partagent jamais la même intention', function (): void {
    editorial_assert_no_errors(['intention']);
});

test('éditorial : mots-clés en nombre admis, sans doublon ni chevauchement entre articles', function (): void {
    editorial_assert_no_errors(['mots_cles', 'chevauchement']);
});

test('éditorial : outil est null ou un identifiant de la liste « outils » de config.php', function (): void {
    editorial_assert_no_errors(['outil']);
});

test('éditorial : le registre reflète l\'article (rubrique, titre, date, outil, domaines des sources)', function (): void {
    editorial_assert_no_errors(['coherence']);
});

// --- Tests de la validation sur des données fabriquées ------------------------------------------------

test('éditorial : un registre fabriqué valide ne produit aucune erreur', function (): void {
    $entries = [editorial_sample_entry('a'), editorial_sample_entry('b', ['outil' => 'seances-semaine'])];
    $articles = ['a' => editorial_sample_article('a'), 'b' => editorial_sample_article('b', ['outils' => ['seances-semaine']])];
    assert_same([], editorial_sample_codes($entries, $articles));
});

test('éditorial : un JSON invalide ou qui n\'est pas une liste est refusé', function (): void {
    assert_true(editorial_decode_registry('[{"slug": "a",}]')['error'] !== null, 'virgule finale acceptée');
    assert_true(editorial_decode_registry('')['error'] !== null, 'texte vide accepté');
    assert_true(editorial_decode_registry('{"slug": "a"}')['error'] !== null, 'objet isolé accepté');
    assert_same(null, editorial_decode_registry('[]')['error'], 'liste vide :');
});

test('éditorial : un article sans entrée et une entrée sans article sont détectés', function (): void {
    $withoutEntry = editorial_sample_codes([editorial_sample_entry('a')], ['a' => editorial_sample_article('a'), 'b' => editorial_sample_article('b')]);
    assert_true(in_array('article_sans_entree', $withoutEntry, true), 'article sans entrée non détecté');
    $withoutArticle = editorial_sample_codes([editorial_sample_entry('a'), editorial_sample_entry('b')], ['a' => editorial_sample_article('a')]);
    assert_true(in_array('entree_sans_article', $withoutArticle, true), 'entrée sans article non détectée');
});

test('éditorial : un champ manquant, vide ou inconnu est détecté (outil null reste valide)', function (): void {
    $articles = ['a' => editorial_sample_article('a')];
    foreach (EDITORIAL_ALL_FIELDS as $field) {
        $codes = editorial_sample_codes([editorial_without(editorial_sample_entry('a'), $field)], $articles);
        assert_true(in_array('champ_manquant', $codes, true), "champ « {$field} » absent non détecté");
    }
    foreach (EDITORIAL_TEXT_FIELDS as $field) {
        $codes = editorial_sample_codes([editorial_sample_entry('a', [$field => '   '])], $articles);
        assert_true(in_array('champ_vide', $codes, true), "champ « {$field} » vide non détecté");
    }
    foreach (EDITORIAL_LIST_FIELDS as $field) {
        $codes = editorial_sample_codes([editorial_sample_entry('a', [$field => []])], $articles);
        assert_true(in_array('champ_vide', $codes, true), "liste « {$field} » vide non détectée");
    }
    assert_true(in_array('champ_inconnu', editorial_sample_codes([editorial_sample_entry('a', ['mot_cles' => ['x']])], $articles), true), 'champ inconnu non détecté');
});

test('éditorial : moins de 3 apprentissages (ou plus de 5, ou trop courts) est refusé', function (): void {
    $articles = ['a' => editorial_sample_article('a')];
    $items = editorial_sample_entry('a')['ce_que_le_lecteur_apprend'];
    $tooFew = editorial_sample_codes([editorial_sample_entry('a', ['ce_que_le_lecteur_apprend' => array_slice($items, 0, 2)])], $articles);
    assert_true(in_array('apprend', $tooFew, true), 'deux apprentissages acceptés');
    $tooMany = editorial_sample_codes([editorial_sample_entry('a', ['ce_que_le_lecteur_apprend' => [...$items, ...$items]])], $articles);
    assert_true(in_array('apprend', $tooMany, true), 'six apprentissages acceptés');
    $short = editorial_sample_codes([editorial_sample_entry('a', ['ce_que_le_lecteur_apprend' => ['ok', 'ok aussi', 'oui']])], $articles);
    assert_true(in_array('apprend', $short, true), 'apprentissages trop courts acceptés');
});

test('éditorial : la même intention est détectée malgré la casse, les accents et la ponctuation', function (): void {
    $entries = [
        editorial_sample_entry('a', ['intention' => 'Combien de protéines par jour ?']),
        editorial_sample_entry('b', ['intention' => '  combien de PROTEINES par jour']),
    ];
    $articles = ['a' => editorial_sample_article('a'), 'b' => editorial_sample_article('b')];
    assert_true(in_array('intention', editorial_sample_codes($entries, $articles), true), 'même intention non détectée');
});

test('éditorial : trois mots-clés partagés ou un mot-clé principal repris sont refusés', function (): void {
    $articles = ['a' => editorial_sample_article('a'), 'b' => editorial_sample_article('b')];
    $shared = ['Mot un', 'mot deux', 'MOT TROIS'];
    $entries = [
        editorial_sample_entry('a', ['mots_cles' => [...$shared, 'propre a un', 'propre a deux']]),
        editorial_sample_entry('b', ['mots_cles' => ['autre un', ...array_slice($shared, 0, 3), 'autre deux']]),
    ];
    assert_true(in_array('chevauchement', editorial_sample_codes($entries, $articles), true), 'trois mots-clés partagés acceptés');
    $main = [
        editorial_sample_entry('a', ['mots_cles' => ['principal commun', 'a deux', 'a trois', 'a quatre', 'a cinq']]),
        editorial_sample_entry('b', ['mots_cles' => ['b un', 'b deux', 'principal commun', 'b quatre', 'b cinq']]),
    ];
    assert_true(in_array('chevauchement', editorial_sample_codes($main, $articles), true), 'mot-clé principal repris accepté');
    $two = [
        editorial_sample_entry('a', ['mots_cles' => ['a un', 'commun un', 'commun deux', 'a quatre', 'a cinq']]),
        editorial_sample_entry('b', ['mots_cles' => ['b un', 'commun un', 'commun deux', 'b quatre', 'b cinq']]),
    ];
    assert_same([], editorial_sample_codes($two, $articles), 'deux mots-clés partagés doivent rester admis :');
});

test('éditorial : un identifiant d\'outil absent de config.php est refusé', function (): void {
    $codes = editorial_sample_codes(
        [editorial_sample_entry('a', ['outil' => 'outil-inconnu'])],
        ['a' => editorial_sample_article('a', ['outils' => ['outil-inconnu']])],
    );
    assert_true(in_array('outil', $codes, true), 'outil inconnu accepté');
});

test('éditorial : incohérences entre registre et article (rubrique, titre, date, outil, sources) détectées', function (): void {
    $base = editorial_sample_entry('a');
    $article = editorial_sample_article('a');
    $cases = [
        'rubrique' => [editorial_sample_entry('a', ['rubrique' => 'nutrition']), $article],
        'titre' => [editorial_sample_entry('a', ['titre' => 'Autre titre']), $article],
        'date' => [editorial_sample_entry('a', ['date' => '2026-12-09']), $article],
        'outil null alors que l\'article en place un' => [$base, editorial_sample_article('a', ['outils' => ['seances-semaine']])],
        'outil déclaré mais absent de l\'article' => [editorial_sample_entry('a', ['outil' => 'seances-semaine']), $article],
        'sources' => [editorial_sample_entry('a', ['sources' => ['who.int']]), $article],
    ];
    foreach ($cases as $label => [$entry, $facts]) {
        assert_true(in_array('coherence', editorial_sample_codes([$entry], ['a' => $facts]), true), "incohérence non détectée : {$label}");
    }
});

test('éditorial : le titre du registre tolère apostrophe typographique et espace insécable, pas un mot différent', function (): void {
    $article = ['a' => editorial_sample_article('a', ['titre' => "Qu’est-ce que la force\u{00A0}? C’est simple"])];
    $same = [editorial_sample_entry('a', ['titre' => "Qu'est-ce que la force ? C'est simple"])];
    assert_same([], editorial_sample_codes($same, $article));
    $other = [editorial_sample_entry('a', ['titre' => "Qu'est-ce que la puissance ? C'est simple"])];
    assert_true(in_array('coherence', editorial_sample_codes($other, $article), true), 'titre différent accepté');
});

test('éditorial : les domaines de sources sont lus dans la liste Sources, sans www.', function (): void {
    $body = '<p><a href="https://example.org/x">hors liste</a></p><ol class="sources">'
        . '<li><a href="https://www.StrengthLog.com/a/">A</a></li><li><a href="https://doi.org/10.1/x">B</a></li>'
        . '<li><a href="https://doi.org/10.2/y">C</a></li></ol>';
    assert_same(['doi.org', 'strengthlog.com'], editorial_source_hosts($body));
    assert_same([], editorial_source_hosts('<p>pas de liste</p>'));
});

// --- Backlog (sujets.md) ---------------------------------------------------------------------------

/** @return list<array{id: string, block: string}> Idées du backlog : titre « ### M01 … » puis ses lignes. */
function editorial_backlog_items(string $markdown): array
{
    $parts = preg_split('/^### (?=[MFN]\d{2}\b)/m', $markdown) ?: [];
    array_shift($parts);

    return array_map(
        static fn(string $part): array => ['id' => substr($part, 0, 3), 'block' => $part],
        $parts,
    );
}

function editorial_backlog_label_present(string $block, string $label): bool
{
    return preg_match('/^- \*\*' . preg_quote($label, '/') . '\*\* : \S/mu', $block) === 1;
}

/** @return list<string> */
function editorial_backlog_errors(array $items, array $registrySlugs): array
{
    $errors = [];
    $ids = array_map(static fn(array $item): string => $item['id'], $items);
    foreach (array_diff_assoc($ids, array_unique($ids)) as $duplicate) {
        $errors[] = "identifiant {$duplicate} en double";
    }
    foreach ($items as $item) {
        foreach (EDITORIAL_BACKLOG_LABELS as $label) {
            if (!editorial_backlog_label_present($item['block'], $label)) {
                $errors[] = "{$item['id']} : champ « {$label} » absent ou vide";
            }
        }
        if (preg_match('/^- \*\*Statut\*\* : (?:à faire|fait \(([a-z0-9-]+), \d{4}-\d{2}-\d{2}\))\s*$/mu', $item['block'], $status) !== 1) {
            $errors[] = "{$item['id']} : statut attendu « à faire » ou « fait (slug, AAAA-MM-JJ) »";
        } elseif (isset($status[1]) && !in_array($status[1], $registrySlugs, true)) {
            $errors[] = "{$item['id']} : marqué fait avec le slug {$status[1]}, absent du registre";
        }
    }

    return $errors;
}

function editorial_backlog_open_count(array $items): int
{
    return count(array_filter(
        $items,
        static fn(array $item): bool => preg_match('/^- \*\*Statut\*\* : à faire\s*$/mu', $item['block']) === 1,
    ));
}

test('éditorial : sujets.md a des idées complètes, des identifiants uniques et des statuts valides', function (): void {
    $items = editorial_backlog_items(read_file_contents(EDITORIAL_BACKLOG_FILE));
    assert_true($items !== [], 'aucune idée trouvée dans sujets.md (titres « ### M01 … »)');
    $registry = editorial_real_context()['registry']['entries'] ?? [];
    $slugs = array_values(array_filter(array_map(static fn(mixed $entry): mixed => is_array($entry) ? ($entry['slug'] ?? null) : null, $registry), 'is_string'));
    $errors = editorial_backlog_errors($items, $slugs);
    assert_same([], $errors, implode(' | ', $errors));
});

test('éditorial : le backlog garde au moins 30 idées à faire', function (): void {
    $open = editorial_backlog_open_count(editorial_backlog_items(read_file_contents(EDITORIAL_BACKLOG_FILE)));
    assert_true($open >= EDITORIAL_BACKLOG_MIN_OPEN, "seulement {$open} idée(s) à faire dans sujets.md (minimum " . EDITORIAL_BACKLOG_MIN_OPEN . ')');
});

test('éditorial : la validation du backlog repère un champ absent, un statut invalide et un slug inconnu', function (): void {
    $complete = "### M99 Titre\n" . implode("\n", array_map(
        static fn(string $label): string => $label === 'Statut' ? '- **Statut** : à faire' : "- **{$label}** : texte",
        EDITORIAL_BACKLOG_LABELS,
    )) . "\n";
    assert_same([], editorial_backlog_errors(editorial_backlog_items($complete), []));
    $missing = str_replace('- **Angle** : texte', '- **Angle** : ', $complete);
    assert_true(editorial_backlog_errors(editorial_backlog_items($missing), []) !== [], 'champ vide accepté');
    $badStatus = str_replace('à faire', 'bientôt', $complete);
    assert_true(editorial_backlog_errors(editorial_backlog_items($badStatus), []) !== [], 'statut invalide accepté');
    $done = str_replace('à faire', 'fait (slug-inconnu, 2026-12-09)', $complete);
    assert_true(editorial_backlog_errors(editorial_backlog_items($done), []) !== [], 'slug inconnu accepté');
    assert_same([], editorial_backlog_errors(editorial_backlog_items($done), ['slug-inconnu']));
    assert_same(1, editorial_backlog_open_count(editorial_backlog_items($complete)));
    assert_same(0, editorial_backlog_open_count(editorial_backlog_items($done)));
});
