<?php

declare(strict_types=1);

function xml_escape(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_XML1 | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Entrées du sitemap, dans l'ordre : accueil, rubriques, pages du blog, articles (récents d'abord), pages,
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
    foreach (blog_pages($articles, $config['blog_page_size']) as $blogPage) {
        $entries[] = ['loc' => absolute_url($config, $blogPage['path']), 'lastmod' => latest_update($blogPage['articles'])];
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

/** Neutralise le Markdown d'un texte venu du contenu (non fiable) : ni lien, ni HTML, ni bloc de code. */
function markdown_text(string $text): string
{
    return addcslashes($text, '\\[]<>`');
}

function markdown_link(string $label, string $url): string
{
    return '[' . markdown_text($label) . '](' . $url . ')';
}

/**
 * llms.txt (https://llmstxt.org) : résumé du site et liens, régénéré à chaque build.
 *
 * @param list<string> $staticPaths URL des dossiers de static/
 */
function build_llms(array $site, array $config, array $staticPaths = []): string
{
    $lines = ["# {$config['site_name']}", '', "> {$config['description']}", '', '## Articles', ''];
    foreach ($site['articles'] as $article) {
        $link = markdown_link($article['title'], absolute_url($config, article_path($article)));
        $sponsored = empty($article['sponsored']) ? '' : ' (Article sponsorisé)';
        $lines[] = "- {$link}{$sponsored}: " . markdown_text($article['description']);
    }
    array_push($lines, '', '## Blog', '', '- ' . markdown_link('Tous les articles', absolute_url($config, '/blog/')) . ': liste complète, du plus récent au plus ancien.');
    array_push($lines, '', '## Rubriques', '');
    foreach ($config['rubriques'] as $key => $rubrique) {
        $link = markdown_link($rubrique['label'], absolute_url($config, "/{$key}/"));
        $lines[] = "- {$link}: " . markdown_text($rubrique['description']);
    }
    array_push($lines, '', '## Pages', '');
    foreach ($site['pages'] as $page) {
        $link = markdown_link($page['title'], absolute_url($config, "/{$page['slug']}/"));
        $lines[] = "- {$link}: " . markdown_text($page['description']);
    }
    foreach ($staticPaths as $path) {
        $lines[] = '- ' . markdown_link(ucfirst(trim($path, '/')), absolute_url($config, $path));
    }

    return implode("\n", $lines) . "\n";
}

function build_robots(array $config): string
{
    return "User-agent: *\nAllow: /\nSitemap: " . absolute_url($config, '/sitemap.xml') . "\n";
}
