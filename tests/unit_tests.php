<?php

declare(strict_types=1);

// Tests unitaires : front matter, métadonnées, temps de lecture, échappement.

const PROJECT_DIR = __DIR__ . '/..';
const TEST_FILE = 'content/articles/musculation/exemple.html';

function test_config(): array
{
    return require PROJECT_DIR . '/config.php';
}

function valid_meta(array $override = []): array
{
    return $override + [
        'title' => 'Combien de protéines par jour ?',
        'description' => 'Repères chiffrés sur les apports en protéines pour la prise de muscle, leur répartition dans la journée et les limites des recommandations.',
        'date' => '2026-12-08',
        'image' => 'couverture.svg',
        'image_alt' => 'Couverture',
    ];
}

function raw_document(array $lines, string $body = '<p>Texte</p>'): string
{
    return "---\n" . implode("\n", $lines) . "\n---\n" . $body . "\n";
}

// --- Front matter ---------------------------------------------------------

test('front matter : document valide, clés et corps extraits', function (): void {
    $raw = raw_document(['title: Mon titre : avec deux-points', 'date: 2026-12-08', 'image_alt: "Entre guillemets"'], "\n<p>Corps</p>");
    $doc = parse_document($raw, TEST_FILE);
    assert_no_errors($doc['errors']);
    assert_same('Mon titre : avec deux-points', $doc['meta']['title']);
    assert_same('Entre guillemets', $doc['meta']['image_alt']);
    assert_same('<p>Corps</p>', $doc['body']);
    assert_same(7, $doc['body_line'], 'ligne du corps');
});

test('front matter : fins de ligne Windows acceptées', function (): void {
    $doc = parse_document("---\r\ntitle: Titre\r\n---\r\n<p>x</p>", TEST_FILE);
    assert_no_errors($doc['errors']);
    assert_same('Titre', $doc['meta']['title']);
});

test('front matter : absent ou non fermé', function (): void {
    assert_has_error(parse_document("<p>sans front matter</p>", TEST_FILE)['errors'], 'doit commencer par');
    assert_has_error(parse_document("---\ntitle: x\n<p>x</p>", TEST_FILE)['errors'], 'fermeture');
});

test('front matter : ligne invalide et clé en double', function (): void {
    $doc = parse_document(raw_document(['pas une clé valeur', 'title: a', 'title: b']), TEST_FILE);
    assert_has_error($doc['errors'], 'ligne invalide');
    assert_has_error($doc['errors'], 'clé en double');
});

test('métadonnées : article valide sans erreur, updated facultatif', function (): void {
    assert_no_errors(validate_article_meta(valid_meta(), TEST_FILE, TEST_TODAY));
    assert_no_errors(validate_article_meta(valid_meta(['updated' => '2026-12-09']), TEST_FILE, TEST_TODAY));
});

test('métadonnées : clé obligatoire manquante, avec nom du champ', function (): void {
    $meta = valid_meta();
    unset($meta['image_alt']);
    $errors = validate_article_meta($meta, TEST_FILE, TEST_TODAY);
    assert_has_error($errors, 'image_alt');
    assert_same(TEST_FILE, $errors[0]['file']);
    assert_has_error(validate_article_meta(valid_meta(['title' => '  ']), TEST_FILE, TEST_TODAY), 'manquante ou vide');
});

test('métadonnées : clé inconnue refusée', function (): void {
    assert_has_error(validate_article_meta(valid_meta(['auteur' => 'x']), TEST_FILE, TEST_TODAY), 'clé inconnue');
});

test('métadonnées : dates invalides (jour inexistant, format, ordre)', function (): void {
    assert_has_error(validate_article_meta(valid_meta(['date' => '2026-02-30']), TEST_FILE, TEST_TODAY), 'date invalide');
    assert_has_error(validate_article_meta(valid_meta(['date' => '08/12/2026']), TEST_FILE, TEST_TODAY), 'date invalide');
    assert_has_error(validate_article_meta(valid_meta(['updated' => '2026-13-01']), TEST_FILE, TEST_TODAY), 'date invalide');
    assert_has_error(validate_article_meta(valid_meta(['updated' => '2026-12-01']), TEST_FILE, TEST_TODAY), 'précède');
});

test('métadonnées : description hors de 120 à 160 caractères', function (): void {
    assert_has_error(validate_article_meta(valid_meta(['description' => 'Trop courte']), TEST_FILE, TEST_TODAY), 'longueur');
    assert_has_error(validate_article_meta(valid_meta(['description' => str_repeat('é', 161)]), TEST_FILE, TEST_TODAY), 'longueur');
});

test('métadonnées : image avec chemin ou extension interdite', function (): void {
    assert_has_error(validate_article_meta(valid_meta(['image' => 'dossier/x.svg']), TEST_FILE, TEST_TODAY), 'nom de fichier invalide');
    assert_has_error(validate_article_meta(valid_meta(['image' => 'photo.gif']), TEST_FILE, TEST_TODAY), 'extension interdite');
});

test('slug : valide et invalides', function (): void {
    foreach (['mon-slug', 'a', 'article-2026', '123'] as $slug) {
        assert_no_errors(validate_slug($slug, TEST_FILE));
    }
    foreach (['Mon-Slug', 'mon_slug', '-debut', 'fin-', 'double--tiret', 'accentué', 'a b', ''] as $slug) {
        assert_has_error(validate_slug($slug, TEST_FILE), 'slug invalide');
    }
});

test('rubrique : connue acceptée, inconnue refusée', function (): void {
    assert_no_errors(validate_rubrique('fitness', test_config(), TEST_FILE));
    assert_has_error(validate_rubrique('cuisine', test_config(), TEST_FILE), 'rubrique inconnue');
});

test('page : seules title et description sont admises', function (): void {
    assert_no_errors(validate_page_meta(['title' => 'T', 'description' => PAGE_DESCRIPTION], 'p.html'));
    assert_has_error(validate_page_meta(['title' => 'T', 'description' => PAGE_DESCRIPTION, 'date' => '2026-12-08'], 'p.html'), 'clé inconnue');
    assert_has_error(validate_page_meta(['title' => 'T'], 'p.html'), 'description');
});

// --- Images et SVG --------------------------------------------------------

test('SVG : sain accepté', function (): void {
    $svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#ff6a13"/></svg>';
    assert_no_errors(validate_svg($svg, 'a.svg'));
});

test('dossier d\'images : extension interdite et SVG piégé détectés', function (): void {
    $dir = make_temp_dir('images');
    file_put_contents($dir . '/ok.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    file_put_contents($dir . '/mauvais.svg', '<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>');
    file_put_contents($dir . '/anim.gif', 'GIF89a');
    file_put_contents($dir . '/.DS_Store', 'ignoré');
    $scan = scan_image_dir($dir, $dir);
    assert_same(['ok.svg'], $scan['files']);
    assert_has_error($scan['errors'], 'extension interdite');
    assert_has_error($scan['errors'], '<script>');
});

test('image de couverture manquante signalée avec fichier et champ', function (): void {
    $images = ['files' => ['couverture.svg'], 'ratios' => ['couverture.svg' => 16 / 9]];
    $errors = cover_errors(['image' => 'absente.svg'], $images, TEST_FILE);
    assert_has_error($errors, 'introuvable');
    assert_same('image', $errors[0]['field']);
    assert_same([], cover_errors(['image' => 'couverture.svg'], $images, TEST_FILE));
});

// --- Temps de lecture, échappement, divers --------------------------------

test('temps de lecture : 230 mots par minute, arrondi au supérieur, minimum 1', function (): void {
    $words = static fn(int $n): string => '<p>' . implode(' ', array_fill(0, $n, 'mot')) . '</p>';
    assert_same(1, reading_minutes('', 230));
    assert_same(1, reading_minutes($words(230), 230));
    assert_same(2, reading_minutes($words(231), 230));
    assert_same(2, reading_minutes($words(460), 230));
    assert_same(3, reading_minutes($words(461), 230));
});

test('temps de lecture : les balises ne comptent pas comme des mots', function (): void {
    assert_same(3, count_words('<p>un</p><p>deux</p><ul><li>trois</li></ul>'));
    assert_same(2, count_words('<p>l&#039;eau&nbsp;claire</p>'));
});

test('échappement : e() neutralise <script> et guillemets', function (): void {
    $escaped = e('<script>alert("x")</script> & \'y\'');
    assert_not_contains('<script', $escaped);
    assert_contains('&lt;script&gt;', $escaped);
    assert_contains('&quot;x&quot;', $escaped);
    assert_contains('&amp;', $escaped);
});

test('échappement : un titre piégé est neutralisé dans le HTML et le JSON-LD', function (): void {
    $config = test_config();
    $evil = 'Pirate <script>alert("x")</script> "guillemets"';
    $article = [
        'slug' => 'pirate', 'rubrique' => 'musculation', 'title' => $evil,
        'description' => 'Description <b>piégée</b> & "citée".', 'date' => '2026-12-08', 'updated' => '2026-12-08',
        'image' => 'couverture.svg', 'image_alt' => 'Alt "piégé" <i>', 'body' => '<p>ok</p>',
        'reading_minutes' => 1, 'internal_links' => [], 'images' => ['couverture.svg'], 'source' => 'x',
    ];
    $env = ['templates' => PROJECT_DIR . '/templates', 'css_version' => 'abc'];
    $html = render_article($article, ['articles' => [$article], 'pages' => []], $config, $env)['html'];

    assert_not_contains('<script>alert', $html);
    assert_contains('<title>Pirate &lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &quot;guillemets&quot; — Gym League</title>', $html);
    assert_contains('content="Description &lt;b&gt;piégée&lt;/b&gt; &amp; &quot;citée&quot;."', $html);
    assert_contains('alt="Alt &quot;piégé&quot; &lt;i&gt;"', $html);
    $hexTag = '\\' . 'u003C';
    assert_contains($hexTag . 'script', $html, 'JSON_HEX_TAG dans le JSON-LD');

    preg_match_all('~<script type="application/ld\+json">(.*?)</script>~s', $html, $blocks);
    assert_same(2, count($blocks[1]));
    $decoded = json_decode($blocks[1][0], true, 512, JSON_THROW_ON_ERROR);
    assert_same($evil, $decoded['headline'], 'le JSON-LD décodé redonne le titre exact');
});

test('JSON-LD : accents et slashes non échappés', function (): void {
    $json = json_ld(['t' => 'é/à']);
    assert_same('{"t":"é/à"}', $json);
});

test('date française : 1er et mois accentués', function (): void {
    assert_same('1er décembre 2026', french_date('2026-12-01'));
    assert_same('8 février 2026', french_date('2026-02-08'));
    assert_same('31 août 2026', french_date('2026-08-31'));
});

test('tri : date décroissante puis slug', function (): void {
    $sorted = sort_newest_first([
        ['date' => '2026-01-01', 'slug' => 'b'], ['date' => '2026-02-01', 'slug' => 'z'], ['date' => '2026-01-01', 'slug' => 'a'],
    ]);
    assert_same(['z', 'a', 'b'], array_column($sorted, 'slug'));
});

test('sitemap et robots : format attendu', function (): void {
    $config = test_config();
    $xml = build_sitemap([['loc' => 'https://gymleague.fr/a&b/', 'lastmod' => '2026-12-08'], ['loc' => 'https://gymleague.fr/', 'lastmod' => null]]);
    assert_contains('<loc>https://gymleague.fr/a&amp;b/</loc>', $xml);
    assert_contains('<lastmod>2026-12-08</lastmod>', $xml);
    assert_same("User-agent: *\nAllow: /\nSitemap: https://gymleague.fr/sitemap.xml\n", build_robots($config));
});

test('manifeste : sha1 et taille de chaque fichier, trié', function (): void {
    $manifest = json_decode(build_manifest(['b.txt' => 'bb', 'a.txt' => 'a']), true, 512, JSON_THROW_ON_ERROR);
    assert_same(['a.txt', 'b.txt'], array_column($manifest['files'], 'path'));
    assert_same(sha1('bb'), $manifest['files'][1]['sha1']);
    assert_same(2, $manifest['files'][1]['size']);
});

test('sortie : dossier de sortie dangereux refusé', function (): void {
    foreach ([PROJECT_DIR, dirname((string) realpath(PROJECT_DIR)), PROJECT_DIR . '/src', '/'] as $dangerous) {
        $threw = false;
        try {
            assert_safe_output_dir($dangerous, PROJECT_DIR, PROJECT_DIR . '/content');
        } catch (RuntimeException) {
            $threw = true;
        }
        assert_true($threw, "{$dangerous} ne doit pas être accepté comme sortie");
    }
});

test('sortie : chemins relatifs dangereux refusés', function (): void {
    foreach (['../x', '/abs', 'a//b', 'a/./b', ''] as $path) {
        $threw = false;
        try {
            assert_safe_relative_path($path);
        } catch (RuntimeException) {
            $threw = true;
        }
        assert_true($threw, "chemin « {$path} » devrait être refusé");
    }
});

test('sortie : seuls dist/ et tests/.tmp/ sont admis à l\'intérieur du projet, jamais dans le contenu', function (): void {
    $project = (string) realpath(PROJECT_DIR);
    assert_true(output_conflicts_with($project . '/src', $project), 'src/ doit être refusé');
    assert_true(output_conflicts_with($project . '/dist2', $project), 'dist2 doit être refusé');
    assert_true(!output_conflicts_with($project . '/dist', $project), 'dist/ doit être admis');
    assert_true(!output_conflicts_with($project . '/tests/.tmp/x', $project), 'tests/.tmp/x doit être admis');
    assert_true(output_conflicts_with($project . '/content/dist', $project . '/content', true), 'dans le contenu : refusé');
    assert_true(!output_conflicts_with('/ailleurs/site', $project), 'dossier extérieur admis');
});
