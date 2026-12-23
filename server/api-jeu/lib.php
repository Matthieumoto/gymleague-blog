<?php

declare(strict_types=1);

// Classement de Bench Clicker : logique pure + stockage dans un fichier PHP (illisible en direct, garde « exit »).
// Les scores viennent du navigateur du joueur : ils sont bornés et validés, mais pas vérifiables (un tricheur peut mentir).

const SCORES_GUARD = "<?php exit; ?>\n";
const SCORES_TOP = 10;
const SCORES_MAX_PLAYERS = 2000;
const SCORES_MIN_INTERVAL_S = 20;
const SCORES_MAX_KG = 1.0e80;
const SCORES_MAX_COUNT = 1000000000;
const SCORES_AUTO_NAMES = 9000; // « Athlète 1000 » à « Athlète 9999 », plus que SCORES_MAX_PLAYERS
const SCORES_RETENTION_S = 90 * 86400;
const SCORES_EVICT_IDLE_S = 7 * 86400;

function scores_empty_store(): array
{
    return ['salt' => bin2hex(random_bytes(16)), 'players' => [], 'gone' => []];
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

/** Retire ce qui est périmé : scores abandonnés, anciens effacements. */
function scores_prune(array $store, int $now): array
{
    $store['players'] = array_filter($store['players'], static fn(array $p): bool => $now - $p['at'] <= SCORES_RETENTION_S);
    $store['gone'] = array_filter($store['gone'], static fn(int $at): bool => $now - $at <= SCORES_RETENTION_S);
    unset($store['signups']); // empreintes d'adresses IP d'avant les comptes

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

/** Nom neutre d'un joueur connecté qui n'a pas choisi de pseudo : jamais son prénom, stable pour un même joueur. */
function scores_auto_name(array $players, string $key): string
{
    $start = hexdec(substr($key, 0, 7));
    for ($i = 0; $i < SCORES_AUTO_NAMES; $i++) {
        $name = 'Athlète ' . (1000 + ($start + $i) % SCORES_AUTO_NAMES);
        if (!scores_name_taken($players, $key, $name)) {
            return $name;
        }
    }
    throw new RuntimeException('Plus de nom automatique libre');
}

/** Place pour un nouveau joueur : le plus ancien inactif part si le classement est plein, null si tous sont actifs. */
function scores_make_room(array $store, int $now): ?array
{
    if (count($store['players']) < SCORES_MAX_PLAYERS) {
        return $store;
    }
    $ages = array_map(static fn(array $p): int => $p['at'], $store['players']);
    asort($ages);
    $oldest = array_key_first($ages);
    if ($now - $ages[$oldest] < SCORES_EVICT_IDLE_S) {
        return null;
    }
    unset($store['players'][$oldest]);

    return $store;
}

/** Secret partagé avec l'espace membre (includes/games_board.php du dépôt de l'app), hors dépôt. Null s'il manque. */
function scores_secret(string $file): ?string
{
    $conf = is_file($file) ? require $file : null;
    $secret = is_array($conf) ? ($conf['secret'] ?? null) : null;

    return is_string($secret) && preg_match('/^[a-f0-9]{64}$/D', $secret) === 1 ? $secret : null;
}

/** L'identifiant vient-il de l'espace membre ? Null : impossible à vérifier (secret absent). */
function scores_is_member(array $input, ?string $secret): ?bool
{
    if ($secret === null) {
        return null;
    }
    $id = $input['id'] ?? null;
    $proof = $input['proof'] ?? null;

    return scores_valid_id($id) && is_string($proof)
        && hash_equals(hash_hmac('sha256', "bench-classement|preuve|{$id}", $secret), $proof);
}

/** Joueurs qui se sont opposés à l'affichage : retirés, et leur retour est refusé (410) tant qu'ils sont dans la liste. */
function scores_without(array $store, array $keys, int $now): array
{
    $listed = array_fill_keys(array_map('strval', $keys), $now);

    return array_merge($store, [
        'players' => array_diff_key($store['players'], $listed),
        'gone' => $listed + $store['gone'],
    ]);
}

/**
 * Applique une demande (envoi ou suppression) sans modifier $store.
 *
 * @param ?bool $member voir scores_is_member() ; exigé pour une première inscription seulement (anciens onglets tolérés)
 * @return array{0:int,1:array} code HTTP et nouveau stockage (l'original si rien ne change)
 */
function scores_apply(array $store, array $input, ?bool $member, int $now): array
{
    if (!scores_valid_id($input['id'] ?? null)) {
        return [400, $store];
    }
    // L'identifiant du joueur n'est pas conservé : seulement son empreinte.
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
    if (!isset($next['players'][$key]) && $member !== true) {
        return [$member === null ? 503 : 403, $store];
    }
    // Ancien pseudo de ce navigateur (d'avant les comptes) : son inscription passe sur le compte, jamais en double.
    $old = $input['replaces'] ?? null;
    $oldKey = scores_valid_id($old) && $old !== $input['id'] ? hash('sha256', $old) : '';
    $legacy = $next['players'][$oldKey] ?? null;
    if ($legacy !== null) {
        unset($next['players'][$oldKey]);
        $next['gone'][$oldKey] = $now;
    }
    $known = $next['players'][$key] ?? null;
    $named = array_key_exists('name', $input);
    $score = scores_clean($named ? $input : array_merge($input, [
        'name' => $known['name'] ?? $legacy['name'] ?? scores_auto_name($next['players'], $key),
    ]));
    if ($score === null) {
        return [400, $store];
    }
    if (scores_name_taken($next['players'], $key, $score['name'])) {
        return [409, $store];
    }
    $renames = $known !== null && $known['name'] !== $score['name'];
    if ($known !== null && $legacy === null && $now - ($renames ? $known['named'] ?? 0 : $known['at']) < SCORES_MIN_INTERVAL_S) {
        return [$named ? 429 : 200, $store]; // sans pseudo envoyé : simple rechargement de la page, rien à écrire
    }
    if ($known === null && $legacy === null) {
        $next = scores_make_room($next, $now);
        if ($next === null) {
            return [503, $store];
        }
    }
    $next['players'][$key] = array_merge($known ?? [], $score, ['at' => $now], $renames ? ['named' => $now] : []);

    return [200, $next];
}

/** Ce que tout le monde peut voir : totaux et dix premiers. Avec l'identifiant d'un joueur : aussi sa propre place (« me »). */
function scores_public(array $store, ?string $id = null): array
{
    $ranked = $store['players'];
    uasort($ranked, static fn(array $a, array $b): int => $b['totalKg'] <=> $a['totalKg']);
    $players = array_values($ranked);
    $line = static fn(array $p): array => ['name' => $p['name'], 'totalKg' => $p['totalKg'], 'records' => $p['records']];
    $place = $id === null ? false : array_search(hash('sha256', $id), array_map('strval', array_keys($ranked)), true);

    return array_merge([
        'players' => count($players),
        'totalKg' => (float) array_sum(array_column($players, 'totalKg')),
        'records' => (int) array_sum(array_column($players, 'records')),
        'crates' => (int) array_sum(array_column($players, 'crates')),
        'top' => array_map($line, array_slice($players, 0, SCORES_TOP)),
    ], $place === false ? [] : ['me' => ['rank' => $place + 1] + $line($players[$place])]);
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
