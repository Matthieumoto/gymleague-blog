<?php

declare(strict_types=1);

// Tests de qualité éditoriale : front matter, dates, structure d'article, corps HTML, couverture, liens.

/** Plan d'un contenu de fixtures auquel on ajoute l'article $text (slug « nouveau »). */
function plan_with_article(string $text, array $options = [], ?callable $setup = null): array
{
    $content = fixture_copy('qualite');
    write_test_article($content, 'nouveau', $text);
    if ($setup !== null) {
        $setup($content);
    }

    return plan_content($content, $options);
}

function article_plan_errors(array $meta = [], ?string $body = null, array $options = []): array
{
    return plan_with_article(article_text($meta, $body), $options)['errors'];
}

function body_with(string $html): string
{
    return valid_body($html);
}

// --- 7 : taille maximale ---------------------------------------------------------------------

test('taille : HTML de contenu de plus de 2 Mo refusé proprement (erreur de validation, pas de fatale)', function (): void {
    $text = article_text([], valid_body() . '<p>' . str_repeat('a ', MAX_TEXT_FILE_BYTES) . '</p>');
    $errors = article_plan_errors([], substr($text, strpos($text, "<h2>")));
    assert_has_error($errors, 'trop volumineux');
    assert_same(true, count($errors) <= 2, 'une seule erreur claire attendue');
});

test('taille : corps à des dizaines de milliers de balises refusé sans épuiser la mémoire', function (): void {
    assert_has_error(body_errors(str_repeat('<p>', MAX_BODY_TAGS + 1)), 'trop de balises');
    $errors = body_errors('<p ' . str_repeat('a="b" ', 100000) . '>x</p>');
    assert_true(count($errors) >= 1, 'attributs pathologiques acceptés');
});

// --- 8 : textes provisoires ------------------------------------------------------------------

test('provisoire : [À COMPLÉTER, TODO, lorem ipsum, [SOURCE, XXX refusés (casse indifférente)', function (): void {
    foreach (['[À COMPLÉTER : nom]', '[à compléter]', 'TODO relire', 'todo', 'Lorem   Ipsum dolor', '[source à ajouter]', '[SOURCE 2]', 'XXX', 'xxx ici'] as $marker) {
        assert_has_error(article_plan_errors([], body_with("<p>{$marker}</p>")), 'texte provisoire');
    }
    assert_has_error(article_plan_errors(['image_alt' => 'TODO alt']), 'texte provisoire');
});

test('provisoire : mots courants sans faux positif (mastodonte, XXXL)', function (): void {
    assert_no_errors(article_plan_errors([], body_with('<p>Le mastodonte porte un maillot XXXL.</p>')));
});

test('provisoire : --allow-placeholders les transforme en avertissements ; pages concernées aussi', function (): void {
    $text = article_text([], body_with('<p>TODO compléter</p>'));
    $plan = plan_with_article($text, ['allow_placeholders' => true]);
    assert_no_errors($plan['errors']);
    assert_true(count(array_filter($plan['warnings'], static fn(string $w): bool => str_contains($w, 'texte provisoire'))) === 1);
    $page = plan_with_article(article_text(), [], static function (string $content): void {
        file_put_contents($content . '/pages/mentions-legales.html', "---\ntitle: Mentions légales\ndescription: " . PAGE_DESCRIPTION . "\n---\n<p>[À COMPLÉTER : éditeur]</p>");
    });
    assert_has_error($page['errors'], 'texte provisoire');
    $allowed = plan_with_article(article_text(), ['allow_placeholders' => true], static function (string $content): void {
        file_put_contents($content . '/pages/mentions-legales.html', "---\ntitle: Mentions légales\ndescription: " . PAGE_DESCRIPTION . "\n---\n<p>[À COMPLÉTER : éditeur]</p>");
    });
    assert_no_errors($allowed['errors']);
});

test('provisoire : --allow-placeholders accepté par le CLI, refusé sans le drapeau', function (): void {
    $content = fixture_copy('cli-prov');
    file_put_contents($content . '/pages/a-propos.html', "---\ntitle: À propos\ndescription: " . PAGE_DESCRIPTION . "\n---\n<p>XXX</p>");
    $strict = run_build_cli(['--check', '--content=' . $content]);
    assert_same(1, $strict['code']);
    assert_contains('texte provisoire', $strict['stderr']);
    assert_same(0, run_build_cli(['--check', '--allow-placeholders', '--content=' . $content])['code']);
});

// --- 9 : dates -------------------------------------------------------------------------------

test('dates : postérieures à aujourd\'hui + 1 jour refusées, horloge injectable', function (): void {
    assert_has_error(article_plan_errors(['date' => '2099-01-01']), 'date dans le futur');
    assert_has_error(article_plan_errors(['date' => '2026-12-01', 'updated' => '2099-01-01']), 'date dans le futur');
    assert_no_errors(article_plan_errors(['date' => '2026-12-09']), 'demain est admis');
    assert_has_error(article_plan_errors(['date' => '2026-12-10']), 'date dans le futur');
    assert_no_errors(article_plan_errors(['date' => '2026-12-10'], null, ['today' => '2026-12-09']), 'avec une autre horloge');
});

test('dates : updated antérieure à date refusée', function (): void {
    assert_has_error(article_plan_errors(['date' => '2026-12-05', 'updated' => '2026-12-04']), 'précède');
});

test('dates : le CLI refuse une date 2099 (horloge réelle)', function (): void {
    $content = fixture_copy('cli-date');
    write_test_article($content, 'futur', article_text(['date' => '2099-01-01']));
    $result = run_build_cli(['--check', '--content=' . $content]);
    assert_same(1, $result['code']);
    assert_contains('date dans le futur', $result['stderr']);
});

// --- 10 : structure d'un article -------------------------------------------------------------

test('article : sources, mots et intertitre exigés', function (): void {
    $noSources = '<h2>T</h2>' . str_repeat('<p>' . FILLER_SENTENCE . '</p>', 13);
    assert_has_error(article_plan_errors([], $noSources), 'source(s)');
    $oneSource = $noSources . '<ol class="sources"><li><a href="https://doi.org/10.1000/a">A</a></li></ol>';
    assert_has_error(article_plan_errors([], $oneSource), '1 source(s)');
    $noLink = $noSources . '<ol class="sources"><li>A</li><li><a href="/musculation/">interne</a></li></ol>';
    assert_has_error(article_plan_errors([], $noLink), '0 source(s)');
    $ordinaryList = $noSources . '<ol><li><a href="https://doi.org/10.1000/a">A</a></li><li><a href="https://doi.org/10.1000/b">B</a></li></ol>';
    assert_has_error(article_plan_errors([], $ordinaryList), 'source(s)');
    $short = '<h2>T</h2><p>Trop court.</p><ol class="sources"><li><a href="https://doi.org/10.1000/a">A</a></li><li><a href="https://doi.org/10.1000/b">B</a></li></ol>';
    assert_has_error(article_plan_errors([], $short), 'mots hors balises');
    $noH2 = str_replace(['<h2>', '</h2>'], ['<h3>', '</h3>'], str_replace(valid_faq(), '', valid_body()));
    assert_has_error(article_plan_errors([], $noH2), 'intertitre <h2>');
});

test('article : un article conforme est accepté (2 sources, 300+ mots, h2)', function (): void {
    assert_no_errors(article_plan_errors());
});

test('article : seuils nommés', function (): void {
    assert_same([300, 2, 1, 20], [MIN_ARTICLE_WORDS, MIN_SOURCES, MIN_ARTICLE_H2, MAX_EXTERNAL_LINKS]);
});

// --- 6 : liens externes ----------------------------------------------------------------------

function links_paragraph(int $count): string
{
    $links = array_map(static fn(int $i): string => "<a href=\"https://doi.org/10.1000/lien-{$i}\">lien {$i}</a>", range(1, $count));

    return '<p>' . implode(' ', $links) . '</p>';
}

test('liens externes : au plus 20 par article (les sources comptent)', function (): void {
    assert_no_errors(article_plan_errors([], body_with(links_paragraph(MAX_EXTERNAL_LINKS - 2))));
    assert_has_error(article_plan_errors([], body_with(links_paragraph(MAX_EXTERNAL_LINKS - 1))), 'liens externes');
});

test('liens externes : avec --allow-untrusted-domains, un avertissement liste les domaines hors des listes', function (): void {
    $body = body_with('<p><a href="https://www.who.int/x">OMS</a> <a href="https://doi.org/10.1000/x">DOI</a> <a href="https://pubmed.ncbi.nlm.nih.gov/1/">PubMed</a> <a href="https://blog.inconnu.example/x">blog</a> <a href="https://autre.example/y">autre</a></p>');
    $plan = plan_with_article(article_text([], $body), ['allow_untrusted_domains' => true]);
    assert_no_errors($plan['errors']);
    $warnings = implode("\n", $plan['warnings']);
    assert_contains('nouveau.html : domaines externes hors de trusted_source_domains et de reviewed_domains (--allow-untrusted-domains) : autre.example, blog.inconnu.example', $warnings);
    assert_not_contains('who.int', $warnings);
    assert_not_contains('doi.org', $warnings);
});

test('liens externes : config.php liste les domaines de confiance attendus', function (): void {
    $domains = test_config()['trusted_source_domains'];
    assert_same(17, count($domains));
    foreach (['pubmed.ncbi.nlm.nih.gov', 'doi.org', 'strengthlog.com'] as $domain) {
        assert_true(in_array($domain, $domains, true), $domain);
    }
    $config = ['trusted_source_domains' => ['Pas Valide']] + test_config();
    assert_has_error(validate_config($config, 'config.php'), 'domaine invalide');
});

test('liens externes : rel nofollow noopener noreferrer sur tous, rel existant complété', function (): void {
    $out = transform_body('<a href="https://doi.org/x">e</a><a href="http://doi.org/y" rel="author">f</a><a href="/interne/">i</a>', 'https://gymleague.fr');
    assert_contains('<a href="https://doi.org/x" rel="nofollow noopener noreferrer">', $out);
    assert_contains('rel="author nofollow noopener noreferrer"', $out);
    assert_contains('<a href="/interne/">', $out);
});

// --- 11 : front matter -----------------------------------------------------------------------

test('front matter : guillemets retirés seulement s\'ils entourent toute la valeur', function (): void {
    $title = static fn(string $value): string => parse_document(raw_document(["title: {$value}"]), TEST_FILE)['meta']['title'];
    assert_same('Squat', $title('"Squat"'));
    assert_same("'L'effort", $title("'L'effort"));
    assert_same('"Squat" vs "Deadlift"', $title('"Squat" vs "Deadlift"'));
    assert_same("'a' et 'b'", $title("'a' et 'b'"));
    assert_same('"seul', $title('"seul'));
    assert_same('"', $title('"'));
    assert_same('Dit "oui"', $title('Dit "oui"'));
});

test('front matter : titre à guillemets multiples conservé jusque dans la page', function (): void {
    $plan = plan_with_article(article_text(['title' => '"Squat" vs "Deadlift"']));
    assert_no_errors($plan['errors']);
    $titles = array_column($plan['site']['articles'], 'title');
    assert_true(in_array('"Squat" vs "Deadlift"', $titles, true), 'titre altéré');
});

test('front matter : entités &…; refusées dans les métadonnées', function (): void {
    foreach (['title' => 'Force &amp; masse', 'image_alt' => 'a &#233; b', 'description' => str_repeat('x', 130) . ' &eacute;'] as $key => $value) {
        assert_has_error(article_plan_errors([$key => $value]), 'entité HTML');
    }
    assert_no_errors(article_plan_errors(['title' => 'Force & masse']), 'un & isolé reste admis');
});

// --- 12 : liens absolus vers le site -----------------------------------------------------------

test('liens absolus vers gymleague.fr refusés avec « utiliser /chemin/ » (décision : refus)', function (): void {
    foreach (['https://gymleague.fr/a-propos/', 'http://gymleague.fr/', 'https://www.gymleague.fr/a-propos/', 'https://GymLeague.fr./x/', 'https://gymleague.fr:443/x/', 'https://gymleague&#46;fr/x/'] as $href) {
        $errors = article_plan_errors([], body_with("<p><a href=\"{$href}\">x</a></p>"));
        assert_has_error($errors, 'utiliser le chemin /rubrique/slug/');
    }
    assert_no_errors(article_plan_errors([], body_with('<p><a href="https://gymleague.fr.doi.org/10.1000/x">autre domaine</a> <a href="/a-propos/">interne</a></p>')));
});

test('liens : antislash et identifiants dans l\'URL refusés', function (): void {
    assert_has_error(article_plan_errors([], body_with('<p><a href="/\\evil.example">x</a></p>')), 'antislash');
    assert_has_error(article_plan_errors([], body_with('<p><a href="https://gymleague.fr@evil.example/">x</a></p>')), 'identifiants');
});

// --- 13 : structure du corps HTML --------------------------------------------------------------

test('structure : parents obligatoires (li, tr, th/td, figcaption)', function (): void {
    $cases = [
        '<li>orphelin</li>' => '<li> doit être directement dans',
        '<p><li>x</li></p>' => '<li> doit être directement dans',
        '<table><td>x</td></table>' => '<td> doit être directement dans',
        '<tr><td>x</td></tr>' => '<tr> doit être directement dans',
        '<ul><tr><td>x</td></tr></ul>' => '<tr> doit être directement dans',
        '<div>' => 'balise interdite',
        '<figcaption>x</figcaption>' => '<figcaption> doit être directement dans',
        '<blockquote><li>x</li></blockquote>' => '<li> doit être directement dans',
    ];
    foreach ($cases as $html => $needle) {
        assert_has_error(body_errors($html), $needle);
    }
    assert_no_errors(body_errors('<ul><li>a</li></ul><ol><li>b</li></ol><table><thead><tr><th>h</th></tr></thead><tbody><tr><td>c</td></tr></tbody></table><figure><figcaption>l</figcaption></figure>'));
});

test('structure : bloc dans un paragraphe ou un élément en ligne, <a> dans <a>', function (): void {
    assert_has_error(body_errors('<p>a <p>b</p></p>'), 'bloc <p> interdit dans <p>');
    assert_has_error(body_errors('<p><strong><p>x</p></strong></p>'), 'bloc <p> interdit dans');
    assert_has_error(body_errors('<a href="/x/"><ul><li>a</li></ul></a>'), 'bloc <ul> interdit dans <a>');
    assert_has_error(body_errors('<h2><table><tr><td>x</td></tr></table></h2>'), 'bloc <table> interdit dans <h2>');
    assert_has_error(body_errors('<p><figure><figcaption>x</figcaption></figure></p>'), 'bloc <figure> interdit dans <p>');
    assert_has_error(body_errors('<p><a href="/a/">x<a href="/b/">y</a></a></p>'), '<a> interdit dans un autre <a>');
    assert_no_errors(body_errors('<blockquote><p>a</p></blockquote><ul><li><p>b</p></li></ul>'));
});

test('structure : id au format [a-z0-9-]+, unique, sans préfixe gl-', function (): void {
    assert_no_errors(body_errors('<h2 id="a-1">x</h2><h3 id="b">y</h3>'));
    assert_has_error(body_errors('<h2 id="a">x</h2><h3 id="a">y</h3>'), 'en double');
    assert_has_error(body_errors('<h2 id="gl-contenu">x</h2>'), 'préfixe « gl- » est réservé');
    assert_has_error(body_errors('<h2 id="gl-meme-rubrique">x</h2>'), 'préfixe « gl- » est réservé');
    foreach (['Majuscule', 'sous_tiret', 'avec espace', 'accentué', ''] as $id) {
        assert_has_error(body_errors("<h2 id=\"{$id}\">x</h2>"), 'invalide');
    }
});

test('structure : ancres href="#x" vers un id existant du corps', function (): void {
    assert_no_errors(body_errors('<h2 id="cible">x</h2><p><a href="#cible">voir</a></p>'));
    assert_has_error(body_errors('<p><a href="#absente">voir</a></p>'), 'sans id correspondant');
    assert_has_error(body_errors('<p><a href="#">voir</a></p>'), 'sans id correspondant');
    assert_has_error(body_errors('<h2 id="a">x</h2><p><a href="#A">voir</a></p>'), 'sans id correspondant');
});

test('structure : start, colspan, rowspan numériques', function (): void {
    assert_no_errors(body_errors('<ol start="3"><li>a</li></ol><table><tr><td colspan="2" rowspan="1">x</td></tr></table>'));
    foreach (['<ol start="x"><li>a</li></ol>', '<table><tr><td colspan="2a">x</td></tr></table>', '<table><tr><th rowspan="-1">x</th></tr></table>', '<table><tr><td colspan="">x</td></tr></table>'] as $html) {
        assert_has_error(body_errors($html), 'nombre entier');
    }
});

test('structure : fixtures d\'intégration - id dupliqué refusé dans un article complet', function (): void {
    $errors = article_plan_errors([], body_with('<h2 id="x">a</h2><h2 id="x">b</h2>'));
    assert_has_error($errors, 'en double');
});

// --- 14 : couverture --------------------------------------------------------------------------

function cover_plan(callable $arrange, array $meta = []): array
{
    return plan_with_article(article_text($meta), [], static function (string $content) use ($arrange): void {
        $arrange($content . '/images/nouveau');
    });
}

test('couverture : ratio 16/9 exigé (SVG par viewBox, tolérance 1 %)', function (): void {
    assert_no_errors(cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.svg', str_replace('160 90', '1600 900', svg_wrap('<rect/>'))))['errors']);
    assert_no_errors(cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.svg', str_replace('160 90', '1610 900', svg_wrap('<rect/>'))))['errors'], 'dans la tolérance');
    assert_has_error(cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.svg', str_replace('160 90', '1200 900', svg_wrap('<rect/>'))))['errors'], '16/9 exigé');
    assert_has_error(cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.svg', str_replace('160 90', '1700 900', svg_wrap('<rect/>'))))['errors'], '16/9 exigé');
    assert_has_error(cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.svg', str_replace(' viewBox="0 0 160 90"', '', svg_wrap('<rect/>'))))['errors'], 'indéterminable');
});

test('couverture : ratio 16/9 exigé pour une image raster (dimensions réelles)', function (): void {
    $meta = ['image' => 'couverture.png'];
    $ok = cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.png', make_png(320, 180)), $meta);
    assert_no_errors($ok['errors']);
    $index = array_search('nouveau', array_column($ok['site']['articles'], 'slug'), true);
    assert_same('couverture.png', $ok['site']['articles'][$index]['og_image']);
    $bad = cover_plan(static fn(string $dir) => file_put_contents($dir . '/couverture.png', make_png(400, 300)), $meta);
    assert_has_error($bad['errors'], '16/9 exigé');
});

test('couverture : og:image et JSON-LD n\'utilisent jamais un SVG (raster de même nom si présent, sinon omission + avertissement)', function (): void {
    $config = test_config();
    $article = ['slug' => 's', 'rubrique' => 'fitness', 'image' => 'couverture.svg', 'og_image' => null, 'title' => 't', 'description' => 'd', 'date' => '2026-12-01', 'updated' => '2026-12-01'];
    assert_same(null, article_og_image_url($config, $article));
    assert_same(false, array_key_exists('image', jsonld_article($config, $article)), 'image JSON-LD omise');
    assert_same('https://gymleague.fr/fitness/s/couverture.png', article_og_image_url($config, ['og_image' => 'couverture.png'] + $article));
    assert_same('couverture.png', og_image_file('couverture.svg', ['couverture.svg', 'couverture.png', 'couverture.jpg']));
    assert_same('couverture.jpg', og_image_file('couverture.svg', ['couverture.svg', 'couverture.jpg', 'couverture.webp']));
    assert_same('couverture.webp', og_image_file('couverture.svg', ['couverture.webp']));
    assert_same(null, og_image_file('couverture.svg', ['couverture.svg', 'autre.png']));
    assert_same('photo.webp', og_image_file('photo.webp', ['photo.webp']));
});

test('couverture : SVG sans raster -> og:image par défaut, JSON-LD sans image, avertissement', function (): void {
    $plan = plan_with_article(article_text());
    assert_no_errors($plan['errors']);
    $warnings = implode("\n", $plan['warnings']);
    assert_contains('nouveau.html : couverture SVG sans équivalent raster', $warnings);
    $out = make_temp_dir('og-omis') . '/site';
    write_site($plan['files'], $out);
    $html = read_file_contents($out . '/fitness/nouveau/index.html');
    assert_contains('<meta property="og:image" content="https://gymleague.fr/assets/og-default.png">', $html);
    preg_match_all('~<script type="application/ld\+json">(.*?)</script>~s', $html, $blocks);
    $article = json_decode($blocks[1][0], true, 512, JSON_THROW_ON_ERROR);
    assert_same(false, array_key_exists('image', $article));
    $withRaster = read_file_contents(built_site()['out'] . '/musculation/proteines-par-jour/index.html');
    assert_contains('<meta property="og:image" content="https://gymleague.fr/musculation/proteines-par-jour/couverture.png">', $withRaster);
});

// --- 15 : titres et descriptions ---------------------------------------------------------------

test('titre de plus de 60 caractères refusé (mb_strlen), 60 admis', function (): void {
    assert_has_error(article_plan_errors(['title' => str_repeat('é', 61)]), 'maximum 60');
    assert_no_errors(article_plan_errors(['title' => str_repeat('é', 60)]));
    $pageErrors = validate_page_meta(['title' => str_repeat('a', 61), 'description' => 'D'], 'p.html');
    assert_has_error($pageErrors, 'maximum 60');
});

test('descriptions identiques entre articles refusées', function (): void {
    $description = 'Description de test, unique, assez longue pour respecter la plage de cent vingt à cent soixante caractères exigée par le générateur de site statique.';
    $plan = plan_with_article(article_text(['title' => 'Premier']), [], static function (string $content) use ($description): void {
        write_test_article($content, 'second', article_text(['title' => 'Second', 'description' => $description]));
    });
    assert_has_error($plan['errors'], 'description déjà utilisée');
});

// --- 16 : assets ------------------------------------------------------------------------------

test('assets : style.css et favicon.svg obligatoires, chemins connus issus des fichiers collectés', function (): void {
    $dir = make_temp_dir('assets');
    $empty = collect_assets($dir);
    assert_has_error($empty['errors'], 'obligatoire absent');
    assert_same(2, count($empty['errors']));
    file_put_contents($dir . '/style.css', 'a{}');
    file_put_contents($dir . '/extra.css', 'b{}');
    $partial = collect_assets($dir);
    assert_same(1, count($partial['errors']));
    assert_same(['assets/extra.css', 'assets/style.css'], array_keys($partial['files']));
    $article = ['slug' => 'a', 'rubrique' => 'fitness', 'images' => [], 'internal_links' => ['/assets/extra.css', '/assets/favicon.svg'], 'source' => 'a.html'];
    $errors = validate_internal_links([$article], [], test_config(), ['/assets/extra.css', '/assets/style.css']);
    assert_same(1, count($errors));
    assert_has_error($errors, '/assets/favicon.svg');
});

test('assets : un lien symbolique dans assets/ est refusé', function (): void {
    $dir = make_temp_dir('assets-link');
    file_put_contents($dir . '/style.css', 'a{}');
    file_put_contents($dir . '/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    symlink($dir . '/style.css', $dir . '/lien.css');
    assert_has_error(collect_assets($dir)['errors'], 'lien symbolique');
});
