<?php

declare(strict_types=1);

/** Mini cadre de test (sans PHPUnit). */

final class AssertionFailure extends RuntimeException
{
}

/** @return array<string, callable> */
function &test_registry(): array
{
    static $registry = [];

    return $registry;
}

function test(string $name, callable $body): void
{
    $registry = &test_registry();
    if (isset($registry[$name])) {
        throw new LogicException("Nom de test en double : {$name}");
    }
    $registry[$name] = $body;
}

function fail(string $message): never
{
    throw new AssertionFailure($message);
}

function assert_true(bool $condition, string $message = 'condition fausse'): void
{
    if (!$condition) {
        fail($message);
    }
}

function assert_same(mixed $expected, mixed $actual, string $message = ''): void
{
    if ($expected !== $actual) {
        fail(trim($message . ' attendu ' . var_export($expected, true) . ', obtenu ' . var_export($actual, true)));
    }
}

function assert_contains(string $needle, string $haystack, string $message = ''): void
{
    if (!str_contains($haystack, $needle)) {
        fail(trim($message . " « {$needle} » introuvable dans : " . mb_substr($haystack, 0, 300)));
    }
}

function assert_not_contains(string $needle, string $haystack, string $message = ''): void
{
    if (str_contains($haystack, $needle)) {
        fail(trim($message . " « {$needle} » ne devrait pas figurer dans : " . mb_substr($haystack, 0, 300)));
    }
}

/** Au moins une erreur dont le champ ou la raison contient $needle. */
function assert_has_error(array $errors, string $needle): void
{
    foreach ($errors as $error) {
        if (str_contains($error['field'] . ' ' . $error['reason'], $needle)) {
            return;
        }
    }
    $seen = implode(' | ', array_map(static fn(array $e): string => $e['field'] . ': ' . $e['reason'], $errors));
    fail("aucune erreur ne contient « {$needle} » (erreurs : " . ($seen === '' ? 'aucune' : $seen) . ')');
}

function assert_no_errors(array $errors): void
{
    if ($errors !== []) {
        $seen = implode(' | ', array_map(static fn(array $e): string => $e['field'] . ': ' . $e['reason'], $errors));
        fail("aucune erreur attendue, obtenu : {$seen}");
    }
}

/** Dossier temporaire sous tests/.tmp (jamais hors du projet). */
function make_temp_dir(string $label): string
{
    $base = __DIR__ . '/.tmp';
    if (!is_dir($base) && !mkdir($base, 0775, true)) {
        throw new RuntimeException("Création impossible : {$base}");
    }
    $dir = $base . '/' . $label . '-' . bin2hex(random_bytes(4));
    mkdir($dir, 0775, true);

    return $dir;
}

function cleanup_temp_dirs(): void
{
    $base = __DIR__ . '/.tmp';
    if (!is_dir($base)) {
        return;
    }
    foreach (list_entries($base) as $name) {
        remove_tree_under($base . '/' . $name, $base);
    }
    rmdir($base);
}

/** @return int Code de sortie : 0 si tous les tests passent. */
function run_registered_tests(): int
{
    $registry = test_registry();
    $passed = 0;
    $failed = 0;
    foreach ($registry as $name => $body) {
        try {
            $body();
            $passed++;
            echo "OK     {$name}\n";
        } catch (Throwable $error) {
            $failed++;
            echo "ÉCHEC  {$name}\n         " . get_class($error) . ' : ' . $error->getMessage() . "\n";
        }
    }
    cleanup_temp_dirs();
    cleanup_system_temp_dirs();
    echo sprintf("\n%d tests : %d OK, %d échec(s)\n", $passed + $failed, $passed, $failed);

    return $failed === 0 ? 0 : 1;
}
