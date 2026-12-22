<?php

declare(strict_types=1);

// Dossier static/ : fichiers faits main (par exemple le jeu de static/jeu/) publiés tels quels, octet pour octet.
// Le HTML de static/ est du code du projet, de confiance : il n'est pas soumis aux règles de validation des articles.
// En contrepartie, le dossier lui-même est verrouillé (liens, fichiers cachés, extensions, tailles, collisions).

// Extensions publiées depuis static/ (minuscules, sensible à la casse) : tout autre fichier bloque la construction.
// « glb » : modèles 3D glTF binaires des jeux (type MIME model/gltf-binary, à déclarer côté nginx) ; leurs licences restent en .txt.
const ALLOWED_STATIC_EXTENSIONS = ['html', 'css', 'js', 'mjs', 'json', 'svg', 'png', 'webp', 'jpg', 'mp3', 'ogg', 'wav', 'txt', 'woff2', 'glb'];
const MAX_STATIC_FILE_BYTES = 5 * 1024 * 1024;
const MAX_STATIC_TOTAL_BYTES = 30 * 1024 * 1024;
// Noms de premier niveau toujours réservés au générateur (en plus de ceux des fichiers qu'il produit : rubriques, pages…).
const STATIC_RESERVED_TOP_LEVEL = ['index.html', 'assets', 'sitemap.xml', 'robots.txt', 'llms.txt', 'manifest.json', '404', '404.html'];
// Pages de développement de static/ : contrôlées comme le reste, jamais publiées (fichier, ou dossier terminé par « / »).
const STATIC_DEV_ONLY = ['jeux/gym-tycoon/labo.html', 'jeux/gym-tycoon/labo-gens.html', 'jeux/gym-tycoon/js/labo/'];
// Page d'accueil du jeu : le lien de l'accueil n'est affiché que si ce fichier est dans la sortie.
const STATIC_GAME_INDEX = 'jeu/index.html';
// Catalogue des jeux : s'il est dans la sortie, la navigation affiche « Jeux » vers /jeux/ ; sinon elle retombe sur « Jouer » vers /jeu/.
const STATIC_GAMES_INDEX = 'jeux/index.html';

/**
 * Fichiers de static/ (sous-dossiers compris), chemins relatifs à static/.
 * Un dossier absent ou vide est valide. En cas d'erreur, aucun fichier n'est lu ni retourné.
 *
 * @return array{files: array<string,string>, errors: list<array>}
 */
function collect_static(string $staticDir): array
{
    if (is_link($staticDir)) {
        return ['files' => [], 'errors' => [make_error($staticDir, 'fichier', 'lien symbolique interdit dans static/')]];
    }
    $scan = is_dir($staticDir) ? scan_static_tree($staticDir, '') : ['sizes' => [], 'errors' => []];
    $errors = [...$scan['errors'], ...static_total_size_errors($staticDir, $scan['sizes'])];
    if ($errors !== []) {
        return ['files' => [], 'errors' => $errors];
    }
    $files = [];
    foreach (array_filter(array_keys($scan['sizes']), static fn(string $path): bool => !is_static_dev_only($path)) as $relative) {
        $files[$relative] = read_file_within($staticDir . '/' . $relative, $staticDir);
    }
    ksort($files, SORT_STRING);

    return ['files' => $files, 'errors' => []];
}

function is_static_dev_only(string $relative): bool
{
    foreach (STATIC_DEV_ONLY as $dev) {
        if ($relative === $dev || (str_ends_with($dev, '/') && str_starts_with($relative, $dev))) {
            return true;
        }
    }

    return false;
}

/**
 * Parcourt static/ sans suivre aucun lien et sans ignorer les entrées cachées.
 *
 * @return array{sizes: array<string,int>, errors: list<array>} chemin relatif => taille en octets
 */
function scan_static_tree(string $dir, string $prefix): array
{
    $names = scandir($dir);
    if ($names === false) {
        throw new RuntimeException("Lecture du dossier impossible : {$dir}");
    }
    $sizes = [];
    $errors = [];
    foreach (array_diff($names, ['.', '..']) as $name) {
        $path = $dir . '/' . $name;
        $reason = static_entry_error($path, $name, $prefix . $name);
        if ($reason !== null) {
            $errors[] = make_error($path, 'fichier', $reason);
        } elseif (is_dir($path)) {
            $inner = scan_static_tree($path, $prefix . $name . '/');
            $sizes = [...$sizes, ...$inner['sizes']];
            $errors = [...$errors, ...$inner['errors']];
        } else {
            $sizes[$prefix . $name] = (int) filesize($path);
        }
    }

    return ['sizes' => $sizes, 'errors' => $errors];
}

/** Raison du refus d'une entrée de static/, ou null si elle est admise. */
function static_entry_error(string $path, string $name, string $relative): ?string
{
    if (is_link($path)) {
        return 'lien symbolique interdit dans static/';
    }
    if (str_starts_with($name, '.')) {
        return "« {$name} » : fichier ou dossier caché interdit dans static/ (le supprimer)";
    }
    try {
        assert_safe_relative_path($relative);
    } catch (RuntimeException) {
        return 'chemin non sûr dans static/';
    }
    if (is_dir($path)) {
        return null;
    }

    return is_file($path) ? static_file_error($path, $name) : "« {$name} » : ni fichier ordinaire ni dossier";
}

function static_file_error(string $path, string $name): ?string
{
    if (!in_array(pathinfo($name, PATHINFO_EXTENSION), ALLOWED_STATIC_EXTENSIONS, true)) {
        return "« {$name} » : extension non autorisée dans static/ (admises : " . implode(', ', ALLOWED_STATIC_EXTENSIONS) . ', en minuscules)';
    }
    $size = filesize($path);
    if ($size === false) {
        throw new RuntimeException("Taille du fichier illisible : {$path}");
    }

    return $size > MAX_STATIC_FILE_BYTES
        ? sprintf('« %s » : fichier trop volumineux (%d Ko, maximum %d Ko)', $name, intdiv($size, 1024), intdiv(MAX_STATIC_FILE_BYTES, 1024))
        : null;
}

/**
 * @param array<string,int> $sizes chemin relatif => taille
 * @return list<array>
 */
function static_total_size_errors(string $staticDir, array $sizes): array
{
    $total = array_sum($sizes);
    if ($total <= MAX_STATIC_TOTAL_BYTES) {
        return [];
    }
    $reason = sprintf('taille totale de static/ trop élevée (%d Mo, maximum %d Mo)', intdiv($total, 1048576), intdiv(MAX_STATIC_TOTAL_BYTES, 1048576));

    return [make_error($staticDir, 'taille totale', $reason)];
}

/**
 * Refuse tout fichier de static/ qui prendrait la place d'un fichier produit par le générateur
 * (accueil, rubriques, articles, pages, assets/, sitemap.xml, robots.txt, llms.txt, manifest.json, 404) :
 * même chemin, ou même dossier ou fichier de premier niveau.
 *
 * @param array<string,string> $staticFiles
 * @param array<string,string> $generatedFiles
 * @return list<array>
 */
function static_collision_errors(array $staticFiles, array $generatedFiles, string $staticDir): array
{
    // Comparaison insensible à la casse : sur un disque qui l'est (macOS), « Assets/ » écraserait « assets/ ».
    $reserved = STATIC_RESERVED_TOP_LEVEL;
    foreach (array_keys($generatedFiles) as $generated) {
        $reserved[] = explode('/', $generated)[0];
    }
    $reserved = array_map('strtolower', $reserved);
    $errors = [];
    foreach (array_keys($staticFiles) as $path) {
        if (in_array(strtolower(explode('/', $path)[0]), $reserved, true)) {
            $reason = "collision : « {$path} » prendrait la place d'un chemin produit par le générateur (accueil, rubrique, article, page, assets/, sitemap.xml, robots.txt, llms.txt, manifest.json ou 404)";
            $errors[] = make_error($staticDir . '/' . $path, 'chemin', $reason);
        }
    }

    return $errors;
}

/**
 * URL ("/jeu/") de chaque dossier de premier niveau de static/ qui contient un index.html, triées.
 *
 * @param array<string,string> $staticFiles
 * @return list<string>
 */
function static_site_paths(array $staticFiles): array
{
    $paths = [];
    foreach (array_keys($staticFiles) as $path) {
        $segments = explode('/', $path);
        if (count($segments) === 2 && $segments[1] === 'index.html') {
            $paths[] = "/{$segments[0]}/";
        }
    }
    sort($paths, SORT_STRING);

    return $paths;
}
