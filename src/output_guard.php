<?php

declare(strict_types=1);

const OUTPUT_MARKER = '.gymleague-build';
const STAGING_SUFFIX = '.new';
const PREVIOUS_SUFFIX = '.old';

/**
 * Valide le dossier de sortie et retourne son chemin résolu.
 *
 * Autorisés : <projet>/dist (défaut), puis uniquement sous <projet>/tests/.tmp/ ou sous le
 * dossier temporaire système. Un lien symbolique, la racine, le projet, le contenu ou un
 * ancêtre de ceux-ci sont refusés.
 */
function assert_safe_output_dir(string $outDir, string $projectDir, string $contentDir): string
{
    if (is_link($outDir)) {
        throw new RuntimeException("Le dossier de sortie est un lien symbolique, refusé : {$outDir}");
    }
    $target = resolve_output_dir($outDir);
    $project = realpath($projectDir);
    if ($project === false || substr_count($target, '/') < 3) {
        throw new RuntimeException("Dossier de sortie trop proche de la racine, refusé : {$target}");
    }
    if (!is_allowed_output_location($target, $project)) {
        throw new RuntimeException(
            "Dossier de sortie refusé : {$target}. Admis : {$project}/dist, {$project}/tests/.tmp/… ou un sous-dossier du dossier temporaire système."
        );
    }
    $content = realpath($contentDir);
    foreach ([[$project, false], [$content, true]] as [$protected, $strict]) {
        if ($protected !== false && output_conflicts_with($target, $protected, $strict)) {
            throw new RuntimeException("Le dossier de sortie ({$target}) est, contient ou écraserait un dossier du projet ({$protected}), refusé.");
        }
    }

    return $target;
}

function is_allowed_output_location(string $target, string $project): bool
{
    $temp = realpath(sys_get_temp_dir());
    $roots = array_filter([$project . '/tests/.tmp', $temp === false ? null : rtrim($temp, '/')]);
    foreach ($roots as $root) {
        if (str_starts_with($target, $root . '/')) {
            return true;
        }
    }

    return $target === $project . '/dist';
}

/**
 * Vrai si vider $target détruirait $protected : même dossier, ancêtre, ou sous-dossier
 * autre que dist/ ou tests/.tmp/ (toujours vrai dans un dossier $strict).
 */
function output_conflicts_with(string $target, string $protected, bool $strict = false): bool
{
    if ($target === $protected || str_starts_with($protected . '/', $target . '/')) {
        return true;
    }
    if (!str_starts_with($target . '/', $protected . '/')) {
        return false;
    }
    if ($strict) {
        return true;
    }
    $relative = substr($target, strlen($protected) + 1);

    return $relative !== 'dist' && !str_starts_with($relative, 'dist/') && !str_starts_with($relative, 'tests/.tmp/');
}

/** Chemin absolu normalisé du dossier de sortie (existant ou non). */
function resolve_output_dir(string $outDir): string
{
    $existing = realpath($outDir);
    if ($existing !== false) {
        return rtrim($existing, '/');
    }
    $parent = realpath(dirname($outDir));
    if ($parent === false || in_array(basename($outDir), ['.', '..', ''], true)) {
        throw new RuntimeException("Dossier de sortie invalide ou dont le parent n'existe pas : {$outDir}");
    }

    return rtrim($parent, '/') . '/' . basename($outDir);
}

function directory_is_empty(string $dir): bool
{
    $names = scandir($dir);
    if ($names === false) {
        throw new RuntimeException("Lecture du dossier impossible : {$dir}");
    }

    return array_diff($names, ['.', '..']) === [];
}

/** Un dossier de build (ou vide) peut être remplacé ; tout autre dossier non vide est protégé. */
function assert_replaceable(string $dir): void
{
    if (is_link($dir)) {
        throw new RuntimeException("Lien symbolique refusé comme dossier de sortie : {$dir}");
    }
    if (!file_exists($dir)) {
        return;
    }
    if (!is_dir($dir)) {
        throw new RuntimeException("Le dossier de sortie existe mais n'est pas un dossier : {$dir}");
    }
    if (!directory_is_empty($dir) && !is_file($dir . '/' . OUTPUT_MARKER)) {
        throw new RuntimeException(
            "Refus d'effacer {$dir} : dossier non vide sans marqueur " . OUTPUT_MARKER
            . ' (il n\'a pas été produit par ce générateur). Vider ou supprimer ce dossier à la main.'
        );
    }
}
