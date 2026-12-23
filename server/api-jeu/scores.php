<?php

declare(strict_types=1);

// Point d'entrée HTTP du classement : GET = totaux et top 10 ; POST JSON = envoyer ou effacer son score.

require __DIR__ . '/lib.php';

const SCORES_FILE = __DIR__ . '/data.php';
const SCORES_MAX_BODY = 1024;
const SCORES_SECRET_FILE = __DIR__ . '/../app/config/classement.php';
// Oppositions, hors dépôt : <?php return ['<clé du joueur dans data.php>', …];  Retirés à chaque lecture, donc pour de bon.
const SCORES_OPPOSED_FILE = __DIR__ . '/oppositions.php';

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
    $opposed = is_file(SCORES_OPPOSED_FILE) ? require SCORES_OPPOSED_FILE : [];
    if (!is_array($opposed)) {
        throw new RuntimeException('Liste des oppositions illisible');
    }
    $visible = static fn(array $store): array => scores_without($store, $opposed, time());
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        scores_reply(200, scores_public($visible(scores_read(SCORES_FILE))));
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
    $member = scores_is_member($input, scores_secret(SCORES_SECRET_FILE));
    $status = scores_update(SCORES_FILE, static fn(array $store): array => scores_apply($visible($store), $input, $member, time()));
    if ($member === null && $status === 503) {
        error_log('scores : secret du classement absent ou illisible, aucune nouvelle inscription');
    }
    scores_reply($status, $status === 200 ? scores_public($visible(scores_read(SCORES_FILE)), $input['id']) : ['error' => 'refused']);
} catch (Throwable $e) {
    error_log('scores : ' . $e->getMessage());
    scores_reply(500, ['error' => 'server']);
}
