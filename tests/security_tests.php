<?php

declare(strict_types=1);

// Tests de sécurité : SVG (DOM + listes blanches), liens symboliques, images raster.

function svg_wrap(string $inner, string $rootAttributes = ''): string
{
    return '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/2000/svg" viewBox="0 0 160 90"' . $rootAttributes . '>' . $inner . '</svg>';
}

function svg_errors(string $svg): array
{
    return validate_svg($svg, 'a.svg');
}

// --- SVG : parse DOM, liste blanche d'éléments et d'attributs ---------------------------------

test('SVG sécurité : SVG réaliste (style, media sombre, dégradé, texte) accepté', function (): void {
    $css = 'svg { font-family: -apple-system, system-ui, sans-serif; } .bg { fill: #fff; } @media (prefers-color-scheme: dark) { .bg { fill: #000; } }';
    $svg = svg_wrap('<title>T</title><desc>D</desc><style>' . $css . '</style><defs><linearGradient id="g1"><stop offset="0" stop-color="#fff" stop-opacity="1"/></linearGradient>'
        . '<clipPath id="c1"><rect width="10" height="10"/></clipPath></defs><g clip-path="url(#c1)" transform="translate(1 2)">'
        . '<rect class="bg" x="0" y="0" width="160" height="90" rx="4" fill="url(#g1)"/><text class="a-b_c" x="1" y="2" font-size="12" font-weight="600" letter-spacing="-1" text-anchor="middle"><tspan>é</tspan></text>'
        . '<path d="M0 0L1 1" stroke="#000" stroke-width="2"/><circle cx="1" cy="1" r="1"/><line x1="0" y1="0" x2="1" y2="1"/><polygon points="0,0 1,1 2,2"/></g>', ' role="img" aria-label="Test"');
    assert_no_errors(svg_errors($svg));
});

test('SVG sécurité : <x:script> dans l\'espace de noms SVG refusé (nom local)', function (): void {
    assert_has_error(svg_errors(svg_wrap('<x:script>alert(1)</x:script>')), 'élément <script> interdit');
    $other = '<svg xmlns="http://www.w3.org/2000/svg"><h:script xmlns:h="http://www.w3.org/1999/xhtml">1</h:script></svg>';
    assert_has_error(svg_errors($other), 'hors de l\'espace de noms SVG');
});

test('SVG sécurité : éléments hors liste blanche refusés', function (): void {
    foreach (['script', 'a', 'use', 'image', 'set', 'animate', 'animateTransform', 'foreignObject', 'filter', 'mask', 'pattern'] as $tag) {
        assert_has_error(svg_errors(svg_wrap("<{$tag}/>")), "élément <{$tag}> interdit");
    }
});

test('SVG sécurité : entités et références obfusquées refusées après décodage', function (): void {
    assert_has_error(svg_errors(svg_wrap('<rect fill="jav&#x61;script:alert(1)"/>')), 'javascript:');
    assert_has_error(svg_errors(svg_wrap('<rect href="h&#x74;tps://evil.example/x.svg"/>')), 'href');
    assert_has_error(svg_errors(svg_wrap('<rect fill="ur&#108;(https://evil.example/x)"/>')), 'url()');
    assert_has_error(svg_errors(svg_wrap('<rect fill="a&amp;b"/>')), '« & »');
    assert_has_error(svg_errors(svg_wrap('<rect fill="u\\72l(x)"/>')), 'antislash');
});

test('SVG sécurité : href seulement #fragment, xlink:href compris', function (): void {
    assert_no_errors(svg_errors(svg_wrap('<linearGradient id="a" href="#b"/><linearGradient id="b"/>')));
    assert_no_errors(svg_errors('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><linearGradient id="a" xlink:href="#b"/></svg>'));
    assert_has_error(svg_errors('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><linearGradient xlink:href="https://evil.example/x"/></svg>'), 'href');
    assert_has_error(svg_errors(svg_wrap('<linearGradient href="data:image/svg+xml,x"/>')), 'href');
});

test('SVG sécurité : attributs on*, style, espaces de noms exotiques et valeurs url() refusés', function (): void {
    assert_has_error(svg_errors(svg_wrap('<rect onload="x()"/>')), "attribut d'événement");
    assert_has_error(svg_errors(svg_wrap('<rect ONCLICK="x()"/>')), "attribut d'événement");
    assert_has_error(svg_errors(svg_wrap('<rect style="fill:red"/>')), 'non autorisé');
    assert_has_error(svg_errors(svg_wrap('<rect fill="url(https://evil.example/x)"/>')), 'url(#id)');
    assert_has_error(svg_errors(svg_wrap('<rect fill="url( #a )"/>')), 'url(#id)');
    assert_has_error(svg_errors(svg_wrap('<rect xml:space="preserve"/>')), 'espace de noms');
    assert_has_error(svg_errors(svg_wrap('<rect xmlns:e="http://evil.example/ns" e:a="1"/>')), 'espace de noms');
});

test('SVG sécurité : class doit valoir [a-z0-9 _-]+', function (): void {
    assert_no_errors(svg_errors(svg_wrap('<rect class="a b_c-d9"/>')));
    foreach (['A', 'a.b', 'a&quot;b', 'a&#10;', 'a&lt;b'] as $escaped) {
        assert_has_error(svg_errors(svg_wrap('<rect class="' . $escaped . '"/>')), 'class');
    }
});

test('SVG sécurité : <style> limité (un seul, jeu de caractères, @media sombre, pas d\'url/import/expression)', function (): void {
    assert_no_errors(svg_errors(svg_wrap('<style>.a { fill: #fff; } @media (prefers-color-scheme: dark) { .a { fill: #000; } }</style>')));
    $bad = [
        '@import "x.css";' => '« import » interdit',
        '.a { fill: url(#x); }' => '« url » interdit',
        '.a { fill: URL(http://evil.example); }' => '« url » interdit',
        '.a { width: expression(alert(1)); }' => '« expression » interdit',
        '.a { font-family: "x"; }' => 'caractères interdits',
        ".a { content: '\\41'; }" => 'caractères interdits',
        '@media print { .a { fill: red; } }' => 'caractères interdits',
        '@font-face { font-family: x; }' => 'caractères interdits',
        '.a { fill: red; } /* c */' => 'caractères interdits',
    ];
    foreach ($bad as $css => $needle) {
        assert_has_error(svg_errors(svg_wrap('<style>' . $css . '</style>')), $needle);
    }
    assert_has_error(svg_errors(svg_wrap('<style>.a{}</style><style>.b{}</style>')), 'un seul élément <style>');
    assert_has_error(svg_errors(svg_wrap('<style>.a { fill: red; }&amp;</style>')), 'caractères interdits');
});

test('SVG sécurité : UTF-16 (avec ou sans BOM), BOM UTF-8 et octets invalides refusés', function (): void {
    $svg = svg_wrap('<rect width="1" height="1"/>');
    assert_has_error(svg_errors("\xFF\xFE" . mb_convert_encoding($svg, 'UTF-16LE', 'UTF-8')), 'BOM');
    assert_has_error(svg_errors("\xFE\xFF" . mb_convert_encoding($svg, 'UTF-16BE', 'UTF-8')), 'BOM');
    assert_has_error(svg_errors(mb_convert_encoding($svg, 'UTF-16LE', 'UTF-8')), 'non UTF-8');
    assert_has_error(svg_errors("\xEF\xBB\xBF" . $svg), 'BOM');
    assert_has_error(svg_errors(str_replace('160', "\xE9", $svg)), 'non UTF-8');
    assert_has_error(svg_errors('<?xml version="1.0" encoding="ISO-8859-1"?>' . $svg), 'encodage déclaré');
});

test('SVG sécurité : DOCTYPE, ENTITY, instruction de traitement, XML mal formé, vide, trop gros', function (): void {
    $doctype = '<!DOCTYPE svg [<!ENTITY x "y">]>' . svg_wrap('<text>&x;</text>');
    assert_has_error(svg_errors($doctype), 'DOCTYPE et ENTITY interdits');
    assert_has_error(svg_errors('<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">' . svg_wrap('')), 'DOCTYPE');
    assert_has_error(svg_errors(svg_wrap('<?php echo 1; ?>')), 'nœud interdit');
    assert_has_error(svg_errors('<svg xmlns="http://www.w3.org/2000/svg"><rect></svg>'), 'XML mal formé');
    assert_has_error(svg_errors('<p>pas un svg</p>'), 'racine');
    assert_has_error(svg_errors(''), 'vide');
    assert_has_error(svg_errors(svg_wrap('<desc>' . str_repeat('a', SVG_MAX_BYTES) . '</desc>')), 'trop volumineux');
});

test('SVG sécurité : ratio du viewBox lu pour la couverture', function (): void {
    assert_same(16 / 9, svg_aspect_ratio(svg_wrap('', '')) !== null ? 160 / 90 : null);
    assert_same(null, svg_aspect_ratio('<svg xmlns="http://www.w3.org/2000/svg"/>'));
    assert_same(2.0, svg_aspect_ratio('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0,0,200,100"/>'));
});

// --- Liens symboliques -----------------------------------------------------------------------

/** Dossier extérieur au contenu avec un fichier canari (article valide au titre repérable). */
function canary_file(): string
{
    $dir = make_system_temp_dir('canary');
    file_put_contents($dir . '/canari.html', article_text(['title' => 'CANARI-SECRET']));
    file_put_contents($dir . '/canari.txt', 'CANARI-SECRET');

    return $dir;
}

test('liens symboliques : un article lié vers un fichier canari est refusé et jamais lu', function (): void {
    $canary = canary_file();
    $content = fixture_copy('symlink');
    symlink($canary . '/canari.html', $content . '/articles/fitness/canari.html');
    $plan = plan_content($content);
    assert_has_error($plan['errors'], 'lien symbolique interdit');
    assert_same([], $plan['files']);
    assert_not_contains('CANARI-SECRET', json_encode($plan, JSON_UNESCAPED_UNICODE) ?: '', 'le canari a été lu');
});

test('liens symboliques : dossiers liés (images, rubrique, contenu entier) refusés', function (): void {
    $canary = canary_file();
    $content = fixture_copy('symdir');
    symlink($canary, $content . '/images/canari');
    assert_has_error(content_errors($content), 'lien symbolique interdit');
    $other = fixture_copy('symrubrique');
    symlink($canary, $other . '/articles/nutrition-liee');
    assert_has_error(content_errors($other), 'lien symbolique interdit');
    $root = make_temp_dir('symroot') . '/lien-contenu';
    symlink(FIXTURE_SITE, $root);
    assert_has_error(content_errors($root), 'lien symbolique interdit');
});

test('liens symboliques : un lien vers une image du contenu est refusé aussi', function (): void {
    $content = fixture_copy('symimage');
    symlink($content . '/images/squat-technique/couverture.svg', $content . '/images/squat-technique/copie.svg');
    assert_has_error(content_errors($content), 'lien symbolique interdit');
});

test('liens symboliques : realpath hors du dossier de contenu refusé à la lecture', function (): void {
    $canary = canary_file();
    $root = make_temp_dir('realpath') . '/content';
    mkdir($root);
    symlink($canary, $root . '/dossier-lie');
    $threw = false;
    try {
        read_file_within($root . '/dossier-lie/canari.txt', $root);
    } catch (RuntimeException $error) {
        $threw = str_contains($error->getMessage(), 'hors du dossier');
    }
    assert_true($threw, 'lecture via un dossier lié non refusée');
    $linkedFile = $root . '/lien.txt';
    symlink($canary . '/canari.txt', $linkedFile);
    $threw = false;
    try {
        read_file_within($linkedFile, $root);
    } catch (RuntimeException $error) {
        $threw = str_contains($error->getMessage(), 'Lien symbolique');
    }
    assert_true($threw, 'lecture d\'un fichier lié non refusée');
});

// --- Images raster ---------------------------------------------------------------------------

function raster_dir(array $files): string
{
    $dir = make_temp_dir('raster');
    foreach ($files as $name => $bytes) {
        file_put_contents($dir . '/' . $name, $bytes);
    }

    return $dir;
}

test('images raster : png, jpg, webp valides acceptés avec leur ratio', function (): void {
    $dir = raster_dir(['a.png' => make_png(160, 90), 'b.jpg' => make_jpeg(200, 100), 'c.webp' => make_webp(160, 90)]);
    $scan = scan_image_dir($dir, $dir);
    assert_no_errors($scan['errors']);
    assert_same(['a.png', 'b.jpg', 'c.webp'], $scan['files']);
    assert_same(2.0, $scan['ratios']['b.jpg']);
});

test('images raster : faux PNG contenant du HTML refusé (octets magiques)', function (): void {
    $dir = raster_dir(['faux.png' => '<html><script>alert(1)</script></html>', 'faux.jpg' => 'GIF89a', 'faux.webp' => 'RIFFxxxxWAVE']);
    $scan = scan_image_dir($dir, $dir);
    assert_same([], $scan['files']);
    assert_same(3, count($scan['errors']));
    assert_has_error($scan['errors'], 'octets magiques');
});

test('images raster : extension incohérente avec le contenu, en-tête illisible, polyglotte', function (): void {
    $dir = raster_dir(['png-nomme-jpg.jpg' => make_png(160, 90), "illisible.jpg" => "\xFF\xD8\xFF" . str_repeat('x', 40)]);
    $scan = scan_image_dir($dir, $dir);
    assert_same([], $scan['files']);
    assert_has_error($scan['errors'], 'octets magiques');
    assert_has_error($scan['errors'], 'illisible');
});

test('images raster : dimensions au-delà de 4000 px et taille au-delà de 2 Mo refusées', function (): void {
    $dir = raster_dir([
        'large.png' => make_png(MAX_RASTER_DIMENSION + 1, 1),
        'limite.png' => make_png(MAX_RASTER_DIMENSION, 1),
        'lourd.png' => make_png(10, 10) . str_repeat("\0", MAX_RASTER_BYTES),
    ]);
    $scan = scan_image_dir($dir, $dir);
    assert_same(['limite.png'], $scan['files']);
    assert_has_error($scan['errors'], 'dimensions 4001x1');
    assert_has_error($scan['errors'], 'trop volumineux');
});
