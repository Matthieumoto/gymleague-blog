<?php

declare(strict_types=1);

// Pages de pied de page : seules les pages listées dans footer_pages (config.php) sont admises.
// Pages légales : aucun lien externe.
const LEGAL_PAGE_SLUGS = ['mentions-legales', 'politique-de-confidentialite'];

/** @return array{items: list<array>, errors: list<array>} */
function load_pages(array $ctx): array
{
    $pagesDir = $ctx['content'] . '/pages';
    $items = [];
    $errors = [];
    foreach (list_entries($pagesDir) as $name) {
        $loaded = load_page_file($pagesDir . '/' . $name, $ctx);
        $errors = [...$errors, ...$loaded['errors']];
        if ($loaded['page'] !== null) {
            $items[] = $loaded['page'];
        }
    }

    return ['items' => $items, 'errors' => $errors];
}

/** @return array{page: ?array, errors: list<array>} */
function load_page_file(string $path, array $ctx): array
{
    $name = basename($path);
    if (!str_ends_with($name, '.html')) {
        return ['page' => null, 'errors' => [make_error($path, 'fichier', 'extension .html attendue')]];
    }
    $slug = substr($name, 0, -5);
    $file = load_text_file($path, $ctx['content']);
    if ($file['text'] === null) {
        return ['page' => null, 'errors' => $file['errors']];
    }
    $doc = parse_document($file['text'], $path);
    $body = analyze_body($doc['body'], $path, $doc['body_line'], [], $ctx['site_host']);
    $placeholders = placeholder_findings($file['text'], $path, $ctx['allow_placeholders']);
    $domains = external_domain_findings($body['tags'], $ctx['config'], $ctx['allow_untrusted_domains'] ?? false, $path);
    $errors = [
        ...validate_slug($slug, $path),
        ...reserved_slug_errors($slug, $path, $ctx['config']),
        ...unlisted_page_errors($slug, $path, $ctx['config']),
        ...$doc['errors'],
        ...validate_page_meta($doc['meta'], $path),
        ...$body['errors'],
        ...page_link_errors($slug, $body['tags'], $path),
        ...$domains['errors'],
        ...$placeholders['errors'],
    ];
    if ($errors !== []) {
        return ['page' => null, 'errors' => $errors];
    }

    return ['page' => [
        'slug' => $slug,
        'title' => $doc['meta']['title'],
        'description' => $doc['meta']['description'],
        'body' => transform_body($doc['body'], $ctx['config']['base_url']),
        'internal_links' => $body['internal_links'],
        'source' => $path,
        'warnings' => [...$placeholders['warnings'], ...$domains['warnings']],
    ], 'errors' => []];
}

/** Une page doit figurer dans footer_pages : aucune page libre (risque de page de spam). */
function unlisted_page_errors(string $slug, string $path, array $config): array
{
    if (array_key_exists($slug, $config['footer_pages'])) {
        return [];
    }

    return [make_error($path, 'fichier', "page « {$slug} » non prévue : seules les pages listées dans footer_pages (config.php) sont admises")];
}

/** Plafond de liens externes comme pour les articles ; aucun lien externe sur une page légale. */
function page_link_errors(string $slug, array $tags, string $path): array
{
    $errors = external_link_cap_errors($tags, $path, 'page');
    if (in_array($slug, LEGAL_PAGE_SLUGS, true)) {
        foreach (external_link_tags($tags) as $link) {
            $errors[] = make_error($path, 'liens externes', "lien externe « {$link['href']} » interdit sur une page légale");
        }
    }

    return $errors;
}

function reserved_slug_errors(string $slug, string $path, array $config): array
{
    $reserved = [...array_keys($config['rubriques']), 'assets', 'blog'];
    if (!in_array($slug, $reserved, true)) {
        return [];
    }

    return [make_error($path, 'slug', "slug réservé « {$slug} » (rubrique ou dossier technique)")];
}

function validate_required_pages(array $pages, string $pagesDir, array $config): array
{
    $present = array_column($pages, 'slug');
    $errors = [];
    foreach (array_keys($config['footer_pages']) as $slug) {
        if (!in_array($slug, $present, true)) {
            $errors[] = make_error($pagesDir . '/' . $slug . '.html', 'fichier', 'page obligatoire absente ou invalide (liée dans le pied de page)');
        }
    }

    return $errors;
}
