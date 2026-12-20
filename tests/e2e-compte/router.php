<?php
// Routeur de test (php -S) : sert le jeu de static/jeu/ sous /jeu/ et laisse l'espace membre (api/, login.php…) au serveur.
// Même origine pour le jeu et l'API : le parcours inter-origines est vérifié séparément (scripts/test_games.php, en-têtes CORS).
$game = realpath(getenv('GL_GAME_DIR') ?: __DIR__ . '/../../static/jeu');
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/jeu/') || $path === '/jeu') {
    $rel = substr($path, 5) ?: 'index.html';
    $file = realpath($game . '/' . ($rel === '' ? 'index.html' : $rel));
    if ($file === false || !str_starts_with($file, $game . '/') || !is_file($file)) { http_response_code(404); echo 'introuvable'; return true; }
    $types = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'mjs' => 'text/javascript; charset=utf-8', 'css' => 'text/css', 'png' => 'image/png', 'svg' => 'image/svg+xml', 'json' => 'application/json', 'mp3' => 'audio/mpeg'];
    header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
    readfile($file);
    return true;
}
return false;
