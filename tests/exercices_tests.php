<?php

declare(strict_types=1);

// Tests de la section /exercices/ (src/exercices.php, donnees/exercices/) et du lecteur 3D.

const EXERCISES_DIR = PROJECT_DIR . '/donnees/exercices';

test('exercices : 22 fiches valides, textes uniques, images et mouvement 3D présents', function (): void {
    $muscles = load_muscles(MUSCLES_DIR, muscles_article_slugs());
    $data = load_exercises(EXERCISES_DIR, $muscles);
    assert_no_errors($data['errors']);
    $all = exercises_flat($data);
    assert_same(22, count($all));
    foreach (['app', 'nom', 'titre', 'description', 'reponse'] as $field) {
        assert_same(22, count(array_unique(array_column($all, $field))), $field);
    }
    $movements = file_get_contents(PROJECT_DIR . '/tools/mannequin/src/exercices.js');
    foreach ($all as $slug => $exercise) {
        assert_same(1, preg_match('~^  \'?' . preg_quote($exercise['app'], '~') . '\'?: \{\n    muscles: \{ (.*?) \}~m', $movements, $match), "{$slug} : mouvement");
        preg_match_all('~([a-z-]+)\'?: ([12])~', $match[1], $colours);
        $expected = array_fill_keys($exercise['principaux'], '2') + array_fill_keys($exercise['secondaires'], '1');
        $actual = array_combine($colours[1], $colours[2]);
        ksort($expected);
        ksort($actual);
        assert_same($expected, $actual, "{$slug} : muscles colorés et muscles cités");
        foreach ([1, 2] as $number) {
            assert_true(is_file(PROJECT_DIR . "/assets/exercices/{$slug}-{$number}.webp"), "{$slug} : image {$number}");
        }
        foreach ($exercise['faq'] as [$question, $answer]) {
            $words = count_words($answer);
            assert_true(str_ends_with($question, '?') && $words >= MIN_FAQ_ANSWER_WORDS && $words <= MAX_FAQ_ANSWER_WORDS, "{$slug} : {$question} ({$words} mots)");
        }
    }
});

test('exercices : une donnée incohérente est signalée', function (): void {
    $exercise = ['titre' => str_repeat('a', 61), 'description' => 'courte', 'principaux' => ['fantome'], 'secondaires' => [], 'proches' => ['absent'], 'sources' => ['absente']] + array_fill_keys(EXERCISES_REQUIRED, 'x');
    assert_same(5, count(exercise_problems($exercise, ['squat'], ['groups' => ['a' => ['dos' => ['nom' => 'Dos']]], 'sources' => []])));
    unset($exercise['faq']);
    assert_same(['champs manquants : faq'], exercise_problems($exercise, [], ['groups' => [], 'sources' => []]));
});

test('exercices : pages, plan du site, llms.txt et anciennes adresses', function (): void {
    $plan = muscles_plan();
    assert_no_errors($plan['errors']);
    $files = $plan['files'];
    foreach (['', 'squat/', 'machine-adducteurs/'] as $path) {
        assert_true(isset($files["exercices/{$path}index.html"]), $path);
        assert_contains("<loc>https://gymleague.fr/exercices/{$path}</loc>", $files['sitemap.xml']);
        assert_contains("https://gymleague.fr/exercices/{$path}", $files['llms.txt']);
    }
    assert_contains("readfile(__DIR__ . '/index.html')", $files['exercices/index.php']);
    assert_contains('https://gymleague.fr/exercices/souleve-de-terre/', $files['exercices/sdt-classique.php']);
    assert_true(isset($files['assets/mannequin/corps.glb'], $files['assets/mannequin/mannequin.js']), 'fichiers 3D');
});

test('exercices : lecteur 3D, crédit du modèle et JSON-LD sur chaque fiche et chaque page muscle', function (): void {
    $files = muscles_plan()['files'];
    $pages = array_filter(array_keys($files), static fn(string $f): bool => preg_match('~^(exercices|muscles)/[^/]+/index\.html$~', $f) === 1);
    assert_same(36, count($pages));
    foreach ($pages as $file) {
        assert_same(1, preg_match('~data-lecteur="[a-z_-]+" data-moteur="/assets/mannequin/mannequin\.js\?v=[0-9a-f]{10}" data-corps="/assets/mannequin/corps\.glb\?v=[0-9a-f]{10}"~', $files[$file]), "{$file} : lecteur");
        assert_contains('creativecommons.org/licenses/by-sa/4.0', $files[$file]);
        preg_match_all('~<script type="application/ld\+json">(.*?)</script>~s', $files[$file], $blocks);
        foreach ($blocks[1] as $block) {
            assert_true(is_array(json_decode($block, true)), "{$file} : JSON-LD illisible");
        }
        preg_match_all('~(?:href|src)="/([^"#?]+)~', $files[$file], $links);
        foreach (array_unique($links[1]) as $link) {
            $target = str_ends_with($link, '/') ? $link . 'index.html' : $link;
            assert_true(isset($files[$target]) || is_dir(PROJECT_DIR . '/static/' . $link), "{$file} : {$link}");
        }
    }
});

test('exercices : sans données, ni page ni lien dans le menu', function (): void {
    $plan = plan_site(['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR], test_config(), ['today' => TEST_TODAY]);
    assert_true(!isset($plan['files']['exercices/index.html']));
    assert_true(!str_contains($plan['files']['index.html'], 'href="/exercices/"'));
});
