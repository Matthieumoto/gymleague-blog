<?php

declare(strict_types=1);

// Accueil (landing), page /blog/ paginée, liste des outils reprise de la config.

/** Articles factices triés du plus récent au plus ancien. */
function home_test_articles(): array
{
    return [
        ['slug' => 'a', 'rubrique' => 'fitness', 'title' => 'Article A', 'tools' => ['seances-semaine'], 'updated' => '2026-12-05'],
        ['slug' => 'b', 'rubrique' => 'musculation', 'title' => 'Article B', 'tools' => ['proteines-par-jour', 'seances-semaine'], 'updated' => '2026-12-04'],
        ['slug' => 'c', 'rubrique' => 'nutrition', 'title' => 'Article C', 'tools' => [], 'updated' => '2026-12-03'],
    ];
}

const HOME_TEST_OUTILS = [
    'proteines-par-jour' => 'Protéines',
    'seances-semaine' => 'Séances',
    'double-progression' => 'Double progression',
];

/** Page du plan sous forme de DOM. */
function plan_dom(array $plan, string $path = 'index.html'): Dom\HTMLDocument
{
    return Dom\HTMLDocument::createFromString(article_html($plan, $path), LIBXML_NOERROR);
}

// --- Fonctions pures -----------------------------------------------------------------------

test('accueil : home_tools suit l\'ordre de la config et choisit l\'article le plus récent', function (): void {
    $tools = home_tools(home_test_articles(), HOME_TEST_OUTILS);
    assert_same(['proteines-par-jour', 'seances-semaine'], array_column($tools, 'id'));
    assert_same('/musculation/b/#gl-outil-proteines-par-jour-titre', $tools[0]['url']);
    assert_same('/fitness/a/#gl-outil-seances-semaine-titre', $tools[1]['url'], 'article le plus récent');
    assert_same('Article A', $tools[1]['article_title']);
    assert_same('Protéines', $tools[0]['label']);
});

test('accueil : un outil sans article est ignoré de l\'accueil et signalé', function (): void {
    assert_same(['double-progression'], tools_without_article(home_test_articles(), HOME_TEST_OUTILS));
    assert_same([], home_tools([], HOME_TEST_OUTILS));
});

test('accueil : blog_page_path, jamais /page/1/', function (): void {
    assert_same('/blog/', blog_page_path(1));
    assert_same('/blog/page/2/', blog_page_path(2));
});

test('accueil : blog_pages découpe, garde toujours une page, ordre conservé', function (): void {
    $pages = blog_pages(home_test_articles(), 2);
    assert_same(2, count($pages));
    assert_same(['/blog/', '/blog/page/2/'], array_column($pages, 'path'));
    assert_same(2, count($pages[0]['articles']));
    assert_same(1, count($pages[1]['articles']));
    assert_same(2, $pages[0]['total']);
    $empty = blog_pages([], 24);
    assert_same(1, count($empty));
    assert_same([], $empty[0]['articles']);
});

// --- Configuration -------------------------------------------------------------------------

test('accueil : blog_page_size doit être un entier positif', function (): void {
    foreach ([0, -3, '12'] as $bad) {
        $errors = validate_config(['blog_page_size' => $bad] + test_config(), 'config.php');
        assert_has_error($errors, 'blog_page_size');
    }
    assert_no_errors(validate_config(test_config(), 'config.php'));
});

test('accueil : le slug « blog » est réservé', function (): void {
    $content = fixture_copy('blog-reserve');
    file_put_contents("{$content}/pages/blog.html", "---\ntitle: Blog\ndescription: " . PAGE_DESCRIPTION . "\n---\n<p>Texte</p>\n");
    $config = ['footer_pages' => ['blog' => 'Blog'] + test_config()['footer_pages']] + test_config();
    $plan = plan_site(['project' => PROJECT_DIR, 'content' => $content, 'static' => TEST_NO_STATIC_DIR], $config, ['today' => TEST_TODAY]);
    assert_has_error($plan['errors'], 'slug réservé');
});

// --- Accueil -------------------------------------------------------------------------------

test('accueil : un seul h1 et les sections attendues, sans jeu ni outils par défaut', function (): void {
    $dom = load_dom(built_site()['out'] . '/index.html');
    assert_same(1, $dom->querySelectorAll('h1')->length);
    foreach (['gl-dernieres', 'gl-appli', 'gl-rubriques', 'gl-pourquoi'] as $id) {
        assert_true($dom->querySelector("section[aria-labelledby=\"{$id}\"]") !== null, "section {$id}");
        assert_true($dom->getElementById($id) !== null, "titre {$id}");
    }
    assert_true($dom->getElementById('gl-jeu') === null, 'pas de jeu sans static/jeu');
    assert_true($dom->getElementById('gl-outils') === null, 'pas d\'outil sans article');
});

test('accueil : article à la une, liens vers l\'application, le blog et à propos', function (): void {
    $dom = load_dom(built_site()['out'] . '/index.html');
    assert_true($dom->querySelector('.a-la-une a[href="/musculation/proteines-par-jour/"]') !== null, 'à la une');
    assert_true($dom->querySelector('main a[href="https://app.gymleague.fr"]') !== null, 'lien application');
    assert_true($dom->querySelector('main a[href="/blog/"]') !== null, 'lien blog');
    assert_true($dom->querySelector('main a[href="/a-propos/"]') !== null, 'lien à propos');
});

test('accueil : le jeu apparaît quand static/jeu existe', function (): void {
    $dom = plan_dom(plan_with_static(make_static_dir(STATIC_GAME_FILES)));
    assert_true($dom->getElementById('gl-jeu') !== null, 'section jeu');
    assert_true($dom->querySelector('section[aria-labelledby="gl-jeu"] a[href="https://app.gymleague.fr/mes-jeux.php"]') !== null, 'lien Jouer vers Mes jeux');
});

test('accueil : un outil relié à un article apparaît avec une ancre qui existe', function (): void {
    $plan = plan_with_tool_article(valid_body(marker('proteines-par-jour')));
    $home = plan_dom($plan);
    assert_true($home->getElementById('gl-outils') !== null, 'section outils');
    $link = $home->querySelector('section[aria-labelledby="gl-outils"] a[href$="#gl-outil-proteines-par-jour-titre"]');
    assert_true($link !== null, 'lien vers l\'outil');
    assert_same('/fitness/outil-test/#gl-outil-proteines-par-jour-titre', $link->getAttribute('href'));
    assert_contains('id="gl-outil-proteines-par-jour-titre"', article_html($plan, 'fitness/outil-test/index.html'));
});

test('accueil : outil de la config sans article, avertissement au build', function (): void {
    $plan = plan_with_tool_article(valid_body(marker('proteines-par-jour')));
    assert_contains('outil « seances-semaine » sans article', implode("\n", $plan['warnings']));
});

test('accueil : images avec dimensions et texte alternatif, aucune ressource externe', function (): void {
    $dom = load_dom(built_site()['out'] . '/index.html');
    assert_true($dom->querySelectorAll('main img')->length > 0, 'au moins une image');
    foreach ($dom->querySelectorAll('main img') as $image) {
        assert_true($image->getAttribute('width') !== '' && $image->getAttribute('height') !== '', 'width/height');
        assert_true($image->hasAttribute('alt'), 'alt');
    }
    foreach ($dom->querySelectorAll('main [src]') as $element) {
        assert_true(!str_starts_with($element->getAttribute('src'), 'http'), 'aucune source externe');
    }
});

test('accueil : feuille de style dédiée, chargée sur l\'accueil seulement', function (): void {
    $out = built_site()['out'];
    assert_contains('/assets/accueil.css?v=', (string) file_get_contents($out . '/index.html'));
    assert_not_contains('accueil.css', (string) file_get_contents($out . '/musculation/index.html'));
});

// --- Blog ----------------------------------------------------------------------------------

test('blog : /blog/ liste tous les articles, du plus récent au plus ancien', function (): void {
    $dom = load_dom(built_site()['out'] . '/blog/index.html');
    assert_same(1, $dom->querySelectorAll('h1')->length);
    $titles = [];
    foreach ($dom->querySelectorAll('.card-title') as $title) {
        $titles[] = $title->textContent;
    }
    assert_same(3, count($titles));
    assert_same('Combien de protéines par jour pour prendre du muscle ?', $titles[0]);
    assert_same('https://gymleague.fr/blog/', $dom->querySelector('link[rel="canonical"]')->getAttribute('href'));
    assert_true($dom->querySelector('nav[aria-label="Pagination"]') === null, 'une seule page : pas de pagination');
});

test('blog : pagination (canonical propre, aria-current, précédent/suivant, sitemap)', function (): void {
    $plan = plan_site(
        ['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR],
        ['blog_page_size' => 2] + test_config(),
        ['today' => TEST_TODAY]
    );
    assert_no_errors($plan['errors']);
    assert_true(isset($plan['files']['blog/index.html'], $plan['files']['blog/page/2/index.html']), 'deux pages');
    $second = plan_dom($plan, 'blog/page/2/index.html');
    assert_same('https://gymleague.fr/blog/page/2/', $second->querySelector('link[rel="canonical"]')->getAttribute('href'));
    assert_same('2', $second->querySelector('nav[aria-label="Pagination"] [aria-current="page"]')->textContent);
    assert_true($second->querySelector('nav[aria-label="Pagination"] a[rel="prev"][href="/blog/"]') !== null, 'précédent');
    $first = plan_dom($plan, 'blog/index.html');
    assert_true($first->querySelector('nav[aria-label="Pagination"] a[rel="next"][href="/blog/page/2/"]') !== null, 'suivant');
    assert_contains('https://gymleague.fr/blog/page/2/', $plan['files']['sitemap.xml']);
});

test('blog : sitemap, llms.txt, navigation et pied de page', function (): void {
    $out = built_site()['out'];
    assert_contains('<loc>https://gymleague.fr/blog/</loc>', (string) file_get_contents($out . '/sitemap.xml'));
    assert_contains('/blog/', (string) file_get_contents($out . '/llms.txt'));
    $home = load_dom($out . '/index.html');
    assert_true($home->querySelector('header nav a[href="/blog/"]') !== null, 'lien Blog dans l\'en-tête');
    assert_true($home->querySelector('footer a[href="/blog/"]') !== null, 'lien Blog dans le pied de page');
    $blog = load_dom($out . '/blog/index.html');
    assert_same('page', $blog->querySelector('header nav a[href="/blog/"]')->getAttribute('aria-current'));
});

test('blog : un article peut lier /blog/', function (): void {
    $content = fixture_copy('lien-blog');
    write_test_article($content, 'lien-blog', article_text([], valid_body('<p>Voir <a href="/blog/">le blog</a>.</p>')));
    assert_no_errors(content_errors($content));
});

test('effets au défilement : seulement dans @supports et sans mouvement refusé', function (): void {
    foreach (['style.css', 'accueil.css'] as $name) {
        $css = read_file_contents(PROJECT_DIR . '/assets/' . $name);
        [$avant, $apres] = explode('/* Effets au défilement */', $css, 2) + [1 => ''];
        assert_not_contains('animation-timeline', $avant);
        assert_contains('@media (prefers-reduced-motion: no-preference)', $apres);
        assert_contains('@supports (animation-timeline: view())', $apres);
    }
});
