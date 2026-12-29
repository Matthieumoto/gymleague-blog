<?php

declare(strict_types=1);

// Tests SEO et lisibilité machine : JSON-LD, titres et descriptions, Open Graph, liens vers l'application, page du jeu.

const SEO_GAME_FILE = PROJECT_DIR . '/static/jeu/index.html';

/** @return list<array<string, mixed>> blocs JSON-LD décodés d'un HTML */
function seo_jsonld_blocks(string $html): array
{
    preg_match_all('~<script type="application/ld\+json">(.*?)</script>~s', $html, $found);

    return array_map(static fn(string $json): array => json_decode($json, true, 512, JSON_THROW_ON_ERROR), $found[1]);
}

test('seo : la date ISO 8601 porte 9 h et le décalage réel de Paris (hiver +01:00, été +02:00)', function (): void {
    assert_same('2026-12-08T09:00:00+01:00', iso_datetime('2026-12-08'));
    assert_same('2026-07-01T09:00:00+02:00', iso_datetime('2026-07-01'));
});

test('seo : accueil, Organization avec @id stable, nom, url et logo', function (): void {
    $html = read_file_contents(built_site()['out'] . '/index.html');
    $organization = null;
    foreach (seo_jsonld_blocks($html) as $block) {
        if ($block['@type'] === 'Organization') {
            $organization = $block;
        }
    }
    assert_true($organization !== null, 'bloc Organization absent de l\'accueil');
    assert_same('https://gymleague.fr/#organization', $organization['@id']);
    assert_same('Gym League', $organization['name']);
    assert_same('https://gymleague.fr/', $organization['url']);
    assert_same('https://gymleague.fr/assets/logo.png', $organization['logo']);
});

test('seo : titre au plus 60 caractères (suffixe omis s\'il dépasse), jamais tronqué', function (): void {
    $config = test_config();
    assert_same('Court — ' . $config['site_name'], full_title($config, 'Court'));
    $long = str_repeat('a', 55);
    assert_same($long, full_title($config, $long));
});

test('seo : chaque page générée a title ≤ 60, description 50 à 155, Open Graph et Twitter Card', function (): void {
    $out = built_site()['out'];
    foreach (html_files($out) as $page) {
        $dom = load_dom($out . '/' . $page);
        $title = $dom->querySelector('title')->textContent;
        assert_true(mb_strlen($title) <= 60, "{$page} : title de " . mb_strlen($title) . ' caractères');
        $length = mb_strlen($dom->querySelector('meta[name="description"]')->getAttribute('content'));
        assert_true($length >= 50 && $length <= 155, "{$page} : description de {$length} caractères");
        foreach (['og:title', 'og:description', 'og:image', 'og:url'] as $property) {
            $tag = $dom->querySelector('meta[property="' . $property . '"]');
            assert_true($tag !== null && trim($tag->getAttribute('content')) !== '', "{$page} : {$property} absent");
        }
        assert_same('summary_large_image', $dom->querySelector('meta[name="twitter:card"]')?->getAttribute('content'), "{$page} : twitter:card");
        foreach (['title', 'description', 'image'] as $field) {
            $tag = $dom->querySelector('meta[name="twitter:' . $field . '"]');
            $og = $dom->querySelector('meta[property="og:' . $field . '"]');
            assert_true($tag !== null && $tag->getAttribute('content') === $og->getAttribute('content'), "{$page} : twitter:{$field} absent ou différent d'og:{$field}");
        }
    }
});

test('seo : un lien vers app.gymleague.fr est interne (sans nofollow), un autre domaine reste externe', function (): void {
    $html = transform_body('<p><a href="https://app.gymleague.fr/simulateur.php">s</a> <a href="https://who.int/x">o</a></p>', 'https://gymleague.fr');
    assert_contains('<a href="https://app.gymleague.fr/simulateur.php">s</a>', $html);
    assert_contains('href="https://who.int/x" rel="nofollow noopener noreferrer"', $html);
});

test('seo : la navigation du blog ne contient aucun lien vers l\'application hors « Espace membre »', function (): void {
    // L'accueil présente l'application (liens voulus) ; le blog et les rubriques n'y mènent que par « Espace membre ».
    $html = read_file_contents(built_site()['out'] . '/blog/index.html');
    assert_same(1, substr_count($html, 'href="https://app.gymleague.fr'), 'seul « Espace membre » mène à l\'application');
});

test('seo : le jeu déclare un Game (pas une application : Google exigerait offre et note), en URL absolues', function (): void {
    $blocks = seo_jsonld_blocks(read_file_contents(SEO_GAME_FILE));
    assert_same(1, count($blocks));
    $app = $blocks[0];
    assert_same('https://schema.org', $app['@context']);
    assert_same('Game', $app['@type']);
    assert_same('https://gymleague.fr/jeu/', $app['url']);
    assert_same('https://gymleague.fr/#organization', $app['publisher']['@id']);
    assert_same('https://gymleague.fr/assets/logo.png', $app['publisher']['logo']);
    assert_true(!array_key_exists('offers', $app), 'pas d\'offre : évite la détection « page produit »');
});

test('seo : le jeu a une section HTML statique de 300 à 400 mots, titres H2/H3 et liens internes', function (): void {
    $html = read_file_contents(SEO_GAME_FILE);
    assert_true(preg_match('~<section class="guide".*?</section>~s', $html, $section) === 1, 'section guide absente');
    $words = preg_match_all("/[\\p{L}\\p{N}]+(?:['’-][\\p{L}\\p{N}]+)*/u", strip_tags(str_replace('<', ' <', $section[0])));
    assert_true($words >= 300 && $words <= 400, "section de {$words} mots");
    assert_contains('<h2 id="guide-title">', $section[0]);
    assert_true(substr_count($section[0], '<h3>') >= 3, 'au moins 3 sous-titres H3');
    assert_contains('href="https://app.gymleague.fr/simulateur.php"', $section[0]);
    assert_contains('href="/musculation/double-progression-musculation/"', $section[0]);
    foreach (['og:title', 'og:description', 'og:image', 'og:url'] as $property) {
        assert_contains('property="' . $property . '"', $html);
    }
});

test('seo : la balise de vérification Linkavista figure sur l\'accueil seulement', function (): void {
    $out = built_site()['out'];
    assert_contains('<meta name="linkavista" content="31beb1b4876602e8d731b104da9739eba3881b6e">', read_file_contents($out . '/index.html'));
    assert_not_contains('linkavista', read_file_contents($out . '/a-propos/index.html'));
});

test('seo : llms.txt liste le nom, le résumé, chaque article et chaque page en URL absolues', function (): void {
    $out = built_site()['out'];
    $text = read_file_contents($out . '/llms.txt');
    $config = test_config();
    assert_true(str_starts_with($text, "# {$config['site_name']}\n\n> {$config['description']}\n"), 'en-tête llms.txt');
    $sitemap = simplexml_load_string(read_file_contents($out . '/sitemap.xml'));
    foreach ($sitemap->url as $url) {
        if ((string) $url->loc !== 'https://gymleague.fr/') {
            assert_contains('(' . $url->loc . ')', $text);
        }
    }
});

test('seo : llms.txt échappe les crochets et l\'antislash d\'un titre (lien Markdown intact)', function (): void {
    assert_same('[a \\[b\\](c) \\\\](https://gymleague.fr/x/)', markdown_link('a [b](c) \\', 'https://gymleague.fr/x/'));
});

test('seo : llms.txt neutralise les liens cachés dans une description et signale un article sponsorisé', function (): void {
    $article = ['rubrique' => 'fitness', 'slug' => 'x', 'title' => 'Titre', 'sponsored' => true,
        'description' => 'Voir [ici](https://spam.example) <https://spam.example> `x`'];
    $text = build_llms(['articles' => [$article], 'pages' => []], test_config());
    assert_contains('Voir \\[ici\\](https://spam.example) \\<https://spam.example\\> \\`x\\`', $text);
    assert_contains('/fitness/x/) (Article sponsorisé): ', $text);
});

test('seo : chaque article est signé en fin d\'article et son auteur est une Person', function (): void {
    $out = built_site()['out'];
    $name = test_config()['author'];
    assert_same('Matthieu KREMER', $name);
    $articles = 0;
    foreach (html_files($out) as $page) {
        $html = read_file_contents($out . '/' . $page);
        $posts = array_values(array_filter(seo_jsonld_blocks($html), static fn(array $b): bool => $b['@type'] === 'BlogPosting'));
        if ($posts === []) {
            assert_true(!str_contains($html, 'class="article-meta article-author"'), "{$page} : signature hors article");
            continue;
        }
        $articles++;
        assert_same('Person', $posts[0]['author']['@type']);
        assert_same($name, $posts[0]['author']['name']);
        assert_same('https://gymleague.fr/a-propos/', $posts[0]['author']['url']);
        assert_same('Organization', $posts[0]['publisher']['@type']);
        assert_contains('<p class="article-meta article-author">Par <a href="/a-propos/" rel="author">' . $name . '</a></p>', $html);
    }
    assert_true($articles > 0, 'aucun article construit');
});

test('seo : une rubrique a un titre dédié, une introduction et ses articles conseillés publiés', function (): void {
    $articles = [['slug' => 'b', 'rubrique' => 'fitness', 'title' => 'Titre <b>'], ['slug' => 'a', 'rubrique' => 'fitness', 'title' => 'Titre A']];
    $rubrique = ['selection' => ['a' => 'Raison A', 'absent' => 'Ignoré', 'b' => 'Raison B']];
    $selection = rubrique_selection($rubrique, $articles);
    assert_same(['/fitness/a/', '/fitness/b/'], array_column($selection, 'url'), 'ordre de la configuration, absent ignoré');
    assert_same([], rubrique_selection([], $articles));

    $html = render_template(dirname(__DIR__) . '/templates', 'rubrique', [
        'config' => [], 'cards' => '<p>carte</p>', 'selection' => $selection,
        'rubrique' => ['label' => 'Fitness', 'description' => 'D', 'intro' => ['Un & deux'], 'app' => ['chemin' => '/muscles/', 'texte' => 'Muscles']],
    ]);
    assert_contains('Un &amp; deux', $html);
    assert_contains('<a href="/fitness/b/">Titre &lt;b&gt;</a>', $html);
    assert_contains('https://app.gymleague.fr/muscles/', $html);
});

test('seo : les rubriques du site tiennent en 60 caractères et ne citent que des articles existants', function (): void {
    $root = dirname(__DIR__);
    $config = require $root . '/config.php';
    foreach ($config['rubriques'] as $key => $rubrique) {
        assert_true(mb_strlen($rubrique['titre_seo']) <= TITLE_SEO_MAX_LENGTH, "{$key} : titre trop long");
        foreach (array_keys($rubrique['selection']) as $slug) {
            assert_true(is_file("{$root}/content/articles/{$key}/{$slug}.html"), "{$key}/{$slug} : article absent");
        }
    }
});

test('seo : chaque couverture SVG publiée a sa version PNG pour og:image', function (): void {
    foreach (glob(dirname(__DIR__) . '/content/images/*/couverture.svg') as $svg) {
        assert_true(is_file(substr($svg, 0, -3) . 'png'), basename(dirname($svg)) . ' : lancer sh tools/couverture_png.sh');
    }
});
