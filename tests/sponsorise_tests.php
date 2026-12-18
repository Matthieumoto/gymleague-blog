<?php

declare(strict_types=1);

// Articles sponsorisés (front matter « sponsorise: oui ») et attributs alt descriptifs.

const SPONSOR_LINK = '<p>Découvre <a href="https://annonceur.example/offre">cette offre</a>.</p>';
const SPONSOR_SLUG = 'commande-annonceur';

/** Corps sans liste de sources, avec un lien vers un domaine non listé. */
function sponsored_body(string $extra = SPONSOR_LINK): string
{
    return "<h2>Repères</h2>\n" . str_repeat('<p>' . FILLER_SENTENCE . "</p>\n", 13) . $extra;
}

function sponsored_plan(array $meta = ['sponsorise' => 'oui'], ?string $body = null): array
{
    $content = fixture_copy('sponsor');
    write_test_article($content, SPONSOR_SLUG, article_text($meta, $body ?? sponsored_body()));

    return plan_content($content);
}

test('sponsorisé : domaine libre et sources non exigées, domaine signalé en avertissement', function (): void {
    $plan = sponsored_plan();
    assert_no_errors($plan['errors']);
    assert_contains('annonceur.example', implode(' ', $plan['warnings']));
});

test('sponsorisé : sans la balise, le même article est refusé', function (): void {
    $errors = sponsored_plan([])['errors'];
    assert_has_error($errors, 'annonceur.example');
    assert_has_error($errors, 'source(s)');
});

test('sponsorisé : seule la valeur « oui » est admise', function (): void {
    foreach (['Oui', 'non', 'true'] as $value) {
        assert_has_error(sponsored_plan(['sponsorise' => $value], valid_body())['errors'], 'sponsorise');
    }
});

test('sponsorisé : liens externes en rel="sponsored nofollow" et mention visible', function (): void {
    $files = sponsored_plan()['files'];
    $page = $files['fitness/' . SPONSOR_SLUG . '/index.html'];
    assert_contains('href="https://annonceur.example/offre" rel="sponsored nofollow noopener noreferrer"', $page);
    assert_contains('Article sponsorisé', $page);
    assert_contains('Article sponsorisé', $files['fitness/index.html']);
});

test('sponsorisé : un article de la rédaction n’a ni mention ni rel sponsored', function (): void {
    $page = sponsored_plan([], valid_body())['files']['fitness/' . SPONSOR_SLUG . '/index.html'];
    assert_not_contains('sponsored', $page);
    assert_not_contains('Article sponsorisé', $page);
});

test('sponsorisé : hôte non ASCII et balise interdite restent refusés', function (): void {
    $idn = sponsored_body('<p><a href="https://аnnonceur.example/">offre</a></p>');
    assert_has_error(sponsored_plan(['sponsorise' => 'oui'], $idn)['errors'], 'non ASCII');
    $script = sponsored_body('<script>x()</script>');
    assert_has_error(sponsored_plan(['sponsorise' => 'oui'], $script)['errors'], 'balise interdite');
});

test('alt : texte trop court ou nom de fichier refusé (couverture et corps)', function (): void {
    foreach (['Couverture', 'couverture-developpe-couche.svg'] as $alt) {
        assert_has_error(article_plan_errors(['image_alt' => $alt]), 'alt non descriptif');
        $body = valid_body('<p><img src="couverture.svg" alt="' . $alt . '"></p>');
        assert_has_error(article_plan_errors([], $body), 'alt non descriptif');
    }
});

test('alt : vide refusé, description réelle acceptée', function (): void {
    assert_has_error(article_plan_errors([], valid_body('<p><img src="couverture.svg" alt=" "></p>')), 'alt manquant ou vide');
    assert_no_errors(article_plan_errors([], valid_body('<p><img src="couverture.svg" alt="Courbe de la charge sur sept séances"></p>')));
});

test('sponsorisé : exclu de la mémoire éditoriale', function (): void {
    $dir = make_temp_dir('sponsor-registre') . '/articles';
    make_directory("{$dir}/fitness");
    file_put_contents("{$dir}/fitness/paye.html", article_text(['sponsorise' => 'oui']));
    file_put_contents("{$dir}/fitness/maison.html", article_text());
    assert_same(['maison'], array_keys(editorial_read_articles($dir)));
});

test('rel : un guillemet ou un chevron dans rel est refusé, sponsorisé ou non', function (): void {
    $pieges = [
        '<p><a href="https://annonceur.example/offre" rel=\'"><script src=//evil.example/x.js></script>\'>cette offre</a></p>',
        '<p><a rel=\'"href="https://evil.example/\' href="https://annonceur.example/offre">cette offre</a></p>',
    ];
    foreach ($pieges as $piege) {
        assert_has_error(sponsored_plan(body: sponsored_body($piege))['errors'], 'rel');
    }
});

test('rel : la réécriture échappe la valeur fusionnée', function (): void {
    $html = transform_body('<a href="https://annonceur.example/" rel=\'a"b\'>x</a>', 'https://gymleague.fr', true);
    assert_contains('rel="a&quot;b sponsored', $html);
});
