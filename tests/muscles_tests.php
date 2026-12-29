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
        ['project' => PROJECT_DIR, 'content' => PROJECT_DIR . '/content', 'redirects' => PROJECT_DIR . '/redirects.php', 'muscles' => MUSCLES_DIR],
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
    $muscle = ['titre' => str_repeat('a', 61), 'description' => 'courte', 'sources' => ['absente'], 'lies' => ['fantome']];
    assert_same(4, count(muscle_problems($muscle, [], [])));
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
    assert_contains('https://app.gymleague.fr/exercices/squat.php', $files['exercices/squat.php']);
    assert_contains('"FAQPage"', $files['muscles/dos/index.html']);
    assert_contains('https://app.gymleague.fr/muscles/avant_bras.php', $files['muscles/avant-bras/index.html']);
});

test('muscles : sans données, ni page ni lien dans le menu', function (): void {
    $plan = plan_site(['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR], test_config(), ['today' => TEST_TODAY]);
    assert_true(!isset($plan['files']['muscles/index.html']));
    assert_true(!str_contains($plan['files']['index.html'], 'href="/muscles/"'));
});

test('menu : la case du menu burger précède la navigation et porte un nom accessible', function (): void {
    $html = muscles_plan()['files']['muscles/index.html'];
    assert_same(1, preg_match('~<input class="nav-toggle" type="checkbox"[^>]*aria-label="[^"]+"[^>]*aria-controls="gl-nav"[^>]*>\s*<nav id="gl-nav"~', $html));
    assert_same(1, preg_match('~<li><a href="/muscles/" aria-current="page">Muscles</a></li>\s*<li class="nav-game">~', $html));
});

test('redirections : « site » inconnu refusé', function (): void {
    $errors = redirect_errors(['destination' => REDIRECT_DESTINATION_HOST, 'routes' => ['a.php' => ['to' => '/a/', 'site' => 'evil']]], [], 'r.php');
    assert_has_error($errors, '« site »');
});
