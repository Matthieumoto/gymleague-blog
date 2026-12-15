<?php

declare(strict_types=1);

// Tests unitaires : validation et transformation du corps HTML.

function body_errors(string $body, array $images = []): array
{
    return analyze_body($body, TEST_FILE, 10, $images, TEST_SITE_HOST)['errors'];
}

test('corps : HTML valide complet accepté', function (): void {
    $body = '<p>Texte <strong>fort</strong> <em>nuancé</em><br>suite</p><h2 id="ancre">Titre</h2><h3>Sous-titre</h3>'
        . '<ul><li>a</li></ul><ol class="sources"><li><a href="https://doi.org/x" rel="noopener">Source</a></li></ol>'
        . '<blockquote>Citation</blockquote>'
        . '<table><thead><tr><th>A</th></tr></thead><tbody><tr><td>1</td></tr></tbody></table>'
        . '<figure><img src="schema.svg" alt="Schéma" width="800" height="450"><figcaption>Légende</figcaption></figure>'
        . '<p><a href="/musculation/">interne</a> <a href="#ancre">ancre</a> <a href="mailto:a@b.fr">mail</a></p>';
    assert_no_errors(body_errors($body, ['schema.svg']));
});

test('corps : balises interdites (script, style, iframe, form, h1)', function (): void {
    foreach (['<script>x()</script>', '<style>p{}</style>', '<iframe src="x"></iframe>', '<form></form>', '<h1>Titre</h1>', '<div>x</div>'] as $html) {
        assert_has_error(body_errors($html), 'balise interdite');
    }
});

test('corps : la ligne fautive est indiquée (numérotation depuis le fichier)', function (): void {
    $errors = body_errors("<p>ok</p>\n<p>ok</p>\n<script>x</script>");
    assert_same('corps (ligne 12)', $errors[0]['field']);
    assert_same(TEST_FILE, $errors[0]['file']);
});

test('corps : attributs on* refusés', function (): void {
    assert_has_error(body_errors('<p onclick="x()">a</p>'), "attribut d'événement");
    assert_has_error(body_errors('<img src="a.svg" alt="x" onerror=alert(1)>', ['a.svg']), "attribut d'événement");
    assert_has_error(body_errors('<p ONMOUSEOVER="x">a</p>'), "attribut d'événement");
});

test('corps : javascript: refusé (casse, espaces, entités)', function (): void {
    assert_has_error(body_errors('<a href="javascript:alert(1)">x</a>'), 'javascript:');
    assert_has_error(body_errors('<a href="JaVaScRiPt:alert(1)">x</a>'), 'javascript:');
    assert_has_error(body_errors('<a href=" java&#x09;script:alert(1)">x</a>'), 'javascript:');
    assert_has_error(body_errors('<a href="data:text/html,x">x</a>'), 'refusé');
});

test('corps : class autre que sources refusé', function (): void {
    assert_has_error(body_errors('<p class="intro">a</p>'), 'attribut class interdit');
    assert_has_error(body_errors('<ol class="autre"><li>a</li></ol>'), 'attribut class interdit');
    assert_has_error(body_errors('<ul class="sources"><li>a</li></ul>'), 'attribut class interdit');
    assert_no_errors(body_errors('<ol class="sources"><li>a</li></ol>'));
});

test('corps : style, attribut inconnu, doublon refusés', function (): void {
    assert_has_error(body_errors('<p style="color:red">a</p>'), 'non autorisé');
    assert_has_error(body_errors('<a href="/" target="_blank">a</a>'), 'non autorisé');
    assert_has_error(body_errors('<a href="/" href="/x/">a</a>'), 'en double');
});

test('corps : balises mal formées, non fermées, mal imbriquées', function (): void {
    assert_has_error(body_errors('<p>a < b</p>'), 'mal formée');
    assert_has_error(body_errors('<!-- commentaire --><p>a</p>'), 'mal formée');
    assert_has_error(body_errors('<p>a'), 'jamais fermée');
    assert_has_error(body_errors('<p><em>a</p></em>'), 'inattendue');
    assert_has_error(body_errors('a</p>'), 'sans ouverture');
});

test('corps : image avec alt obligatoire, source locale existante', function (): void {
    assert_has_error(body_errors('<img src="a.svg" alt="" >', ['a.svg']), 'alt');
    assert_has_error(body_errors('<img src="absente.svg" alt="x">', ['a.svg']), 'introuvable');
    assert_has_error(body_errors('<img src="https://tiers.example/a.png" alt="x">'), 'seules les images locales');
    assert_has_error(body_errors('<img src="/a.svg" alt="x">', ['a.svg']), 'seules les images locales');
    assert_has_error(body_errors('<img src="../a.svg" alt="x">', ['a.svg']), 'nom du fichier');
    assert_has_error(body_errors('<img src="a.svg" alt="x" width="large">', ['a.svg']), 'nombre entier');
});

test('corps : liens relatifs ou à schéma exotique refusés', function (): void {
    assert_has_error(body_errors('<a href="autre-page/">x</a>'), 'refusé');
    assert_has_error(body_errors('<a href="//tiers.example/">x</a>'), 'refusé');
    assert_has_error(body_errors('<a>sans href</a>'), 'href manquant');
});

test('corps : liens internes collectés sans ancre ni paramètre', function (): void {
    $result = analyze_body('<p><a href="/musculation/x/?a=1#b">x</a> <a href="https://doi.org/">y</a></p>', TEST_FILE, 1, [], TEST_SITE_HOST);
    assert_same(['/musculation/x/'], $result['internal_links']);
});

test('corps vide refusé', function (): void {
    assert_has_error(body_errors("  \n"), 'corps vide');
});

test('liens internes inconnus : erreur ; connus : OK', function (): void {
    $config = test_config();
    $article = ['slug' => 'a', 'rubrique' => 'fitness', 'images' => [], 'internal_links' => ['/fitness/a/', '/nutrition/', '/fitness/inconnu/'], 'source' => 'a.html'];
    $errors = validate_internal_links([$article], [], $config, ['/assets/style.css']);
    assert_same(1, count($errors));
    assert_has_error($errors, '/fitness/inconnu/');
});

test('transformation : nofollow noopener noreferrer ajoutés aux liens externes seulement', function (): void {
    $out = transform_body(
        '<p><a href="https://doi.org/x">e</a> <a href="/interne/">i</a> <a href="https://gymleague.fr/a/">s</a> <a href="https://www.gymleague.fr/b/">w</a> <a href="mailto:a@b.fr">m</a></p>',
        'https://gymleague.fr'
    );
    assert_contains('<a href="https://doi.org/x" rel="nofollow noopener noreferrer">', $out);
    assert_contains('<a href="/interne/">', $out);
    assert_contains('<a href="https://gymleague.fr/a/">', $out);
    assert_contains('<a href="https://www.gymleague.fr/b/">', $out);
    assert_contains('<a href="mailto:a@b.fr">', $out);
});

test('transformation : rel existant conservé et complété, autres attributs intacts', function (): void {
    $out = transform_body('<a title="voir rel=x" href="http://doi.org/" rel="nofollow">e</a><a rel="noopener" href="https://doi.org/">f</a>', 'https://gymleague.fr');
    assert_contains('<a title="voir rel=x" href="http://doi.org/" rel="nofollow noopener noreferrer">', $out);
    assert_contains('<a rel="noopener nofollow noreferrer" href="https://doi.org/">', $out);
});

test('transformation : table enveloppée dans un conteneur défilable', function (): void {
    $out = transform_body('<table><tr><td>1</td></tr></table>', 'https://gymleague.fr');
    assert_contains('<div class="table-scroll"', $out);
    assert_contains('</table></div>', $out);
});

test('corps : <mark> admis pour surligner une information clé, sans attribut', function (): void {
    assert_same([], body_errors('<p>Texte <mark>information clé</mark>.</p>'));
    assert_has_error(body_errors('<p><mark style="x">a</mark></p>'), 'non autorisé');
    assert_has_error(body_errors('<p><mark>a</p>'), 'balise');
    assert_has_error(body_errors('<mark><h2>a</h2></mark>'), 'interdit dans <mark>');
});
