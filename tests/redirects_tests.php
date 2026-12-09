<?php

declare(strict_types=1);

// Tests des redirections 301 vers l'application (src/redirects.php, redirects.php).

const TEST_REDIRECTS = [
    'destination' => 'https://app.gymleague.fr',
    'routes' => [
        'leaderboard.php' => ['to' => '/leaderboard.php', 'params' => ['muscle' => '/^[a-z_]{1,50}$/']],
        'muscles/' => ['to' => '/muscles/'],
        'muscles/mollets.php' => ['to' => '/muscles/mollets.php'],
    ],
];

test('redirections : le fichier du projet est valide et sans collision avec la sortie', function (): void {
    $redirects = require PROJECT_DIR . '/redirects.php';
    assert_no_errors(redirect_errors($redirects, [], 'redirects.php'));
    assert_true(count($redirects['routes']) >= 40, 'les pages du sitemap de l\'application sont toutes couvertes');
    assert_true(!isset($redirects['routes']['']), 'l\'accueil n\'est jamais redirigé');
});

test('redirections : un dossier produit un index.php, une page .php son propre fichier', function (): void {
    $files = redirect_files(TEST_REDIRECTS);
    assert_same(['leaderboard.php', 'muscles/index.php', 'muscles/mollets.php'], array_keys($files));
    foreach ($files as $path => $code) {
        assert_contains('https://app.gymleague.fr/', $code, $path);
        assert_contains('301', $code, $path);
    }
});

test('redirections : destination hors app, chemin ou motif invalide, collision refusés', function (): void {
    $bad = fn(array $routes, string $dest = 'https://app.gymleague.fr') => redirect_errors(['destination' => $dest, 'routes' => $routes], ['simulateur.php' => 'x'], 'r.php');
    assert_has_error($bad([], 'https://evil.example'), 'destination attendue');
    assert_has_error($bad(['../etc.php' => ['to' => '/a']]), 'chemin invalide');
    assert_has_error($bad(['a.php' => ['to' => '//evil.example/']]), 'destination');
    assert_has_error($bad(['a.php' => ['to' => 'https://evil.example/']]), 'destination');
    assert_has_error($bad(['a.php' => ['to' => '/a', 'params' => ['x' => '(']]]), 'motif invalide');
    assert_has_error($bad(['simulateur.php' => ['to' => '/simulateur.php']]), 'collision');
});

test('redirections : le build les produit seulement quand le fichier est fourni, et les liste au manifeste', function (): void {
    $paths = ['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR];
    $without = plan_site($paths, test_config(), ['today' => TEST_TODAY]);
    assert_true(!isset($without['files']['leaderboard.php']));
    $with = plan_site($paths + ['redirects' => PROJECT_DIR . '/redirects.php'], test_config(), ['today' => TEST_TODAY]);
    assert_no_errors($with['errors']);
    assert_contains('Location', $with['files']['leaderboard.php']);
    assert_contains('muscles/index.php', $with['files'][MANIFEST_FILE]);
});
