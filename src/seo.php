<?php

declare(strict_types=1);

function full_title(array $config, string $title): string
{
    return $title . ' — ' . $config['site_name'];
}

function home_title(array $config): string
{
    return $config['site_name'] . ' — ' . $config['tagline'];
}

function article_path(array $article): string
{
    return "/{$article['rubrique']}/{$article['slug']}/";
}

/** URL de l'image Open Graph / JSON-LD : un raster, jamais un SVG ; null si la couverture n'en a pas. */
function article_og_image_url(array $config, array $article): ?string
{
    $file = $article['og_image'] ?? null;

    return $file === null ? null : absolute_url($config, article_path($article) . $file);
}

/**
 * Données SEO d'une page, consommées par templates/layout.php.
 *
 * @param list<string> $jsonLd Blocs JSON-LD déjà encodés
 */
function make_page_record(
    array $config,
    string $path,
    string $title,
    string $description,
    string $ogType,
    ?string $ogImage,
    array $jsonLd,
    ?string $section,
    array $assets = ['styles' => [], 'scripts' => []]
): array {
    return [
        'path' => $path,
        'title' => $title,
        'description' => $description,
        'canonical' => absolute_url($config, $path),
        'og_type' => $ogType,
        'og_image' => $ogImage,
        'jsonld' => $jsonLd,
        'section' => $section,
        'assets' => $assets,
    ];
}

function jsonld_publisher(array $config): array
{
    return [
        '@type' => 'Organization',
        'name' => $config['site_name'],
        'url' => absolute_url($config, '/'),
    ];
}

function jsonld_website(array $config): array
{
    return [
        '@context' => 'https://schema.org',
        '@type' => 'WebSite',
        'name' => $config['site_name'],
        'url' => absolute_url($config, '/'),
        'description' => $config['description'],
        'inLanguage' => $config['lang'],
        'publisher' => jsonld_publisher($config),
    ];
}

function jsonld_article(array $config, array $article): array
{
    $url = absolute_url($config, article_path($article));
    $image = article_og_image_url($config, $article);

    return array_filter([
        '@context' => 'https://schema.org',
        '@type' => 'Article',
        'headline' => $article['title'],
        'description' => $article['description'],
        'datePublished' => $article['date'],
        'dateModified' => $article['updated'],
        'image' => $image,
        'inLanguage' => $config['lang'],
        'mainEntityOfPage' => ['@type' => 'WebPage', '@id' => $url],
        'author' => jsonld_publisher($config),
        'publisher' => jsonld_publisher($config),
    ], static fn(mixed $value): bool => $value !== null);
}

/**
 * @param list<array{name: string, url: string}> $items
 */
function jsonld_breadcrumbs(array $items): array
{
    $elements = [];
    foreach ($items as $index => $item) {
        $elements[] = [
            '@type' => 'ListItem',
            'position' => $index + 1,
            'name' => $item['name'],
            'item' => $item['url'],
        ];
    }

    return [
        '@context' => 'https://schema.org',
        '@type' => 'BreadcrumbList',
        'itemListElement' => $elements,
    ];
}
