<?php

declare(strict_types=1);

// php tests/security/admin_login_success.php : une connexion admin réussie s'exécute sans erreur
// (copie isolée de admin.php et lib.php dans un dossier temporaire, secret factice).

require __DIR__ . '/harness.php';

$src = __DIR__ . '/../../server/api-commentaires';
$dir = sys_get_temp_dir() . '/cm-admin-test-' . bin2hex(random_bytes(6));
mkdir($dir, 0700);
copy($src . '/admin.php', $dir . '/admin.php');
copy($src . '/lib.php', $dir . '/lib.php');
$hash = password_hash('mdp-de-test', PASSWORD_BCRYPT, ['cost' => 4]);
file_put_contents($dir . '/admin-secret.php', '<?php return ' . var_export(['hash' => $hash, 'key' => 'cle-factice-0123456789abcdef0123456789'], true) . ";\n");

$runner = $dir . '/run.php';
file_put_contents($runner, <<<'PHP'
<?php
$_SERVER['REQUEST_METHOD'] = 'POST';
$_SERVER['REMOTE_ADDR'] = '203.0.113.7';
$_POST = ['password' => $argv[1]];
register_shutdown_function(static function (): void {
    $e = error_get_last();
    fwrite(STDERR, $e === null ? "FIN-OK\n" : 'FIN-ERREUR ' . $e['message'] . "\n");
});
require __DIR__ . '/admin.php';
PHP);

function run_login(string $runner, string $password): array
{
    $cmd = escapeshellarg(PHP_BINARY) . ' -d display_errors=stderr -d error_reporting=-1 ' . escapeshellarg($runner) . ' ' . escapeshellarg($password);
    $proc = proc_open($cmd, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    $out = stream_get_contents($pipes[1]);
    $err = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);
    return [proc_close($proc), (string) $out, (string) $err];
}

[$code, $out, $err] = run_login($runner, 'mdp-de-test');
check($code === 0, 'connexion réussie : code de sortie 0');
check(str_contains($err, 'FIN-OK'), 'connexion réussie : aucune erreur PHP');
check(!preg_match('/Warning|Notice|Deprecated|Fatal|TypeError/i', $err), 'connexion réussie : aucun avertissement');
check($out === '', 'connexion réussie : redirection sans page de connexion');

[$code, $out, $err] = run_login($runner, 'mauvais');
check(str_contains($out, 'Mot de passe incorrect'), 'mauvais mot de passe : refusé');
check(str_contains($err, 'FIN-OK'), 'mauvais mot de passe : aucune erreur PHP');

foreach (glob($dir . '/{,.}*', GLOB_BRACE) ?: [] as $f) {
    if (is_file($f)) {
        unlink($f);
    }
}
rmdir($dir);
sec_done();
