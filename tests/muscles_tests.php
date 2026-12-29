<?php

declare(strict_types=1);

// Tests de la section /muscles/ (src/muscles.php, donnees/muscles/) et du menu.

const MUSCLES_DIR = PROJECT_DIR . '/donnees/muscles';

function muscles_article_slugs(): array
{
    return array_map(static fn(string $file): string => basename($file, '.html'), glob(PROJECT_DIR . '/content/articles/*/*.html'));
}

function muscles_plan(): array
{
    static $plan = null;
    $plan ??= plan_site(
        ['project' => PROJECT_DIR, 'content' => PROJECT_DIR . '/content', 'redirects' => PROJECT_DIR . '/redirects.php', 'muscles' => MUSCLES_DIR, 'exercices' => PROJECT_DIR . '/donnees/exercices'],
        require PROJECT_DIR . '/config.php',
        ['today' => today_in_site_timezone()]
    );

    return $plan;
}

test('muscles : 14 pages valides, titres et descriptions uniques, images et fiches citées existantes', function (): void {
    $data = load_muscles(MUSCLES_DIR, muscles_article_slugs());
    assert_no_errors($data['errors']);
    $muscles = array_merge(...array_values($data['groups']));
    assert_same(14, count($muscles));
    foreach (['titre', 'h1', 'description', 'reponse'] as $field) {
        assert_same(14, count(array_unique(array_column($muscles, $field))), $field);
    }
    $routes = (require PROJECT_DIR . '/redirects.php')['routes'];
    foreach ($muscles as $slug => $muscle) {
        assert_true(is_file(PROJECT_DIR . "/assets/muscles/{$slug}.webp") && is_file(PROJECT_DIR . "/assets/muscles/{$slug}-sm.webp"), "{$slug} : image");
        foreach ($muscle['exercices'] as [$sheet]) {
            assert_true($sheet === null || isset($routes["exercices/{$sheet}.php"]), "{$slug} : fiche " . $sheet);
        }
        foreach ($muscle['faq'] as [$question, $answer]) {
            $words = count_words($answer);
            assert_true(str_ends_with($question, '?') && $words >= MIN_FAQ_ANSWER_WORDS && $words <= MAX_FAQ_ANSWER_WORDS, "{$slug} : {$question} ({$words} mots)");
        }
    }
});

test('muscles : une donnée incohérente est signalée', function (): void {
    $muscle = ['titre' => str_repeat('a', 61), 'description' => 'courte', 'sources' => ['absente'], 'lies' => ['fantome']] + array_fill_keys(MUSCLES_REQUIRED, 'x');
    assert_same(4, count(muscle_problems($muscle, [], [])));
    unset($muscle['faq']);
    assert_same(['champs manquants : faq'], muscle_problems($muscle, [], []));
});

test('muscles : pages, plan du site, llms.txt et anciennes adresses', function (): void {
    $plan = muscles_plan();
    assert_no_errors($plan['errors']);
    $files = $plan['files'];
    foreach (['', 'dos/', 'avant-bras/'] as $path) {
        assert_true(isset($files["muscles/{$path}index.html"]), $path);
        assert_contains("<loc>https://gymleague.fr/muscles/{$path}</loc>", $files['sitemap.xml']);
        assert_contains("https://gymleague.fr/muscles/{$path}", $files['llms.txt']);
    }
    assert_contains("readfile(__DIR__ . '/index.html')", $files['muscles/index.php']);
    assert_contains('https://gymleague.fr/muscles/avant-bras/', $files['muscles/avant_bras.php']);
    assert_contains('https://gymleague.fr/exercices/squat/', $files['exercices/squat.php']);
    assert_contains('href="/exercices/tirage-vertical/"', $files['muscles/dos/index.html']);
    assert_contains('"FAQPage"', $files['muscles/dos/index.html']);
    assert_contains('https://app.gymleague.fr/muscles/avant_bras.php', $files['muscles/avant-bras/index.html']);
});

test('muscles : un autre dossier de contenu garde la section seulement s\'il contient les articles cités', function (): void {
    assert_same(MUSCLES_DIR, muscles_dir_for_content(MUSCLES_DIR, PROJECT_DIR . '/content'));
    assert_same('', muscles_dir_for_content(MUSCLES_DIR, FIXTURE_SITE));
});

test('muscles : JSON-LD décodable et liens internes présents sur chaque page', function (): void {
    $files = muscles_plan()['files'];
    foreach (array_filter(array_keys($files), static fn(string $f): bool => preg_match('~^muscles/.*index\.html$~', $f) === 1) as $file) {
        preg_match_all('~<script type="application/ld\+json">(.*?)</script>~s', $files[$file], $blocks);
        assert_true($blocks[1] !== [], "{$file} : JSON-LD");
        foreach ($blocks[1] as $block) {
            assert_true(is_array(json_decode($block, true)), "{$file} : JSON-LD illisible");
        }
        preg_match_all('~href="(/[^"#?]*/)"~', $files[$file], $links);
        foreach (array_unique($links[1]) as $link) {
            assert_true(isset($files[ltrim($link . 'index.html', '/')]) || is_dir(PROJECT_DIR . '/static' . $link), "{$file} : {$link}");
        }
    }
});

test('muscles : une date de mise à jour propre remplace la date commune', function (): void {
    assert_same(MUSCLES_PUBLISHED, muscle_updated([]));
    assert_same('2027-02-01', muscle_updated(['maj' => '2027-02-01']));
});

test('muscles : sans données, ni page ni lien dans le menu', function (): void {
    $plan = plan_site(['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR], test_config(), ['today' => TEST_TODAY]);
    assert_true(!isset($plan['files']['muscles/index.html']));
    assert_true(!str_contains($plan['files']['index.html'], 'href="/muscles/"'));
});

test('menu : la case du menu burger précède la navigation et porte un nom accessible', function (): void {
    $html = muscles_plan()['files']['muscles/index.html'];
    assert_same(1, preg_match('~<input class="nav-toggle" type="checkbox"[^>]*aria-label="[^"]+"[^>]*aria-controls="gl-nav"[^>]*>\s*<nav id="gl-nav"~', $html));
    assert_same(1, preg_match('~<li><a href="/muscles/" aria-current="page">Muscles</a></li>\s*<li><a href="/exercices/">Exercices</a></li>\s*<li class="nav-game">~', $html));
});

test('redirections : « site » inconnu refusé', function (): void {
    $errors = redirect_errors(['destination' => REDIRECT_DESTINATION_HOST, 'routes' => ['a.php' => ['to' => '/a/', 'site' => 'evil']]], [], 'r.php');
    assert_has_error($errors, '« site »');
});
