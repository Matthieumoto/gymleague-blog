<?php

declare(strict_types=1);

// php tests/security/admin_login.php : compteur d'échecs admin par source, atomique, sans blocage global.

require __DIR__ . '/harness.php';
require __DIR__ . '/../../server/api-commentaires/lib.php';

$store = cm_empty_store();
$now = 1_000_000;
$attacker = '203.0.113.7';
$owner = '198.51.100.20';

$blockedAt = null;
for ($i = 1; $i <= CM_MAX_ATTEMPTS + 3; $i++) {
    [$store, $blocked] = cm_login_reserve($store, $attacker, $now);
    if ($blocked && $blockedAt === null) {
        $blockedAt = $i;
    }
}
check($blockedAt === CM_MAX_ATTEMPTS + 1, 'la source est bloquée après ' . CM_MAX_ATTEMPTS . ' tentatives');
check(count($store['logins']) === CM_MAX_ATTEMPTS, 'une tentative bloquée n\'est pas enregistrée en plus');

[$store, $blocked, $who] = cm_login_reserve($store, $owner, $now);
check(!$blocked, 'le propriétaire (autre source) n\'est pas bloqué par l\'attaquant');

// Atomicité : la tentative est enregistrée dans la même étape que le contrôle (avant password_verify).
$fresh = cm_empty_store();
[$fresh] = cm_login_reserve($fresh, $attacker, $now);
check(count($fresh['logins']) === 1, 'la tentative est comptée dès la réservation');

[$store] = [cm_login_clear($store, $who, $now)];
check(count(array_filter($store['logins'], fn($l) => $l['who'] === $who)) === 0, 'succès : les essais de la source sont effacés');

[$later, $blocked] = cm_login_reserve($store, $attacker, $now + CM_ATTEMPT_WINDOW_S + 1);
check(!$blocked && count($later['logins']) === 1, 'la fenêtre expire');

$legacy = cm_empty_store();
$legacy['logins'] = [$now, $now];
[$legacy, $blocked] = cm_login_reserve($legacy, $attacker, $now);
check(!$blocked && count($legacy['logins']) === 1, 'anciennes entrées (entiers) abandonnées sans erreur');

// Plafond global : au-delà, rien n'est enregistré, mais personne n'est bloqué (le bon mot de passe passe toujours).
$g = cm_empty_store();
$g['salt'] = 'sel';
for ($i = 0; $i < CM_MAX_ATTEMPTS_GLOBAL + 50; $i++) {
    [$g, $blockedG] = cm_login_reserve($g, '10.9.' . intdiv($i, 250) . '.' . ($i % 250), $now);
    if ($blockedG) {
        check(false, 'sources distinctes : jamais bloquées par le plafond global');
        break;
    }
}
check(count($g['logins']) === CM_MAX_ATTEMPTS_GLOBAL, 'plafond global : logins borné à ' . CM_MAX_ATTEMPTS_GLOBAL);
[, $blockedNew] = cm_login_reserve($g, $owner, $now);
check(!$blockedNew, 'plafond global atteint : le propriétaire n\'est pas bloqué');
[$purged] = cm_login_reserve($g, $owner, $now + CM_ATTEMPT_WINDOW_S + 1);
check(count($purged['logins']) === 1, 'les entrées expirées sont purgées à l\'écriture');
check(count(cm_login_clear($g, 'x', $now + CM_ATTEMPT_WINDOW_S + 1)['logins']) === 0, 'purge aussi lors de l\'effacement après succès');

// Concurrence réelle sous verrou : 20 processus parallèles, même source.
$dir = sys_get_temp_dir() . '/sec-login-' . bin2hex(random_bytes(4));
mkdir($dir);
$file = $dir . '/data.php';
$pids = [];
for ($i = 0; $i < 20; $i++) {
    $cmd = sprintf('php -r %s %s >> %s &', escapeshellarg('require "' . __DIR__ . '/../../server/api-commentaires/lib.php"; [, $b] = cm_update($argv[1], static function (array $s) { [$n, $bl] = cm_login_reserve($s, "203.0.113.7", 1000000); return [200, $n, $bl]; }); echo $b ? "B\n" : "P\n";'), escapeshellarg($file), escapeshellarg($dir . '/out'));
    shell_exec($cmd);
}
$deadline = microtime(true) + 20;
do {
    usleep(200_000);
    $out = is_file($dir . '/out') ? (string) file_get_contents($dir . '/out') : '';
} while (substr_count($out, "\n") < 20 && microtime(true) < $deadline);
check(substr_count($out, "P\n") === CM_MAX_ATTEMPTS, 'concurrence : exactement ' . CM_MAX_ATTEMPTS . ' passages sur 20 requêtes parallèles (obtenu ' . substr_count($out, "P\n") . ')');
array_map('unlink', glob($dir . '/{*,.lock}', GLOB_BRACE) ?: []);
foreach (glob($dir . '/*') ?: [] as $f) {
    @unlink($f);
}
@rmdir($dir);
sec_done();
