<?php

declare(strict_types=1);

// Tests des outils interactifs : marqueur <div data-outil="ID"></div>, injection de gabarits de confiance,
// scripts et feuille de style chargés seulement si l'article utilise un outil, assets copiés et listés.

const TOOL_IDS = ['double-progression', 'niveau-developpe-couche', 'proteines-par-jour', 'seances-semaine', 'suivi-developpe-couche'];
/** Outils qui gardent un journal dans le navigateur (stockage local) : mention de confidentialité propre, sans « ni enregistré ». */
const TOOL_IDS_JOURNAL = ['double-progression', 'suivi-developpe-couche'];

function marker(string $id): string
{
    return '<div data-outil="' . $id . '"></div>';
}

/** @return array{errors: list<array>, tools: list<array{id: string, offset: int}>, tags: list<array>} */
function tool_body_analysis(string $body, array $allowed = TOOL_IDS): array
{
    return analyze_body($body, TEST_FILE, 10, [], TEST_SITE_HOST, $allowed);
}

/** Plan d'un contenu avec un article utilisant le corps donné (config réelle ou surchargée). */
function plan_with_tool_article(string $body, array $configOverride = []): array
{
    $content = fixture_copy('outil');
    write_test_article($content, 'outil-test', article_text([], $body));

    return plan_site(['project' => PROJECT_DIR, 'content' => $content, 'static' => TEST_NO_STATIC_DIR], $configOverride + test_config(), ['today' => TEST_TODAY]);
}

function article_html(array $plan, string $path = 'fitness/outil-test/index.html'): string
{
    return $plan['files'][$path] ?? fail("page absente du plan : {$path}");
}

// --- Validation du marqueur ------------------------------------------------------------------

test('outils : marqueur exact accepté, relevé dans l\'ordre avec son identifiant', function (): void {
    $result = tool_body_analysis('<p>a</p>' . marker('proteines-par-jour') . "\n<p>b</p>" . marker('seances-semaine'));
    assert_no_errors($result['errors']);
    assert_same(['proteines-par-jour', 'seances-semaine'], array_column($result['tools'], 'id'));
});

test('outils : identifiant inconnu refusé avec la liste des outils admis et la ligne', function (): void {
    $errors = tool_body_analysis("<p>a</p>\n" . marker('inconnu'))['errors'];
    assert_has_error($errors, 'outil « inconnu » inconnu');
    assert_has_error($errors, 'proteines-par-jour');
    assert_same('corps (ligne 11)', $errors[0]['field']);
});

test('outils : aucun outil admis (pages) : marqueur refusé', function (): void {
    assert_has_error(tool_body_analysis(marker('proteines-par-jour'), [])['errors'], 'aucun outil');
});

test('outils : autre attribut, guillemets simples, auto-fermeture, majuscules, espaces refusés', function (): void {
    $cases = [
        '<div data-outil="proteines-par-jour" class="x"></div>',
        '<div data-outil="proteines-par-jour" id="x"></div>',
        '<div class="x" data-outil="proteines-par-jour"></div>',
        '<div data-outil="proteines-par-jour" onclick="x()"></div>',
        "<div data-outil='proteines-par-jour'></div>",
        '<div data-outil=proteines-par-jour></div>',
        '<div data-outil="proteines-par-jour"/>',
        '<DIV data-outil="proteines-par-jour"></DIV>',
        '<div  data-outil="proteines-par-jour"></div>',
        '<div data-outil="Proteines-Par-Jour"></div>',
        '<div data-outil=""></div>',
        '<div data-outil></div>',
    ];
    foreach ($cases as $html) {
        $errors = tool_body_analysis($html)['errors'];
        assert_true($errors !== [], "devrait être refusé : {$html}");
        assert_has_error($errors, 'outil');
    }
});

test('outils : contenu à l\'intérieur ou fermeture séparée refusés', function (): void {
    foreach ([
        '<div data-outil="proteines-par-jour">texte</div>',
        '<div data-outil="proteines-par-jour"> </div>',
        '<div data-outil="proteines-par-jour"><p>x</p></div>',
        '<div data-outil="proteines-par-jour"><script>x()</script></div>',
        '<div data-outil="proteines-par-jour">',
    ] as $html) {
        assert_has_error(tool_body_analysis($html)['errors'], 'doit être vide');
    }
});

test('outils : marqueur dans un autre élément refusé', function (): void {
    foreach (['<p>' . marker('proteines-par-jour') . '</p>', '<ul><li>' . marker('proteines-par-jour') . '</li></ul>',
        '<blockquote>' . marker('proteines-par-jour') . '</blockquote>'] as $html) {
        assert_has_error(tool_body_analysis($html)['errors'], 'entre deux blocs');
    }
});

test('outils : un seul exemplaire par outil, trois outils au plus par article', function (): void {
    assert_has_error(tool_body_analysis(marker('seances-semaine') . marker('seances-semaine'))['errors'], 'déjà placé');
    $many = ['a-un', 'a-deux', 'a-trois', 'a-quatre'];
    $errors = tool_body_analysis(implode('', array_map('marker', $many)), $many)['errors'];
    assert_same(1, count($errors));
    assert_has_error($errors, 'trop d\'outils (maximum 3');
});

test('outils : un autre <div> et data-outil sur une autre balise restent refusés', function (): void {
    assert_has_error(tool_body_analysis('<div>x</div>')['errors'], 'balise interdite <div>');
    assert_has_error(tool_body_analysis('<p data-outil="proteines-par-jour">x</p>')['errors'], 'data-outil');
});

test('outils : texte de marqueur dans une valeur d\'attribut ou un commentaire n\'est pas un outil', function (): void {
    $inAttribute = '<a href="/fitness/" title=\'' . marker('proteines-par-jour') . '\'>x</a>';
    $result = tool_body_analysis($inAttribute);
    assert_no_errors($result['errors']);
    assert_same([], $result['tools']);
    $out = transform_body('<p>' . $inAttribute . '</p>', 'https://gymleague.fr');
    assert_not_contains("\x01", $out, 'aucun jeton ne doit être produit');
    assert_contains($inAttribute, $out);
    assert_has_error(tool_body_analysis('<!-- ' . marker('proteines-par-jour') . ' -->')['errors'], 'commentaire');
});

test('outils : le caractère de contrôle du jeton est refusé dans le corps', function (): void {
    assert_has_error(tool_body_analysis("<p>\x01outil:proteines-par-jour\x01</p>")['errors'], 'caract');
});

// --- Transformation et rendu -----------------------------------------------------------------

test('outils : transform_body remplace le marqueur par un jeton, jamais par du contenu de l\'article', function (): void {
    $out = transform_body('<p>a</p>' . marker('proteines-par-jour') . '<p>b</p>', 'https://gymleague.fr');
    assert_same("<p>a</p>\x01outil:proteines-par-jour\x01<p>b</p>", $out);
});

test('outils : article avec outil : gabarit injecté, script module et feuille de style présents', function (): void {
    $plan = plan_with_tool_article(valid_body(marker('proteines-par-jour')));
    assert_no_errors($plan['errors']);
    $html = article_html($plan);
    assert_contains('data-outil-racine="proteines-par-jour"', $html);
    assert_contains('Calcul fait dans ton navigateur : rien n\'est envoyé ni enregistré.', $html);
    assert_contains('<noscript>', $html);
    assert_contains('aria-live="polite"', $html);
    assert_same(1, preg_match_all('~<script type="module" src="/assets/outils/proteines-par-jour\.js\?v=[0-9a-f]{10}"></script>~', $html));
    assert_same(1, preg_match_all('~<script\b(?![^>]*(?:application/ld\+json|analytics\.ahrefs\.com|commentaires\.js))~', $html), 'un seul script exécutable');
    assert_same(1, preg_match_all('~<link rel="stylesheet" href="/assets/outils/outils\.css\?v=[0-9a-f]{10}">~', $html));
    assert_not_contains("\x01", $html);
    assert_not_contains('data-outil="proteines-par-jour"></div>', $html, 'le marqueur brut ne doit plus apparaître');
});

test('outils : article sans outil : ni script exécutable ni feuille de style des outils', function (): void {
    $html = article_html(plan_with_tool_article(valid_body()));
    assert_not_contains('/assets/outils/', $html);
    assert_same(0, preg_match_all('~<script\b(?![^>]*(?:application/ld\+json|analytics\.ahrefs\.com|commentaires\.js))~', $html));
    assert_not_contains('data-outil', $html);
});

test('outils : seuls les scripts des outils présents sont chargés', function (): void {
    $html = article_html(plan_with_tool_article(valid_body(marker('seances-semaine') . marker('niveau-developpe-couche'))));
    assert_contains('/assets/outils/seances-semaine.js', $html);
    assert_contains('/assets/outils/niveau-developpe-couche.js', $html);
    assert_not_contains('/assets/outils/proteines-par-jour.js', $html);
    assert_same(1, substr_count($html, '/assets/outils/outils.css'));
});

test('outils : les pages du site (accueil, rubrique) ne chargent aucun script d\'outil', function (): void {
    $plan = plan_with_tool_article(valid_body(marker('proteines-par-jour')));
    foreach (['index.html', 'fitness/index.html', 'a-propos/index.html'] as $path) {
        assert_not_contains('/assets/outils/', $plan['files'][$path], $path);
    }
});

test('outils : le libellé de la configuration est échappé dans le gabarit', function (): void {
    $labels = array_fill_keys(TOOL_IDS, 'Outil <b>"gras"</b> & \'co\'');
    $html = article_html(plan_with_tool_article(valid_body(marker('proteines-par-jour')), ['outils' => $labels]));
    assert_not_contains('<b>"gras"</b>', $html);
    assert_contains('Outil &lt;b&gt;&quot;gras&quot;&lt;/b&gt; &amp; &apos;co&apos;', $html);
});

test('outils : chaque gabarit contient formulaire masqué, zone aria-live, noscript, mention de confidentialité et sources', function (): void {
    foreach (TOOL_IDS as $id) {
        $html = render_template(PROJECT_DIR . '/templates', 'outils/' . $id, ['id' => $id, 'label' => 'Libellé']);
        assert_contains('data-outil-racine="' . $id . '"', $html, $id);
        assert_contains('aria-live="polite"', $html, $id);
        assert_contains('<noscript>', $html, $id);
        if (in_array($id, TOOL_IDS_JOURNAL, true)) {
            assert_contains('reste dans ce navigateur', $html, $id);
            assert_contains('Rien n\'est envoyé', $html, $id);
            assert_contains('sans aucune valeur saisie', $html, $id);
        } else {
            assert_contains('Calcul fait dans ton navigateur : rien n\'est envoyé ni enregistré.', $html, $id);
        }
        assert_contains('Source', $html, $id);
        assert_same(0, preg_match('~<script|\son[a-z]+=|javascript:|\sstyle=|https?://~i', $html), "{$id} : balise ou attribut dangereux");
        assert_true(preg_match_all('~<label\b~', $html) >= 2, "{$id} : labels réels attendus");
    }
});

// --- Assets, manifeste, configuration --------------------------------------------------------

test('outils : assets/outils copiés dans la sortie et listés dans le manifeste', function (): void {
    $plan = plan_with_tool_article(valid_body(marker('proteines-par-jour')));
    $manifest = json_decode($plan['files'][MANIFEST_FILE], true, 512, JSON_THROW_ON_ERROR);
    $listed = array_column($manifest['files'], 'path');
    $expected = ['assets/outils/outils.css'];
    foreach (TOOL_IDS as $id) {
        $expected[] = "assets/outils/{$id}.js";
        $expected[] = "assets/outils/lib/{$id}-calc.js";
    }
    foreach ($expected as $path) {
        assert_true(isset($plan['files'][$path]), "{$path} absent du plan");
        assert_true(in_array($path, $listed, true), "{$path} absent du manifeste");
    }
});

test('outils : collect_assets parcourt les sous-dossiers et refuse un lien symbolique imbriqué', function (): void {
    $dir = make_temp_dir('assets-outils');
    file_put_contents($dir . '/style.css', 'a{}');
    file_put_contents($dir . '/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    mkdir($dir . '/outils/lib', 0775, true);
    file_put_contents($dir . '/outils/x.js', 'export {};');
    file_put_contents($dir . '/outils/lib/x-calc.js', 'export {};');
    $found = collect_assets($dir);
    assert_no_errors($found['errors']);
    assert_true(isset($found['files']['assets/outils/x.js'], $found['files']['assets/outils/lib/x-calc.js']));
    symlink($dir . '/style.css', $dir . '/outils/lib/lien.js');
    assert_has_error(collect_assets($dir)['errors'], 'lien symbolique');
});

test('outils : configuration : identifiant et libellé invalides refusés', function (): void {
    $config = test_config();
    assert_no_errors(validate_config($config, 'config.php'));
    $bad = ['outils' => ['Pas Un Slug' => 'x', 'ok' => '', 'autre' => 12]] + $config;
    $errors = validate_config($bad, 'config.php');
    assert_has_error($errors, 'outils.Pas Un Slug');
    assert_has_error($errors, 'outils.ok');
    assert_has_error($errors, 'outils.autre');
    assert_has_error(validate_config(['outils' => 'x'] + $config, 'config.php'), 'outils');
});

test('outils : fichiers manquants (gabarit, script, calcul) signalés pour chaque outil déclaré', function (): void {
    $project = make_temp_dir('projet-outils');
    mkdir($project . '/templates/outils', 0775, true);
    mkdir($project . '/assets/outils/lib', 0775, true);
    $errors = tool_files_errors($project, ['demo' => 'Démo']);
    assert_same(3, count($errors));
    assert_has_error($errors, 'templates/outils/demo.php');
    assert_has_error($errors, 'assets/outils/demo.js');
    assert_has_error($errors, 'assets/outils/lib/demo-calc.js');
    foreach (['templates/outils/demo.php', 'assets/outils/demo.js', 'assets/outils/lib/demo-calc.js'] as $file) {
        file_put_contents($project . '/' . $file, 'x');
    }
    assert_no_errors(tool_files_errors($project, ['demo' => 'Démo']));
});

test('outils : un outil déclaré sans fichiers fait échouer le plan', function (): void {
    $plan = plan_with_tool_article(valid_body(), ['outils' => ['fantome' => 'Fantôme'] + test_config()['outils']]);
    assert_has_error($plan['errors'], 'templates/outils/fantome.php');
});

test('outils : README documente le marqueur, la liste blanche et les limites', function (): void {
    $readme = read_file_contents(PROJECT_DIR . '/README.md');
    assert_contains('data-outil', $readme);
    assert_contains('outils', $readme);
    assert_contains('templates/outils/', $readme);
    assert_contains('assets/outils/', $readme);
});
