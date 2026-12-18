<?php

declare(strict_types=1);

// Accueil et blog : outils reliés à leur article, pages du blog paginées.

/**
 * Outils déclarés dans config.php, dans l'ordre de la config, chacun relié à l'article le plus récent
 * qui porte son marqueur. Un outil sans article n'apparaît pas. $articles est trié du plus récent au plus ancien.
 *
 * @param array<string,string> $outils identifiant => libellé
 * @return list<array{id: string, label: string, url: string, article_title: string}>
 */
function home_tools(array $articles, array $outils): array
{
    $tools = [];
    foreach ($outils as $id => $label) {
        $article = tool_article($articles, (string) $id);
        if ($article === null) {
            continue;
        }
        $tools[] = [
            'id' => (string) $id,
            'label' => $label,
            'url' => "/{$article['rubrique']}/{$article['slug']}/#gl-outil-{$id}-titre",
            'article_title' => $article['title'],
        ];
    }

    return $tools;
}

/** Identifiants des outils de la config que aucun article n'utilise. @return list<string> */
function tools_without_article(array $articles, array $outils): array
{
    return array_values(array_filter(
        array_map('strval', array_keys($outils)),
        static fn(string $id): bool => tool_article($articles, $id) === null
    ));
}

function tool_article(array $articles, string $id): ?array
{
    foreach ($articles as $article) {
        if (in_array($id, $article['tools'] ?? [], true)) {
            return $article;
        }
    }

    return null;
}

function blog_page_path(int $number): string
{
    return $number <= 1 ? '/blog/' : "/blog/page/{$number}/";
}

/**
 * Pages du blog : au moins une, même sans article.
 *
 * @return list<array{number: int, path: string, articles: list<array>, total: int}>
 */
function blog_pages(array $articles, int $size): array
{
    $chunks = $articles === [] ? [[]] : array_chunk($articles, max(1, $size));
    $total = count($chunks);
    $pages = [];
    foreach ($chunks as $index => $chunk) {
        $number = $index + 1;
        $pages[] = ['number' => $number, 'path' => blog_page_path($number), 'articles' => $chunk, 'total' => $total];
    }

    return $pages;
}
