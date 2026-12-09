<?php

declare(strict_types=1);

const MAX_TEXT_FILE_BYTES = 2 * 1024 * 1024;

/**
 * Refuse tout lien symbolique (fichier ou dossier) sous $root, racine comprise.
 * is_link est testé avant tout realpath et aucun lien n'est suivi.
 *
 * @return list<array>
 */
function symlink_errors(string $root): array
{
    if (is_link($root)) {
        return [symlink_error($root)];
    }

    return is_dir($root) ? scan_for_symlinks($root) : [];
}

function symlink_error(string $path): array
{
    return make_error($path, 'fichier', 'lien symbolique interdit dans le contenu (copier le fichier réel)');
}

/** @return list<array> */
function scan_for_symlinks(string $dir): array
{
    $names = scandir($dir);
    if ($names === false) {
        throw new RuntimeException("Lecture du dossier impossible : {$dir}");
    }
    $errors = [];
    foreach ($names as $name) {
        if ($name === '.' || $name === '..') {
            continue;
        }
        $path = $dir . '/' . $name;
        if (is_link($path)) {
            $errors[] = symlink_error($path);
        } elseif (is_dir($path)) {
            $errors = [...$errors, ...scan_for_symlinks($path)];
        }
    }

    return $errors;
}

/**
 * Lit un fichier texte de contenu (HTML) : taille maximale, lecture confinée sous $root, UTF-8.
 *
 * @return array{text: ?string, errors: list<array>}
 */
function load_text_file(string $path, string $root): array
{
    if (is_link($path) || !is_file($path)) {
        return ['text' => null, 'errors' => [make_error($path, 'fichier', 'fichier ordinaire attendu (ni dossier, ni lien symbolique)')]];
    }
    $size = filesize($path);
    if ($size === false) {
        throw new RuntimeException("Taille du fichier illisible : {$path}");
    }
    if ($size > MAX_TEXT_FILE_BYTES) {
        $reason = sprintf('fichier trop volumineux (%d Ko, maximum %d Ko)', intdiv($size, 1024), intdiv(MAX_TEXT_FILE_BYTES, 1024));

        return ['text' => null, 'errors' => [make_error($path, 'fichier', $reason)]];
    }
    $raw = read_file_within($path, $root);
    if (!mb_check_encoding($raw, 'UTF-8')) {
        return ['text' => null, 'errors' => [make_error($path, 'fichier', 'encodage UTF-8 invalide')]];
    }

    return ['text' => $raw, 'errors' => []];
}
