<?php

declare(strict_types=1);

function xml_escape(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_XML1 | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Entrées du sitemap, dans l'ordre : accueil, rubriques, articles (récents d'abord), pages,
 * puis les dossiers de static/ ayant un index.html (par exemple /jeu/).
 *
 * @param list<string> $staticPaths URL des dossiers de static/ (voir static_site_paths)
 * @return list<array{loc: string, lastmod: ?string}>
 */
function sitemap_entries(array $site, array $config, array $staticPaths = []): array
{
    $articles = $site['articles'];
    $entries = [['loc' => absolute_url($config, '/'), 'lastmod' => latest_update($articles)]];
    foreach (array_keys($config['rubriques']) as $key) {
        $entries[] = [
            'loc' => absolute_url($config, "/{$key}/"),
            'lastmod' => latest_update(articles_of_rubrique($articles, $key)),
        ];
    }
    foreach ($articles as $article) {
        $entries[] = ['loc' => absolute_url($config, article_path($article)), 'lastmod' => $article['updated']];
    }
    foreach ($site['pages'] as $page) {
        $entries[] = ['loc' => absolute_url($config, "/{$page['slug']}/"), 'lastmod' => null];
    }
    foreach ($staticPaths as $path) {
        $entries[] = ['loc' => absolute_url($config, $path), 'lastmod' => null];
    }

    return $entries;
}

function latest_update(array $articles): ?string
{
    $dates = array_column($articles, 'updated');

    return $dates === [] ? null : max($dates);
}

function build_sitemap(array $entries): string
{
    $lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'];
    foreach ($entries as $entry) {
        $lines[] = '  <url>';
        $lines[] = '    <loc>' . xml_escape($entry['loc']) . '</loc>';
        if ($entry['lastmod'] !== null) {
            $lines[] = '    <lastmod>' . xml_escape($entry['lastmod']) . '</lastmod>';
        }
        $lines[] = '  </url>';
    }
    $lines[] = '</urlset>';

    return implode("\n", $lines) . "\n";
}

function build_robots(array $config): string
{
    return "User-agent: *\nAllow: /\nSitemap: " . absolute_url($config, '/sitemap.xml') . "\n";
}
