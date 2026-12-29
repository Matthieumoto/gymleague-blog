<?php

declare(strict_types=1);

/**
 * Prépare tous les fichiers du site en mémoire, sans rien écrire.
 *
 * @param array{project: string, content: string, static?: string, redirects?: string, photos?: string, muscles?: string} $paths static : dossier des fichiers faits main (défaut : <projet>/static) ; redirects : fichier des redirections (aucune si absent) ; photos : sources et registre des photos de l'accueil (défaut : <projet>/photos) ; muscles, exercices : données des sections /muscles/ et /exercices/ (aucune si absent)
 * @param array{today: string, allow_placeholders?: bool, allow_untrusted_domains?: bool} $options today : AAAA-MM-JJ (horloge injectée)
 * @return array{files: array<string,string>, errors: list<array>, warnings: list<string>, site: array}
 */
function plan_site(array $paths, array $config, array $options): array
{
    $configErrors = validate_config($config, $paths['project'] . '/config.php');
    $assets = collect_assets($paths['project'] . '/assets');
    $staticDir = $paths['static'] ?? $paths['project'] . '/static';
    $static = collect_static($staticDir);
    $photos = collect_photos($paths['photos'] ?? $paths['project'] . '/photos');
    if ($configErrors !== []) {
        return ['files' => [], 'errors' => $configErrors, 'warnings' => [], 'site' => ['articles' => [], 'pages' => []]];
    }
    $site = load_site([
        'content' => $paths['content'],
        'config' => $config,
        'today' => $options['today'],
        'allow_placeholders' => $options['allow_placeholders'] ?? false,
        'allow_untrusted_domains' => $options['allow_untrusted_domains'] ?? false,
        'asset_paths' => array_map(static fn(string $path): string => '/' . $path, array_keys($assets['files'])),
        'extra_paths' => [...muscle_paths(load_muscles($paths['muscles'] ?? '', [])), ...exercise_paths(load_exercises($paths['exercices'] ?? '', []))],
        'site_host' => site_host($config['base_url']),
    ]);
    $errors = [...$assets['errors'], ...$static['errors'], ...$photos['errors'], ...tool_files_errors($paths['project'], $config['outils'] ?? []), ...$site['errors']];
    if ($errors !== []) {
        return ['files' => [], 'errors' => $errors, 'warnings' => $site['warnings'], 'site' => $site];
    }
    $env = [
        'templates' => $paths['project'] . '/templates',
        'css_version' => substr(sha1($assets['files']['assets/style.css']), 0, 10),
        'asset_versions' => array_map(static fn(string $content): string => substr(sha1($content), 0, 10), $assets['files']),
        'has_game' => isset($static['files'][STATIC_GAME_INDEX]),
        'has_games' => isset($static['files'][STATIC_GAMES_INDEX]),
        'photos' => $photos['photos'],
    ];
    $warnings = [...$site['warnings'], ...array_map(
        static fn(string $id): string => "outil « {$id} » sans article : absent de l'accueil",
        tools_without_article($site['articles'], $config['outils'] ?? [])
    )];
    $muscles = load_muscles($paths['muscles'] ?? '', array_column($site['articles'], 'slug'));
    if ($muscles['errors'] !== []) {
        return ['files' => [], 'errors' => $muscles['errors'], 'warnings' => $site['warnings'], 'site' => $site];
    }
    $env['muscle_paths'] = muscle_paths($muscles);
    $exercises = load_exercises($paths['exercices'] ?? '', $muscles);
    if ($exercises['errors'] !== []) {
        return ['files' => [], 'errors' => $exercises['errors'], 'warnings' => $site['warnings'], 'site' => $site];
    }
    $env['exercises'] = $exercises;
    $env['exercise_paths'] = exercise_paths($exercises);
    $files = [...$assets['files'], ...$photos['files'], ...render_site_files($site, $config, $env), ...article_image_files($site)];
    foreach (render_muscle_pages($muscles, $site, $config, $env) as $page) {
        $files[url_to_output_path($page['path'])] = $page['html'];
    }
    if ($env['muscle_paths'] !== []) {
        $files['muscles/index.php'] = muscles_index_stub();
    }
    foreach (render_exercise_pages($exercises, $muscles, $config, $env) as $page) {
        $files[url_to_output_path($page['path'])] = $page['html'];
    }
    if ($env['exercise_paths'] !== []) {
        $files['exercices/index.php'] = muscles_index_stub();
    }
    $collisions = static_collision_errors($static['files'], $files, $staticDir);
    if ($collisions !== []) {
        return ['files' => [], 'errors' => $collisions, 'warnings' => $site['warnings'], 'site' => $site];
    }
    $files = [...$files, ...$static['files']];
    $redirectsFile = $paths['redirects'] ?? null;
    if ($redirectsFile !== null) {
        $redirects = require $redirectsFile;
        $redirectErrors = redirect_errors($redirects, $files, $redirectsFile);
        if ($redirectErrors !== []) {
            return ['files' => [], 'errors' => $redirectErrors, 'warnings' => $site['warnings'], 'site' => $site];
        }
        $files = [...$files, ...redirect_files($redirects)];
    }
    $staticPaths = static_site_paths($static['files']);
    $files['sitemap.xml'] = build_sitemap([...sitemap_entries($site, $config, $staticPaths), ...muscle_sitemap_entries($muscles, $config), ...exercise_sitemap_entries($exercises, $config)]);
    $files['llms.txt'] = build_llms($site, $config, $staticPaths) . muscle_llms_section($muscles, $config) . exercise_llms_section($exercises, $config);
    $files['robots.txt'] = build_robots($config);
    if (isset($config['indexnow_key'])) {
        $files[$config['indexnow_key'] . '.txt'] = $config['indexnow_key'] . "\n";
    }
    $files[MANIFEST_FILE] = build_manifest($files);

    return ['files' => $files, 'errors' => [], 'warnings' => $warnings, 'site' => $site];
}

const REQUIRED_ASSETS = ['assets/style.css', 'assets/favicon.svg'];
// Seules extensions publiées depuis assets/ (minuscules, sensible à la casse) : tout autre fichier bloque la construction.
const ALLOWED_ASSET_EXTENSIONS = ['css', 'js', 'svg', 'png', 'webp', 'ico', 'woff2', 'glb'];

/**
 * Fichiers statiques du dossier assets/ (sous-dossiers compris, par exemple assets/outils/lib/).
 * style.css et favicon.svg sont obligatoires.
 *
 * @return array{files: array<string,string>, errors: list<array>}
 */
function collect_assets(string $assetsDir): array
{
    $found = collect_asset_tree($assetsDir, $assetsDir, 'assets');
    foreach (REQUIRED_ASSETS as $required) {
        if (!isset($found['files'][$required])) {
            $found['errors'][] = make_error($assetsDir . '/' . basename($required), 'fichier', 'fichier obligatoire absent');
        }
    }
    ksort($found['files'], SORT_STRING);

    return $found;
}

/** @return array{files: array<string,string>, errors: list<array>} */
function collect_asset_tree(string $dir, string $root, string $prefix): array
{
    $files = [];
    $errors = [];
    foreach (list_entries($dir) as $name) {
        $path = $dir . '/' . $name;
        if (is_link($path)) {
            $errors[] = make_error($path, 'fichier', 'lien symbolique interdit dans assets/');
        } elseif (is_dir($path)) {
            $inner = collect_asset_tree($path, $root, $prefix . '/' . $name);
            $files = [...$files, ...$inner['files']];
            $errors = [...$errors, ...$inner['errors']];
        } elseif (is_file($path) && !in_array(pathinfo($name, PATHINFO_EXTENSION), ALLOWED_ASSET_EXTENSIONS, true)) {
            $errors[] = make_error($path, 'fichier', "« {$name} » : extension non autorisée dans assets/ (admises : " . implode(', ', ALLOWED_ASSET_EXTENSIONS) . ', en minuscules)');
        } elseif (is_file($path)) {
            $files[$prefix . '/' . $name] = read_file_within($path, $root);
        }
    }

    return ['files' => $files, 'errors' => $errors];
}

/** @return array<string,string> chemin => HTML */
function render_site_files(array $site, array $config, array $env): array
{
    $pages = [render_home($site, $config, $env), ...render_blog_pages($site, $config, $env)];
    foreach (array_keys($config['rubriques']) as $key) {
        $pages[] = render_rubrique($key, $site, $config, $env);
    }
    foreach ($site['articles'] as $article) {
        $pages[] = render_article($article, $site, $config, $env);
    }
    foreach ($site['pages'] as $page) {
        $pages[] = render_static_page($page, $config, $env);
    }
    $files = [];
    foreach ($pages as $page) {
        $files[url_to_output_path($page['path'])] = $page['html'];
    }

    return $files;
}

/**
 * Images copiées à côté de index.html : <rubrique>/<slug>/<fichier>. Seules les images référencées
 * par l'article sont copiées, avec les octets déjà validés (rasters réencodés ou à structure stricte).
 *
 * @return array<string,string>
 */
function article_image_files(array $site): array
{
    $files = [];
    foreach ($site['articles'] as $article) {
        foreach ($article['images'] as $name) {
            $files["{$article['rubrique']}/{$article['slug']}/{$name}"] = $article['image_data'][$name];
        }
    }

    return $files;
}
