<?php

declare(strict_types=1);

const COVER_RATIO = 16 / 9;
const COVER_RATIO_TOLERANCE = 0.01;
const RASTER_COVER_EXTENSIONS = ['png', 'jpg', 'webp'];

/**
 * Charge et valide tout le contenu.
 *
 * @param array{content: string, config: array, today: string, allow_placeholders: bool, allow_untrusted_domains?: bool, asset_paths: list<string>, site_host: string} $ctx
 * @return array{articles: list<array>, pages: list<array>, errors: list<array>, warnings: list<string>}
 */
function load_site(array $ctx): array
{
    $linkErrors = symlink_errors($ctx['content']);
    if ($linkErrors !== []) {
        return ['articles' => [], 'pages' => [], 'errors' => $linkErrors, 'warnings' => []];
    }
    $pages = load_pages($ctx);
    $articles = load_articles($ctx);
    $articleList = sort_newest_first($articles['items']);
    $errors = [
        ...$pages['errors'],
        ...$articles['errors'],
        ...validate_required_pages($pages['items'], $ctx['content'] . '/pages', $ctx['config']),
        ...validate_uniqueness($articleList, $pages['items'], $ctx['config']),
        ...validate_internal_links($articleList, $pages['items'], $ctx['config'], $ctx['asset_paths'], $ctx['extra_paths'] ?? []),
    ];

    return [
        'articles' => $articleList,
        'pages' => $pages['items'],
        'errors' => $errors,
        'warnings' => [
            ...$articles['warnings'],
            ...array_merge([], ...array_column($pages['items'], 'warnings')),
        ],
    ];
}

/**
 * @return array{items: list<array>, errors: list<array>, warnings: list<string>}
 */
function load_articles(array $ctx): array
{
    $articlesDir = $ctx['content'] . '/articles';
    $items = [];
    $errors = [];
    foreach (list_entries($articlesDir) as $rubrique) {
        $loaded = load_rubrique_articles($articlesDir . '/' . $rubrique, $rubrique, $ctx);
        $items = [...$items, ...$loaded['items']];
        $errors = [...$errors, ...$loaded['errors']];
    }

    return [
        'items' => $items,
        'errors' => $errors,
        'warnings' => [
            ...orphan_image_warnings($ctx['content'] . '/images', $items, $errors),
            ...array_merge([], ...array_column($items, 'warnings')),
        ],
    ];
}

/** @return array{items: list<array>, errors: list<array>} */
function load_rubrique_articles(string $dir, string $rubrique, array $ctx): array
{
    if (!is_dir($dir)) {
        return ['items' => [], 'errors' => [make_error($dir, 'rubrique', 'fichier inattendu : seuls des dossiers de rubriques sont admis ici')]];
    }
    $errors = validate_rubrique($rubrique, $ctx['config'], $dir);
    if ($errors !== []) {
        return ['items' => [], 'errors' => $errors];
    }
    $items = [];
    foreach (list_entries($dir) as $name) {
        $loaded = load_article_file($dir . '/' . $name, $rubrique, $ctx);
        $errors = [...$errors, ...$loaded['errors']];
        if ($loaded['article'] !== null) {
            $items[] = $loaded['article'];
        }
    }

    return ['items' => $items, 'errors' => $errors];
}

/** @return array{article: ?array, errors: list<array>} */
function load_article_file(string $path, string $rubrique, array $ctx): array
{
    $name = basename($path);
    if (!str_ends_with($name, '.html')) {
        return ['article' => null, 'errors' => [make_error($path, 'fichier', 'extension .html attendue')]];
    }
    $slug = substr($name, 0, -5);
    $file = load_text_file($path, $ctx['content']);
    if ($file['text'] === null) {
        return ['article' => null, 'errors' => $file['errors']];
    }
    $doc = parse_document($file['text'], $path);
    $images = scan_image_dir($ctx['content'] . '/images/' . $slug, $ctx['content']);
    $body = analyze_body($doc['body'], $path, $doc['body_line'], $images['files'], $ctx['site_host'], array_keys($ctx['config']['outils'] ?? []));
    $placeholders = placeholder_findings($file['text'], $path, $ctx['allow_placeholders']);
    $sponsored = is_sponsored($doc['meta']);
    // Article d'annonceur : domaines libres, mais listés en avertissement pour relecture.
    $allowUnknown = $sponsored || ($ctx['allow_untrusted_domains'] ?? false);
    $domains = external_domain_findings($body['tags'], $ctx['config'], $allowUnknown, $path);
    $errors = [
        ...validate_slug($slug, $path),
        ...$doc['errors'],
        ...validate_article_meta($doc['meta'], $path, $ctx['today']),
        ...cover_errors($doc['meta'], $images, $path),
        ...$images['errors'],
        ...$body['errors'],
        ...$domains['errors'],
        ...($body['errors'] === [] ? article_rule_errors($doc['body'], $body['tags'], $path, $sponsored) : []),
        ...alt_text_errors($doc['meta']['image_alt'] ?? '', $body['tags'], $path),
        ...$placeholders['errors'],
    ];
    if ($errors !== []) {
        return ['article' => null, 'errors' => $errors];
    }
    $article = build_article($doc, $body, $images, [$rubrique, $slug, $path], $ctx);

    $warnings = [...$placeholders['warnings'], ...$domains['warnings'], ...article_warnings($article, $images['files'])];

    return ['article' => $article + ['warnings' => $warnings], 'errors' => []];
}

/** @param list<string> $imageFiles Tous les fichiers du dossier d'images de l'article @return list<string> */
function article_warnings(array $article, array $imageFiles): array
{
    $warnings = [];
    if ($article['og_image'] === null) {
        $warnings[] = "{$article['source']} : couverture SVG sans équivalent raster (même nom en .png, .jpg ou .webp) : og:image et image JSON-LD omis";
    }
    foreach (array_values(array_diff($imageFiles, $article['images'])) as $unused) {
        $warnings[] = "{$article['source']} : image « {$unused} » non référencée (ni couverture, ni <img src>, ni og:image) : ignorée, non copiée dans la sortie";
    }

    return $warnings;
}

/** Couverture : fichier présent, ratio 16/9 (viewBox ou dimensions réelles, tolérance 1 %). */
function cover_errors(array $meta, array $images, string $file): array
{
    $image = $meta['image'] ?? '';
    if ($image === '' || image_file_problem($image) !== null) {
        return [];
    }
    if (!in_array($image, $images['files'], true)) {
        return [make_error($file, 'image', "fichier « {$image} » introuvable dans content/images/<slug>/")];
    }
    $ratio = $images['ratios'][$image] ?? null;
    if ($ratio === null) {
        return [make_error($file, 'image', "format de « {$image} » indéterminable (viewBox absent ou invalide) : 16/9 exigé")];
    }
    if (abs($ratio / COVER_RATIO - 1) > COVER_RATIO_TOLERANCE) {
        return [make_error($file, 'image', sprintf('couverture au ratio %.3f : 16/9 exigé (tolérance %d %%)', $ratio, (int) (COVER_RATIO_TOLERANCE * 100)))];
    }

    return [];
}

/**
 * Image pour og:image et JSON-LD : jamais un SVG. Une couverture SVG est remplacée par un raster
 * de même nom de base du même dossier, sinon null.
 */
function og_image_file(string $cover, array $imageFiles): ?string
{
    $extension = strtolower(pathinfo($cover, PATHINFO_EXTENSION));
    if ($extension !== 'svg') {
        return $cover;
    }
    $base = pathinfo($cover, PATHINFO_FILENAME);
    foreach (RASTER_COVER_EXTENSIONS as $candidate) {
        if (in_array("{$base}.{$candidate}", $imageFiles, true)) {
            return "{$base}.{$candidate}";
        }
    }

    return null;
}

/**
 * Images à publier : couverture, <img src> du corps et image og:image, dans l'ordre du dossier.
 *
 * @param list<string> $imageFiles Fichiers valides du dossier d'images
 * @return list<string>
 */
function referenced_images(array $imageFiles, string $cover, array $bodyImages, ?string $ogImage): array
{
    $referenced = array_filter([$cover, $ogImage, ...$bodyImages], static fn(?string $name): bool => $name !== null && $name !== '');

    return array_values(array_filter($imageFiles, static fn(string $file): bool => in_array($file, $referenced, true)));
}

/**
 * @param array{0: string, 1: string, 2: string} $identity rubrique, slug, chemin source
 * @param array{files: list<string>, data: array<string,string>} $images Résultat de scan_image_dir
 */
function build_article(array $doc, array $body, array $images, array $identity, array $ctx): array
{
    [$rubrique, $slug, $path] = $identity;
    $meta = $doc['meta'];
    $ogImage = og_image_file($meta['image'], $images['files']);
    $published = referenced_images($images['files'], $meta['image'], $body['images'], $ogImage);

    return [
        'slug' => $slug,
        'rubrique' => $rubrique,
        'title' => $meta['title'],
        'description' => $meta['description'],
        'date' => $meta['date'],
        'updated' => ($meta['updated'] ?? '') !== '' ? $meta['updated'] : $meta['date'],
        'image' => $meta['image'],
        'og_image' => $ogImage,
        'image_alt' => $meta['image_alt'],
        'sponsored' => is_sponsored($meta),
        'body' => transform_body($doc['body'], $ctx['config']['base_url'], is_sponsored($meta)),
        'faq' => extract_faq($doc['body']) ?? [],
        'tools' => array_column($body['tools'], 'id'),
        'reading_minutes' => reading_minutes($doc['body'], $ctx['config']['words_per_minute']),
        'internal_links' => $body['internal_links'],
        'images' => $published,
        'image_data' => array_intersect_key($images['data'], array_flip($published)),
        'source' => $path,
    ];
}
