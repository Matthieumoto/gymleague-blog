<?php

declare(strict_types=1);

test('indexnow : une clé valide fait 8 à 128 caractères alphanumériques ou tirets', function (): void {
    assert_true(indexnow_key_valid('a1b2c3d4e5f60718293a4b5c6d7e8f90'));
    assert_true(!indexnow_key_valid('court'));
    assert_true(!indexnow_key_valid('clé avec espace et accents é'));
    assert_true(!indexnow_key_valid(str_repeat('a', 129)));
});

test('indexnow : le sitemap est lu en url => lastmod, lastmod vide si absent', function (): void {
    $xml = '<urlset><url><loc>https://x.fr/a/</loc><lastmod>2026-12-01</lastmod></url><url><loc>https://x.fr/b/</loc></url></urlset>';
    assert_same(['https://x.fr/a/' => '2026-12-01', 'https://x.fr/b/' => ''], indexnow_sitemap_entries($xml));
});

test('indexnow : seules les URL nouvelles ou réellement modifiées sont notifiées', function (): void {
    $avant = ['https://x.fr/a/' => '2026-12-01', 'https://x.fr/b/' => 'h1', 'https://x.fr/c/' => '2026-11-01'];
    $apres = ['https://x.fr/a/' => '2026-12-05', 'https://x.fr/b/' => 'h1', 'https://x.fr/c/' => '2026-11-01', 'https://x.fr/d/' => '2026-12-05'];
    assert_same(['https://x.fr/a/', 'https://x.fr/d/'], indexnow_changed($avant, $apres));
    assert_same([], indexnow_changed($apres, $apres));
});

test('indexnow : une page retirée du sitemap n\'est jamais notifiée', function (): void {
    assert_same([], indexnow_changed(['https://x.fr/a/' => '1'], []));
});

test('indexnow : la charge utile désigne le fichier clé du même hôte', function (): void {
    $p = indexnow_payload('https://app.gymleague.fr', 'a1b2c3d4e5f60718', ['https://app.gymleague.fr/x.php']);
    assert_same('app.gymleague.fr', $p['host']);
    assert_same('https://app.gymleague.fr/a1b2c3d4e5f60718.txt', $p['keyLocation']);
    assert_same(['https://app.gymleague.fr/x.php'], $p['urlList']);
});

test('indexnow : une URL d\'un autre hôte est écartée de la charge utile', function (): void {
    $p = indexnow_payload('https://gymleague.fr', 'a1b2c3d4e5f60718', ['https://gymleague.fr/a/', 'https://evil.example/b/']);
    assert_same(['https://gymleague.fr/a/'], $p['urlList']);
});

test('indexnow : le build publie le fichier clé quand la clé est configurée', function (): void {
    $config = require __DIR__ . '/../config.php';
    assert_true(indexnow_key_valid((string)($config['indexnow_key'] ?? '')), 'config.php doit porter indexnow_key');
    $root = dirname(__DIR__);
    $result = plan_site(['project' => $root, 'content' => $root . '/content', 'muscles' => $root . '/donnees/muscles', 'exercices' => $root . '/donnees/exercices'], $config, ['today' => date('Y-m-d')])['files'];
    assert_same($config['indexnow_key'] . "\n", $result[$config['indexnow_key'] . '.txt'] ?? null);
});
