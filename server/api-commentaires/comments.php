<?php

declare(strict_types=1);

// Point d'entrée public : GET ?page=rubrique/slug = commentaires publiés ; POST JSON = envoyer un commentaire.

require __DIR__ . '/lib.php';

const CM_FILE = __DIR__ . '/data.php';
const CM_MAX_BODY = 4096;
const CM_QUEUE = __DIR__ . '/actions.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function cm_reply(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE);
    exit;
}

/** L'article doit exister : une page générée par le site, jamais un chemin arbitraire. */
function cm_page_exists(string $page): bool
{
    return is_file(dirname(__DIR__) . '/' . $page . '/index.html');
}

/** Applique puis vide la file d'actions de Claude (voir cm_apply_queue). */
function cm_drain(array $store): array
{
    [$next, $read] = cm_apply_queue(CM_QUEUE, $store, time());
    if ($read) {
        cm_write_atomic(CM_QUEUE, CM_GUARD . "[]");
    }

    return [200, $next, null];
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        $page = $_GET['page'] ?? null;
        if (!cm_valid_page($page) || !cm_page_exists($page)) {
            cm_reply(400, ['error' => 'page']);
        }
        $store = cm_read(CM_FILE);
        if (is_file(CM_QUEUE) && filesize(CM_QUEUE) > strlen(CM_GUARD) + 2) {
            cm_update(CM_FILE, static fn(array $s): array => cm_drain($s));
            $store = cm_read(CM_FILE);
        }
        $adminKey = cm_admin_key();
        if ($adminKey !== null && cm_session_ok($adminKey)) {
            // Mode admin (Matthieu connecté) : tous les statuts, avec identifiants et jeton CSRF.
            $all = array_values(array_filter($store['comments'], static fn(array $c): bool => $c['page'] === $page));
            usort($all, static fn(array $a, array $b): int => $a['at'] <=> $b['at']);
            cm_reply(200, ['admin' => true, 'csrf' => cm_csrf($adminKey), 'comments' => array_map(static fn(array $c): array => [
                'id' => $c['id'], 'status' => $c['status'], 'name' => $c['name'], 'text' => $c['text'], 'at' => $c['at'],
                'owner' => !empty($c['owner']), 'why' => $c['why'] ?? null,
                'reply' => isset($c['reply']['text']) ? ['text' => $c['reply']['text'], 'at' => $c['reply']['at']] : null,
            ], $all)]);
        }
        cm_reply(200, ['comments' => cm_public($store, $page)]);
    }
    if ($method !== 'POST') {
        header('Allow: GET, POST');
        cm_reply(405, ['error' => 'method']);
    }
    // « application/json » impose une pré-vérification CORS : un autre site ne peut pas poster à la place du lecteur.
    if (strpos(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) {
        cm_reply(415, ['error' => 'type']);
    }
    $raw = (string) file_get_contents('php://input', false, null, 0, CM_MAX_BODY + 1);
    $input = strlen($raw) <= CM_MAX_BODY ? json_decode($raw, true, 4) : null;
    if (!is_array($input) || !cm_valid_page($input['page'] ?? null) || !cm_page_exists($input['page'])) {
        cm_reply(400, ['error' => 'body']);
    }
    $adminKey = cm_admin_key();
    if (isset($input['csrf'])) {
        // Action du propriétaire connecté : jeton CSRF + cookie de session (SameSite=Strict).
        if ($adminKey === null || !cm_session_ok($adminKey) || !is_string($input['csrf']) || !hash_equals(cm_csrf($adminKey), $input['csrf'])) {
            cm_reply(403, ['error' => 'admin']);
        }
        $action = $input['action'] ?? 'post';
        [$status] = cm_update(CM_FILE, static function (array $store) use ($input, $action): array {
            if ($action === 'post') {
                return [...cm_owner_post($store, (string) $input['page'], (string) ($input['text'] ?? ''), time()), null];
            }
            $id = $input['id'] ?? '';
            if (!is_string($action) || !is_string($id) || preg_match('/^[a-f0-9]{12}$/D', $id) !== 1) {
                return [400, $store, null];
            }

            return [...cm_moderate($store, $id, $action, is_string($input['reply'] ?? null) ? $input['reply'] : null), null];
        });
        cm_reply($status, $status === 200 ? ['ok' => true] : ['error' => 'invalid']);
    }
    [$status, $created] = cm_update(CM_FILE, static function (array $store) use ($input): array {
        [$code, $next, $comment] = cm_submit($store, $input, $_SERVER['REMOTE_ADDR'] ?? '', time());

        return [$code, $next, $comment];
    });
    $errors = [400 => 'invalid', 409 => 'duplicate', 422 => 'links', 403 => 'reserved', 429 => 'rate', 503 => 'full'];
    if ($status >= 400) {
        cm_reply($status, ['error' => $errors[$status] ?? 'refused']);
    }
    cm_reply(200, ['status' => $created['status'], 'comment' => ['name' => $created['name'], 'text' => $created['text'], 'at' => $created['at']]]);
} catch (Throwable $e) {
    error_log('commentaires : ' . $e->getMessage());
    cm_reply(500, ['error' => 'server']);
}
