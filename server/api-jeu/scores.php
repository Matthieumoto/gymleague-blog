<?php

declare(strict_types=1);

// Point d'entrée HTTP du classement : GET = totaux et top 10 ; POST JSON = envoyer ou effacer son score.

require __DIR__ . '/lib.php';

const SCORES_FILE = __DIR__ . '/data.php';
const SCORES_MAX_BODY = 1024;

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function scores_reply(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body, JSON_THROW_ON_ERROR);
    exit;
}

try {
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        scores_reply(200, scores_public(scores_read(SCORES_FILE)));
    }
    if ($method !== 'POST') {
        header('Allow: GET, POST');
        scores_reply(405, ['error' => 'method']);
    }
    // « application/json » impose une pré-vérification CORS : un autre site ne peut pas poster à la place du joueur.
    if (strpos(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json') !== 0) {
        scores_reply(415, ['error' => 'type']);
    }
    $raw = (string) file_get_contents('php://input', false, null, 0, SCORES_MAX_BODY + 1);
    $input = strlen($raw) <= SCORES_MAX_BODY ? json_decode($raw, true, 4) : null;
    if (!is_array($input)) {
        scores_reply(400, ['error' => 'body']);
    }
    $status = scores_update(SCORES_FILE, static fn(array $store): array => scores_apply($store, $input, $_SERVER['REMOTE_ADDR'] ?? '', time()));
    scores_reply($status, $status === 200 ? scores_public(scores_read(SCORES_FILE), $input['id']) : ['error' => 'refused']);
} catch (Throwable $e) {
    error_log('scores : ' . $e->getMessage());
    scores_reply(500, ['error' => 'server']);
}
