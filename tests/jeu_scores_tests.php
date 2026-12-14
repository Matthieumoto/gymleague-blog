<?php

declare(strict_types=1);

// Classement du jeu (server/api-jeu/) : validation, droits, limites de débit, stockage.

require_once __DIR__ . '/../server/api-jeu/lib.php';

const SCORE_ID = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const SCORE_ID_2 = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function score_payload(array $extra = []): array
{
    return array_merge(['id' => SCORE_ID, 'name' => 'Matthieu', 'totalKg' => 2.0e27, 'records' => 1500, 'crates' => 42, 'rebirths' => 3], $extra);
}

test('classement : un score valide est enregistré, l\'identifiant n\'est jamais renvoyé', function (): void {
    [$status, $store] = scores_apply(scores_empty_store(), score_payload(), '1.2.3.4', 1000);
    assert_same(200, $status);
    $public = scores_public($store);
    assert_same(1, $public['players']);
    assert_same('Matthieu', $public['top'][0]['name']);
    assert_same(2.0e27, $public['totalKg']);
    assert_same(42, $public['crates']);
    assert_not_contains(SCORE_ID, json_encode($public));
    assert_not_contains(SCORE_ID, json_encode($store));
    assert_not_contains('1.2.3.4', json_encode($store));
});

test('classement : entrées invalides refusées sans rien écrire', function (): void {
    $bad = [
        ['id' => 'court'], ['id' => ['x']], ['name' => 'a'], ['name' => '<script>'], ['name' => str_repeat('a', 17)],
        ['name' => ' espace'], ['name' => "a\nb"], ['totalKg' => -1], ['totalKg' => '12'], ['totalKg' => 1e81],
        ['records' => 1.5], ['records' => -1], ['crates' => null], ['rebirths' => 2000000000],
    ];
    foreach ($bad as $extra) {
        [$status, $store] = scores_apply(scores_empty_store(), score_payload($extra), 'ip', 1000);
        assert_same(400, $status, json_encode($extra));
        assert_same([], $store['players']);
    }
});

test('classement : un pseudo déjà pris par un autre joueur est refusé', function (): void {
    [, $store] = scores_apply(scores_empty_store(), score_payload(), 'ip', 1000);
    [$status] = scores_apply($store, score_payload(['id' => SCORE_ID_2, 'name' => 'MATTHIEU']), 'ip2', 1000);
    assert_same(409, $status);
});

test('classement : trop d\'envois ou trop d\'inscriptions depuis la même adresse sont freinés', function (): void {
    [, $store] = scores_apply(scores_empty_store(), score_payload(), 'ip', 1000);
    [$status] = scores_apply($store, score_payload(), 'ip', 1005);
    assert_same(429, $status, 'même joueur trop tôt');
    [$status] = scores_apply($store, score_payload(), 'ip', 1030);
    assert_same(200, $status);
    $store = scores_empty_store();
    for ($i = 1; $i <= SCORES_NEW_PER_HOUR; $i++) {
        [$status, $store] = scores_apply($store, score_payload(['id' => str_pad((string) $i, 32, '0', STR_PAD_LEFT), 'name' => "Joueur{$i}"]), 'ip', 1000 + $i);
        assert_same(200, $status);
    }
    [$status] = scores_apply($store, score_payload(['name' => 'Encore']), 'ip', 1100);
    assert_same(429, $status);
});

test('classement : quitter efface le score, seulement avec son propre identifiant', function (): void {
    [, $store] = scores_apply(scores_empty_store(), score_payload(), 'ip', 1000);
    [, $same] = scores_apply($store, ['action' => 'delete', 'id' => SCORE_ID_2], 'ip', 1100);
    assert_same(1, count($same['players']));
    [$status, $empty] = scores_apply($store, ['action' => 'delete', 'id' => SCORE_ID], 'ip', 1100);
    assert_same(200, $status);
    assert_same([], $empty['players']);
});

test('classement : dix premiers par kg, et le stockage ne s\'affiche pas en direct', function (): void {
    $store = scores_empty_store();
    for ($i = 1; $i <= 12; $i++) {
        [, $store] = scores_apply($store, score_payload(['id' => str_pad((string) $i, 32, '0', STR_PAD_LEFT), 'name' => "Joueur{$i}", 'totalKg' => $i * 100]), "10.0.0.{$i}", 1000);
    }
    $public = scores_public($store);
    assert_same(10, count($public['top']));
    assert_same('Joueur12', $public['top'][0]['name']);
    $file = make_temp_dir('scores') . '/data.php';
    scores_update($file, static fn(array $s): array => [200, $store]);
    assert_true(str_starts_with(file_get_contents($file), '<?php exit; ?>'), 'garde PHP en tête');
    assert_same(12, count(scores_read($file)['players']));
});

function score_join(array $store, int $n, string $ip, int $now): array
{
    return scores_apply($store, score_payload(['id' => str_pad(dechex($n), 32, '0', STR_PAD_LEFT), 'name' => "Joueur{$n}"]), $ip, $now);
}

test('classement : les adresses IPv6 d\'un même /64 partagent le quota', function (): void {
    $store = scores_empty_store();
    for ($i = 1; $i <= SCORES_NEW_PER_HOUR; $i++) {
        [, $store] = score_join($store, $i, "2001:db8::{$i}", 1000);
    }
    assert_same(429, score_join($store, 50, '2001:db8::ffff', 1000)[0]);
    assert_same(200, score_join($store, 51, '2001:db8:0:1::1', 1000)[0]);
    assert_same(scores_ip_bucket('1.2.3.4'), scores_ip_bucket('::ffff:1.2.3.4'));
});

test('classement : plafond global d\'inscriptions par heure', function (): void {
    $store = scores_empty_store();
    for ($i = 1; $i <= SCORES_NEW_PER_HOUR_ALL; $i++) {
        [, $store] = score_join($store, $i, "10.0.0.{$i}", 1000);
    }
    assert_same(429, score_join($store, 99, '10.0.1.1', 1000)[0]);
    assert_same(200, score_join($store, 99, '10.0.1.1', 4601)[0]);
});

test('classement plein : les joueurs actifs ne sont pas évincés', function (): void {
    $store = scores_empty_store();
    for ($i = 0; $i < SCORES_MAX_PLAYERS; $i++) {
        $store['players']["k{$i}"] = ['name' => "P{$i}", 'totalKg' => 1.0, 'records' => 0, 'crates' => 0, 'rebirths' => 0, 'at' => 1000000];
    }
    assert_same(503, score_join($store, 1, 'ip', 1000100)[0]);
    $store['players']['k7']['at'] = 1000000 - SCORES_EVICT_IDLE_S;
    [$status, $next] = score_join($store, 1, 'ip', 1000100);
    assert_same(200, $status);
    assert_true(!isset($next['players']['k7']));
});

test('classement : un score sans partie depuis 90 jours est purgé', function (): void {
    [, $store] = score_join(scores_empty_store(), 1, 'ip', 0);
    [, $next] = score_join($store, 2, 'ip', SCORES_RETENTION_S + 1);
    assert_same(['Joueur2'], array_column(array_values($next['players']), 'name'));
});

test('classement : un score effacé ne revient pas, et une suppression inconnue n\'écrit rien', function (): void {
    [, $store] = scores_apply(scores_empty_store(), score_payload(), 'ip', 1000);
    [, $store] = scores_apply($store, ['action' => 'delete', 'id' => SCORE_ID], 'ip', 1100);
    assert_same(410, scores_apply($store, score_payload(), 'ip', 1200)[0]);
    assert_same(200, scores_apply($store, score_payload(['id' => SCORE_ID_2]), 'ip', 1200)[0]);
    [, $same] = scores_apply($store, ['action' => 'delete', 'id' => SCORE_ID_2], 'ip', 1300);
    assert_same($store, $same);
    $file = make_temp_dir('scores') . '/data.php';
    scores_update($file, static fn(array $s): array => scores_apply($s, ['action' => 'delete', 'id' => SCORE_ID], 'ip', 1));
    assert_true(!is_file($file), 'aucun fichier créé');
});

test('classement : écriture atomique, sans fichier temporaire restant', function (): void {
    $dir = make_temp_dir('scores');
    $file = $dir . '/data.php';
    $join = static fn(array $s): array => score_join($s, 1, 'ip', 1000);
    assert_same(200, scores_update($file, $join));
    assert_same([], glob($dir . '/tmp-*.php'));
    $before = file_get_contents($file);
    try {
        scores_update($file, static function (array $s): array { throw new LogicException('panne'); });
    } catch (LogicException $e) {
    }
    assert_same($before, file_get_contents($file));
});
