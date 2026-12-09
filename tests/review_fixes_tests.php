<?php

declare(strict_types=1);

// Tests des correctifs de la revue de sécurité : caractères invisibles, balises fermantes orphelines,
// domaines de confiance (DOI), chunks PNG du mode strict, extensions des assets.

const IDENTIFIED_INVISIBLE_CHARACTERS = [
    'U+E0041 (caractère d\'étiquette)' => "\u{E0041}",
    'U+E007F (fin d\'étiquette)' => "\u{E007F}",
    'U+061C (marque de lettre arabe)' => "\u{061C}",
    'U+FEFF (BOM)' => "\u{FEFF}",
    'U+00AD (trait d\'union conditionnel)' => "\u{00AD}",
    'U+2060 (lien de mots)' => "\u{2060}",
    'U+2064 (séparateur invisible)' => "\u{2064}",
    'U+180E (séparateur mongol)' => "\u{180E}",
    'U+FFF9 (ancre d\'annotation)' => "\u{FFF9}",
    'U+0085 (NEL)' => "\u{0085}",
    'U+2028 (séparateur de ligne)' => "\u{2028}",
    'U+2029 (séparateur de paragraphe)' => "\u{2029}",
    'U+034F (jonction de graphèmes)' => "\u{034F}",
    'U+2800 (braille vide)' => "\u{2800}",
    'U+FE0F (sélecteur de variante)' => "\u{FE0F}",
    'U+E0100 (sélecteur de variante étendu)' => "\u{E0100}",
    'U+3164 (remplissage hangul)' => "\u{3164}",
    'U+FFA0 (remplissage hangul demi-chasse)' => "\u{FFA0}",
    'U+E000 (usage privé)' => "\u{E000}",
];

// --- 1 : caractères invisibles (une seule politique partagée) -------------------------------------

test('texte caché : une seule constante partagée, anciennes constantes supprimées', function (): void {
    assert_true(defined('HIDDEN_CHARACTER_PATTERN'), 'HIDDEN_CHARACTER_PATTERN absente');
    assert_true(!defined('INVISIBLE_TEXT_PATTERN'), 'INVISIBLE_TEXT_PATTERN ne doit plus exister');
});

test('texte caché : tous les caractères identifiés refusés dans le corps et dans le titre', function (): void {
    foreach (IDENTIFIED_INVISIBLE_CHARACTERS as $label => $char) {
        assert_has_error(article_plan_errors([], body_with("<p>Texte{$char}piégé</p>")), 'caractère de contrôle ou invisible');
        assert_has_error(article_plan_errors(['title' => "Titre{$char}piégé"]), 'caractère de contrôle ou invisible');
        assert_true(preg_match(HIDDEN_CHARACTER_PATTERN, "a{$char}b") === 1, "non détecté : {$label}");
    }
});

test('texte caché : le message cite le point de code du caractère refusé', function (): void {
    assert_has_error(article_plan_errors(['title' => "Titre\u{E0041}piégé"]), 'U+E0041');
    assert_has_error(article_plan_errors([], body_with("<p>a\u{061C}b</p>")), 'U+061C');
});

test('texte caché : espaces insécables français (U+00A0, U+202F) et blancs usuels toujours admis', function (): void {
    $nbsp = "\u{00A0}";
    $narrow = "\u{202F}";
    assert_no_errors(article_plan_errors(['title' => "Combien de protéines par jour{$nbsp}?"]));
    assert_no_errors(article_plan_errors(['title' => "Pourquoi s'entraîner{$narrow}: les « repères »{$narrow}!"]));
    $body = "<p>Question{$nbsp}? Réponse{$narrow}; voir « {$narrow}le repère{$narrow} »{$nbsp}: oui{$narrow}!\tTab\r\nligne</p>";
    assert_no_errors(article_plan_errors([], body_with($body)));
    foreach ([$nbsp, $narrow, "\t", "\n", "\r", ' ', 'é', '«', '»'] as $char) {
        assert_same(0, preg_match(HIDDEN_CHARACTER_PATTERN, $char), 'faux positif : ' . bin2hex($char));
    }
});

test('texte caché : le texte visible d\'un lien ignore les caractères d\'étiquette', function (): void {
    assert_same('who.int', visible_link_text("who\u{E0041}.int"));
    assert_same('pubmed.ncbi.nlm.nih.gov', visible_link_text("pub\u{061C}med.ncbi.nlm.nih.gov"));
});

test('textes provisoires : TODO et lorem camouflés par des caractères invisibles détectés', function (): void {
    foreach (["TO\u{E0041}DO", "lo\u{034F}rem", "T\u{FEFF}ODO", "[À\u{2060}COMPLÉTER", "xx\u{E0041}x", "lo\u{061C}rem ipsum"] as $text) {
        assert_true(find_placeholders("<p>{$text}</p>") !== [], 'non détecté : ' . json_encode($text));
    }
    assert_has_error(article_plan_errors([], body_with("<p>TO\u{E0041}DO relire</p>")), 'texte provisoire');
});

test('textes provisoires : le séparateur de ligne interne ne casse ni les numéros de ligne ni la détection', function (): void {
    $found = find_placeholders("<p>a</p>\n<p>b</p>\n<p>T<b>O</b>DO</p>\n<p>c</p>\n[à\ncompléter]");
    assert_same([3, 5], array_column($found, 'line'));
    assert_same([], find_placeholders("<p>Question\u{00A0}? « oui\u{202F}»</p>"));
});

// --- 2 : balises fermantes orphelines ----------------------------------------------------------

test('balises fermantes : </div> orphelin refusé', function (): void {
    assert_has_error(tool_body_analysis('<p>a</p></div>')['errors'], 'balise fermante </div> interdite');
});

test('balises fermantes : </div> en trop après un marqueur valide refusé', function (): void {
    $errors = tool_body_analysis('<div data-outil="seances-semaine"></div></div>')['errors'];
    assert_has_error($errors, 'balise fermante </div> interdite');
    assert_same(1, count($errors), 'seul le </div> en trop est signalé');
});

test('balises fermantes : </div > avec espace refusé, y compris à la place de la fermeture du marqueur', function (): void {
    assert_has_error(tool_body_analysis('<p>a</p></div >')['errors'], 'balise fermante </div> interdite');
    assert_true(tool_body_analysis('<div data-outil="seances-semaine"></div >')['errors'] !== [], '</div > ne ferme pas un marqueur');
});

test('balises fermantes : toute fermante hors de la liste admise est une erreur', function (): void {
    foreach (['</span>', '</script>', '</h1>', '</section>', '</DIV>', '</div class="x">'] as $closing) {
        $errors = tool_body_analysis("<p>a</p>{$closing}")['errors'];
        assert_true($errors !== [], "devrait être refusé : {$closing}");
    }
    assert_has_error(tool_body_analysis('<p>a</p></span>')['errors'], 'balise fermante </span> interdite');
});

test('balises fermantes : un marqueur valide reste accepté, consomme son </div> et est rendu', function (): void {
    $result = tool_body_analysis('<p>a</p>' . marker('seances-semaine') . '<p>b</p>' . marker('proteines-par-jour'));
    assert_no_errors($result['errors']);
    assert_same(['seances-semaine', 'proteines-par-jour'], array_column($result['tools'], 'id'));
    $html = article_html(plan_with_tool_article(valid_body(marker('seances-semaine'))));
    assert_contains('data-outil-racine="seances-semaine"', $html);
});

test('balises fermantes : la transformation ne supprime que le </div> d\'un marqueur', function (): void {
    $out = transform_body('<p>a</p>' . marker('seances-semaine') . '<p>b</p>', 'https://gymleague.fr');
    assert_same("<p>a</p>\x01outil:seances-semaine\x01<p>b</p>", $out);
    assert_contains('</div>', transform_body('<p>a</p></div>', 'https://gymleague.fr'), 'un </div> orphelin n\'est jamais avalé');
});

// --- 3 : domaines de confiance ------------------------------------------------------------------

test('domaines : data.gouv.fr retiré de trusted_source_domains', function (): void {
    assert_true(!in_array('data.gouv.fr', test_config()['trusted_source_domains'], true));
    assert_has_error(article_plan_errors([], body_with(link_paragraph('https://data.gouv.fr/fr/datasets/x/'))), 'reviewed_domains');
});

test('domaines : doi.org n\'accepte que des chemins de DOI', function (): void {
    foreach ([
        'https://doi.org/10.1136/bjsports-2017-097608', 'https://DOI.ORG/10.1186/s12970-017-0177-8', 'https://dx.doi.org/10.1000/abc',
        'http://doi.org/10.1080/02640414.2018.1555906', 'https://doi.org/10.100012345/x', 'https://doi.org/10.1234/a?b=1#c',
        'https://doi.org/10.1002/(SICI)1097-0258(19980815/30)17:15/16%3C1661::AID-SIM968%3E3.0.CO;2-2',
    ] as $href) {
        assert_no_errors(article_plan_errors([], body_with(link_paragraph($href))));
    }
});

test('domaines : doi.org refuse tout chemin qui n\'est pas un DOI (erreur bloquante)', function (): void {
    foreach ([
        'https://doi.org/', 'https://doi.org', 'https://doi.org/x', 'https://doi.org/10.1/abc', 'https://doi.org/10.1234567890/x',
        'https://doi.org/10.1000/', 'https://doi.org/api/handles/10.1000/abc', 'https://doi.org/help/', 'https://doi.org/a/10.1000/b',
        'https://dx.doi.org/redirect', 'https://doi.org/10.1000/x/../../help', 'https://doi.org/10.1000/%2e%2e/help',
    ] as $href) {
        $errors = article_plan_errors([], body_with(link_paragraph($href)));
        assert_has_error($errors, 'doi.org');
        assert_has_error($errors, 'DOI');
    }
});

test('domaines : chaque lien doi.org invalide est signalé, un DOI valide ne masque pas le suivant', function (): void {
    $links = link_paragraph('https://doi.org/10.1000/ok') . link_paragraph('https://doi.org/mauvais-1') . link_paragraph('https://doi.org/mauvais-2');
    $errors = article_plan_errors([], body_with($links));
    assert_same(2, count(array_filter($errors, static fn(array $e): bool => str_contains($e['reason'], 'DOI'))));
});

test('domaines : --allow-untrusted-domains ne rétrograde pas un chemin doi.org invalide', function (): void {
    $errors = article_plan_errors([], body_with(link_paragraph('https://doi.org/mauvais')), ['allow_untrusted_domains' => true]);
    assert_has_error($errors, 'DOI');
});

test('domaines : le contenu réel garde des DOI valides (aucune erreur de domaine)', function (): void {
    $plan = plan_site(['project' => PROJECT_DIR, 'content' => PROJECT_DIR . '/content', 'static' => TEST_NO_STATIC_DIR], test_config(), ['today' => TEST_TODAY, 'allow_placeholders' => true]);
    foreach ($plan['errors'] as $error) {
        assert_true(!str_contains($error['field'], 'liens externes'), $error['field'] . ' : ' . $error['reason']);
    }
});

// --- 4 : PNG en mode strict (sans GD) -------------------------------------------------------------

/** PNG valide avec un chunk supplémentaire (CRC correct) inséré juste après IHDR. */
function png_with_chunk(string $type, string $data): string
{
    $png = make_png(16, 9);
    $chunk = pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));

    return substr($png, 0, 33) . $chunk . substr($png, 33);
}

test('PNG strict : un chunk tEXt contenant <?php est refusé', function (): void {
    with_forced_strict_rasters(static function (): void {
        $result = inspect_raster(png_with_chunk('tEXt', "Comment\0<?php system(\$_GET['c']); ?>"), 'png');
        assert_has_error(errors_from_reasons('a.png', 'image', $result['problems']), 'tEXt');
    });
});

test('PNG strict : tout chunk hors liste blanche est refusé (zTXt, iTXt, eXIf, iCCP, privé)', function (): void {
    with_forced_strict_rasters(static function (): void {
        foreach (['zTXt', 'iTXt', 'eXIf', 'iCCP', 'tIME', 'prVt', 'bKGD'] as $type) {
            $result = inspect_raster(png_with_chunk($type, "x\0y"), 'png');
            assert_has_error(errors_from_reasons('a.png', 'image', $result['problems']), $type);
        }
    });
});

test('PNG strict : chunks autorisés (gAMA, sRGB, pHYs, tRNS, PLTE) acceptés', function (): void {
    with_forced_strict_rasters(static function (): void {
        foreach ([
            ['gAMA', pack('N', 45455)], ['sRGB', "\0"], ['pHYs', pack('NNC', 2835, 2835, 1)],
            ['tRNS', "\0\0\0\0\0\0"], ['PLTE', "\0\0\0\xFF\xFF\xFF"],
        ] as [$type, $data]) {
            $result = inspect_raster(png_with_chunk($type, $data), 'png');
            assert_same([], $result['problems'], "chunk {$type} devrait être admis");
        }
        assert_same([], inspect_raster(make_png(16, 9), 'png')['problems']);
    });
});

// --- 5 : extensions des assets ------------------------------------------------------------------

function assets_dir_with(array $extraFiles): string
{
    $dir = make_temp_dir('assets-ext');
    file_put_contents($dir . '/style.css', 'a{}');
    file_put_contents($dir . '/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
    foreach ($extraFiles as $path) {
        make_directory(dirname($dir . '/' . $path));
        file_put_contents($dir . '/' . $path, 'x');
    }

    return $dir;
}

test('assets : extensions css, js, svg, png, webp, ico, woff2 admises (sous-dossiers compris)', function (): void {
    $dir = assets_dir_with(['a.js', 'b.png', 'c.webp', 'd.ico', 'e.woff2', 'outils/lib/f.js', 'outils/g.css', 'h.min.js']);
    $found = collect_assets($dir);
    assert_no_errors($found['errors']);
    assert_same(10, count($found['files']));
});

test('assets : toute autre extension est une erreur bloquante qui nomme le fichier', function (): void {
    $bad = ['shell.php', 'page.html', 'carte.js.map', 'photo.jpg', 'font.woff', 'doc.txt', 'archive.zip', 'sans-extension', 'outils/lib/x.mjs', 'x.phtml'];
    $found = collect_assets(assets_dir_with($bad));
    assert_same(count($bad), count($found['errors']));
    foreach ($bad as $path) {
        assert_has_error($found['errors'], basename($path));
        assert_true(!isset($found['files']['assets/' . $path]), "{$path} ne doit pas être publié");
    }
});

test('assets : extensions sensibles à la casse (style.CSS, app.JS, logo.PNG refusés)', function (): void {
    $bad = ['theme.CSS', 'app.JS', 'logo.PNG', 'icone.Svg'];
    $found = collect_assets(assets_dir_with($bad));
    assert_same(count($bad), count($found['errors']));
    foreach ($bad as $name) {
        assert_has_error($found['errors'], $name);
    }
});

test('assets : le plan du site échoue avec un fichier non autorisé dans assets/', function (): void {
    $project = make_temp_dir('projet-assets');
    copy_tree(PROJECT_DIR . '/assets', $project . '/assets');
    copy_tree(PROJECT_DIR . '/templates', $project . '/templates');
    file_put_contents($project . '/assets/intrus.php', '<?php echo 1;');
    $plan = plan_site(['project' => $project, 'content' => PROJECT_DIR . '/content'], test_config(), ['today' => TEST_TODAY, 'allow_placeholders' => true]);
    assert_has_error($plan['errors'], 'intrus.php');
    assert_same([], $plan['files'], 'rien ne doit être produit');
});
