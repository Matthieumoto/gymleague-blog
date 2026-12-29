<?php

declare(strict_types=1);

// Section /muscles/ : une page d'accueil et une page par muscle, produites à partir de donnees/muscles/.
// Ces pages répondent à « comment muscler… » ; le score et le classement restent sur l'application, liée depuis chaque page.

const MUSCLES_PATH = '/muscles/';
const MUSCLES_APP_URL = 'https://app.gymleague.fr';
const MUSCLES_STYLES = ['assets/muscles.css'];
const MUSCLES_PUBLISHED = '2026-12-29';
/** Champs exigés pour chaque muscle ; « maj » (AAAA-MM-JJ) est facultatif et remplace MUSCLES_PUBLISHED comme date de mise à jour. */
const MUSCLES_REQUIRED = ['nom', 'accroche', 'titre', 'h1', 'description', 'reponse', 'role', 'exercices', 'etude', 'seance', 'erreurs', 'repere', 'faq', 'sources', 'lies'];
const MUSCLES_TITLE = 'Exercices de musculation par muscle';
const MUSCLES_DESCRIPTION = 'Choisis un muscle et trouve les exercices utiles, leur exécution, une séance type et ce que disent les études. 14 pages, de la nuque aux mollets.';
const MUSCLES_DESCRIPTION_MIN = 110;
const MUSCLES_DESCRIPTION_MAX = 155;

/** Fichier de données => titre du groupe, dans l'ordre d'affichage. */
const MUSCLES_GROUPS = [
    'haut-du-corps' => 'Haut du corps',
    'bras' => 'Bras',
    'tronc' => 'Tronc',
    'jambes' => 'Jambes et fessiers',
];

/**
 * Charge et valide les données. Un dossier absent donne une section vide (aucune page produite).
 *
 * @param list<string> $articleSlugs articles publiés, que « lies » peut citer
 * @return array{groups: array<string, array<string, array>>, sources: array<string, array{0: string, 1: string}>, errors: list<array>}
 */
function load_muscles(string $dir, array $articleSlugs): array
{
    if (!is_dir($dir)) {
        return ['groups' => [], 'sources' => [], 'errors' => []];
    }
    $sources = require $dir . '/sources.php';
    $groups = [];
    $errors = [];
    foreach (array_keys(MUSCLES_GROUPS) as $file) {
        $groups[$file] = require "{$dir}/{$file}.php";
        foreach ($groups[$file] as $slug => $muscle) {
            foreach (muscle_problems($muscle, $sources, $articleSlugs) as $problem) {
                $errors[] = make_error("{$dir}/{$file}.php", (string) $slug, $problem);
            }
        }
    }

    return ['groups' => $groups, 'sources' => $sources, 'errors' => $errors];
}

/** @return list<string> */
function muscle_problems(array $muscle, array $sources, array $articleSlugs): array
{
    $missing = array_values(array_filter(MUSCLES_REQUIRED, static fn(string $field): bool => empty($muscle[$field])));
    if ($missing !== []) {
        return ['champs manquants : ' . implode(', ', $missing)];
    }
    $problems = [];
    if (mb_strlen($muscle['titre']) > TITLE_SEO_MAX_LENGTH) {
        $problems[] = 'titre de plus de ' . TITLE_SEO_MAX_LENGTH . ' caractères';
    }
    $length = mb_strlen($muscle['description']);
    if ($length < MUSCLES_DESCRIPTION_MIN || $length > MUSCLES_DESCRIPTION_MAX) {
        $problems[] = "description de {$length} caractères (" . MUSCLES_DESCRIPTION_MIN . ' à ' . MUSCLES_DESCRIPTION_MAX . ')';
    }
    foreach ($muscle['sources'] as $key) {
        if (!isset($sources[$key])) {
            $problems[] = "source inconnue « {$key} »";
        }
    }
    foreach ($muscle['lies'] as $slug) {
        if (!in_array($slug, $articleSlugs, true)) {
            $problems[] = "article lié absent « {$slug} »";
        }
    }

    return $problems;
}

function muscle_updated(array $muscle): string
{
    return $muscle['maj'] ?? MUSCLES_PUBLISHED;
}

/**
 * Dossier des muscles à utiliser avec un autre dossier de contenu (--content) : seulement s'il contient les articles cités.
 * Une copie du site garde ainsi sa section, un contenu sans rapport s'en passe.
 */
function muscles_dir_for_content(string $dir, string $contentDir): string
{
    $slugs = array_map(static fn(string $file): string => basename($file, '.html'), glob($contentDir . '/articles/*/*.html') ?: []);

    return load_muscles($dir, $slugs)['errors'] === [] ? $dir : '';
}

/** Nom du fichier de l'application : « avant-bras » y vaut « avant_bras ». */
function muscle_app_url(string $slug): string
{
    return MUSCLES_APP_URL . '/muscles/' . str_replace('-', '_', $slug) . '.php';
}

/** @return list<array{path: string, html: string}> */
function render_muscle_pages(array $muscles, array $site, array $config, array $env): array
{
    if ($muscles['groups'] === []) {
        return [];
    }
    $pages = [render_muscles_index($muscles['groups'], $config, $env)];
    $articles = array_column($site['articles'], null, 'slug');
    foreach ($muscles['groups'] as $group) {
        foreach ($group as $slug => $muscle) {
            $pages[] = render_muscle((string) $slug, $muscle, $group, $muscles['sources'], $articles, $config, $env);
        }
    }

    return $pages;
}

/** @return array{path: string, html: string} */
function render_muscles_index(array $groups, array $config, array $env): array
{
    $content = render_template($env['templates'], 'muscles', ['groups' => $groups, 'labels' => MUSCLES_GROUPS]);
    $crumbs = muscle_breadcrumbs($config, []);
    $record = make_page_record($config, MUSCLES_PATH, full_title($config, MUSCLES_TITLE), MUSCLES_DESCRIPTION, 'website', null, [json_ld(jsonld_breadcrumbs($crumbs))], 'muscles', ['styles' => MUSCLES_STYLES, 'scripts' => []]);

    return ['path' => MUSCLES_PATH, 'html' => render_layout($env, $config, $record, $content)];
}

/** @return array{path: string, html: string} */
function render_muscle(string $slug, array $muscle, array $group, array $sources, array $articles, array $config, array $env): array
{
    $path = MUSCLES_PATH . $slug . '/';
    $content = render_template($env['templates'], 'muscle', [
        'config' => $config,
        'slug' => $slug,
        'muscle' => $muscle,
        'neighbours' => array_diff_key($group, [$slug => true]),
        'sources' => array_map(static fn(string $key): array => $sources[$key], $muscle['sources']),
        'links' => array_map(static fn(string $key): array => $articles[$key], $muscle['lies']),
        'date' => muscle_updated($muscle),
        'sheets' => exercises_by_app($env['exercises'] ?? []),
        'player' => muscle_player($muscle, $env),
    ]);
    $faq = array_map(static fn(array $item): array => ['question' => $item[0], 'answer' => $item[1]], $muscle['faq']);
    $jsonLd = [
        json_ld(jsonld_muscle($config, $path, $slug, $muscle)),
        json_ld(jsonld_breadcrumbs(muscle_breadcrumbs($config, [['name' => $muscle['nom'], 'url' => absolute_url($config, $path)]]))),
        json_ld(jsonld_faq(['faq' => $faq])),
    ];
    $record = make_page_record($config, $path, full_title($config, $muscle['titre']), $muscle['description'], 'article', null, $jsonLd, 'muscles', ['styles' => MUSCLES_STYLES, 'scripts' => EXERCISES_SCRIPTS]);

    return ['path' => $path, 'html' => render_layout($env, $config, $record, $content)];
}

/** @param list<array{name: string, url: string}> $tail */
function muscle_breadcrumbs(array $config, array $tail): array
{
    return [
        ['name' => 'Accueil', 'url' => absolute_url($config, '/')],
        ['name' => 'Muscles', 'url' => absolute_url($config, MUSCLES_PATH)],
        ...$tail,
    ];
}

function jsonld_muscle(array $config, string $path, string $slug, array $muscle): array
{
    return [
        '@context' => 'https://schema.org',
        '@type' => 'Article',
        'headline' => $muscle['h1'],
        'description' => $muscle['description'],
        'datePublished' => iso_datetime(MUSCLES_PUBLISHED),
        'dateModified' => iso_datetime(muscle_updated($muscle)),
        'image' => absolute_url($config, "/assets/muscles/{$slug}.webp"),
        'inLanguage' => $config['lang'],
        'mainEntityOfPage' => ['@type' => 'WebPage', '@id' => absolute_url($config, $path)],
        'author' => ['@type' => 'Person', 'name' => $config['author'], 'url' => absolute_url($config, '/a-propos/')],
        'publisher' => jsonld_publisher($config),
    ];
}

/** @return list<string> chemins publiés : la page d'accueil de la section, puis chaque muscle */
function muscle_paths(array $muscles): array
{
    if ($muscles['groups'] === []) {
        return [];
    }
    $slugs = array_merge(...array_map('array_keys', array_values($muscles['groups'])));

    return [MUSCLES_PATH, ...array_map(static fn(string $slug): string => MUSCLES_PATH . $slug . '/', $slugs)];
}

/**
 * L'hébergeur garde l'ancien muscles/index.php (redirection vers l'application) : il ne peut pas être supprimé,
 * et il passerait avant index.html selon l'ordre de nginx. Ce fichier le remplace et sert la page statique.
 */
function muscles_index_stub(): string
{
    return "<?php\n\ndeclare(strict_types=1);\n\n// Généré par le build (src/muscles.php) : sert la page statique voisine.\nheader('Content-Type: text/html; charset=utf-8');\nreadfile(__DIR__ . '/index.html');\n";
}

/** @return list<array{loc: string, lastmod: ?string}> */
function muscle_sitemap_entries(array $muscles, array $config): array
{
    if ($muscles['groups'] === []) {
        return [];
    }
    $pages = array_merge(...array_values($muscles['groups']));
    $entries = [['loc' => absolute_url($config, MUSCLES_PATH), 'lastmod' => max(array_map('muscle_updated', $pages))]];
    foreach ($pages as $slug => $muscle) {
        $entries[] = ['loc' => absolute_url($config, MUSCLES_PATH . $slug . '/'), 'lastmod' => muscle_updated($muscle)];
    }

    return $entries;
}

function muscle_llms_section(array $muscles, array $config): string
{
    if ($muscles['groups'] === []) {
        return '';
    }
    $lines = ['', '## Muscles', '', '- ' . markdown_link(MUSCLES_TITLE, absolute_url($config, MUSCLES_PATH)) . ': ' . markdown_text(MUSCLES_DESCRIPTION)];
    foreach ($muscles['groups'] as $group) {
        foreach ($group as $slug => $muscle) {
            $lines[] = '- ' . markdown_link($muscle['h1'], absolute_url($config, MUSCLES_PATH . $slug . '/')) . ': ' . markdown_text($muscle['description']);
        }
    }

    return implode("\n", $lines) . "\n";
}
