<?php

declare(strict_types=1);

// Tests d'intégration : construction des fixtures dans un dossier temporaire, puis contrôle de la sortie.

const FIXTURE_SITE = __DIR__ . '/fixtures/site/content';
const AHREFS_SCRIPT_URL = 'https://analytics.ahrefs.com/analytics.js';
const FIXTURE_BROKEN = __DIR__ . '/fixtures/broken/content';
const EXPECTED_PAGE_URLS = [
    '/', '/blog/', '/musculation/', '/fitness/', '/nutrition/',
    '/musculation/proteines-par-jour/', '/musculation/squat-technique/', '/fitness/mobilite-matin/',
    '/a-propos/', '/mentions-legales/', '/contact/', '/politique-de-confidentialite/',
];

/** Construit les fixtures une seule fois et retourne le dossier de sortie et le plan. */
function built_site(): array
{
    static $built = null;
    if ($built === null) {
        $paths = ['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR];
        $plan = plan_site($paths, test_config(), ['today' => TEST_TODAY]);
        assert_no_errors($plan['errors']);
        $out = make_temp_dir('dist');
        write_site($plan['files'], $out);
        $built = ['out' => $out, 'plan' => $plan];
    }

    return $built;
}

/** @return list<string> chemins relatifs de tous les fichiers produits */
function output_files(string $out): array
{
    $files = [];
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($out, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        $files[] = substr($file->getPathname(), strlen($out) + 1);
    }
    sort($files);

    return $files;
}

/** @return list<string> */
function html_files(string $out): array
{
    return array_values(array_filter(output_files($out), static fn(string $f): bool => str_ends_with($f, '.html')));
}

function load_dom(string $path): Dom\HTMLDocument
{
    return Dom\HTMLDocument::createFromString(read_file_contents($path), LIBXML_NOERROR);
}

/** Fichier de sortie visé par une URL interne trouvée dans la page $pageFile ; null si externe ou ancre. */
function resolve_internal(string $url, string $pageFile): ?string
{
    if ($url === '' || str_starts_with($url, '#') || preg_match('~^[a-z][a-z0-9+.-]*:~i', $url) === 1) {
        return null;
    }
    $path = explode('#', explode('?', $url)[0])[0];
    $resolved = str_starts_with($path, '/') ? ltrim($path, '/') : ltrim(dirname($pageFile) . '/' . $path, './');
    if ($resolved === '' || str_ends_with($resolved, '/')) {
        $resolved .= 'index.html';
    }

    return $resolved;
}

function run_build_cli(array $args): array
{
    $command = [PHP_BINARY, PROJECT_DIR . '/build.php', ...$args];
    $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes, PROJECT_DIR);
    $stdout = stream_get_contents($pipes[1]);
    $stderr = stream_get_contents($pipes[2]);
    fclose($pipes[1]);
    fclose($pipes[2]);

    return ['code' => proc_close($process), 'stdout' => (string) $stdout, 'stderr' => (string) $stderr];
}

/** Fichiers de assets/outils/ copiés dans toute sortie : feuille de style, un script et un calcul par outil, aides communes. */
function tool_asset_files(): array
{
    $files = ['assets/outils/outils.css', 'assets/outils/lib/commun.js', 'assets/outils/lib/dom.js'];
    // Aides communes des outils à journal local : stockage, mesure d'usage, graphique, exports.
    foreach (['journal', 'mesure', 'graphique', 'graphique-dom', 'export', 'telechargement', 'suivi-developpe-couche-export'] as $aide) {
        $files[] = "assets/outils/lib/{$aide}.js";
    }
    foreach (array_keys(test_config()['outils']) as $id) {
        $files = [...$files, "assets/outils/{$id}.js", "assets/outils/lib/{$id}-calc.js"];
    }

    return $files;
}

/** Photos de l'accueil : deux largeurs par emplacement. */
function photo_asset_files(): array
{
    $files = [];
    foreach (PHOTO_SLOTS as $slot => $budgets) {
        foreach (array_keys($budgets) as $width) {
            $files[] = "assets/photos/{$slot}-{$width}.webp";
        }
    }

    return $files;
}

test('intégration : fichiers attendus présents (pages, images, assets, sitemap, robots, manifeste)', function (): void {
    $files = output_files(built_site()['out']);
    $expected = [
        'index.html', 'blog/index.html', 'musculation/index.html', 'fitness/index.html', 'nutrition/index.html',
        'musculation/proteines-par-jour/index.html', 'musculation/proteines-par-jour/couverture.svg',
        'musculation/proteines-par-jour/couverture.png', 'musculation/proteines-par-jour/schema.svg', 'musculation/squat-technique/index.html',
        'musculation/squat-technique/couverture.svg', 'fitness/mobilite-matin/index.html',
        'fitness/mobilite-matin/couverture.svg', 'a-propos/index.html', 'mentions-legales/index.html', 'contact/index.html', 'politique-de-confidentialite/index.html',
        'assets/style.css', 'assets/accueil.css', 'assets/commentaires.css', 'assets/commentaires.js', 'assets/favicon.svg', 'assets/logo.png', 'assets/og-default.png', 'sitemap.xml', 'robots.txt', 'llms.txt', 'manifest.json', OUTPUT_MARKER,
        (require __DIR__ . '/../config.php')['indexnow_key'] . '.txt',
        ...tool_asset_files(),
        ...photo_asset_files(),
        'assets/exercices.css',
        'assets/exercices.js',
        'assets/mannequin/corps.glb',
        'assets/mannequin/mannequin.js',
        ...array_map(static fn(string $file): string => 'assets/exercices/' . basename($file), glob(PROJECT_DIR . '/assets/exercices/*.webp')),
        'assets/muscles.css',
        ...array_map(static fn(string $file): string => 'assets/muscles/' . basename($file), glob(PROJECT_DIR . '/assets/muscles/*.webp')),
    ];
    foreach ($expected as $file) {
        assert_true(in_array($file, $files, true), "fichier manquant : {$file}");
    }
    assert_same(count($expected), count($files), 'aucun fichier inattendu : ' . implode(', ', array_diff($files, $expected)));
});

test('intégration : chaque href/src interne mène à un fichier existant de la sortie', function (): void {
    $out = built_site()['out'];
    $checked = 0;
    foreach (html_files($out) as $page) {
        foreach (load_dom($out . '/' . $page)->querySelectorAll('[href], [src]') as $element) {
            $url = $element->getAttribute('href') ?? $element->getAttribute('src') ?? '';
            $target = resolve_internal($url, $page);
            if ($target === null) {
                continue;
            }
            $checked++;
            assert_true(is_file($out . '/' . $target), "{$page} : « {$url} » mène à {$target}, introuvable");
        }
    }
    assert_true($checked > 40, "trop peu de liens contrôlés ({$checked})");
});

test('intégration : aucune ressource externe chargée par les pages', function (): void {
    $out = built_site()['out'];
    foreach (html_files($out) as $page) {
        $dom = load_dom($out . '/' . $page);
        foreach ($dom->querySelectorAll('[src], [srcset], link[href], iframe, object, embed, video, audio, source') as $element) {
            $url = ($element->getAttribute('src') ?? '') . ' ' . ($element->getAttribute('srcset') ?? '');
            if ($element->localName === 'link') {
                $rel = strtolower($element->getAttribute('rel') ?? '');
                $url = $rel === 'canonical' ? '' : ($element->getAttribute('href') ?? '');
            }
            // Seule exception assumée : la mesure d'audience Ahrefs (sans cookie), documentée dans les mentions légales.
            if (trim($url) === AHREFS_SCRIPT_URL) {
                continue;
            }
            assert_true(preg_match('~(?:https?:)?//~i', $url) !== 1, "{$page} : ressource externe <{$element->localName}> {$url}");
        }
        // Scripts autorisés : JSON-LD, Ahrefs, et les modules du site servis depuis /assets/ (même origine).
        assert_same(0, $dom->querySelectorAll('script:not([type="application/ld+json"]):not([src="' . AHREFS_SCRIPT_URL . '"]):not([type="module"][src^="/assets/"])')->length, "{$page} : script exécutable");
        assert_same(0, $dom->querySelectorAll('style, [style]')->length, "{$page} : style en ligne");
    }
    $css = read_file_contents($out . '/assets/style.css');
    assert_true(preg_match('~@import|url\(\s*["\']?(?:https?:)?//~i', $css) !== 1, 'style.css charge une ressource externe');
});

test('intégration : le sitemap contient chaque URL, avec lastmod des articles', function (): void {
    $out = built_site()['out'];
    $xml = simplexml_load_string(read_file_contents($out . '/sitemap.xml'));
    assert_true($xml !== false, 'sitemap.xml mal formé');
    $locations = [];
    foreach ($xml->url as $url) {
        $locations[(string) $url->loc] = (string) ($url->lastmod ?? '');
    }
    foreach (EXPECTED_PAGE_URLS as $path) {
        assert_true(array_key_exists('https://gymleague.fr' . $path, $locations), "URL absente du sitemap : {$path}");
    }
    foreach (html_files($out) as $page) {
        $url = 'https://gymleague.fr/' . substr($page, 0, -strlen('index.html'));
        assert_true(array_key_exists($url, $locations), "page non listée dans le sitemap : {$url}");
    }
    assert_same(count(EXPECTED_PAGE_URLS), count($locations));
    assert_same('2026-12-09', $locations['https://gymleague.fr/musculation/proteines-par-jour/'], 'lastmod = updated');
    assert_same('2026-11-20', $locations['https://gymleague.fr/musculation/squat-technique/'], 'lastmod = date si pas de updated');
});

test('intégration : robots.txt', function (): void {
    $robots = read_file_contents(built_site()['out'] . '/robots.txt');
    assert_contains("User-agent: *\n", $robots);
    assert_contains("Allow: /\n", $robots);
    assert_contains("Sitemap: https://gymleague.fr/sitemap.xml\n", $robots);
});

test('intégration : manifest.json cohérent avec les fichiers du dossier de sortie', function (): void {
    $out = built_site()['out'];
    $manifest = json_decode(read_file_contents($out . '/manifest.json'), true, 512, JSON_THROW_ON_ERROR);
    $listed = array_column($manifest['files'], 'path');
    $onDisk = array_values(array_diff(output_files($out), ['manifest.json', OUTPUT_MARKER]));
    assert_same($onDisk, $listed, 'liste des fichiers');
    foreach ($manifest['files'] as $entry) {
        assert_same(sha1_file($out . '/' . $entry['path']), $entry['sha1'], "sha1 de {$entry['path']}");
        assert_same(filesize($out . '/' . $entry['path']), $entry['size'], "taille de {$entry['path']}");
    }
});

test('intégration : JSON-LD de chaque page est du JSON valide et du bon type', function (): void {
    $out = built_site()['out'];
    $types = [];
    $articleData = null;
    foreach (html_files($out) as $page) {
        $blocks = load_dom($out . '/' . $page)->querySelectorAll('script[type="application/ld+json"]');
        foreach ($blocks as $block) {
            $data = json_decode($block->textContent, true, 512, JSON_THROW_ON_ERROR);
            assert_same('https://schema.org', $data['@context'], "{$page} @context");
            $types[$page][] = $data['@type'];
            if ($page === 'musculation/proteines-par-jour/index.html' && $data['@type'] === 'BlogPosting') {
                $articleData = $data;
            }
        }
    }
    assert_same(['Organization', 'WebSite'], $types['index.html']);
    assert_same(['BlogPosting', 'BreadcrumbList', 'FAQPage'], $types['musculation/proteines-par-jour/index.html']);
    assert_same('2026-12-08T09:00:00+01:00', $articleData['datePublished']);
    assert_same('2026-12-09T09:00:00+01:00', $articleData['dateModified']);
    assert_same('https://gymleague.fr/musculation/proteines-par-jour/couverture.png', $articleData['image'], 'jamais un SVG');
    assert_same('Gym League', $articleData['publisher']['name']);
    assert_same('https://gymleague.fr/#organization', $articleData['publisher']['@id']);
    assert_same('Person', $articleData['author']['@type']);
    assert_same('https://gymleague.fr/assets/logo.png', $articleData['publisher']['logo']);
});

test('intégration : SEO de base sur chaque page (lang, title unique, description, canonical, Open Graph)', function (): void {
    $out = built_site()['out'];
    $titles = [];
    foreach (html_files($out) as $page) {
        $dom = load_dom($out . '/' . $page);
        assert_same('fr', $dom->documentElement->getAttribute('lang'), "{$page} lang");
        $title = $dom->querySelector('title')->textContent;
        assert_true(!isset($titles[$title]), "{$page} : <title> en double « {$title} »");
        $titles[$title] = $page;
        assert_true(trim($dom->querySelector('meta[name="description"]')->getAttribute('content')) !== '', "{$page} description vide");
        $canonical = $dom->querySelector('link[rel="canonical"]')->getAttribute('href');
        assert_true(preg_match('~^https://gymleague\.fr/(?:[^?#]*/)?$~', $canonical) === 1, "{$page} canonical « {$canonical} »");
        assert_same($canonical, $dom->querySelector('meta[property="og:url"]')->getAttribute('content'));
        assert_same($title, $dom->querySelector('meta[property="og:title"]')->getAttribute('content'));
        assert_true($dom->querySelector('meta[property="og:description"]') !== null, "{$page} og:description");
        assert_true($dom->querySelector('a.skip-link[href="#gl-contenu"]') !== null, "{$page} lien d'évitement");
        assert_true($dom->querySelector('main#gl-contenu') !== null, "{$page} cible du lien d'évitement");
        assert_true($dom->querySelector('nav[aria-label]') !== null, "{$page} nav aria-label");
    }
    assert_true(isset($titles['Gym League — Musculation, fitness et nutrition']), 'titre de l\'accueil');
    assert_true(isset($titles['Squat : les points clés de la technique — Gym League']), 'titre d\'article');
});

test('intégration : page article (fil d\'Ariane, h1, time, lecture, couverture, même rubrique, noopener, tableau)', function (): void {
    $out = built_site()['out'];
    $dom = load_dom($out . '/musculation/proteines-par-jour/index.html');
    $crumbs = preg_replace('/\s+/', ' ', trim($dom->querySelector('nav.breadcrumb')->textContent));
    assert_same('Accueil › Musculation › Combien de protéines par jour pour prendre du muscle ?', $crumbs);
    assert_same(1, $dom->querySelectorAll('h1')->length);
    assert_same('Combien de protéines par jour pour prendre du muscle ?', $dom->querySelector('h1')->textContent);
    $times = $dom->querySelectorAll('time[datetime]');
    assert_same('2026-12-08', $times[0]->getAttribute('datetime'));
    assert_same('2026-12-09', $times[1]->getAttribute('datetime'));
    assert_contains('min de lecture', $dom->querySelector('.article-meta')->textContent);
    assert_same('couverture.svg', $dom->querySelector('figure.cover img')->getAttribute('src'));
    assert_same('Dans la même rubrique', $dom->querySelector('#gl-meme-rubrique')->textContent);
    assert_same(1, $dom->querySelectorAll('.related article.card')->length, 'seulement l\'autre article de la rubrique');
    assert_same('nofollow noopener noreferrer', $dom->querySelector('a[href="https://doi.org/10.1000/etude-proteines"]')->getAttribute('rel'));
    assert_same('nofollow noopener noreferrer', $dom->querySelector('a[href="https://doi.org/10.1000/seconde-etude"]')->getAttribute('rel'), 'rel existant complété');
    assert_same(null, $dom->querySelector('a[href="/a-propos/"]')->getAttribute('rel'), 'lien interne non modifié');
    assert_true($dom->querySelector('.prose .table-scroll > table') !== null, 'table dans un conteneur défilable');
    assert_true($dom->querySelector('ol.sources') !== null, 'liste de sources');
});

test('intégration : article seul dans sa rubrique sans bloc "Dans la même rubrique"', function (): void {
    $html = read_file_contents(built_site()['out'] . '/fitness/mobilite-matin/index.html');
    assert_not_contains('Dans la même rubrique', $html);
});

test('intégration : rubrique vide → « Premiers articles bientôt. », rubrique remplie → liste triée', function (): void {
    $out = built_site()['out'];
    assert_contains('Premiers articles bientôt.', read_file_contents($out . '/nutrition/index.html'));
    $dom = load_dom($out . '/musculation/index.html');
    assert_not_contains('Premiers articles bientôt.', $dom->documentElement->textContent);
    $titles = [];
    foreach ($dom->querySelectorAll('.card-title') as $title) {
        $titles[] = $title->textContent;
    }
    assert_same(['Combien de protéines par jour pour prendre du muscle ?', 'Squat : les points clés de la technique'], $titles);
});

test('intégration : accueil (dernières publications triées, 3 blocs de rubriques, pied de page, navigation)', function (): void {
    $dom = load_dom(built_site()['out'] . '/index.html');
    $titles = [];
    foreach ($dom->querySelectorAll('#gl-dernieres ~ .card-grid .card-title') as $title) {
        $titles[] = $title->textContent;
    }
    assert_same(2, count($titles), 'le premier article est à la une, les autres en cartes');
    assert_same('Dix minutes de mobilité le matin', $titles[0]);
    assert_same(3, $dom->querySelectorAll('.rubrique-block')->length);
    assert_contains('© Gym League', $dom->querySelector('footer')->textContent);
    assert_true($dom->querySelector('footer a[href="/mentions-legales/"]') !== null, 'lien mentions légales');
    assert_true($dom->querySelector('footer a[href="/a-propos/"]') !== null, 'lien à propos');
    assert_same('/blog/', $dom->querySelector('header nav a')->getAttribute('href'));
});

test('intégration : la sortie est vidée avant chaque construction (fichier périmé supprimé)', function (): void {
    $out = make_temp_dir('stale');
    file_put_contents($out . '/' . OUTPUT_MARKER, 'ancien build');
    file_put_contents($out . '/ancien.html', 'périmé');
    mkdir($out . '/vieux-dossier');
    file_put_contents($out . '/vieux-dossier/x.txt', 'x');
    $result = run_build_cli(['--content=' . FIXTURE_SITE, '--out=' . $out]);
    assert_same(0, $result['code'], $result['stderr']);
    assert_true(!file_exists($out . '/ancien.html') && !is_dir($out . '/vieux-dossier'), 'ancien contenu non supprimé');
    assert_true(is_file($out . '/index.html'), 'index.html absent');
});

test('intégration CLI : --check valide sans rien écrire', function (): void {
    $out = make_temp_dir('check') . '/jamais-cree';
    $result = run_build_cli(['--check', '--content=' . FIXTURE_SITE, '--out=' . $out]);
    assert_same(0, $result['code'], $result['stderr']);
    assert_contains('contenu valide', $result['stdout']);
    assert_true(!file_exists($out), '--check ne doit rien écrire');
});

test('intégration CLI : contenu invalide → code non nul, fichier, champ et raison, rien d\'écrit', function (): void {
    $out = make_temp_dir('broken') . '/dist';
    foreach ([['--check'], []] as $mode) {
        $result = run_build_cli([...$mode, '--content=' . FIXTURE_BROKEN, '--out=' . $out]);
        assert_true($result['code'] !== 0, 'code de sortie nul malgré les erreurs');
        assert_contains('mauvais.html', $result['stderr']);
        assert_contains('champ « extra »', $result['stderr']);
        assert_contains('clé inconnue', $result['stderr']);
        assert_contains('champ « date »', $result['stderr']);
        assert_contains('balise interdite <script>', $result['stderr']);
        assert_contains("attribut d'événement interdit « onclick »", $result['stderr']);
        assert_true(!file_exists($out), 'rien ne doit être écrit en cas d\'erreur');
    }
});

test('intégration CLI : option inconnue refusée avec code non nul', function (): void {
    $result = run_build_cli(['--bidon']);
    assert_true($result['code'] !== 0, 'code de sortie nul');
    assert_contains('Option inconnue', $result['stderr']);
});

test('intégration : rubrique inconnue, slug invalide et page obligatoire absente détectés sur disque', function (): void {
    $content = make_temp_dir('invalid') . '/content';
    mkdir($content . '/articles/cuisine', 0775, true);
    mkdir($content . '/articles/fitness', 0775, true);
    mkdir($content . '/pages', 0775, true);
    copy(FIXTURE_SITE . '/pages/a-propos.html', $content . '/pages/a-propos.html');
    file_put_contents($content . '/articles/cuisine/x.html', "---\ntitle: X\n---\n<p>x</p>");
    file_put_contents($content . '/articles/fitness/Mauvais_Slug.html', "---\ntitle: X\n---\n<p>x</p>");
    $plan = plan_content($content);
    assert_has_error($plan['errors'], 'rubrique inconnue');
    assert_has_error($plan['errors'], 'slug invalide');
    assert_has_error($plan['errors'], 'page obligatoire absente');
    assert_same([], $plan['files']);
});
