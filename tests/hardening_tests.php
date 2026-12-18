<?php

declare(strict_types=1);

// Tests de durcissement (audit de sécurité) : domaines externes, pages, images raster, slugs,
// SVG volumineux, caractères cachés, liens trompeurs, textes provisoires, documentation.

/** Plan d'un contenu avec une configuration modifiée. */
function plan_with_config(string $content, array $override, array $options = []): array
{
    return plan_site(['project' => PROJECT_DIR, 'content' => $content, 'static' => TEST_NO_STATIC_DIR], $override + test_config(), $options + ['today' => TEST_TODAY]);
}

/** Corps d'article valide dont les sources sont remplacées par $sourcesHtml. */
function body_with_sources(string $sourcesHtml): string
{
    return "<h2>Repères</h2>\n" . str_repeat('<p>' . FILLER_SENTENCE . "</p>\n", 13) . valid_faq() . '<ol class="sources">' . $sourcesHtml . '</ol>';
}

function link_paragraph(string $href, string $text = 'lien'): string
{
    return "<p><a href=\"{$href}\">{$text}</a></p>";
}

function with_forced_strict_rasters(callable $body): void
{
    raster_force_strict(true);
    try {
        $body();
    } finally {
        raster_force_strict(false);
    }
}

// --- MEDIUM 1 : domaines externes ------------------------------------------------------------

test('domaines : un domaine inconnu dans le corps est une erreur bloquante', function (): void {
    $errors = article_plan_errors([], body_with(link_paragraph('https://blog.inconnu.example/x')));
    assert_has_error($errors, 'blog.inconnu.example');
    assert_has_error($errors, 'reviewed_domains');
});

test('domaines : un domaine inconnu dans <ol class="sources"> est une erreur bloquante', function (): void {
    $sources = '<li><a href="https://doi.org/10.1000/a">A</a></li><li><a href="https://source.inconnue.example/b">B</a></li>';
    assert_has_error(article_plan_errors([], body_with_sources($sources)), 'source.inconnue.example');
});

test('domaines : hôte exact ou sous-domaine, casse, point final et port acceptés', function (): void {
    foreach (['https://doi.org/10.1000/x', 'https://DOI.ORG/10.1000/x', 'https://www.who.int/x', 'https://fr.who.int./x', 'https://Who.Int:443/x', 'https://pubmed.ncbi.nlm.nih.gov/1/', 'https://a.b.anses.fr/x'] as $href) {
        assert_no_errors(article_plan_errors([], body_with(link_paragraph($href))));
    }
});

test('domaines : sosies et préfixes rejetés (who.int.evil.example, notwho.int, doi.org.evil.example)', function (): void {
    foreach (['https://who.int.evil.example/', 'https://notwho.int/', 'https://doi.org.evil.example/', 'https://xdoi.org/', 'https://evil.example/who.int', 'https://1.2.3.4/'] as $href) {
        assert_has_error(article_plan_errors([], body_with(link_paragraph($href))), 'reviewed_domains');
    }
});

test('domaines : hôte non ASCII (IDN, homographe) rejeté, même en présence du drapeau', function (): void {
    foreach (['https://wһo.int/x', 'https://bücher.example/x', 'https://dоi.org/x'] as $href) {
        assert_has_error(article_plan_errors([], body_with(link_paragraph($href))), 'non ASCII');
        assert_has_error(article_plan_errors([], body_with(link_paragraph($href)), ['allow_untrusted_domains' => true]), 'non ASCII');
    }
});

test('domaines : un hôte IDN n\'est admis que listé en punycode, et écrit en punycode', function (): void {
    $content = fixture_copy('idn');
    write_test_article($content, 'nouveau', article_text([], body_with(link_paragraph('https://xn--bcher-kva.example/x'))));
    assert_has_error(plan_with_config($content, [])['errors'], 'xn--bcher-kva.example');
    assert_no_errors(plan_with_config($content, ['reviewed_domains' => ['xn--bcher-kva.example']])['errors']);
    write_test_article($content, 'nouveau', article_text([], body_with(link_paragraph('https://bücher.example/x'))));
    assert_has_error(plan_with_config($content, ['reviewed_domains' => ['xn--bcher-kva.example']])['errors'], 'non ASCII');
});

test('domaines : reviewed_domains autorise un domaine relu par un humain (sous-domaines compris)', function (): void {
    $content = fixture_copy('reviewed');
    write_test_article($content, 'nouveau', article_text([], body_with(link_paragraph('https://www.revue.example/x') . link_paragraph('https://autre.example/y'))));
    $errors = plan_with_config($content, ['reviewed_domains' => ['revue.example']])['errors'];
    assert_has_error($errors, 'autre.example');
    assert_same(1, count($errors), 'seul le domaine non relu doit rester en erreur');
});

test('domaines : --allow-untrusted-domains rétrograde en avertissement (option du plan)', function (): void {
    $text = article_text([], body_with(link_paragraph('https://blog.inconnu.example/x')));
    $plan = plan_with_article($text, ['allow_untrusted_domains' => true]);
    assert_no_errors($plan['errors']);
    assert_contains('blog.inconnu.example', implode("\n", $plan['warnings']));
    assert_contains('reviewed_domains', implode("\n", $plan['warnings']));
});

test('domaines : un hôte illisible est toujours une erreur', function (): void {
    $findings = external_domain_findings(scan_tags('<a href="https:///x">x</a><a href="https://a_b.example/">y</a>'), test_config(), true, 'f.html');
    assert_same(2, count($findings['errors']));
    assert_has_error($findings['errors'], 'illisible');
    assert_has_error($findings['errors'], 'invalide');
});

test('domaines : CLI, code 1 par défaut, 0 avec --allow-untrusted-domains', function (): void {
    $content = fixture_copy('cli-domaine');
    write_test_article($content, 'nouveau', article_text([], body_with(link_paragraph('https://blog.inconnu.example/x'))));
    $strict = run_build_cli(['--check', '--content=' . $content]);
    assert_same(1, $strict['code'], $strict['stderr']);
    assert_contains('blog.inconnu.example', $strict['stderr']);
    $relaxed = run_build_cli(['--check', '--allow-untrusted-domains', '--content=' . $content]);
    assert_same(0, $relaxed['code'], $relaxed['stderr']);
    assert_contains('[AVERTISSEMENT]', $relaxed['stderr']);
});

test('domaines : parse_cli_args et usage connaissent --allow-untrusted-domains', function (): void {
    assert_same(false, parse_cli_args([])['allow_untrusted_domains']);
    assert_same(true, parse_cli_args(['--allow-untrusted-domains'])['allow_untrusted_domains']);
    assert_same([], parse_cli_args(['--allow-untrusted-domains'])['unknown']);
    assert_contains('--allow-untrusted-domains', USAGE);
});

test('domaines : config.php fournit reviewed_domains (sous-domaine app) et valide les entrées', function (): void {
    $config = require PROJECT_DIR . '/config.php';
    assert_same(['app.gymleague.fr'], $config['reviewed_domains']);
    assert_no_errors(validate_config($config, 'config.php'));
    assert_has_error(validate_config(['reviewed_domains' => ['Pas Valide']] + $config, 'config.php'), 'reviewed_domains');
    assert_has_error(validate_config(['reviewed_domains' => 'who.int'] + $config, 'config.php'), 'reviewed_domains');
    assert_no_errors(validate_config(['reviewed_domains' => ['xn--bcher-kva.example', 'exemple.fr']] + $config, 'config.php'));
});

// --- MEDIUM 2 : pages ------------------------------------------------------------------------

function page_text(string $body, array $meta = []): string
{
    $meta += ['title' => 'Page de test', 'description' => PAGE_DESCRIPTION];

    return "---\ntitle: {$meta['title']}\ndescription: {$meta['description']}\n---\n{$body}";
}

function plan_with_page(string $slug, string $text, array $options = []): array
{
    $content = fixture_copy('page');
    file_put_contents($content . "/pages/{$slug}.html", $text);

    return plan_content($content, $options);
}

function external_links(int $count, string $host = 'doi.org'): string
{
    return '<p>' . implode(' ', array_map(static fn(int $i): string => "<a href=\"https://{$host}/10.1000/lien-{$i}\">lien {$i}</a>", range(1, $count))) . '</p>';
}

test('pages : un slug absent de footer_pages est refusé', function (): void {
    $errors = plan_with_page('promo', page_text('<p>Offre spéciale.</p>'))['errors'];
    assert_has_error($errors, 'footer_pages');
});

test('pages : plafond de liens externes identique aux articles', function (): void {
    assert_no_errors(plan_with_page('a-propos', page_text(external_links(MAX_EXTERNAL_LINKS)))['errors']);
    assert_has_error(plan_with_page('a-propos', page_text(external_links(MAX_EXTERNAL_LINKS + 1)))['errors'], 'liens externes');
});

test('pages : même politique de domaines que les articles', function (): void {
    $text = page_text(link_paragraph('https://blog.inconnu.example/x'));
    assert_has_error(plan_with_page('a-propos', $text)['errors'], 'reviewed_domains');
    $relaxed = plan_with_page('a-propos', $text, ['allow_untrusted_domains' => true]);
    assert_no_errors($relaxed['errors']);
    assert_contains('blog.inconnu.example', implode("\n", $relaxed['warnings']));
    assert_no_errors(plan_with_page('a-propos', page_text(link_paragraph('https://www.who.int/x')))['errors']);
});

test('pages : aucun lien externe sur les mentions légales', function (): void {
    assert_has_error(plan_with_page('mentions-legales', page_text(link_paragraph('https://www.who.int/x'), ['title' => 'Mentions légales']))['errors'], 'page légale');
    assert_no_errors(plan_with_page('mentions-legales', page_text(link_paragraph('mailto:contact@gymleague.fr') . link_paragraph('/a-propos/'), ['title' => 'Mentions légales']))['errors']);
});

test('pages : description de 120 à 155 caractères comme les articles', function (): void {
    assert_has_error(plan_with_page('a-propos', page_text('<p>x</p>', ['description' => 'Trop courte.']))['errors'], 'longueur');
    assert_has_error(plan_with_page('a-propos', page_text('<p>x</p>', ['description' => str_repeat('a', 156)]))['errors'], 'longueur');
    assert_no_errors(plan_with_page('a-propos', page_text('<p>x</p>', ['description' => str_repeat('a', 120)]))['errors']);
    assert_no_errors(plan_with_page('a-propos', page_text('<p>x</p>', ['description' => str_repeat('a', 155)]))['errors']);
});

test('pages : les deux pages réelles du projet respectent la description de 120 à 155 caractères', function (): void {
    foreach (['a-propos', 'mentions-legales'] as $slug) {
        $doc = parse_document(read_file_contents(PROJECT_DIR . "/content/pages/{$slug}.html"), $slug);
        assert_no_errors(validate_description($doc['meta'], $slug));
    }
});

// --- MEDIUM 3 : images raster ----------------------------------------------------------------

/** Plan d'un article « nouveau » avec les images $images (nom => octets) ajoutées à sa couverture SVG. */
function plan_with_images(array $images, ?string $body = null, array $meta = [], array $options = []): array
{
    $content = fixture_copy('images');
    write_test_article($content, 'nouveau', article_text($meta, $body));
    foreach ($images as $name => $bytes) {
        file_put_contents($content . '/images/nouveau/' . $name, $bytes);
    }

    return plan_content($content, $options);
}

test('images : seules les images référencées sont copiées, les autres donnent un avertissement', function (): void {
    $cover = read_file_contents(FIXTURE_SITE . '/images/squat-technique/couverture.svg');
    $plan = plan_with_images(['orphelin.png' => make_png(16, 9), 'inutile.svg' => $cover]);
    assert_no_errors($plan['errors']);
    assert_true(isset($plan['files']['fitness/nouveau/couverture.svg']), 'couverture non copiée');
    assert_true(!isset($plan['files']['fitness/nouveau/orphelin.png']), 'image non référencée copiée');
    assert_true(!isset($plan['files']['fitness/nouveau/inutile.svg']), 'image non référencée copiée');
    $warnings = implode("\n", $plan['warnings']);
    assert_contains('orphelin.png', $warnings);
    assert_contains('inutile.svg', $warnings);
    assert_contains('non référencée', $warnings);
});

test('images : couverture, <img src> du corps et équivalent og:image sont copiés', function (): void {
    $cover = read_file_contents(FIXTURE_SITE . '/images/squat-technique/couverture.svg');
    $body = body_with('<figure><img src="schema.png" alt="Schéma de progression de test" width="160" height="90"></figure>');
    $plan = plan_with_images(['couverture.png' => make_png(160, 90), 'schema.png' => make_png(160, 90), 'schema.svg' => $cover], $body);
    assert_no_errors($plan['errors']);
    foreach (['couverture.svg', 'couverture.png', 'schema.png'] as $name) {
        assert_true(isset($plan['files']['fitness/nouveau/' . $name]), "{$name} non copiée");
    }
    assert_true(!isset($plan['files']['fitness/nouveau/schema.svg']), 'schema.svg non référencé copié');
});

test('images : un lien interne vers une image non référencée (donc non copiée) est refusé', function (): void {
    $plan = plan_with_images(['orphelin.png' => make_png(16, 9)], body_with('<p><a href="/fitness/nouveau/orphelin.png">image</a></p>'));
    assert_has_error($plan['errors'], 'ne mène vers aucune page');
});

/** PNG de 160x90 avec un chunk tEXt piégé et des octets après IEND. */
function dirty_png(): string
{
    $clean = make_png(160, 90);
    $text = 'Comment' . "\0" . '<script>alert(1)</script>';
    $chunk = pack('N', strlen($text)) . 'tEXt' . $text . pack('N', crc32('tEXt' . $text));

    return substr($clean, 0, -12) . $chunk . substr($clean, -12) . '<html><script>alert(2)</script>';
}

function dirty_jpeg(): string
{
    $clean = make_jpeg(160, 90);
    $comment = '<script>alert(1)</script>';

    return substr($clean, 0, 2) . "\xFF\xFE" . pack('n', strlen($comment) + 2) . $comment . substr($clean, 2) . '<html><script>alert(2)</script>';
}

function dirty_webp(): string
{
    return make_webp(160, 90) . '<html><script>alert(2)</script>';
}

test('images : GD réencode un PNG piégé en fichier propre de mêmes dimensions', function (): void {
    if (raster_backend('png') !== 'gd') {
        return;
    }
    $plan = plan_with_images(['couverture.png' => dirty_png()], null, ['image' => 'couverture.png']);
    assert_no_errors($plan['errors']);
    $out = $plan['files']['fitness/nouveau/couverture.png'];
    assert_not_contains('<script', $out);
    assert_not_contains('<html', $out);
    assert_same(IMAGETYPE_PNG, getimagesizefromstring($out)[2]);
    assert_same([160, 90], array_slice(getimagesizefromstring($out), 0, 2));
    assert_same("\0\0\0\0IEND\xAE\x42\x60\x82", substr($out, -12), 'le PNG doit se terminer exactement à IEND');
});

test('images : GD réencode un JPEG piégé (commentaire, octets après EOI)', function (): void {
    if (raster_backend('jpg') !== 'gd') {
        return;
    }
    $plan = plan_with_images(['couverture.jpg' => dirty_jpeg()], null, ['image' => 'couverture.jpg']);
    assert_no_errors($plan['errors']);
    $out = $plan['files']['fitness/nouveau/couverture.jpg'];
    assert_not_contains('<script', $out);
    assert_not_contains('<html', $out);
    assert_same([160, 90], array_slice(getimagesizefromstring($out), 0, 2));
    assert_same("\xFF\xD9", substr($out, -2));
});

test('images : GD réencode un WebP piégé (octets après la fin RIFF)', function (): void {
    if (raster_backend('webp') !== 'gd') {
        return;
    }
    $plan = plan_with_images(['couverture.webp' => dirty_webp()], null, ['image' => 'couverture.webp']);
    assert_no_errors($plan['errors']);
    $out = $plan['files']['fitness/nouveau/couverture.webp'];
    assert_not_contains('<script', $out);
    assert_same(strlen($out), unpack('V', substr($out, 4, 4))[1] + 8, 'taille RIFF incohérente');
    assert_same([160, 90], array_slice(getimagesizefromstring($out), 0, 2));
});

test('images : le chemin actif est GD quand l\'extension est chargée, sinon la structure stricte', function (): void {
    assert_same(function_exists('imagecreatefromstring') ? 'gd' : 'strict', raster_backend('png'));
    with_forced_strict_rasters(static function (): void {
        assert_same('strict', raster_backend('png'));
        assert_same('strict', raster_backend('jpg'));
        assert_same('strict', raster_backend('webp'));
    });
});

test('images : GD refuse un fichier à en-tête valide mais non décodable', function (): void {
    if (raster_backend('jpg') !== 'gd') {
        return;
    }
    $result = inspect_raster(make_fake_jpeg(160, 90), 'jpg');
    assert_true($result['problems'] !== [], 'JPEG non décodable accepté');
    assert_same(null, $result['clean']);
});

test('images (sans GD) : structures valides acceptées et conservées telles quelles', function (): void {
    with_forced_strict_rasters(static function (): void {
        foreach (['png' => make_png(160, 90), 'jpg' => make_fake_jpeg(160, 90), 'webp' => make_fake_webp(160, 90)] as $extension => $bytes) {
            $result = inspect_raster($bytes, $extension);
            assert_same([], $result['problems'], $extension);
            assert_same($bytes, $result['clean'], $extension);
            assert_same(160 / 90, $result['ratio']);
        }
    });
});

/** PNG sans IDAT (en-tête et fin seulement). */
function png_without_idat(int $width, int $height): string
{
    $chunk = static fn(string $type, string $data): string => pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));

    return "\x89PNG\r\n\x1a\n" . $chunk('IHDR', pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0)) . $chunk('IEND', '');
}

function png_with_extra_chunk(string $text): string
{
    $clean = make_png(160, 90);
    $chunk = pack('N', strlen($text)) . 'tEXt' . $text . pack('N', crc32('tEXt' . $text));

    return substr($clean, 0, -12) . $chunk . substr($clean, -12);
}

test('images (sans GD) : PNG avec octets après IEND, sans IDAT ou à CRC faux refusé', function (): void {
    with_forced_strict_rasters(static function (): void {
        assert_has_error(errors_from_reasons('a.png', 'image', inspect_raster(make_png(160, 90) . "\0", 'png')['problems']), 'IEND');
        assert_has_error(errors_from_reasons('a.png', 'image', inspect_raster(png_without_idat(160, 90), 'png')['problems']), 'IDAT');
        $badCrc = substr(make_png(160, 90), 0, -1) . "\x00";
        assert_true(inspect_raster($badCrc, 'png')['problems'] !== [], 'CRC faux accepté');
        assert_true(inspect_raster(substr(make_png(160, 90), 0, -20), 'png')['problems'] !== [], 'PNG tronqué accepté');
    });
});

test('images (sans GD) : JPEG avec octets après EOI, sans SOS ou tronqué refusé', function (): void {
    with_forced_strict_rasters(static function (): void {
        assert_has_error(errors_from_reasons('a.jpg', 'image', inspect_raster(make_fake_jpeg(160, 90) . "\0", 'jpg')['problems']), 'EOI');
        assert_true(inspect_raster(substr(make_fake_jpeg(160, 90), 0, -2), 'jpg')['problems'] !== [], 'JPEG sans EOI accepté');
        $noScan = substr(make_fake_jpeg(160, 90), 0, strpos(make_fake_jpeg(160, 90), "\xFF\xDA")) . "\xFF\xD9";
        assert_true(inspect_raster($noScan, 'jpg')['problems'] !== [], 'JPEG sans SOS accepté');
    });
});

test('images (sans GD) : WebP dont la taille RIFF + 8 diffère de la taille du fichier refusé', function (): void {
    with_forced_strict_rasters(static function (): void {
        assert_has_error(errors_from_reasons('a.webp', 'image', inspect_raster(make_fake_webp(160, 90) . "\0\0", 'webp')['problems']), 'RIFF');
        assert_has_error(errors_from_reasons('a.webp', 'image', inspect_raster(substr(make_fake_webp(160, 90), 0, -3), 'webp')['problems']), 'RIFF');
    });
});

test('images (sans GD) : <html, <script, <!doctype, <svg refusés partout, sans tenir compte de la casse', function (): void {
    with_forced_strict_rasters(static function (): void {
        foreach (['<html>', '<SCRIPT>', '<!DocType html>', '<SvG '] as $needle) {
            $png = inspect_raster(png_with_extra_chunk('Comment' . "\0" . $needle), 'png');
            assert_true($png['problems'] !== [], "PNG contenant {$needle} accepté");
            assert_same(null, $png['clean']);
            $jpeg = make_fake_jpeg(160, 90);
            $withComment = substr($jpeg, 0, 2) . "\xFF\xFE" . pack('n', strlen($needle) + 2) . $needle . substr($jpeg, 2);
            assert_true(inspect_raster($withComment, 'jpg')['problems'] !== [], "JPEG contenant {$needle} accepté");
        }
    });
});

test('images (sans GD) : taille implausible pour les dimensions déclarées refusée', function (): void {
    with_forced_strict_rasters(static function (): void {
        $result = inspect_raster(make_fake_jpeg(MAX_RASTER_DIMENSION, MAX_RASTER_DIMENSION), 'jpg');
        assert_has_error(errors_from_reasons('a.jpg', 'image', $result['problems']), 'implausible');
        $result = inspect_raster(make_fake_webp(MAX_RASTER_DIMENSION, MAX_RASTER_DIMENSION), 'webp');
        assert_has_error(errors_from_reasons('a.webp', 'image', $result['problems']), 'implausible');
        assert_same([], inspect_raster(make_fake_jpeg(160, 90), 'jpg')['problems']);
    });
});

test('images : dimensions au-delà de 4000x4000 pixels refusées, quel que soit le chemin', function (): void {
    foreach ([false, true] as $strict) {
        raster_force_strict($strict);
        try {
            assert_has_error(errors_from_reasons('a.png', 'image', inspect_raster(make_png(4001, 1), 'png')['problems']), 'dimensions 4001x1');
            assert_same([], inspect_raster(make_png(MAX_RASTER_DIMENSION, 1), 'png')['problems']);
        } finally {
            raster_force_strict(false);
        }
    }
});

// --- LOW 1 : fin de ligne dans un slug ou un nom -----------------------------------------------

test('slug : un saut de ligne final est refusé (modificateur D)', function (): void {
    assert_has_error(validate_slug("mon-slug\n", 'a.html'), 'slug invalide');
    assert_no_errors(validate_slug('mon-slug', 'a.html'));
    assert_same(0, preg_match(SLUG_PATTERN, "ab\n"));
    assert_true(image_file_problem("couverture.png\n") !== null, 'nom d\'image avec saut de ligne accepté');
    assert_same(null, image_file_problem('couverture.png'));
});

test('chemin de sortie : caractères de contrôle refusés', function (): void {
    foreach (["a/b\n/index.html", "a\x01b/index.html", "a\x7f/index.html", "a/\tb.html", "a/b.html\n"] as $path) {
        $threw = false;
        try {
            assert_safe_relative_path($path);
        } catch (RuntimeException) {
            $threw = true;
        }
        assert_true($threw, 'chemin accepté : ' . json_encode($path));
    }
    assert_safe_relative_path('musculation/mon-slug/index.html');
});

// --- LOW 2 : SVG volumineux ------------------------------------------------------------------

test('SVG : 125 000 éléments valides sous la limite de 500 Ko validés en moins de 2 s', function (): void {
    $svg = svg_wrap(str_repeat('<g/>', 125000));
    assert_true(strlen($svg) < SVG_MAX_BYTES, 'SVG de test trop gros');
    $start = hrtime(true);
    $errors = svg_errors($svg);
    $seconds = (hrtime(true) - $start) / 1e9;
    assert_no_errors($errors);
    assert_true($seconds < 2.0, sprintf('validation trop lente : %.2f s', $seconds));
});

test('SVG : 125 000 éléments interdits validés en moins de 2 s, rapport limité à 50 problèmes', function (): void {
    $svg = svg_wrap(str_repeat('<a/>', 125000));
    assert_true(strlen($svg) < SVG_MAX_BYTES, 'SVG de test trop gros');
    $start = hrtime(true);
    $errors = svg_errors($svg);
    $seconds = (hrtime(true) - $start) / 1e9;
    assert_has_error($errors, 'interdit');
    assert_true($seconds < 2.0, sprintf('validation trop lente : %.2f s', $seconds));
    $parsed = parse_svg_document($svg);
    assert_true(count(svg_dom_problems($parsed['dom'])) <= 50, 'plus de 50 problèmes rapportés');
});

// --- LOW 3 : caractères cachés, liens trompeurs, textes provisoires -------------------------------

test('caractères cachés : contrôle, espaces de largeur nulle et bidi refusés dans toutes les métadonnées', function (): void {
    foreach (["\u{202E}", "\u{200B}", "\u{2066}", "\u{200F}", "\x01", "\x7f", "\x1b"] as $char) {
        foreach (['title' => "Titre{$char}piégé", 'image_alt' => "Alt{$char}piégé"] as $key => $value) {
            assert_has_error(article_plan_errors([$key => $value]), 'caractère de contrôle ou invisible');
        }
        $description = 'Description de test, unique, assez longue pour respecter la plage de cent vingt à cent soixante caractères exigée' . $char . ' par le générateur.';
        assert_has_error(article_plan_errors(['description' => $description]), 'caractère de contrôle ou invisible');
    }
    assert_no_errors(article_plan_errors(['title' => "Titre\tavec tabulation"]), 'une tabulation reste admise');
});

test('caractères cachés : refusés dans le corps (articles et pages), tabulation et retour ligne admis', function (): void {
    foreach (["\u{202E}", "\u{200B}", "\u{2069}", "\x01", "\x7f"] as $char) {
        assert_has_error(article_plan_errors([], body_with("<p>Texte{$char}piégé</p>")), 'caractère de contrôle ou invisible');
        assert_has_error(plan_with_page('a-propos', page_text("<p>Texte{$char}piégé</p>"))['errors'], 'caractère de contrôle ou invisible');
    }
    assert_no_errors(article_plan_errors([], body_with("<p>Texte\tavec\ttabulations\r\net lignes</p>")));
});

test('liens trompeurs : texte affichant un domaine différent de celui du lien refusé', function (): void {
    $cases = [
        '<a href="https://who.int/x">pubmed.ncbi.nlm.nih.gov</a>',
        '<a href="https://who.int/x">https://doi.org/10.1000/abc</a>',
        '<a href="https://who.int/x"><strong>www.anses.fr</strong></a>',
        '<a href="/a-propos/">pubmed.ncbi.nlm.nih.gov</a>',
        '<a href="https://who.int/x">Voir sante.fr pour le détail</a>',
        '<a href="https://who.int/x">wһo.int</a>',
        '<a href="https://who.int.doi.org/x">who.int</a>',
    ];
    foreach ($cases as $anchor) {
        assert_has_error(article_plan_errors([], body_with("<p>{$anchor}</p>")), 'texte du lien');
    }
});

test('liens trompeurs : texte cohérent, sans domaine ou DOI accepté', function (): void {
    $cases = [
        '<a href="https://who.int/x">who.int</a>',
        '<a href="https://www.who.int/fr/x">https://www.who.int/fr/page</a>',
        '<a href="https://pubmed.ncbi.nlm.nih.gov/1/">ncbi.nlm.nih.gov</a>',
        '<a href="https://doi.org/10.1249/mss.0b013e3181915670">10.1249/mss.0b013e3181915670</a>',
        '<a href="https://who.int/x">Organisation mondiale de la santé, 2020.</a>',
        '<a href="mailto:contact@gymleague.fr">contact@gymleague.fr</a>',
        '<a href="https://who.int/x">J. Strength Cond. Res., vol. 3.5, e.g. 2018.</a>',
    ];
    foreach ($cases as $anchor) {
        assert_no_errors(article_plan_errors([], body_with("<p>{$anchor}</p>")));
    }
});

test('textes provisoires : détection robuste (balises, entités, espaces, zéro largeur, casse)', function (): void {
    $detected = [
        'TODO', 'ToDo relire', 'TO<b></b>DO', 'T<span>O</span>DO', 'T&#79;DO', 't o d o', 'T  O  D  O', "T\u{200B}ODO", "TO\u{00AD}DO",
        'xxx', 'xxxx', 'XXXXXX ici', 'LOREM', 'Lorem ipsum dolor', 'lorem<i>ipsum</i>', '[à compléter]', '[À COMPLÉTER : nom]',
        '[A COMPLETER]', '[ à  compléter ]', '[source]', '[SOURCE 2]', "[À\nCOMPLÉTER]",
    ];
    foreach ($detected as $text) {
        assert_true(find_placeholders("<p>{$text}</p>") !== [], 'non détecté : ' . json_encode($text));
    }
});

test('textes provisoires : pas de faux positif sur des mots courants', function (): void {
    foreach (['Le mastodonte porte un maillot XXXL.', 'Le XXXe siècle', 'tododo', 'une photo documentaire', 'Votre to do list', 'à compléter plus tard', 'Dolorem', 'les extra-terrestres'] as $text) {
        assert_same([], find_placeholders("<p>{$text}</p>"), 'faux positif : ' . $text);
    }
});

test('textes provisoires : le numéro de ligne reste exact', function (): void {
    $found = find_placeholders("<p>a</p>\n<p>b</p>\n<p>T<b>O</b>DO</p>\n<p>c</p>\n[à compléter]");
    assert_same([3, 5], array_column($found, 'line'));
});

test('textes provisoires : un article contenant T&#79;DO est refusé', function (): void {
    assert_has_error(article_plan_errors([], body_with('<p>T&#79;DO relire</p>')), 'texte provisoire');
    assert_has_error(article_plan_errors(['image_alt' => 'Lorem']), 'texte provisoire');
});

// --- LOW 4 : documentation -------------------------------------------------------------------

test('README : exclusions FTP, en-têtes nginx recommandés et nouvelles options documentés', function (): void {
    $readme = read_file_contents(PROJECT_DIR . '/README.md');
    foreach ([
        '.gymleague-build', 'manifest.json', 'X-Content-Type-Options: nosniff',
        "default-src 'none'; style-src 'unsafe-inline'; sandbox", '--allow-untrusted-domains', 'reviewed_domains',
    ] as $needle) {
        assert_contains($needle, $readme);
    }
});
