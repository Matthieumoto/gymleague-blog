<?php

declare(strict_types=1);

// php tests/security/crawl_ssrf.php : le crawler refuse les destinations internes (DNS simulé, sans réseau).

require __DIR__ . '/harness.php';
require __DIR__ . '/../../growth/src/lib.php';
require __DIR__ . '/../../growth/src/crawl.php';

foreach (['127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '::ffff:192.168.0.1', '224.0.0.1'] as $ip) {
    check(!growth_ip_is_public($ip), "adresse refusée : {$ip}");
}
foreach (['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111'] as $ip) {
    check(growth_ip_is_public($ip), "adresse publique acceptée : {$ip}");
}

$dns = static fn(string $h): array => match ($h) {
    'ok.example' => ['93.184.216.34'],
    'interne.example' => ['10.1.2.3'],
    'mixte.example' => ['93.184.216.34', '127.0.0.1'],
    'v6.example' => ['::1'],
    default => [],
};
check(growth_public_ips('ok.example', $dns) === ['93.184.216.34'], 'hôte public résolu accepté');
check(growth_public_ips('interne.example', $dns) === null, 'hôte résolu vers IP privée refusé');
check(growth_public_ips('mixte.example', $dns) === null, 'une seule IP interne parmi les réponses suffit à refuser');
check(growth_public_ips('v6.example', $dns) === null, 'hôte résolu vers ::1 refusé');
check(growth_public_ips('inconnu.example', $dns) === null, 'hôte introuvable refusé');
check(growth_public_ips('192.168.1.1', $dns) === null, 'IP privée littérale refusée');
check(growth_public_ips('[::1]', $dns) === null, 'IPv6 loopback littérale refusée');

// growth_fetch : refus avant toute connexion (aucun réseau n'est utilisé dans ces cas).
foreach (['http://192.168.1.1/', 'http://127.0.0.1:8080/x', 'ftp://ok.example/f', 'file:///etc/hosts', 'gopher://ok.example/', 'http://interne.example/', 'http://[::1]/'] as $u) {
    $r = growth_fetch($u, 1000, $dns);
    check($r['code'] === 0 && $r['body'] === '', "fetch refusé : {$u}");
}
sec_done();
