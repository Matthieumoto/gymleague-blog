<?php

declare(strict_types=1);

// php tests/security/indexnow_hosts.php : le sitemap ne peut désigner que des URL https de l'hôte attendu.

require __DIR__ . '/harness.php';
require __DIR__ . '/../../src/indexnow.php';

$base = 'https://app.gymleague.fr';
$entries = [
    'https://app.gymleague.fr/a/' => '2026-01-01',
    'https://app.gymleague.fr/b/' => '',
    'http://app.gymleague.fr/c/' => '',
    'https://evil.example/x' => '',
    'https://app.gymleague.fr.evil.example/x' => '',
    'https://user@app.gymleague.fr/x' => '',
    'https://app.gymleague.fr:8443/x' => '',
    'http://169.254.169.254/latest' => '',
    'file:///etc/passwd' => '',
    'ftp://app.gymleague.fr/x' => '',
    '/relative' => '',
];
$kept = indexnow_same_host_entries($entries, $base);
check(array_keys($kept) === ['https://app.gymleague.fr/a/', 'https://app.gymleague.fr/b/'], 'seules les URL https du bon hôte restent');
check($kept['https://app.gymleague.fr/a/'] === '2026-01-01', 'la signature est conservée');
sec_done();
