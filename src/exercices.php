<?php

declare(strict_types=1);

// Section /exercices/ : une page d'accueil et une fiche par exercice, avec le mannequin 3D animé.
// Données : donnees/exercices/. Mouvements : tools/mannequin/ (compilé dans assets/mannequin/).

const EXERCISES_PATH = '/exercices/';
const EXERCISES_STYLES = ['assets/muscles.css', 'assets/exercices.css'];
const EXERCISES_SCRIPTS = ['assets/exercices.js'];
const EXERCISES_PUBLISHED = '2026-12-29';
/** Champs exigés ; « sources » (clés de donnees/muscles/sources.php) et « maj » (AAAA-MM-JJ) sont facultatifs. */
const EXERCISES_REQUIRED = ['app', 'nom', 'titre', 'description', 'reponse', 'materiel', 'principaux', 'secondaires', 'etapes', 'erreurs', 'faq', 'proches'];
const EXERCISES_TITLE = 'Exercices de musculation en 3D';
const EXERCISES_DESCRIPTION = '22 exercices de musculation montrés par un mannequin 3D : le mouvement complet, les muscles qui travaillent, l’exécution et les erreurs à éviter.';
const EXERCISES_ENGINE = 'assets/mannequin/mannequin.js';
const EXERCISES_BODY = 'assets/mannequin/corps.glb';

/** Fichier de données => titre du groupe, dans l'ordre d'affichage. */
const EXERCISES_GROUPS = [
    'poussee' => 'Pousser : pectoraux et épaules',
    'tirage' => 'Tirer : dos et trapèzes',
    'jambes' => 'Jambes et fessiers',
    'bras-et-tronc' => 'Bras et abdominaux',
];

/**
 * @param array $muscles résultat de load_muscles(), pour contrôler les muscles et les sources cités (vide : aucun contrôle)
 * @return array{groups: array<string, array<string, array>>, errors: list<array>}
 */
function load_exercises(string $dir, array $muscles): array
{
    if (!is_dir($dir)) {
        return ['groups' => [], 'errors' => []];
    }
    $groups = [];
    foreach (array_keys(EXERCISES_GROUPS) as $file) {
        $groups[$file] = require "{$dir}/{$file}.php";
    }
    $errors = [];
    if ($muscles !== []) {
        $slugs = array_keys(array_merge(...array_values($groups)));
        foreach ($groups as $file => $group) {
            foreach ($group as $slug => $exercise) {
                foreach (exercise_problems($exercise, $slugs, $muscles) as $problem) {
                    $errors[] = make_error("{$dir}/{$file}.php", (string) $slug, $problem);
                }
            }
        }
    }

    return ['groups' => $groups, 'errors' => $errors];
}

/** @return list<string> */
function exercise_problems(array $exercise, array $slugs, array $muscles): array
{
    $missing = array_values(array_filter(EXERCISES_REQUIRED, static fn(string $field): bool => !isset($exercise[$field])));
    if ($missing !== []) {
        return ['champs manquants : ' . implode(', ', $missing)];
    }
    $problems = [];
    if (mb_strlen($exercise['titre']) > TITLE_SEO_MAX_LENGTH) {
        $problems[] = 'titre de plus de ' . TITLE_SEO_MAX_LENGTH . ' caractères';
    }
    $length = mb_strlen($exercise['description']);
    if ($length < MUSCLES_DESCRIPTION_MIN || $length > MUSCLES_DESCRIPTION_MAX) {
        $problems[] = "description de {$length} caractères (" . MUSCLES_DESCRIPTION_MIN . ' à ' . MUSCLES_DESCRIPTION_MAX . ')';
    }
    $names = exercise_muscle_names($muscles);
    foreach ([...$exercise['principaux'], ...$exercise['secondaires']] as $muscle) {
        if (!isset($names[$muscle])) {
            $problems[] = "muscle inconnu « {$muscle} »";
        }
    }
    foreach (array_diff($exercise['proches'], $slugs) as $slug) {
        $problems[] = "exercice proche absent « {$slug} »";
    }
    foreach (array_diff($exercise['sources'] ?? [], array_keys($muscles['sources'])) as $key) {
        $problems[] = "source inconnue « {$key} »";
    }

    return $problems;
}

/** @return array<string, string> slug du muscle => nom */
function exercise_muscle_names(array $muscles): array
{
    return $muscles['groups'] === [] ? [] : array_map(static fn(array $muscle): string => $muscle['nom'], array_merge(...array_values($muscles['groups'])));
}

/** @return array<string, array> toutes les fiches, slug => données */
function exercises_flat(array $exercises): array
{
    return ($exercises['groups'] ?? []) === [] ? [] : array_merge(...array_values($exercises['groups']));
}

/** @return array<string, array{slug: string, exercise: array}> nom du fichier dans l'application => fiche du blog */
function exercises_by_app(array $exercises): array
{
    $sheets = [];
    foreach (exercises_flat($exercises) as $slug => $exercise) {
        $sheets[$exercise['app']] = ['slug' => (string) $slug, 'exercise' => $exercise];
    }

    return $sheets;
}

function exercise_updated(array $exercise): string
{
    return $exercise['maj'] ?? EXERCISES_PUBLISHED;
}

/** Lecteur 3D : une image fixe, remplacée par l'animation quand elle arrive à l'écran. */
function render_exercise_player(string $slug, array $exercise, array $env, bool $lazy = false): string
{
    $url = static fn(string $file): string => "/{$file}?v=" . ($env['asset_versions'][$file] ?? '0');

    return render_template($env['templates'], 'lecteur-3d', [
        'slug' => $slug,
        'exercise' => $exercise,
        'engine' => $url(EXERCISES_ENGINE),
        'body' => $url(EXERCISES_BODY),
        'lazy' => $lazy,
    ]);
}

/** Lecteur du premier exercice d'une page muscle qui possède une fiche. */
function muscle_player(array $muscle, array $env): string
{
    $sheets = exercises_by_app($env['exercises'] ?? []);
    foreach ($muscle['exercices'] as [$sheet]) {
        if ($sheet !== null && isset($sheets[$sheet])) {
            return render_exercise_player($sheets[$sheet]['slug'], $sheets[$sheet]['exercise'], $env, true);
        }
    }

    return '';
}

/** @return list<array{path: string, html: string}> */
function render_exercise_pages(array $exercises, array $muscles, array $config, array $env): array
{
    $all = exercises_flat($exercises);
    if ($all === []) {
        return [];
    }
    $names = exercise_muscle_names($muscles);
    $pages = [render_exercises_index($exercises['groups'], $names, $config, $env)];
    foreach ($all as $slug => $exercise) {
        $pages[] = render_exercise((string) $slug, $exercise, $all, $names, $muscles['sources'], $config, $env);
    }

    return $pages;
}

/** @return array{path: string, html: string} */
function render_exercises_index(array $groups, array $names, array $config, array $env): array
{
    $content = render_template($env['templates'], 'exercices', ['groups' => $groups, 'labels' => EXERCISES_GROUPS, 'names' => $names]);
    $record = make_page_record($config, EXERCISES_PATH, full_title($config, EXERCISES_TITLE), EXERCISES_DESCRIPTION, 'website', null, [json_ld(jsonld_breadcrumbs(exercise_breadcrumbs($config, [])))], 'exercices', ['styles' => EXERCISES_STYLES, 'scripts' => []]);

    return ['path' => EXERCISES_PATH, 'html' => render_layout($env, $config, $record, $content)];
}

/** @return array{path: string, html: string} */
function render_exercise(string $slug, array $exercise, array $all, array $names, array $sources, array $config, array $env): array
{
    $path = EXERCISES_PATH . $slug . '/';
    $content = render_template($env['templates'], 'exercice', [
        'config' => $config,
        'slug' => $slug,
        'exercise' => $exercise,
        'names' => $names,
        'near' => array_intersect_key($all, array_flip($exercise['proches'])),
        'sources' => array_map(static fn(string $key): array => $sources[$key], $exercise['sources'] ?? []),
        'date' => exercise_updated($exercise),
        'player' => render_exercise_player($slug, $exercise, $env),
    ]);
    $faq = array_map(static fn(array $item): array => ['question' => $item[0], 'answer' => $item[1]], $exercise['faq']);
    $crumbs = exercise_breadcrumbs($config, [['name' => $exercise['nom'], 'url' => absolute_url($config, $path)]]);
    $jsonLd = [json_ld(jsonld_exercise($config, $path, $slug, $exercise)), json_ld(jsonld_breadcrumbs($crumbs)), json_ld(jsonld_faq(['faq' => $faq]))];
    $record = make_page_record($config, $path, full_title($config, $exercise['titre']), $exercise['description'], 'article', null, $jsonLd, 'exercices', ['styles' => EXERCISES_STYLES, 'scripts' => EXERCISES_SCRIPTS]);

    return ['path' => $path, 'html' => render_layout($env, $config, $record, $content)];
}

/** @param list<array{name: string, url: string}> $tail */
function exercise_breadcrumbs(array $config, array $tail): array
{
    return [
        ['name' => 'Accueil', 'url' => absolute_url($config, '/')],
        ['name' => 'Exercices', 'url' => absolute_url($config, EXERCISES_PATH)],
        ...$tail,
    ];
}

function jsonld_exercise(array $config, string $path, string $slug, array $exercise): array
{
    return [
        '@context' => 'https://schema.org',
        '@type' => 'Article',
        'headline' => $exercise['titre'],
        'description' => $exercise['description'],
        'datePublished' => iso_datetime(EXERCISES_PUBLISHED),
        'dateModified' => iso_datetime(exercise_updated($exercise)),
        'image' => [absolute_url($config, "/assets/exercices/{$slug}-1.webp"), absolute_url($config, "/assets/exercices/{$slug}-2.webp")],
        'inLanguage' => $config['lang'],
        'mainEntityOfPage' => ['@type' => 'WebPage', '@id' => absolute_url($config, $path)],
        'author' => ['@type' => 'Person', 'name' => $config['author'], 'url' => absolute_url($config, '/a-propos/')],
        'publisher' => jsonld_publisher($config),
    ];
}

/** @return list<string> */
function exercise_paths(array $exercises): array
{
    $all = exercises_flat($exercises);

    return $all === [] ? [] : [EXERCISES_PATH, ...array_map(static fn(string $slug): string => EXERCISES_PATH . $slug . '/', array_keys($all))];
}

/** @return list<array{loc: string, lastmod: ?string}> */
function exercise_sitemap_entries(array $exercises, array $config): array
{
    $all = exercises_flat($exercises);
    if ($all === []) {
        return [];
    }
    $entries = [['loc' => absolute_url($config, EXERCISES_PATH), 'lastmod' => max(array_map('exercise_updated', $all))]];
    foreach ($all as $slug => $exercise) {
        $entries[] = ['loc' => absolute_url($config, EXERCISES_PATH . $slug . '/'), 'lastmod' => exercise_updated($exercise)];
    }

    return $entries;
}

function exercise_llms_section(array $exercises, array $config): string
{
    $all = exercises_flat($exercises);
    if ($all === []) {
        return '';
    }
    $lines = ['', '## Exercices', '', '- ' . markdown_link(EXERCISES_TITLE, absolute_url($config, EXERCISES_PATH)) . ': ' . markdown_text(EXERCISES_DESCRIPTION)];
    foreach ($all as $slug => $exercise) {
        $lines[] = '- ' . markdown_link($exercise['nom'], absolute_url($config, EXERCISES_PATH . $slug . '/')) . ': ' . markdown_text($exercise['description']);
    }

    return implode("\n", $lines) . "\n";
}
