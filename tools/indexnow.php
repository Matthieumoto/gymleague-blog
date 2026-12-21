<?php

declare(strict_types=1);

/**
 * Notifie Bing (IndexNow) des pages publiées ou réellement modifiées sur
 * gymleague.fr et app.gymleague.fr.
 *
 * Usage : php tools/indexnow.php [--init] [--dry-run] [--site=blog|app] [--send=URL ...]
 *   --init     enregistre l'état actuel des sitemaps sans rien envoyer
 *              (obligatoire au premier lancement : pas d'envoi en masse)
 *   --dry-run  affiche ce qui partirait, n'envoie rien, ne change pas l'état
 *   --send=URL ajoute une URL à notifier même si son signal n'a pas bougé (une
 *              modification réelle que le sitemap ne reflète pas) ; répétable
 *
 * Principe : on lit le sitemap en ligne, on compare à deploy/indexnow-state.json
 * et on n'envoie que les URL nouvelles ou dont la signature a changé. La
 * signature est le lastmod du sitemap ; à défaut (blog : accueil, pages),
 * l'empreinte du HTML. À lancer après chaque déploiement.
 */

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require __DIR__ . '/../src/indexnow.php';

const INDEXNOW_SITES = ['blog' => 'https://gymleague.fr', 'app' => 'https://app.gymleague.fr'];

function http(string $url, ?string $json = null): array
{
    $ctx = stream_context_create(['http' => [
        'method' => $json === null ? 'GET' : 'POST',
        'header' => "User-Agent: gymleague-indexnow\r\n" . ($json === null ? '' : "Content-Type: application/json; charset=utf-8\r\n"),
        'content' => $json ?? '',
        'timeout' => 30,
        'follow_location' => 0,
        'ignore_errors' => true,
    ]]);
    $body = @file_get_contents($url, false, $ctx);
    $status = 0;
    foreach ($http_response_header ?? [] as $line) {
        if (preg_match('~^HTTP/\S+ (\d{3})~', $line, $m) === 1) {
            $status = (int)$m[1];
        }
    }

    return [$status, $body === false ? '' : $body];
}

$config = require __DIR__ . '/../config.php';
$key = (string)($config['indexnow_key'] ?? '');
if (!indexnow_key_valid($key)) {
    fwrite(STDERR, "config.php : indexnow_key absente ou invalide.\n");
    exit(1);
}
$init = in_array('--init', $argv, true);
$dry = in_array('--dry-run', $argv, true);
$only = null;
$forced = [];
foreach ($argv as $arg) {
    if (str_starts_with($arg, '--site=')) {
        $only = substr($arg, 7);
    }
    if (str_starts_with($arg, '--send=')) {
        $forced[] = substr($arg, 7);
    }
}
$stateFile = __DIR__ . '/../deploy/indexnow-state.json';
$state = is_file($stateFile) ? (json_decode((string)file_get_contents($stateFile), true) ?: []) : [];
$exit = 0;

foreach (INDEXNOW_SITES as $name => $base) {
    if ($only !== null && $only !== $name) {
        continue;
    }
    [$st, $xml] = http($base . '/sitemap.xml');
    if ($st !== 200) {
        fwrite(STDERR, "{$name} : sitemap illisible (HTTP {$st}).\n");
        $exit = 1;
        continue;
    }
    $current = indexnow_same_host_entries(indexnow_sitemap_entries($xml), $base);
    foreach ($current as $url => $signature) {
        if ($signature === '') {
            [, $page] = http($url);
            $current[$url] = 'h:' . sha1($page);
        }
    }
    if ($init) {
        $state[$name] = $current;
        echo "{$name} : état initial enregistré (" . count($current) . " URL), rien envoyé.\n";
        continue;
    }
    if (!isset($state[$name])) {
        fwrite(STDERR, "{$name} : pas d'état mémorisé, lance d'abord --init.\n");
        $exit = 1;
        continue;
    }
    $changed = indexnow_changed($state[$name], $current);
    $host = parse_url($base, PHP_URL_HOST);
    foreach ($forced as $url) {
        if (parse_url($url, PHP_URL_HOST) === $host && isset($current[$url]) && !in_array($url, $changed, true)) {
            $changed[] = $url;
        }
    }
    if ($changed === []) {
        echo "{$name} : rien à notifier.\n";
        continue;
    }
    echo "{$name} : " . count($changed) . " URL à notifier\n  " . implode("\n  ", $changed) . "\n";
    if ($dry) {
        continue;
    }
    [$kst, $kbody] = http("{$base}/{$key}.txt");
    if ($kst !== 200 || trim($kbody) !== $key) {
        fwrite(STDERR, "{$name} : fichier clé absent ou faux sur {$base}/{$key}.txt, envoi annulé.\n");
        $exit = 1;
        continue;
    }
    $payload = indexnow_payload($base, $key, $changed);
    [$pst] = http(INDEXNOW_ENDPOINT, json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    if ($pst === 200 || $pst === 202) {
        $state[$name] = $current;
        echo "{$name} : envoyé (HTTP {$pst}).\n";
    } else {
        fwrite(STDERR, "{$name} : IndexNow a répondu HTTP {$pst}, état conservé pour un nouvel essai.\n");
        $exit = 1;
    }
}

if (!$dry) {
    file_put_contents($stateFile, json_encode($state, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . "\n");
}
exit($exit);
