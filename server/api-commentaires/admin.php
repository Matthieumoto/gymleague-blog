<?php

declare(strict_types=1);

// Modération des commentaires (propriétaire). Mot de passe : empreinte bcrypt dans admin-secret.php (jamais versionné).
// Session = cookie signé (HMAC), sans stockage serveur ; formulaires protégés par un jeton CSRF dérivé.

require __DIR__ . '/lib.php';

const CM_ADMIN_FILE = __DIR__ . '/data.php';
const CM_ADMIN_SESSION_S = 7200;

ini_set('display_errors', '0');
header('X-Robots-Tag: noindex, nofollow');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header("Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");

function h(string $s): string
{
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function cm_secret(): array
{
    $file = __DIR__ . '/admin-secret.php';
    $secret = is_file($file) ? require $file : null;
    if (!is_array($secret) || !isset($secret['hash'], $secret['key'])) {
        http_response_code(503);
        exit('Modération non configurée.');
    }

    return $secret;
}

function cm_set_cookie(string $value, int $expires): void
{
    setcookie(CM_COOKIE, $value, ['expires' => $expires, 'path' => '/api-commentaires/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
}

function cm_page(string $title, string $body): void
{
    echo '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">'
        . '<title>' . h($title) . '</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:52rem;margin:1rem auto;padding:0 1rem;color:#1d1d1f}'
        . 'h1{font-size:1.4rem}h2{font-size:1.1rem;margin-top:2rem}.c{border:1px solid #d2d2d7;border-radius:10px;padding:.75rem 1rem;margin:.75rem 0}'
        . '.m{color:#6e6e73;font-size:.85rem}.t{white-space:pre-wrap;margin:.4rem 0}button{font:inherit;padding:.3rem .8rem;margin-right:.4rem;cursor:pointer}'
        . '.w{background:#fff3e0}input[type=password]{font:inherit;padding:.4rem;width:16rem}</style></head><body>' . $body . '</body></html>';
    exit;
}

$secret = cm_secret();
$key = (string) $secret['key'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if (!cm_session_ok($key)) {
    $message = '';
    if ($method === 'POST') {
        $now = time();
        $blocked = false;
        $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
        // Contrôle et enregistrement de la tentative dans la même section verrouillée, avant le test du mot de passe :
        // des requêtes parallèles ne passent plus toutes sous le seuil. Le compteur est par source, jamais global.
        [, $who] = cm_update(CM_ADMIN_FILE, static function (array $store) use ($now, $ip, &$blocked): array {
            [$next, $blocked, $who] = cm_login_reserve($store, $ip, $now);
            return [200, $next, $who];
        });
        $password = $_POST['password'] ?? '';
        if ($blocked) {
            $message = 'Trop d\'essais. Réessaie dans quelques minutes.';
        } elseif (is_string($password) && password_verify($password, (string) $secret['hash'])) {
            // Succès : les essais de cette source sont effacés.
            cm_update(CM_ADMIN_FILE, static function (array $store) use ($who, $now): array {
                return [200, cm_login_clear($store, $who, $now), null];
            });
            $expires = time() + CM_ADMIN_SESSION_S;
            cm_set_cookie(cm_token($key, $expires), $expires);
            header('Location: admin.php', true, 303);
            exit;
        } else {
            sleep(1);
            $message = 'Mot de passe incorrect.';
        }
    }
    cm_page('Modération', '<h1>Modération des commentaires</h1>' . ($message !== '' ? '<p><strong>' . h($message) . '</strong></p>' : '')
        . '<form method="post" action="admin.php"><p><label>Mot de passe<br><input type="password" name="password" autocomplete="current-password" autofocus></label></p><p><button>Entrer</button></p></form>');
}

if ($method === 'POST') {
    $given = $_POST['csrf'] ?? '';
    if (!is_string($given) || !hash_equals(cm_csrf($key), $given)) {
        http_response_code(403);
        exit('Jeton invalide.');
    }
    if (($_POST['action'] ?? '') === 'logout') {
        cm_set_cookie('', time() - 3600);
        header('Location: admin.php', true, 303);
        exit;
    }
    if (($_POST['action'] ?? '') === 'post') {
        $page = is_string($_POST['page'] ?? null) ? trim($_POST['page'], " /\t\n") : '';
        $text = is_string($_POST['text'] ?? null) ? $_POST['text'] : '';
        if (cm_valid_page($page) && is_file(dirname(__DIR__) . '/' . $page . '/index.html')) {
            cm_update(CM_ADMIN_FILE, static fn(array $store): array => [...cm_owner_post($store, $page, $text, time()), null]);
        }
        header('Location: admin.php', true, 303);
        exit;
    }
    $id = $_POST['id'] ?? '';
    $action = $_POST['action'] ?? '';
    $reply = is_string($_POST['reply'] ?? null) ? $_POST['reply'] : null;
    if (is_string($id) && is_string($action) && preg_match('/^[a-f0-9]{12}$/D', $id) === 1) {
        cm_update(CM_ADMIN_FILE, static fn(array $store): array => [...cm_moderate($store, $id, $action, $reply), null]);
    }
    header('Location: admin.php', true, 303);
    exit;
}

cm_update(CM_ADMIN_FILE, static function (array $store): array {
    [$next, $read] = cm_apply_queue(__DIR__ . '/actions.php', $store, time());
    if ($read) {
        cm_write_atomic(__DIR__ . '/actions.php', CM_GUARD . '[]');
    }

    return [200, $next, null];
});
$store = cm_read(CM_ADMIN_FILE);
$csrf = cm_csrf($key);
$groups = ['pending' => 'À relire', 'published' => 'Publiés', 'hidden' => 'Masqués'];
$byStatus = array_fill_keys(array_keys($groups), []);
foreach ($store['comments'] as $c) {
    $byStatus[$c['status']][] = $c;
}
$buttons = ['pending' => ['approve' => 'Publier', 'delete' => 'Supprimer'], 'published' => ['hide' => 'Masquer', 'delete' => 'Supprimer'], 'hidden' => ['approve' => 'Republier', 'delete' => 'Supprimer']];
$html = '<h1>Modération des commentaires</h1>';
$html .= '<h2>Écrire sous le nom de Matthieu</h2><form method="post" action="admin.php"><input type="hidden" name="csrf" value="' . h($csrf) . '">'
    . '<p><label>Article (rubrique/slug)<br><input type="text" name="page" required placeholder="musculation/double-progression-musculation" style="width:100%"></label></p>'
    . '<p><textarea name="text" rows="3" style="width:100%" maxlength="1200" required></textarea></p><button name="action" value="post">Publier</button></form>';
foreach ($groups as $status => $label) {
    $list = $byStatus[$status];
    usort($list, static fn(array $a, array $b): int => $b['at'] <=> $a['at']);
    $html .= '<h2>' . h($label) . ' (' . count($list) . ')</h2>';
    foreach (array_slice($list, 0, 100) as $c) {
        $html .= '<div class="c' . ($status === 'pending' ? ' w' : '') . '"><div class="m">' . h(date('d/m/Y H:i', (int) $c['at'])) . ' · <strong>' . h($c['name']) . '</strong> sur '
            . '<a href="/' . h($c['page']) . '/#commentaires">' . h($c['page']) . '</a>' . ($c['why'] ? ' · motif : ' . h((string) $c['why']) : '') . '</div>'
            . '<div class="t">' . h($c['text']) . '</div>';
        foreach ($buttons[$status] as $action => $text) {
            $html .= '<form method="post" action="admin.php" style="display:inline"><input type="hidden" name="csrf" value="' . h($csrf) . '"><input type="hidden" name="id" value="' . h($c['id']) . '">'
                . '<button name="action" value="' . h($action) . '">' . h($text) . '</button></form>';
        }
        $reply = $c['reply']['text'] ?? '';
        if ($reply !== '') {
            $html .= '<div class="t"><strong>Réponse de Matthieu :</strong> ' . h((string) $reply) . '</div>';
        }
        $html .= '<form method="post" action="admin.php"><input type="hidden" name="csrf" value="' . h($csrf) . '"><input type="hidden" name="id" value="' . h($c['id']) . '">'
            . '<textarea name="reply" rows="2" style="width:100%" maxlength="1200" placeholder="Répondre (signé Matthieu)"></textarea>'
            . '<button name="action" value="reply">Répondre</button></form></div>';
    }
    if ($list === []) {
        $html .= '<p class="m">Aucun.</p>';
    }
}
$html .= '<form method="post" action="admin.php"><input type="hidden" name="csrf" value="' . h($csrf) . '"><p><button name="action" value="logout">Se déconnecter</button></p></form>';
cm_page('Modération', $html);
