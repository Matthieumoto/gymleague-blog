<?php

declare(strict_types=1);

// Tests du dossier de sortie : emplacements autorisés, marqueur, écriture atomique.

function output_is_refused(string $outDir): bool
{
    try {
        assert_safe_output_dir($outDir, PROJECT_DIR, FIXTURE_SITE);
    } catch (RuntimeException) {
        return true;
    }

    return false;
}

/** Site minimal valide en mémoire (avec manifeste). @return array<string,string> */
function tiny_site(string $marker = 'v1'): array
{
    $files = ['index.html' => "<p>{$marker}</p>", 'a/page.html' => 'page'];
    $files[MANIFEST_FILE] = build_manifest($files);

    return $files;
}

test('sortie : emplacements autorisés (dist, tests/.tmp, dossier temporaire système) et refusés', function (): void {
    $project = (string) realpath(PROJECT_DIR);
    assert_same(false, output_is_refused($project . '/dist'));
    assert_same(false, output_is_refused(make_temp_dir('ok') . '/dist'));
    assert_same(false, output_is_refused(make_system_temp_dir('ok') . '/sortie'));
    foreach ([$project, $project . '/src', $project . '/tests', $project . '/tests/.tmp', $project . '/dist-autre',
        $project . '/content/dist', (string) realpath(sys_get_temp_dir()), '/usr/local/gymleague-sortie', '/'] as $refused) {
        assert_same(true, output_is_refused($refused), "{$refused} devrait être refusé");
    }
});

test('sortie : un lien symbolique comme dossier de sortie est refusé, même vers un emplacement autorisé', function (): void {
    $base = make_temp_dir('linkout');
    mkdir($base . '/vrai');
    symlink($base . '/vrai', $base . '/lien');
    assert_same(true, output_is_refused($base . '/lien'));
    $result = run_build_cli(['--content=' . FIXTURE_SITE, '--out=' . $base . '/lien']);
    assert_same(2, $result['code']);
    assert_contains('lien symbolique', $result['stderr']);
    assert_same([], list_entries($base . '/vrai'), 'rien ne doit être écrit derrière le lien');
});

test('sortie CLI : --out vers un dossier non autorisé refusé avant toute écriture', function (): void {
    $target = PROJECT_DIR . '/sortie-interdite';
    $result = run_build_cli(['--content=' . FIXTURE_SITE, '--out=' . $target]);
    assert_same(2, $result['code']);
    assert_contains('Dossier de sortie refusé', $result['stderr']);
    assert_true(!file_exists($target), 'le dossier refusé ne doit pas être créé');
    assert_true(!file_exists($target . '.new'), 'ni son dossier de travail');
});

test('sortie CLI : build dans le dossier temporaire système, marqueur écrit', function (): void {
    $out = make_system_temp_dir('cli') . '/site';
    $result = run_build_cli(['--content=' . FIXTURE_SITE, '--out=' . $out]);
    assert_same(0, $result['code'], $result['stderr']);
    assert_true(is_file($out . '/' . OUTPUT_MARKER), 'marqueur absent');
    assert_true(is_file($out . '/index.html'), 'index.html absent');
    assert_true(!file_exists($out . '.new') && !file_exists($out . '.old'), 'dossiers de travail laissés');
});

test('sortie : dossier non vide sans marqueur jamais effacé', function (): void {
    $out = make_temp_dir('nomarker');
    file_put_contents($out . '/precieux.txt', 'à conserver');
    $result = run_build_cli(['--content=' . FIXTURE_SITE, '--out=' . $out]);
    assert_same(2, $result['code']);
    assert_contains(OUTPUT_MARKER, $result['stderr']);
    assert_same('à conserver', file_get_contents($out . '/precieux.txt'));
    assert_true(!file_exists($out . '.new'), 'dossier de travail laissé');
});

test('sortie : dossier vide remplacé ; dossier avec marqueur remplacé', function (): void {
    $empty = make_temp_dir('empty');
    write_site(tiny_site(), $empty);
    assert_true(is_file($empty . '/index.html') && is_file($empty . '/' . OUTPUT_MARKER));
    write_site(tiny_site('v2'), $empty);
    assert_same('<p>v2</p>', file_get_contents($empty . '/index.html'));
});

test('sortie : un dossier .new résiduel sans marqueur n\'est pas supprimé', function (): void {
    $out = make_temp_dir('residu') . '/site';
    mkdir($out . '.new');
    file_put_contents($out . '.new/autre.txt', 'ne pas toucher');
    $threw = false;
    try {
        write_site(tiny_site(), $out);
    } catch (RuntimeException) {
        $threw = true;
    }
    assert_true($threw, 'écriture acceptée malgré un .new étranger');
    assert_same('ne pas toucher', file_get_contents($out . '.new/autre.txt'));
});

test('écriture atomique : en cas d\'échec en cours d\'écriture, l\'ancien site reste intact', function (): void {
    $out = make_temp_dir('atomic') . '/site';
    write_site(tiny_site('ancien'), $out);
    $broken = ['index.html' => 'nouveau', 'conflit' => 'fichier', 'conflit/enfant.html' => 'impossible'];
    $threw = false;
    try {
        write_site($broken, $out);
    } catch (Throwable) {
        $threw = true;
    }
    assert_true($threw, 'l\'écriture défaillante aurait dû échouer');
    assert_same('<p>ancien</p>', file_get_contents($out . '/index.html'), 'ancien site modifié');
    assert_true(is_file($out . '/a/page.html') && is_file($out . '/' . OUTPUT_MARKER), 'ancien site incomplet');
    assert_true(!file_exists($out . '.new'), 'dossier .new laissé après échec');
    assert_true(!file_exists($out . '.old'), 'dossier .old laissé');
});

test('écriture atomique : échange réussi sans reste, l\'ancien site est remplacé', function (): void {
    $out = make_temp_dir('swap') . '/site';
    write_site(tiny_site('un'), $out);
    write_site(tiny_site('deux'), $out);
    assert_same('<p>deux</p>', file_get_contents($out . '/index.html'));
    assert_true(!file_exists($out . '.new') && !file_exists($out . '.old'));
});

test('écriture atomique : la vérification contre le manifeste détecte un fichier altéré, manquant ou en trop', function (): void {
    $dir = make_temp_dir('verify');
    write_staging(tiny_site(), $dir . '/s');
    verify_site_dir($dir . '/s');
    $cases = [
        'altéré' => static fn() => file_put_contents($dir . '/s/index.html', 'autre contenu'),
        'en trop' => static fn() => file_put_contents($dir . '/s/intrus.html', 'x'),
        'manquant' => static fn() => unlink($dir . '/s/a/page.html'),
    ];
    foreach ($cases as $label => $tamper) {
        remove_directory($dir . '/s');
        write_staging(tiny_site(), $dir . '/s');
        $tamper();
        $threw = false;
        try {
            verify_site_dir($dir . '/s');
        } catch (RuntimeException) {
            $threw = true;
        }
        assert_true($threw, "fichier {$label} non détecté");
    }
});
