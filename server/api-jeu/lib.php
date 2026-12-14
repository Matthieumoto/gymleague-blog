<?php

declare(strict_types=1);

// Classement de Bench Clicker : logique pure + stockage dans un fichier PHP (illisible en direct, garde « exit »).
// Les scores viennent du navigateur du joueur : ils sont bornés et validés, mais pas vérifiables (un tricheur peut mentir).

const SCORES_GUARD = "<?php exit; ?>\n";
const SCORES_TOP = 10;
const SCORES_MAX_PLAYERS = 2000;
const SCORES_MIN_INTERVAL_S = 20;
const SCORES_NEW_PER_HOUR = 5;
const SCORES_MAX_KG = 1.0e80;
const SCORES_MAX_COUNT = 1000000000;
const SCORES_NEW_PER_HOUR_ALL = 30;
const SCORES_RETENTION_S = 90 * 86400;
const SCORES_EVICT_IDLE_S = 7 * 86400;

function scores_empty_store(): array
{
    return ['salt' => bin2hex(random_bytes(16)), 'players' => [], 'signups' => [], 'gone' => []];
}

function scores_valid_id($id): bool
{
    return is_string($id) && preg_match('/^[a-f0-9]{32}$/D', $id) === 1;
}

/** Score nettoyé, ou null si un champ est invalide. */
function scores_clean(array $in): ?array
{
    $name = $in['name'] ?? null;
    if (!is_string($name) || preg_match('/^[\p{L}\p{N}][\p{L}\p{N} _.\-]{0,14}[\p{L}\p{N}]$/Du', $name) !== 1) {
        return null;
    }
    $kg = $in['totalKg'] ?? null;
    if (!(is_int($kg) || is_float($kg)) || !is_finite((float) $kg) || $kg < 0 || $kg > SCORES_MAX_KG) {
        return null;
    }
    $counts = [];
    foreach (['records', 'crates', 'rebirths'] as $key) {
        $value = $in[$key] ?? null;
        if (!is_int($value) || $value < 0 || $value > SCORES_MAX_COUNT) {
            return null;
        }
        $counts[$key] = $value;
    }

    return array_merge(['name' => $name, 'totalKg' => (float) $kg], $counts);
}

/** Seau anti-abus : adresse IPv4 entière, ou préfixe /64 pour l'IPv6 (un abonné en possède des milliards). */
function scores_ip_bucket(string $ip): string
{
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        return 'invalid';
    }
    $bin = inet_pton($ip);
    if (strlen($bin) === 4) {
        return $ip;
    }
    if (substr($bin, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        return inet_ntop(substr($bin, 12)); // ::ffff:1.2.3.4 = 1.2.3.4
    }

    return bin2hex(substr($bin, 0, 8)) . '/64';
}

/** Retire ce qui est périmé : scores abandonnés, anciens effacements, empreintes IP de plus d'une heure. */
function scores_prune(array $store, int $now): array
{
    $store['players'] = array_filter($store['players'], static fn(array $p): bool => $now - $p['at'] <= SCORES_RETENTION_S);
    $store['gone'] = array_filter($store['gone'], static fn(int $at): bool => $now - $at <= SCORES_RETENTION_S);
    $store['signups'] = array_values(array_filter($store['signups'], static fn(array $s): bool => $now - $s['at'] < 3600));

    return $store;
}

function scores_fold(string $name): string
{
    return function_exists('mb_strtolower') ? mb_strtolower($name, 'UTF-8') : strtolower($name);
}

function scores_name_taken(array $players, string $key, string $name): bool
{
    foreach ($players as $other => $player) {
        if ($other !== $key && scores_fold($player['name']) === scores_fold($name)) {
            return true;
        }
    }

    return false;
}

/** Nouvelle inscription : 200 (place réservée), 429 (trop d'inscriptions) ou 503 (classement plein). */
function scores_signup(array $store, string $ip, int $now): array
{
    $who = hash('sha256', $store['salt'] . scores_ip_bucket($ip));
    $mine = array_filter($store['signups'], static fn(array $s): bool => $s['who'] === $who);
    if (count($store['signups']) >= SCORES_NEW_PER_HOUR_ALL || count($mine) >= SCORES_NEW_PER_HOUR) {
        return [429, $store];
    }
    if (count($store['players']) >= SCORES_MAX_PLAYERS) {
        $ages = array_map(static fn(array $p): int => $p['at'], $store['players']);
        asort($ages);
        $oldest = array_key_first($ages);
        if ($now - $ages[$oldest] < SCORES_EVICT_IDLE_S) {
            return [503, $store];
        }
        unset($store['players'][$oldest]);
    }
    $store['signups'][] = ['who' => $who, 'at' => $now];

    return [200, $store];
}

/**
 * Applique une demande (envoi ou suppression) sans modifier $store.
 *
 * @return array{0:int,1:array} code HTTP et nouveau stockage (l'original si rien ne change)
 */
function scores_apply(array $store, array $input, string $ip, int $now): array
{
    if (!scores_valid_id($input['id'] ?? null)) {
        return [400, $store];
    }
    // Ni l'identifiant du joueur ni son adresse ne sont conservés : seulement leurs empreintes.
    $key = hash('sha256', $input['id']);
    $next = scores_prune($store, $now);
    if (($input['action'] ?? null) === 'delete') {
        if (!isset($next['players'][$key])) {
            return [200, $store];
        }
        unset($next['players'][$key]);
        $next['gone'][$key] = $now;

        return [200, $next];
    }
    if (isset($next['gone'][$key])) {
        return [410, $store];
    }
    $score = scores_clean($input);
    if ($score === null) {
        return [400, $store];
    }
    if (scores_name_taken($next['players'], $key, $score['name'])) {
        return [409, $store];
    }
    if (isset($next['players'][$key])) {
        if ($now - $next['players'][$key]['at'] < SCORES_MIN_INTERVAL_S) {
            return [429, $store];
        }
    } else {
        [$status, $next] = scores_signup($next, $ip, $now);
        if ($status !== 200) {
            return [$status, $store];
        }
    }
    $next['players'][$key] = array_merge($score, ['at' => $now]);

    return [200, $next];
}

/** Ce que tout le monde peut voir : totaux et dix premiers. */
function scores_public(array $store): array
{
    $players = array_values($store['players']);
    usort($players, static fn(array $a, array $b): int => $b['totalKg'] <=> $a['totalKg']);

    return [
        'players' => count($players),
        'totalKg' => (float) array_sum(array_column($players, 'totalKg')),
        'records' => (int) array_sum(array_column($players, 'records')),
        'crates' => (int) array_sum(array_column($players, 'crates')),
        'top' => array_map(
            static fn(array $p): array => ['name' => $p['name'], 'totalKg' => $p['totalKg'], 'records' => $p['records']],
            array_slice($players, 0, SCORES_TOP),
        ),
    ];
}

function scores_decode(string $raw): array
{
    $guarded = strncmp($raw, SCORES_GUARD, strlen(SCORES_GUARD)) === 0;
    $data = $guarded ? json_decode(substr($raw, strlen(SCORES_GUARD)), true) : null;
    if ($raw !== '' && !is_array($data)) {
        // Fichier abîmé : on s'arrête plutôt que d'écraser tous les scores.
        throw new RuntimeException('Stockage des scores illisible');
    }

    return is_array($data) ? array_merge(scores_empty_store(), $data) : scores_empty_store();
}

function scores_read(string $file): array
{
    if (!is_file($file)) {
        return scores_empty_store();
    }
    $raw = file_get_contents($file);
    if ($raw === false) {
        throw new RuntimeException('Lecture des scores impossible');
    }

    return scores_decode($raw);
}

function scores_write_atomic(string $file, string $content): void
{
    // Nom en .php avec la garde « exit » : rien de lisible, même pendant l'écriture.
    $tmp = dirname($file) . '/tmp-' . bin2hex(random_bytes(8)) . '.php';
    if (file_put_contents($tmp, $content) !== strlen($content) || !rename($tmp, $file)) {
        @unlink($tmp);
        throw new RuntimeException('Écriture des scores impossible');
    }
}

/**
 * Lecture puis écriture sous verrou exclusif, pris sur un fichier à part (rename remplace data.php).
 *
 * @param callable(array):array{0:int,1:array} $change
 */
function scores_update(string $file, callable $change): int
{
    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        throw new RuntimeException('Verrou des scores impossible');
    }
    try {
        $store = scores_read($file);
        [$status, $next] = $change($store);
        if ($status === 200 && $next !== $store && ($next['players'] !== [] || is_file($file))) {
            scores_write_atomic($file, SCORES_GUARD . json_encode($next, JSON_THROW_ON_ERROR));
        }

        return $status;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
