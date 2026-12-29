<?php

declare(strict_types=1);

/** Exécute un template PHP avec ses variables et retourne le HTML produit. */
function render_template(string $templatesDir, string $name, array $vars): string
{
    $file = $templatesDir . '/' . $name . '.php';
    if (!is_file($file)) {
        throw new RuntimeException("Template introuvable : {$file}");
    }
    $run = static function (string $templateFile, array $templateVars): string {
        extract($templateVars, EXTR_SKIP);
        ob_start();
        try {
            include $templateFile;
        } catch (Throwable $error) {
            ob_end_clean();
            throw $error;
        }

        return (string) ob_get_clean();
    };

    return $run($file, $vars);
}

const COMMENTS_STYLESHEET = 'assets/commentaires.css';
const COMMENTS_SCRIPT = 'assets/commentaires.js';
const HOME_ASSETS = ['styles' => ['assets/accueil.css'], 'scripts' => []];
const BLOG_DESCRIPTION = 'Tous les articles de Gym League sur la musculation, le fitness et la nutrition, du plus récent au plus ancien, avec leurs sources.';
const BLOG_DESCRIPTION_PAGE = 'Blog Gym League : articles de musculation, fitness et nutrition, du plus récent au plus ancien, avec leurs sources.';

function render_layout(array $env, array $config, array $page, string $content): string
{
    return render_template($env['templates'], 'layout', [
        'config' => $config,
        'page' => $page,
        'content' => $content,
        'css_version' => $env['css_version'],
        'asset_versions' => $env['asset_versions'] ?? [],
        'hasGame' => $env['has_game'] ?? false,
        'hasGames' => $env['has_games'] ?? false,
        'hasMuscles' => ($env['muscle_paths'] ?? []) !== [],
        'hasExercises' => ($env['exercise_paths'] ?? []) !== [],
    ]);
}

/** Rend une liste de cartes ; $level est le niveau de titre (h2 ou h3) selon le contexte. */
function render_cards(array $articles, array $env, array $config, int $level = 3): string
{
    return implode("\n", array_map(
        static fn(array $article): string => render_template($env['templates'], 'card', [
            'config' => $config,
            'article' => $article,
            'level' => $level,
        ]),
        $articles
    ));
}

/** @return array{path: string, html: string} */
function render_home(array $site, array $config, array $env): array
{
    $latest = array_slice($site['articles'], 0, $config['latest_count']);
    $featured = $latest[0] ?? null;
    $blocks = [];
    foreach ($config['rubriques'] as $key => $rubrique) {
        $count = count(articles_of_rubrique($site['articles'], $key));
        $blocks[] = $rubrique + ['key' => $key, 'count' => $count];
    }
    $content = render_template($env['templates'], 'home', [
        'config' => $config,
        'articleCount' => count($site['articles']),
        'featured' => $featured,
        'cards' => render_cards(array_slice($latest, 1), $env, $config),
        'tools' => home_tools($site['articles'], $config['outils'] ?? []),
        'rubriques' => $blocks,
        'hasGame' => $env['has_game'] ?? false,
        'hasGames' => $env['has_games'] ?? false,
        'photos' => $env['photos'] ?? [],
    ]);
    $page = make_page_record(
        $config,
        '/',
        home_title($config),
        $config['description'],
        'website',
        null,
        [json_ld(jsonld_organization($config)), json_ld(jsonld_website($config))],
        null,
        HOME_ASSETS
    );

    return ['path' => '/', 'html' => render_layout($env, $config, $page, $content)];
}

/** @return list<array{path: string, html: string}> une page par page du blog */
function render_blog_pages(array $site, array $config, array $env): array
{
    $pages = [];
    foreach (blog_pages($site['articles'], $config['blog_page_size']) as $blogPage) {
        $number = $blogPage['number'];
        $content = render_template($env['templates'], 'blog', [
            'config' => $config,
            'blogPage' => $blogPage,
            'cards' => render_cards($blogPage['articles'], $env, $config, 2),
        ]);
        $crumbs = [['name' => 'Accueil', 'url' => absolute_url($config, '/')], ['name' => 'Blog', 'url' => absolute_url($config, '/blog/')]];
        if ($number > 1) {
            $crumbs[] = ['name' => "Page {$number}", 'url' => absolute_url($config, $blogPage['path'])];
        }
        $record = make_page_record(
            $config,
            $blogPage['path'],
            full_title($config, $number > 1 ? "Blog, page {$number}" : 'Blog : tous les articles'),
            $number > 1 ? BLOG_DESCRIPTION_PAGE . " Page {$number}." : BLOG_DESCRIPTION,
            'website',
            null,
            [json_ld(jsonld_breadcrumbs($crumbs))],
            'blog',
            HOME_ASSETS
        );
        $pages[] = ['path' => $blogPage['path'], 'html' => render_layout($env, $config, $record, $content)];
    }

    return $pages;
}

function articles_of_rubrique(array $articles, string $rubrique): array
{
    return array_values(array_filter(
        $articles,
        static fn(array $article): bool => $article['rubrique'] === $rubrique
    ));
}

/**
 * Articles conseillés d'une rubrique, dans l'ordre de config.php ; un article non publié est ignoré.
 *
 * @return list<array{url: string, title: string, why: string}>
 */
function rubrique_selection(array $rubrique, array $articles): array
{
    $bySlug = array_column($articles, null, 'slug');
    $selection = [];
    foreach ($rubrique['selection'] ?? [] as $slug => $why) {
        if (isset($bySlug[$slug])) {
            $selection[] = ['url' => article_path($bySlug[$slug]), 'title' => $bySlug[$slug]['title'], 'why' => $why];
        }
    }

    return $selection;
}

/** @return array{path: string, html: string} */
function render_rubrique(string $key, array $site, array $config, array $env): array
{
    $rubrique = $config['rubriques'][$key];
    $path = "/{$key}/";
    $articles = articles_of_rubrique($site['articles'], $key);
    // Titres de cartes en h3 sous « Tous les articles », en h2 quand la rubrique n'a pas d'introduction.
    $cardLevel = empty($rubrique['intro']) ? 2 : 3;
    $content = render_template($env['templates'], 'rubrique', [
        'config' => $config,
        // Lien vers une section absente de cette construction : retiré.
        'rubrique' => ['lien' => in_array($rubrique['lien']['chemin'] ?? '', [...($env['muscle_paths'] ?? []), ...($env['exercise_paths'] ?? [])], true) ? $rubrique['lien'] : null, 'key' => $key] + $rubrique,
        'selection' => rubrique_selection($rubrique, $articles),
        'cards' => render_cards($articles, $env, $config, $cardLevel),
    ]);
    $page = make_page_record(
        $config,
        $path,
        full_title($config, $rubrique['titre_seo'] ?? $rubrique['label']),
        $rubrique['description'],
        'website',
        null,
        [],
        $key
    );

    return ['path' => $path, 'html' => render_layout($env, $config, $page, $content)];
}

/** @return array{path: string, html: string} */
function render_article(array $article, array $site, array $config, array $env): array
{
    $path = article_path($article);
    $rubrique = $config['rubriques'][$article['rubrique']];
    $same = array_values(array_filter(
        articles_of_rubrique($site['articles'], $article['rubrique']),
        static fn(array $other): bool => $other['slug'] !== $article['slug']
    ));
    $content = render_template($env['templates'], 'article', [
        'config' => $config,
        'article' => $article,
        'rubrique' => $rubrique + ['key' => $article['rubrique']],
        'related_cards' => render_cards(array_slice($same, 0, $config['related_count']), $env, $config),
        'body' => inject_tools($article['body'], $config, $env),
    ]);
    $page = make_page_record(
        $config,
        $path,
        full_title($config, $article['title']),
        $article['description'],
        'article',
        article_og_image_url($config, $article),
        article_jsonld_blocks($config, $article, $rubrique),
        $article['rubrique'],
        article_page_assets($article['tools'] ?? [])
    );

    return ['path' => $path, 'html' => render_layout($env, $config, $page, $content)];
}

/** Feuilles et scripts d'un article : ceux de ses outils, plus l'espace commentaires (toujours présent). */
function article_page_assets(array $toolIds): array
{
    $tools = tool_page_assets($toolIds);

    return [
        'styles' => [...$tools['styles'], COMMENTS_STYLESHEET],
        'scripts' => [...$tools['scripts'], COMMENTS_SCRIPT],
    ];
}

/** @return list<string> */
function article_jsonld_blocks(array $config, array $article, array $rubrique): array
{
    $breadcrumbs = [
        ['name' => 'Accueil', 'url' => absolute_url($config, '/')],
        ['name' => $rubrique['label'], 'url' => absolute_url($config, "/{$article['rubrique']}/")],
        ['name' => $article['title'], 'url' => absolute_url($config, article_path($article))],
    ];

    $blocks = [json_ld(jsonld_article($config, $article)), json_ld(jsonld_breadcrumbs($breadcrumbs))];
    $faq = jsonld_faq($article);

    return $faq === null ? $blocks : [...$blocks, json_ld($faq)];
}

/** @return array{path: string, html: string} */
function render_static_page(array $page, array $config, array $env): array
{
    $path = "/{$page['slug']}/";
    $content = render_template($env['templates'], 'page', ['config' => $config, 'page' => $page]);
    $record = make_page_record(
        $config,
        $path,
        full_title($config, $page['title']),
        $page['description'],
        'website',
        null,
        [],
        null
    );

    return ['path' => $path, 'html' => render_layout($env, $config, $record, $content)];
}
