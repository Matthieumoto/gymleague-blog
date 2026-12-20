<?php

declare(strict_types=1);

// Commentaires des articles : logique pure + stockage dans un fichier PHP (illisible en direct, garde « exit »).
// Aucun lien admis. Un commentaire propre est publié tout de suite ; un commentaire suspect attend la relecture
// du propriétaire (admin.php). Seules des empreintes salées de l'adresse IP sont conservées, jamais l'adresse.

const CM_GUARD = "<?php exit; ?>\n";
const CM_RUBRIQUES = ['musculation', 'fitness', 'nutrition'];
const CM_NAME_MAX = 30;
const CM_TEXT_MIN = 5;
const CM_TEXT_MAX = 1200;
const CM_MIN_ELAPSED_MS = 2500;
const CM_PER_IP_10MIN = 3;
const CM_PER_IP_DAY = 10;
const CM_ALL_PER_HOUR = 60;
const CM_MAX_PER_PAGE = 300;
const CM_MAX_TOTAL = 5000;
const CM_ATTEMPT_WINDOW_S = 900;
const CM_MAX_ATTEMPTS = 8;
const CM_MAX_ATTEMPTS_GLOBAL = 200; // échecs enregistrés par fenêtre, toutes sources : borne la taille de data.php
const CM_TLDS = 'com|fr|net|org|io|co|info|biz|xyz|shop|online|site|store|ru|cn|tk|me|ly|gl|be|ch|de|es|it|uk|eu|app|dev|tv|cc|ws|top|club|live|link|click|vip|pro|fit|bet|casino|porn|sex|win|cf|ga|ml|gq';
// Pseudos réservés au propriétaire : comparés sans accents, sans séparateurs ni chiffres déguisés.
const CM_RESERVED = ['matthieu', 'mathieu', 'matthew', 'gymleague', 'admin', 'moderat', 'modo', 'webmaster', 'redaction'];
const CM_OWNER_NAME = 'Matthieu';
const CM_INSULTS = [
    'connard', 'connasse', 'con', 'cons', 'conne', 'encule', 'enculer', 'enculee', 'salope', 'salaud', 'pute', 'putes', 'putain',
    'merde', 'batard', 'bastard', 'fdp', 'ntm', 'tg', 'nique', 'niquer', 'niquetoi', 'pd', 'pede', 'tapette', 'gouine',
    'negre', 'negro', 'bougnoule', 'youpin', 'retarde', 'mongol', 'mongolien', 'debile', 'abruti', 'cretin', 'idiot', 'imbecile',
    'ordure', 'enfoire', 'pourri', 'nazi', 'hitler', 'kys', 'creve', 'crever', 'cancer', 'stupide', 'bouffon', 'clochard',
    'ta gueule', 'ferme ta gueule', 'va te faire', 'sale arabe', 'sale noir', 'sale juif', 'sale blanc', 'sale pute', 'fils de',
    'tue toi', 'suicide toi', 'fuck', 'shit', 'bitch', 'asshole', 'dick', 'nigger', 'faggot',
];

const CM_COOKIE = 'gl_mod';

/** Clé de signature des sessions admin, ou null si la modération n'est pas configurée. */
function cm_admin_key(): ?string
{
    $file = __DIR__ . '/admin-secret.php';
    $secret = is_file($file) ? require $file : null;

    return is_array($secret) && isset($secret['key']) && is_string($secret['key']) ? $secret['key'] : null;
}

function cm_token(string $key, int $expires): string
{
    return $expires . '.' . hash_hmac('sha256', 'session|' . $expires, $key);
}

function cm_session_ok(string $key): bool
{
    $cookie = $_COOKIE[CM_COOKIE] ?? '';
    if (!is_string($cookie) || preg_match('/^(\d{10})\.[a-f0-9]{64}$/D', $cookie, $m) !== 1 || (int) $m[1] < time()) {
        return false;
    }

    return hash_equals(cm_token($key, (int) $m[1]), $cookie);
}

function cm_csrf(string $key): string
{
    return hash_hmac('sha256', 'csrf|' . ($_COOKIE[CM_COOKIE] ?? ''), $key);
}

function cm_empty_store(): array
{
    return ['salt' => bin2hex(random_bytes(16)), 'comments' => [], 'rate' => [], 'logins' => []];
}

function cm_valid_page($page): bool
{
    if (!is_string($page) || preg_match('/^([a-z]+)\/([a-z0-9]+(?:-[a-z0-9]+)*)$/D', $page, $m) !== 1) {
        return false;
    }

    return in_array($m[1], CM_RUBRIQUES, true) && strlen($m[2]) <= 100;
}

function cm_fold(string $text): string
{
    $text = function_exists('mb_strtolower') ? mb_strtolower($text, 'UTF-8') : strtolower($text);
    if (class_exists('Normalizer')) {
        $text = (string) Normalizer::normalize($text, Normalizer::FORM_KD);
    }

    return (string) preg_replace('/\p{Mn}+/u', '', $text);
}

/** Texte débarrassé des caractères invisibles et des espaces en double ; null s'il contient des contrôles interdits. */
function cm_clean_text($value, bool $multiline): ?string
{
    if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) {
        return null;
    }
    $value = str_replace("\r\n", "\n", $value);
    if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\p{Cf}\p{Co}\p{Cn}\x{2028}\x{2029}]/u', $value) === 1) {
        return null;
    }
    if (!$multiline) {
        return preg_match('/[\n\t]/', $value) === 1 ? null : trim((string) preg_replace('/ {2,}/', ' ', $value));
    }
    $value = (string) preg_replace('/[ \t]+/', ' ', $value);
    $value = (string) preg_replace('/\n{3,}/', "\n\n", $value);

    return trim($value);
}

/** Vrai si le texte contient un lien, une adresse web ou un e-mail, même déguisé (« site . com », « [dot] »). */
function cm_has_link(string $text): bool
{
    $t = cm_fold($text);
    if (preg_match('~https?\s*:|//|\bwww\b|@|\bmailto|\bt\.me\b|\bbit\.ly\b|\bwa\.me\b~u', $t) === 1) {
        return true;
    }
    // Point collé (exemple.com), point entouré d'espaces (exemple . com) ou « [dot] » / « (point) » : jamais une simple virgule ni un point de fin de phrase.
    $dot = '(?:\.|\s\.\s|\s*[\[\(]\s*(?:dot|point)\s*[\]\)]\s*)';

    return preg_match('~[a-z0-9-]{2,}' . $dot . '(?:' . CM_TLDS . ')\b~u', $t) === 1;
}

/** Normalisation anti-contournement pour la liste de mots : accents, « 1nsult3 », lettres répétées. */
function cm_leet(string $text): string
{
    $t = cm_fold($text);
    $t = strtr($t, ['0' => 'o', '1' => 'i', '3' => 'e', '4' => 'a', '5' => 's', '7' => 't', '$' => 's', '!' => 'i', '*' => '', '’' => "'"]);
    $t = (string) preg_replace('/(\p{L})\1{2,}/u', '$1', $t);
    $t = (string) preg_replace('/(?<=\p{L})[.\-_\' ](?=\p{L}(?:[.\-_\' ]|$))/u', '', $t); // « c.o.n » devient « con »

    return (string) preg_replace('/[^\p{L}\p{N}]+/u', ' ', $t);
}

/** Lettres cyrilliques, grecques et latines étendues qui ressemblent à une lettre latine (en minuscules). */
const CM_CONFUSABLES = [
    'а' => 'a', 'в' => 'b', 'е' => 'e', 'ё' => 'e', 'к' => 'k', 'м' => 'm', 'н' => 'h', 'о' => 'o', 'р' => 'p', 'с' => 'c',
    'т' => 't', 'у' => 'y', 'х' => 'x', 'і' => 'i', 'ї' => 'i', 'ј' => 'j', 'ѕ' => 's', 'һ' => 'h', 'ԁ' => 'd', 'ԛ' => 'q',
    'ԝ' => 'w', 'ɡ' => 'g', 'ӏ' => 'l', 'ɑ' => 'a', 'ı' => 'i', 'ɩ' => 'i', 'ο' => 'o', 'α' => 'a', 'ν' => 'v', 'ι' => 'i',
    'ᴀ' => 'a', 'ʙ' => 'b', 'ᴄ' => 'c', 'ᴅ' => 'd', 'ᴇ' => 'e', 'ɢ' => 'g', 'ʜ' => 'h', 'ɪ' => 'i', 'ᴊ' => 'j', 'ᴋ' => 'k',
    'ʟ' => 'l', 'ᴍ' => 'm', 'ɴ' => 'n', 'ᴏ' => 'o', 'ᴘ' => 'p', 'ʀ' => 'r', 'ꜱ' => 's', 'ᴛ' => 't', 'ᴜ' => 'u', 'ᴠ' => 'v',
    'ᴡ' => 'w', 'ʏ' => 'y', 'ᴢ' => 'z', 'ø' => 'o', 'đ' => 'd', 'ł' => 'l', 'ħ' => 'h', 'ŧ' => 't', 'ɨ' => 'i',
    'κ' => 'k', 'ρ' => 'p', 'τ' => 't', 'υ' => 'u', 'χ' => 'x', 'ε' => 'e', 'η' => 'n', 'μ' => 'u', 'γ' => 'y', 'ω' => 'w',
];

/** NFKC (formes pleine largeur, ligatures), minuscules, puis lettres d'autres alphabets ramenées à leur forme latine. */
function cm_unconfuse(string $text): string
{
    if (class_exists('Normalizer')) {
        $text = (string) Normalizer::normalize($text, Normalizer::FORM_KC);
    } else {
        // Sans intl : au moins les formes pleine largeur (U+FF01-FF5E) vers l'ASCII.
        $text = (string) preg_replace_callback('/[\x{FF01}-\x{FF5E}]/u', static fn(array $m): string => chr(mb_ord($m[0], 'UTF-8') - 0xFEE0), $text);
    }
    $text = function_exists('mb_strtolower') ? mb_strtolower($text, 'UTF-8') : strtolower($text);

    return strtr($text, CM_CONFUSABLES);
}

/** Vrai si le texte mélange le latin et un autre alphabet (« Mattհieu », « Ꭺdmin », « Маtthieu »). */
function cm_mixed_script(string $text): bool
{
    return preg_match('/\p{Latin}/u', $text) === 1 && preg_match('/[^\p{Latin}\p{Common}\p{Inherited}]/u', $text) === 1;
}

/**
 * Pseudo réservé ou déguisé : alphabets mélangés, lettres ressemblantes ramenées au latin (ø, đ, ł, petites capitales,
 * cyrillique, grec), « l » minuscule lu comme « I » (ADMlN), lettre barrée ignorée. Fonctionne sans l'extension intl
 * (NFKC en moins : la table couvre alors les cas courants).
 */
function cm_name_reserved(string $name): bool
{
    if (cm_mixed_script($name)) {
        return true;
    }
    $mapped = cm_unconfuse($name);
    $variants = [
        $mapped,
        strtr($mapped, ['l' => 'i']),
        cm_unconfuse(str_replace(['ø', 'đ', 'ł', 'Ø', 'Đ', 'Ł', 'ħ', 'ŧ'], '', $name)),
    ];
    foreach ($variants as $variant) {
        $t = str_replace(' ', '', cm_leet($variant));
        foreach (CM_RESERVED as $word) {
            if (str_contains($t, $word)) {
                return true;
            }
        }
    }

    return false;
}

/** Commentaire du propriétaire (page admin) : publié tout de suite, signé « Matthieu ». @return array{0:int,1:array} */
function cm_owner_post(array $store, string $page, string $text, int $now): array
{
    $text = cm_clean_text($text, true);
    if (!cm_valid_page($page) || $text === null || mb_strlen($text) < 2 || mb_strlen($text) > CM_TEXT_MAX) {
        return [400, $store];
    }
    $next = $store;
    $id = bin2hex(random_bytes(6));
    $next['comments'][$id] = ['id' => $id, 'page' => $page, 'name' => CM_OWNER_NAME, 'text' => $text, 'at' => $now, 'status' => 'published', 'why' => null, 'who' => 'owner', 'owner' => true];

    return [200, $next];
}

function cm_flag_reason(string $text, string $name): ?string
{
    foreach ([$text, $name] as $part) {
        $variants = [cm_leet($part), cm_leet((string) preg_replace('/(?<=\p{L})[.\-_](?=\p{L})/u', '', $part))];
        foreach ($variants as $variant) {
            $t = ' ' . $variant . ' ';
            foreach (CM_INSULTS as $word) {
                if (str_contains($t, ' ' . $word . ' ')) {
                    return 'mot à relire';
                }
            }
        }
    }
    $letters = (string) preg_replace('/[^\p{L}]+/u', '', $text);
    $upper = (string) preg_replace('/[^\p{Lu}]+/u', '', $text);
    if (mb_strlen($letters) >= 20 && mb_strlen($upper) / mb_strlen($letters) > 0.7) {
        return 'majuscules';
    }
    if (preg_match('/(\S{2,}?)\1{4,}/u', $text) === 1 || preg_match('/(?:\b(\p{L}+)\b\s+){5,}\1\b/u', $text) === 1) {
        return 'répétitions';
    }
    if (preg_match('/\p{L}{25,}/u', $text) === 1) {
        return 'mot trop long';
    }

    return null;
}

/** @return array{name:string,text:string}|null */
function cm_clean(array $in): ?array
{
    $name = cm_clean_text($in['name'] ?? null, false);
    $text = cm_clean_text($in['text'] ?? null, true);
    if ($name === null || $text === null) {
        return null;
    }
    if (preg_match("/^[\\p{L}\\p{N}][\\p{L}\\p{N} _.'\\-]{0,28}[\\p{L}\\p{N}]$/Du", $name) !== 1 || mb_strlen($name) > CM_NAME_MAX) {
        return null;
    }
    $length = mb_strlen($text);
    if ($length < CM_TEXT_MIN || $length > CM_TEXT_MAX) {
        return null;
    }

    return ['name' => $name, 'text' => $text];
}

function cm_ip_bucket(string $ip): string
{
    if (filter_var($ip, FILTER_VALIDATE_IP) === false) {
        return 'invalid';
    }
    $bin = inet_pton($ip);
    if (strlen($bin) === 4) {
        return $ip;
    }
    if (substr($bin, 0, 12) === str_repeat("\0", 10) . "\xff\xff") {
        return inet_ntop(substr($bin, 12));
    }

    return bin2hex(substr($bin, 0, 8)) . '/64';
}

function cm_who(array $store, string $ip): string
{
    return hash('sha256', $store['salt'] . cm_ip_bucket($ip));
}

/**
 * Contrôle et enregistrement d'une tentative de connexion admin, par source : à appeler dans la section verrouillée,
 * avant de vérifier le mot de passe. Les entrées expirées sont purgées à chaque appel.
 * Plafond par source : bloque la source (même avec le bon mot de passe). Plafond global : plus rien n'est enregistré,
 * mais la tentative n'est pas refusée, pour qu'une attaque répartie ne puisse pas bloquer le propriétaire.
 *
 * @return array{0:array,1:bool,2:string} magasin, bloqué ?, empreinte de la source
 */
function cm_login_reserve(array $store, string $ip, int $now): array
{
    $next = cm_prune($store, $now);
    $who = cm_who($next, $ip);
    $mine = count(array_filter($next['logins'], static fn(array $l): bool => hash_equals($who, $l['who'])));
    if ($mine >= CM_MAX_ATTEMPTS) {
        return [$next, true, $who];
    }
    if (count($next['logins']) < CM_MAX_ATTEMPTS_GLOBAL) {
        $next['logins'][] = ['at' => $now, 'who' => $who];
    }

    return [$next, false, $who];
}

/** Efface les tentatives d'une source après une connexion réussie. */
function cm_login_clear(array $store, string $who, int $now): array
{
    $store = cm_prune($store, $now);
    $store['logins'] = array_values(array_filter($store['logins'], static fn($l): bool => !(is_array($l) && isset($l['who']) && hash_equals($who, $l['who']))));

    return $store;
}

function cm_prune(array $store, int $now): array
{
    $store['rate'] = array_values(array_filter($store['rate'], static fn(array $r): bool => $now - $r['at'] < 86400));
    // Échecs de connexion admin par source (empreinte salée) ; les anciennes entrées sans source (entiers) sont abandonnées.
    $store['logins'] = array_values(array_filter($store['logins'], static fn($l): bool => is_array($l) && isset($l['at'], $l['who']) && $now - $l['at'] < CM_ATTEMPT_WINDOW_S));

    return $store;
}

/**
 * Applique l'envoi d'un commentaire sans modifier $store.
 *
 * @return array{0:int,1:array,2:?array} code HTTP, nouveau stockage, commentaire public créé
 *         Codes : 200 publié, 202 en attente de relecture, 400 invalide, 422 lien refusé, 403 pseudo réservé, 409 doublon, 429 trop vite, 503 plein.
 */
function cm_submit(array $store, array $input, string $ip, int $now): array
{
    $page = $input['page'] ?? null;
    if (!cm_valid_page($page)) {
        return [400, $store, null];
    }
    // Pot de miel : un robot remplit le champ caché ; il croit avoir réussi, rien n'est enregistré.
    if (($input['website'] ?? '') !== '') {
        return [200, $store, ['name' => '', 'text' => '', 'at' => $now, 'status' => 'pending', 'fake' => true]];
    }
    $clean = cm_clean($input);
    if ($clean === null) {
        return [400, $store, null];
    }
    $elapsed = $input['elapsed'] ?? null;
    if (!is_int($elapsed) || $elapsed < CM_MIN_ELAPSED_MS) {
        return [429, $store, null];
    }
    if (cm_name_reserved($clean['name'])) {
        return [403, $store, null];
    }
    if (cm_has_link($clean['text']) || cm_has_link($clean['name'])) {
        return [422, $store, null];
    }
    $next = cm_prune($store, $now);
    $who = cm_who($next, $ip);
    $mine = array_filter($next['rate'], static fn(array $r): bool => $r['who'] === $who);
    $recent = array_filter($mine, static fn(array $r): bool => $now - $r['at'] < 600);
    $hour = array_filter($next['rate'], static fn(array $r): bool => $now - $r['at'] < 3600);
    if (count($recent) >= CM_PER_IP_10MIN || count($mine) >= CM_PER_IP_DAY || count($hour) >= CM_ALL_PER_HOUR) {
        return [429, $store, null];
    }
    $onPage = 0;
    foreach ($next['comments'] as $c) {
        if ($c['page'] === $page) {
            $onPage++;
            if (cm_fold($c['text']) === cm_fold($clean['text']) && $c['status'] !== 'deleted') {
                return [409, $store, null];
            }
        }
    }
    if ($onPage >= CM_MAX_PER_PAGE || count($next['comments']) >= CM_MAX_TOTAL) {
        return [503, $store, null];
    }
    $reason = cm_flag_reason($clean['text'], $clean['name']);
    $status = $reason === null ? 'published' : 'pending';
    $id = bin2hex(random_bytes(6));
    $next['comments'][$id] = [
        'id' => $id, 'page' => $page, 'name' => $clean['name'], 'text' => $clean['text'],
        'at' => $now, 'status' => $status, 'why' => $reason, 'who' => $who,
    ];
    $next['rate'][] = ['who' => $who, 'at' => $now];

    return [$status === 'published' ? 200 : 202, $next, ['name' => $clean['name'], 'text' => $clean['text'], 'at' => $now, 'status' => $status]];
}

/** Commentaires publiés d'une page, du plus ancien au plus récent : jamais d'empreinte ni d'identifiant interne. */
function cm_public(array $store, string $page): array
{
    $list = array_values(array_filter($store['comments'], static fn(array $c): bool => $c['page'] === $page && $c['status'] === 'published'));
    usort($list, static fn(array $a, array $b): int => $a['at'] <=> $b['at']);

    return array_map(static function (array $c): array {
        $out = ['name' => $c['name'], 'text' => $c['text'], 'at' => $c['at']];
        if (!empty($c['owner'])) {
            $out['owner'] = true;
        }
        if (isset($c['reply']['text'])) {
            $out['reply'] = ['text' => $c['reply']['text'], 'at' => $c['reply']['at']];
        }

        return $out;
    }, $list);
}

/** Action du propriétaire : approve, hide, delete ou reply (réponse signée « Matthieu », liens admis). @return array{0:int,1:array} */
function cm_moderate(array $store, string $id, string $action, ?string $reply = null, int $now = 0): array
{
    if (!isset($store['comments'][$id])) {
        return [404, $store];
    }
    $next = $store;
    if ($action === 'reply') {
        $text = cm_clean_text($reply, true);
        if ($text === null || $text === '' || mb_strlen($text) > CM_TEXT_MAX) {
            return [400, $store];
        }
        $next['comments'][$id]['reply'] = ['text' => $text, 'at' => $now > 0 ? $now : time()];
        if ($next['comments'][$id]['status'] === 'pending') {
            $next['comments'][$id]['status'] = 'published';
        }
    } elseif ($action === 'unreply') {
        unset($next['comments'][$id]['reply']);
    } elseif ($action === 'approve') {
        $next['comments'][$id]['status'] = 'published';
    } elseif ($action === 'hide') {
        $next['comments'][$id]['status'] = 'hidden';
    } elseif ($action === 'delete') {
        unset($next['comments'][$id]);
    } else {
        return [400, $store];
    }

    return [200, $next];
}

function cm_decode(string $raw): array
{
    $guarded = strncmp($raw, CM_GUARD, strlen(CM_GUARD)) === 0;
    $data = $guarded ? json_decode(substr($raw, strlen(CM_GUARD)), true) : null;
    if ($raw !== '' && !is_array($data)) {
        throw new RuntimeException('Stockage des commentaires illisible');
    }

    return is_array($data) ? array_merge(cm_empty_store(), $data) : cm_empty_store();
}

function cm_read(string $file): array
{
    if (!is_file($file)) {
        return cm_empty_store();
    }
    $raw = file_get_contents($file);
    if ($raw === false) {
        throw new RuntimeException('Lecture des commentaires impossible');
    }

    return cm_decode($raw);
}

function cm_write_atomic(string $file, string $content): void
{
    $tmp = dirname($file) . '/tmp-' . bin2hex(random_bytes(8)) . '.php';
    if (file_put_contents($tmp, $content) !== strlen($content) || !rename($tmp, $file)) {
        @unlink($tmp);
        throw new RuntimeException('Écriture des commentaires impossible');
    }
}

/**
 * Lecture puis écriture sous verrou exclusif.
 *
 * @param callable(array):array{0:int,1:array,2?:mixed} $change
 * @return array{0:int,1:mixed} code et résultat additionnel de $change
 */
function cm_update(string $file, callable $change): array
{
    $lock = fopen($file . '.lock', 'c');
    if ($lock === false || !flock($lock, LOCK_EX)) {
        throw new RuntimeException('Verrou des commentaires impossible');
    }
    try {
        $store = cm_read($file);
        $result = $change($store);
        [$status, $next] = $result;
        if ($status < 300 && $next !== $store) {
            cm_write_atomic($file, CM_GUARD . json_encode($next, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        }

        return [$status, $result[2] ?? null];
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/**
 * File d'actions déposée par Claude (via l'accès FTP) dans actions.php : même garde « exit » que data.php, puis un
 * tableau JSON d'objets {"id": "...", "action": "approve|hide|delete|reply|unreply", "reply": "texte"}.
 * Elle est appliquée sous le verrou à la requête suivante, puis vidée : aucune écriture concurrente de data.php.
 *
 * @return array{0:array,1:bool} nouveau stockage et indicateur « file lue »
 */
function cm_apply_queue(string $queueFile, array $store, int $now): array
{
    if (!is_file($queueFile)) {
        return [$store, false];
    }
    $raw = (string) file_get_contents($queueFile);
    $actions = strncmp($raw, CM_GUARD, strlen(CM_GUARD)) === 0 ? json_decode(substr($raw, strlen(CM_GUARD)), true) : null;
    if (!is_array($actions) || $actions === []) {
        return [$store, false];
    }
    foreach (array_slice($actions, 0, 200) as $item) {
        if (!is_array($item) || !is_string($item['id'] ?? null) || !is_string($item['action'] ?? null)) {
            continue;
        }
        $reply = is_string($item['reply'] ?? null) ? $item['reply'] : null;
        [$status, $changed] = cm_moderate($store, $item['id'], $item['action'], $reply, $now);
        if ($status === 200) {
            $store = $changed;
        }
    }

    return [$store, true];
}
