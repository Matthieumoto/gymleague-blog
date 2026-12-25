<?php
// Routeur de test (php -S) : sert le jeu de static/jeu/ sous /jeu/ et laisse l'espace membre (api/, login.php…) au serveur.
// Même origine pour le jeu et l'API : le parcours inter-origines est vérifié séparément (scripts/test_games.php, en-têtes CORS).
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/api-jeu/scores.php' && getenv('GL_SCORES_DIR')) {
    require getenv('GL_SCORES_DIR') . '/api-jeu/scores.php';
    return true;
}
$mount = null;
foreach (['/jeux' => __DIR__ . '/../../static/jeux', '/jeu' => getenv('GL_GAME_DIR') ?: __DIR__ . '/../../static/jeu'] as $prefix => $dir) {
    if ($path === $prefix || str_starts_with($path, $prefix . '/')) { $mount = [$prefix, realpath($dir)]; break; }
}
if ($mount) {
    [$prefix, $game] = $mount;
    $rel = ltrim(substr($path, strlen($prefix)), '/');
    if ($rel === '' || str_ends_with($rel, '/')) $rel .= 'index.html';
    $file = realpath($game . '/' . $rel);
    if ($file === false || !str_starts_with($file, $game . '/') || !is_file($file)) { http_response_code(404); echo 'introuvable'; return true; }
    $types = ['html' => 'text/html; charset=utf-8', 'js' => 'text/javascript; charset=utf-8', 'mjs' => 'text/javascript; charset=utf-8', 'css' => 'text/css', 'png' => 'image/png', 'svg' => 'image/svg+xml', 'json' => 'application/json', 'mp3' => 'audio/mpeg'];
    header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
    readfile($file);
    return true;
}
return false;
