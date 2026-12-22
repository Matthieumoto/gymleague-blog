<?php

declare(strict_types=1);

// Tests du dossier static/ : recopie telle quelle dans la sortie, garde-fous, sitemap et lien d'accueil.

/** Dossier static/ temporaire garni de $files (chemin relatif => contenu). */
function make_static_dir(array $files = []): string
{
    $dir = make_temp_dir('static') . '/static';
    mkdir($dir, 0775, true);
    foreach ($files as $path => $content) {
        make_directory(dirname($dir . '/' . $path));
        file_put_contents($dir . '/' . $path, $content);
    }

    return $dir;
}

/** Fichier creux de $size octets (rapide, sans écrire les données). */
function make_sparse_file(string $path, int $size): void
{
    make_directory(dirname($path));
    $handle = fopen($path, 'wb');
    ftruncate($handle, $size);
    fclose($handle);
}

/** Plan des fixtures avec un dossier static/ donné. */
function plan_with_static(string $staticDir): array
{
    $paths = ['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => $staticDir];

    return plan_site($paths, test_config(), ['today' => TEST_TODAY]);
}

const STATIC_GAME_FILES = [
    'jeu/index.html' => "<!doctype html><title>Jeu</title>\n",
    'jeu/js/main.js' => "export const a = 1;\n",
    'jeu/huss.mp3' => "ID3\x03\0\xff\xfb\x90\0\x00binaire",
];

test('static : dossier absent ou vide, rien n\'est copié et aucune erreur', function (): void {
    $missing = collect_static(make_temp_dir('static-absent') . '/static');
    assert_same([], $missing['files']);
    assert_no_errors($missing['errors']);
    $empty = collect_static(make_static_dir());
    assert_same([], $empty['files']);
    assert_no_errors($empty['errors']);
});

test('static : tous les fichiers sont lus octet pour octet, chemins relatifs triés', function (): void {
    $found = collect_static(make_static_dir(STATIC_GAME_FILES + ['jeu/vendor/three/LICENSE.txt' => 'MIT']));
    assert_no_errors($found['errors']);
    assert_same(['jeu/huss.mp3', 'jeu/index.html', 'jeu/js/main.js', 'jeu/vendor/three/LICENSE.txt'], array_keys($found['files']));
    assert_same(STATIC_GAME_FILES['jeu/huss.mp3'], $found['files']['jeu/huss.mp3']);
});

test('static : toutes les extensions de la liste blanche sont admises', function (): void {
    $files = [];
    foreach (ALLOWED_STATIC_EXTENSIONS as $extension) {
        $files["jeu/fichier.{$extension}"] = "contenu {$extension}";
    }
    assert_same(
        ['css', 'glb', 'html', 'jpg', 'js', 'json', 'mjs', 'mp3', 'ogg', 'png', 'svg', 'txt', 'wav', 'webp', 'woff2'],
        (static function (array $list): array {
            sort($list);

            return $list;
        })(ALLOWED_STATIC_EXTENSIONS)
    );
    $found = collect_static(make_static_dir($files));
    assert_no_errors($found['errors']);
    assert_same(count(ALLOWED_STATIC_EXTENSIONS), count($found['files']));
});

// En-tête binaire d'un glTF 2.0 (magie « glTF », version 2), suivi d'octets quelconques.
const STATIC_GLB_MODEL = "glTF\x02\x00\x00\x00\x14\x00\x00\x00\x00\xff\x7f\x80binaire";

test('static : un modèle 3D .glb et sa licence .txt sont recopiés octet pour octet et listés dans le manifeste', function (): void {
    $files = STATIC_GAMES_FILES + [
        'jeux/gym-tycoon/modeles/banc.glb' => STATIC_GLB_MODEL,
        'jeux/gym-tycoon/modeles/LICENCE-banc.txt' => "CC0 1.0\n",
    ];
    $plan = plan_with_static(make_static_dir($files));
    assert_no_errors($plan['errors']);
    assert_same(STATIC_GLB_MODEL, $plan['files']['jeux/gym-tycoon/modeles/banc.glb']);
    assert_same("CC0 1.0\n", $plan['files']['jeux/gym-tycoon/modeles/LICENCE-banc.txt']);
    $manifest = json_decode($plan['files'][MANIFEST_FILE], true, 512, JSON_THROW_ON_ERROR);
    $listed = array_column($manifest['files'], null, 'path');
    assert_same(sha1(STATIC_GLB_MODEL), $listed['jeux/gym-tycoon/modeles/banc.glb']['sha1']);
    assert_same(strlen(STATIC_GLB_MODEL), $listed['jeux/gym-tycoon/modeles/banc.glb']['size']);
});

test('static : un exécutable .exe à côté des modèles reste refusé, rien n\'est planifié', function (): void {
    $dir = make_static_dir(['jeux/gym-tycoon/modeles/banc.glb' => STATIC_GLB_MODEL, 'jeux/gym-tycoon/modeles/outil.exe' => "MZ\x90\x00"]);
    $found = collect_static($dir);
    assert_has_error($found['errors'], 'outil.exe');
    assert_has_error($found['errors'], 'extension non autorisée');
    assert_same([], $found['files']);
    assert_same([], plan_with_static($dir)['files']);
});

test('static : extension hors liste, sans extension ou en majuscules, erreur bloquante qui nomme le fichier', function (): void {
    foreach (['jeu/serveur.php', 'jeu/LISEZMOI', 'jeu/Main.JS', 'jeu/archive.tar.gz', 'jeu/page.htm', 'jeu/favicon.ico'] as $bad) {
        $found = collect_static(make_static_dir(['jeu/index.html' => '<p>ok</p>', $bad => 'x']));
        assert_has_error($found['errors'], basename($bad));
        assert_has_error($found['errors'], 'extension');
        assert_contains($bad, $found['errors'][0]['file'], "l'erreur doit viser {$bad}");
    }
});

test('static : lien symbolique refusé (fichier, dossier, imbriqué, racine)', function (): void {
    $dir = make_static_dir(['jeu/index.html' => '<p>ok</p>']);
    $outside = make_temp_dir('static-hors');
    file_put_contents($outside . '/secret.js', 'secret');
    symlink($outside . '/secret.js', $dir . '/jeu/lien.js');
    assert_has_error(collect_static($dir)['errors'], 'lien symbolique');
    unlink($dir . '/jeu/lien.js');

    symlink($outside, $dir . '/jeu/dossier-lien');
    $found = collect_static($dir);
    assert_has_error($found['errors'], 'lien symbolique');
    assert_same([], $found['files']);
    unlink($dir . '/jeu/dossier-lien');

    mkdir($dir . '/jeu/a/b', 0775, true);
    symlink($outside . '/secret.js', $dir . '/jeu/a/b/profond.js');
    assert_has_error(collect_static($dir)['errors'], 'lien symbolique');

    $root = make_temp_dir('static-racine') . '/static';
    symlink($outside, $root);
    assert_has_error(collect_static($root)['errors'], 'lien symbolique');
});

test('static : fichier ou dossier caché refusé, à tout niveau', function (): void {
    foreach (['.DS_Store', 'jeu/.env', 'jeu/.git/config.json', 'jeu/js/.cache/a.js'] as $hidden) {
        $found = collect_static(make_static_dir(['jeu/index.html' => '<p>ok</p>', $hidden => 'x']));
        assert_has_error($found['errors'], 'caché');
        assert_same([], $found['files']);
    }
});

test('static : taille maximale de 5 Mo par fichier', function (): void {
    $dir = make_static_dir(['jeu/index.html' => '<p>ok</p>']);
    make_sparse_file($dir . '/jeu/pile.mp3', MAX_STATIC_FILE_BYTES);
    assert_no_errors(collect_static($dir)['errors']);
    make_sparse_file($dir . '/jeu/trop.mp3', MAX_STATIC_FILE_BYTES + 1);
    $errors = collect_static($dir)['errors'];
    assert_has_error($errors, 'trop volumineux');
    assert_contains('trop.mp3', $errors[0]['file']);
    assert_same(5 * 1024 * 1024, MAX_STATIC_FILE_BYTES);
});

test('static : taille totale maximale de 30 Mo', function (): void {
    assert_same(30 * 1024 * 1024, MAX_STATIC_TOTAL_BYTES);
    $dir = make_static_dir();
    for ($i = 0; $i < 6; $i++) {
        make_sparse_file($dir . "/jeu/a{$i}.mp3", MAX_STATIC_FILE_BYTES);
    }
    assert_no_errors(collect_static($dir)['errors'], 'exactement 30 Mo : admis');
    make_sparse_file($dir . '/jeu/b.mp3', 1);
    $found = collect_static($dir);
    assert_has_error($found['errors'], 'taille totale');
    assert_same([], $found['files']);
});

test('static : chemin non sûr refusé par assert_safe_relative_path', function (): void {
    $found = collect_static(make_static_dir(["jeu/a\x01b.js" => 'x']));
    assert_has_error($found['errors'], 'chemin');
    assert_same([], $found['files']);
});

test('static : plan_site recopie static/ tel quel et le liste dans le manifeste', function (): void {
    $plan = plan_with_static(make_static_dir(STATIC_GAME_FILES));
    assert_no_errors($plan['errors']);
    foreach (STATIC_GAME_FILES as $path => $content) {
        assert_same($content, $plan['files'][$path], $path);
    }
    $manifest = json_decode($plan['files'][MANIFEST_FILE], true, 512, JSON_THROW_ON_ERROR);
    $listed = array_column($manifest['files'], null, 'path');
    assert_same(sha1(STATIC_GAME_FILES['jeu/huss.mp3']), $listed['jeu/huss.mp3']['sha1']);
    assert_same(strlen(STATIC_GAME_FILES['jeu/index.html']), $listed['jeu/index.html']['size']);
});

test('static : la sortie écrite sur disque est identique et passe la vérification du manifeste', function (): void {
    $plan = plan_with_static(make_static_dir(STATIC_GAME_FILES));
    $out = make_temp_dir('static-out') . '/dist';
    write_site($plan['files'], $out);
    foreach (STATIC_GAME_FILES as $path => $content) {
        assert_same($content, read_file_contents($out . '/' . $path), $path);
    }
    verify_site_dir($out);
});

test('static : un chemin qui entre en collision avec un fichier produit est une erreur bloquante', function (): void {
    $colliding = [
        'index.html', 'Index.html', 'robots.txt', 'llms.txt', 'manifest.json', 'Assets/x.js', 'Musculation/x.js', '404.html', '404/index.html',
        'assets/style.css', 'assets/nouveau.js', 'musculation/index.html', 'fitness/mobilite-matin/index.html',
        'fitness/autre.js', 'a-propos/index.html', 'mentions-legales/x.html',
    ];
    foreach ($colliding as $path) {
        $plan = plan_with_static(make_static_dir(['jeu/index.html' => '<p>ok</p>', $path => 'x']));
        assert_has_error($plan['errors'], 'collision');
        assert_has_error($plan['errors'], $path);
        assert_same([], $plan['files'], "{$path} : aucun fichier ne doit être planifié");
    }
});

test('static : sitemap.xml dans static/ est refusé (extension et nom réservé), rien n\'est planifié', function (): void {
    $plan = plan_with_static(make_static_dir(['jeu/index.html' => '<p>ok</p>', 'sitemap.xml' => '<urlset/>']));
    assert_true($plan['errors'] !== [], 'erreur bloquante attendue');
    assert_same([], $plan['files']);
});

test('static : une erreur de static/ bloque le plan avec le nom du fichier', function (): void {
    $plan = plan_with_static(make_static_dir(['jeu/index.html' => '<p>ok</p>', 'jeu/mauvais.php' => '<?php']));
    assert_has_error($plan['errors'], 'mauvais.php');
    assert_same([], $plan['files']);
});

test('static : sans static/, la sortie ne contient aucun fichier de jeu', function (): void {
    $plan = plan_with_static(make_temp_dir('static-vide') . '/static');
    assert_no_errors($plan['errors']);
    assert_true(!isset($plan['files']['jeu/index.html']));
});

test('static : sitemap, une entrée par dossier de premier niveau ayant un index.html, après les pages', function (): void {
    $plan = plan_with_static(make_static_dir(STATIC_GAME_FILES + [
        'sans-index/page.html' => '<p>x</p>',
        'autre/index.html' => '<p>autre</p>',
        'humans.txt' => 'équipe',
        'jeu/sous/index.html' => '<p>profond</p>',
    ]));
    assert_no_errors($plan['errors']);
    $sitemap = $plan['files']['sitemap.xml'];
    assert_contains('<loc>https://gymleague.fr/jeu/</loc>', $sitemap);
    assert_contains('<loc>https://gymleague.fr/autre/</loc>', $sitemap);
    assert_not_contains('sans-index', $sitemap);
    assert_not_contains('humans', $sitemap);
    assert_not_contains('/jeu/sous/', $sitemap);
    assert_true(
        strpos($sitemap, 'mentions-legales/</loc>') < strpos($sitemap, '/autre/</loc>')
        && strpos($sitemap, '/autre/</loc>') < strpos($sitemap, '/jeu/</loc>'),
        'entrées statiques après les pages, triées'
    );
});

test('static : le sitemap sans static/ reste inchangé', function (): void {
    $plan = plan_with_static(make_temp_dir('static-vide2') . '/static');
    assert_not_contains('/jeu/', $plan['files']['sitemap.xml']);
});

test('en-tête : lien « Jouer » vers /jeu/ en haut à droite, sur toutes les pages HTML générées', function (): void {
    $files = plan_with_static(make_static_dir(STATIC_GAME_FILES))['files'];
    $pages = array_filter(array_keys($files), fn (string $path): bool => str_ends_with($path, '.html') && !str_starts_with($path, 'jeu/'));
    assert_true(count($pages) > 1, 'plusieurs pages générées');
    foreach ($pages as $path) {
        $html = $files[$path];
        assert_true(preg_match('~<ul class="nav-list">.*<li class="nav-game"><a href="/jeu/">Jouer</a></li>\s*<li class="nav-member"><a href="https://app.gymleague.fr">Espace membre</a></li>\s*</ul>~s', $html) === 1, "Jouer puis Espace membre, en fin de navigation : $path");
    }
});

const STATIC_GAMES_FILES = STATIC_GAME_FILES + [
    'jeux/index.html' => "<!doctype html><title>Jeux</title>\n",
    'jeux/gym-tycoon/index.html' => "<!doctype html><title>Gym Tycoon</title>\n",
];

test('en-tête : avec le catalogue, « Jeux » vers /jeux/ remplace « Jouer », sur toutes les pages HTML générées', function (): void {
    $files = plan_with_static(make_static_dir(STATIC_GAMES_FILES))['files'];
    $pages = array_filter(array_keys($files), fn (string $path): bool => str_ends_with($path, '.html') && !str_starts_with($path, 'jeu/') && !str_starts_with($path, 'jeux/'));
    assert_true(count($pages) > 1, 'plusieurs pages générées');
    foreach ($pages as $path) {
        $html = $files[$path];
        assert_true(preg_match('~<ul class="nav-list">.*<li class="nav-game"><a href="/jeux/">Jeux</a></li>\s*<li class="nav-member">~s', $html) === 1, "Jeux dans la navigation : $path");
        assert_not_contains('>Jouer</a></li>', preg_replace('~<section class="section bloc-jeu".*?</section>~s', '', $html));
        assert_contains('<li><a href="/jeux/">Jeux</a></li>', $html);   // pied de page
    }
});

test('sitemap : le catalogue /jeux/ est listé, la démo /jeux/gym-tycoon/ (en développement) ne l\'est pas', function (): void {
    $sitemap = plan_with_static(make_static_dir(STATIC_GAMES_FILES))['files']['sitemap.xml'];
    assert_contains('<loc>https://gymleague.fr/jeux/</loc>', $sitemap);
    assert_contains('<loc>https://gymleague.fr/jeu/</loc>', $sitemap);
    assert_not_contains('gym-tycoon', $sitemap);
});

test('en-tête : pas de catalogue généré → « Jouer » vers /jeu/ conservé, jamais de lien /jeux/ mort', function (): void {
    $files = plan_with_static(make_static_dir(STATIC_GAME_FILES))['files'];
    foreach ($files as $path => $html) {
        if (str_ends_with($path, '.html') && !str_starts_with($path, 'jeu/')) {
            assert_not_contains('href="/jeux/"', $html);
        }
    }
    assert_contains('<li class="nav-game"><a href="/jeu/">Jouer</a></li>', $files['index.html']);
});

test('en-tête : lien « Espace membre » vers app.gymleague.fr sur toutes les pages HTML, avec ou sans jeu', function (): void {
    foreach ([make_static_dir(STATIC_GAME_FILES), make_temp_dir('static-vide4') . '/static'] as $dir) {
        $files = plan_with_static($dir)['files'];
        $pages = array_filter(array_keys($files), fn (string $path): bool => str_ends_with($path, '.html') && !str_starts_with($path, 'jeu/'));
        assert_true(count($pages) > 1, 'plusieurs pages générées');
        foreach ($pages as $path) {
            assert_contains('<li class="nav-member"><a href="https://app.gymleague.fr">Espace membre</a></li>', $files[$path]);
        }
    }
});

test('accueil : plus de gros bloc de promotion du jeu', function (): void {
    $home = plan_with_static(make_static_dir(STATIC_GAME_FILES))['files']['index.html'];
    assert_not_contains('game-promo', $home);
    assert_not_contains('Lancer le jeu', $home);
});

test('en-tête : pas de lien vers le jeu sans jeu/index.html dans la sortie', function (): void {
    foreach ([make_temp_dir('static-vide3') . '/static', make_static_dir(['jeu/js/main.js' => 'x']), make_static_dir(['autre/index.html' => 'x'])] as $dir) {
        $files = plan_with_static($dir)['files'];
        foreach ($files as $path => $html) {
            if (str_ends_with($path, '.html')) {
                assert_not_contains('href="/jeu/"', $html);
                assert_not_contains('nav-game', $html);
            }
        }
    }
});

test('static : style du lien Jouer avec les jetons existants', function (): void {
    $css = read_file_contents(PROJECT_DIR . '/assets/style.css');
    assert_true(preg_match('~\.nav-game a\s*\{[^}]*var\(--accent\)~', $css) === 1, '.nav-game a en couleur d\'accent');
    assert_true(preg_match('~\.game-promo|\.button\s*\{~', $css) === 0, 'anciens styles du bloc retirés');
});

test('static : README documente le dossier static/ et la confiance accordée au HTML du jeu', function (): void {
    $readme = read_file_contents(PROJECT_DIR . '/README.md');
    assert_contains('Dossier static/', $readme);
    assert_contains('ALLOWED_STATIC_EXTENSIONS', $readme);
    assert_contains('5 Mo', $readme);
    assert_contains('30 Mo', $readme);
    assert_contains('code de confiance', $readme);
});

test('static : le labo de développement reste dans le dépôt, jamais dans le site', function (): void {
    $kept = ['jeux/gym-tycoon/index.html' => '<p>jeu</p>', 'jeux/gym-tycoon/js/ui/pbr.js' => 'export {};', 'jeux/gym-tycoon/js/laboratoire.js' => 'export {};'];
    $dev = ['jeux/gym-tycoon/labo.html' => '<p>labo</p>', 'jeux/gym-tycoon/labo-gens.html' => '<p>labo</p>', 'jeux/gym-tycoon/js/labo/main.js' => 'export {};', 'jeux/gym-tycoon/js/labo/sous/a.css' => 'a{}'];
    $found = collect_static(make_static_dir($kept + $dev));
    assert_no_errors($found['errors']);
    assert_same(['jeux/gym-tycoon/index.html', 'jeux/gym-tycoon/js/laboratoire.js', 'jeux/gym-tycoon/js/ui/pbr.js'], array_keys($found['files']));
    $bad = collect_static(make_static_dir($kept + ['jeux/gym-tycoon/js/labo/outil.exe' => 'MZ']));
    assert_has_error($bad['errors'], 'extension non autorisée');
});

test('static : dans le vrai dossier, aucune page « labo » ne sort, même nouvelle', function (): void {
    $found = collect_static(dirname(__DIR__) . '/static');
    assert_no_errors($found['errors']);
    $leaked = array_filter(array_keys($found['files']), static fn(string $path): bool => preg_match('#(^|/)labo([-/.]|$)#', $path) === 1);
    assert_same([], array_values($leaked), 'page de développement à ajouter à STATIC_DEV_ONLY');
});
