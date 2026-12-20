<?php

declare(strict_types=1);

// php tests/security/crawl_ssrf.php : le crawler refuse les destinations internes (DNS simulé, sans réseau).

require __DIR__ . '/harness.php';
require __DIR__ . '/../../growth/src/lib.php';
require __DIR__ . '/../../growth/src/crawl.php';

foreach (['127.0.0.1', '10.0.0.5', '192.168.1.1', '172.16.0.1', '169.254.169.254', '0.0.0.0', '100.64.0.1', '::1', 'fe80::1', 'fc00::1', '::ffff:127.0.0.1', '::ffff:192.168.0.1', '224.0.0.1', '198.18.0.1', '198.19.255.1', '192.0.0.8', '192.88.99.1', '2002:7f00:1::1', '2001:0:4136:e378:8000:63bf:3fff:fdd2', 'fec0::1', 'ff02::1'] as $ip) {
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

// Port conservé lors d'une redirection relative.
check(growth_absolute('/x', 'http://ok.example:8080/a/b') === 'http://ok.example:8080/x', 'growth_absolute garde le port (chemin absolu)');
check(growth_absolute('y', 'http://ok.example:8080/a/b') === 'http://ok.example:8080/a/y', 'growth_absolute garde le port (chemin relatif)');

// Boucle de redirection avec un faux growth_fetch_once : les cibles sont validées à chaque saut par le vrai code
// réseau, ici simulé en appliquant le même contrôle d'hôte avant de « répondre ».
$calls = [];
$fake = static function (string $url, int $max, ?callable $res) use (&$calls, $dns): array {
    $calls[] = $url;
    $host = (string) parse_url($url, PHP_URL_HOST);
    if (growth_public_ips($host, $dns) === null) {
        return ['code' => 0, 'body' => '', 'lastmod' => null, 'location' => null];
    }
    return match ($url) {
        'https://ok.example/a' => ['code' => 302, 'body' => '', 'lastmod' => null, 'location' => '/b'],
        'https://ok.example/b' => ['code' => 200, 'body' => 'fin', 'lastmod' => null, 'location' => null],
        'https://ok.example/evil' => ['code' => 301, 'body' => '', 'lastmod' => null, 'location' => 'http://interne.example/admin'],
        'https://ok.example/loop' => ['code' => 302, 'body' => '', 'lastmod' => null, 'location' => '/loop'],
        default => ['code' => 200, 'body' => 'SECRET', 'lastmod' => null, 'location' => null],
    };
};
$r = growth_fetch('https://ok.example/a', 1000, $dns, $fake);
check($r['code'] === 200 && $r['body'] === 'fin' && $r['url'] === 'https://ok.example/b', 'redirection relative suivie');
$calls = [];
$r = growth_fetch('https://ok.example/evil', 1000, $dns, $fake);
check($r['code'] === 0 && $r['body'] === '' && $calls === ['https://ok.example/evil', 'http://interne.example/admin'], 'redirection vers un hôte interne refusée');
$calls = [];
$r = growth_fetch('https://ok.example/loop', 1000, $dns, $fake);
check($r['code'] === 0 && count($calls) === GROWTH_MAX_REDIRECTS + 1, 'boucle de redirections bornée');

// Même scénario avec le vrai growth_fetch_once pour les sauts vers un hôte autre que ok.example (refus avant toute connexion).
foreach (['http://127.0.0.1:9/', 'http://169.254.169.254/', 'http://interne.example/'] as $target) {
    $redirecting = static fn(string $u, int $m, ?callable $r): array => $u === 'https://ok.example/go'
        ? ['code' => 302, 'body' => '', 'lastmod' => null, 'location' => $target]
        : growth_fetch_once($u, $m, $r);
    $r = growth_fetch('https://ok.example/go', 1000, $dns, $redirecting);
    check($r['code'] === 0 && $r['body'] === '', "vrai refus au saut vers {$target}");
}
sec_done();
