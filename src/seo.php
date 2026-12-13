<?php

declare(strict_types=1);

/** Image Open Graph des pages sans couverture (rubriques, accueil, pages fixes). */
const DEFAULT_OG_IMAGE_PATH = '/assets/og-default.png';
/** Longueur maximale conseillée d'un <title> dans les résultats de recherche. */
const TITLE_SEO_MAX_LENGTH = 60;

/** « Titre — Gym League » ; le suffixe est omis quand il ferait dépasser 60 caractères. */
function full_title(array $config, string $title): string
{
    $full = $title . ' — ' . $config['site_name'];

    return mb_strlen($full) <= TITLE_SEO_MAX_LENGTH ? $full : $title;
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
        'og_image' => $ogImage ?? absolute_url($config, DEFAULT_OG_IMAGE_PATH),
        'jsonld' => $jsonLd,
        'section' => $section,
        'assets' => $assets,
    ];
}

/** Identifiant stable de l'organisation, partagé par toutes les pages. */
function organization_id(array $config): string
{
    return absolute_url($config, '/#organization');
}

/** Nœud Organization complet (le logo est le favicon SVG, seul logo du projet). */
function jsonld_publisher(array $config): array
{
    return [
        '@type' => 'Organization',
        '@id' => organization_id($config),
        'name' => $config['site_name'],
        'url' => absolute_url($config, '/'),
        'logo' => absolute_url($config, '/assets/logo.png'),
    ];
}

/** Bloc autonome Organization (page d'accueil). */
function jsonld_organization(array $config): array
{
    return ['@context' => 'https://schema.org'] + jsonld_publisher($config);
}

/** "2026-12-08" devient "2026-12-08T09:00:00+01:00" : 9 h, heure de publication des tâches planifiées, décalage réel de Paris à cette date. */
function iso_datetime(string $date): string
{
    $zone = new DateTimeZone('Europe/Paris');
    $moment = new DateTimeImmutable($date . ' 09:00:00', $zone);

    return $moment->format('Y-m-d\TH:i:sP');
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
        '@type' => 'BlogPosting',
        'headline' => $article['title'],
        'description' => $article['description'],
        'datePublished' => iso_datetime($article['date']),
        'dateModified' => iso_datetime($article['updated']),
        'image' => $image,
        'inLanguage' => $config['lang'],
        'mainEntityOfPage' => ['@type' => 'WebPage', '@id' => $url],
        'author' => ['@type' => 'Person', 'name' => $config['author'], 'url' => absolute_url($config, '/a-propos/')],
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
