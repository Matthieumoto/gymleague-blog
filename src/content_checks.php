<?php

declare(strict_types=1);

/** Slugs, titres et descriptions uniques (la balise <title> et la meta description le sont). */
function validate_uniqueness(array $articles, array $pages, array $config): array
{
    $errors = [];
    $slugs = [];
    foreach ($articles as $article) {
        if (isset($slugs[$article['slug']])) {
            $errors[] = make_error($article['source'], 'slug', "slug déjà utilisé par {$slugs[$article['slug']]} (les slugs doivent être uniques sur tout le site)");
        }
        $slugs[$article['slug']] = $article['source'];
    }

    return [...$errors, ...duplicate_title_errors($articles, $pages, $config), ...duplicate_description_errors($articles)];
}

function duplicate_title_errors(array $articles, array $pages, array $config): array
{
    $seen = [];
    foreach ($config['rubriques'] as $rubrique) {
        $seen[mb_strtolower($rubrique['label'])] = 'config.php';
    }
    $errors = [];
    foreach ([...$articles, ...$pages] as $item) {
        $key = mb_strtolower($item['title']);
        if (isset($seen[$key])) {
            $errors[] = make_error($item['source'], 'title', "titre déjà utilisé par {$seen[$key]} (la balise <title> doit être unique)");
        }
        $seen[$key] = $item['source'];
    }

    return $errors;
}

function duplicate_description_errors(array $articles): array
{
    $seen = [];
    $errors = [];
    foreach ($articles as $article) {
        $key = mb_strtolower(trim($article['description']));
        if (isset($seen[$key])) {
            $errors[] = make_error($article['source'], 'description', "description déjà utilisée par {$seen[$key]} (les descriptions doivent être uniques)");
        }
        $seen[$key] = $article['source'];
    }

    return $errors;
}

/**
 * Routes et fichiers statiques que les liens du corps peuvent viser.
 *
 * @param list<string> $assetPaths Chemins ("/assets/x.css") des fichiers réellement collectés
 * @param list<string> $extraPaths Pages produites hors de content/ (section /muscles/)
 */
function known_paths(array $articles, array $pages, array $config, array $assetPaths, array $extraPaths = []): array
{
    $paths = ['/', '/sitemap.xml', '/robots.txt', ...$assetPaths, ...$extraPaths];
    foreach (array_keys($config['rubriques']) as $rubrique) {
        $paths[] = "/{$rubrique}/";
    }
    foreach (blog_pages($articles, $config['blog_page_size']) as $blogPage) {
        $paths[] = $blogPage['path'];
    }
    foreach ($pages as $page) {
        $paths[] = "/{$page['slug']}/";
    }
    foreach ($articles as $article) {
        $base = "/{$article['rubrique']}/{$article['slug']}/";
        $paths = [...$paths, $base, ...array_map(static fn(string $file): string => $base . $file, $article['images'])];
    }

    return $paths;
}

function validate_internal_links(array $articles, array $pages, array $config, array $assetPaths, array $extraPaths = []): array
{
    $known = array_flip(known_paths($articles, $pages, $config, $assetPaths, $extraPaths));
    $errors = [];
    foreach ([...$articles, ...$pages] as $item) {
        foreach ($item['internal_links'] as $link) {
            if (!isset($known[$link])) {
                $errors[] = make_error($item['source'], 'corps (lien interne)', "le lien « {$link} » ne mène vers aucune page du site");
            }
        }
    }

    return $errors;
}

/** Dossiers d'images sans article correspondant (ignorés si des erreurs empêchent de savoir). */
function orphan_image_warnings(string $imagesDir, array $articles, array $errors): array
{
    if ($errors !== []) {
        return [];
    }
    $slugs = array_column($articles, 'slug');
    $warnings = [];
    foreach (list_entries($imagesDir) as $name) {
        if (!in_array($name, $slugs, true)) {
            $warnings[] = "{$imagesDir}/{$name} : dossier d'images sans article correspondant (ignoré)";
        }
    }

    return $warnings;
}
