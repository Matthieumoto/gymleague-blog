<?php

declare(strict_types=1);

/** Un chemin de sortie doit être relatif, sans "..", sans segment vide ni caché. */
function assert_safe_relative_path(string $path): void
{
    $segments = explode('/', $path);
    $invalid = $path === '' || str_starts_with($path, '/') || preg_match('/[\x00-\x1f\x7f]/', $path) !== 0;
    foreach ($segments as $segment) {
        $invalid = $invalid || $segment === '' || $segment === '..' || $segment === '.' || $segment === OUTPUT_MARKER;
    }
    if ($invalid) {
        throw new RuntimeException("Chemin de sortie invalide : {$path}");
    }
}

function make_directory(string $dir): void
{
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
        throw new RuntimeException("Création du dossier impossible : {$dir}");
    }
}

/** Supprime le contenu d'un dossier sans suivre les liens symboliques. */
function remove_children(string $dir): void
{
    $iterator = new RecursiveIteratorIterator(
        new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS),
        RecursiveIteratorIterator::CHILD_FIRST
    );
    foreach ($iterator as $item) {
        $path = $item->getPathname();
        $removed = ($item->isDir() && !$item->isLink()) ? rmdir($path) : unlink($path);
        if (!$removed) {
            throw new RuntimeException("Suppression impossible : {$path}");
        }
    }
}

/** Supprime un dossier et son contenu (un lien symbolique est retiré sans être suivi). */
function remove_directory(string $dir): void
{
    if (is_link($dir) || is_file($dir)) {
        if (!unlink($dir)) {
            throw new RuntimeException("Suppression impossible : {$dir}");
        }

        return;
    }
    if (is_dir($dir)) {
        remove_children($dir);
        if (!rmdir($dir)) {
            throw new RuntimeException("Suppression impossible : {$dir}");
        }
    }
}

/** Supprime un dossier temporaire, uniquement s'il se trouve sous $allowedRoot. */
function remove_tree_under(string $dir, string $allowedRoot): void
{
    if (is_link($dir)) {
        unlink($dir);

        return;
    }
    $real = realpath($dir);
    $root = realpath($allowedRoot);
    if ($real === false || $root === false) {
        return;
    }
    if (!str_starts_with($real . '/', $root . '/') || $real === $root) {
        throw new RuntimeException("Suppression refusée hors de {$root} : {$real}");
    }
    remove_directory($real);
}

/**
 * Écrit le site de façon atomique : dossier frère <out>.new, vérification contre le manifeste,
 * puis échange par rename (ancien site -> <out>.old, supprimé ensuite). En cas d'échec,
 * l'ancien site reste intact.
 *
 * @param array<string,string> $files chemin relatif => contenu
 */
function write_site(array $files, string $outDir): void
{
    foreach (array_keys($files) as $path) {
        assert_safe_relative_path($path);
    }
    $staging = $outDir . STAGING_SUFFIX;
    $previous = $outDir . PREVIOUS_SUFFIX;
    assert_replaceable($outDir);
    foreach ([$staging, $previous] as $leftover) {
        assert_replaceable($leftover);
        remove_directory($leftover);
    }
    try {
        write_staging($files, $staging);
        verify_site_dir($staging);
    } catch (Throwable $error) {
        remove_directory($staging);
        throw $error;
    }
    swap_directories($outDir, $staging, $previous);
}

/** @param array<string,string> $files */
function write_staging(array $files, string $staging): void
{
    make_directory($staging);
    write_file_strict($staging . '/' . OUTPUT_MARKER, "gymleague-build 1\n");
    foreach ($files as $path => $content) {
        $target = $staging . '/' . $path;
        make_directory(dirname($target));
        write_file_strict($target, $content);
    }
}

function write_file_strict(string $target, string $content): void
{
    if (file_put_contents($target, $content) !== strlen($content)) {
        throw new RuntimeException("Écriture impossible : {$target}");
    }
}

/**
 * Vérifie un dossier produit contre son manifest.json : mêmes fichiers (hors manifeste et
 * marqueur), mêmes tailles et empreintes sha1.
 */
function verify_site_dir(string $dir): void
{
    $manifest = json_decode(read_file_contents($dir . '/' . MANIFEST_FILE), true, 512, JSON_THROW_ON_ERROR);
    $listed = [];
    foreach ($manifest['files'] ?? [] as $entry) {
        $path = $dir . '/' . $entry['path'];
        if (!is_file($path) || filesize($path) !== $entry['size'] || sha1_file($path) !== $entry['sha1']) {
            throw new RuntimeException("Vérification du manifeste échouée : {$entry['path']} absent ou différent");
        }
        $listed[] = $entry['path'];
    }
    $onDisk = array_values(array_diff(list_tree_files($dir), [MANIFEST_FILE, OUTPUT_MARKER]));
    sort($listed, SORT_STRING);
    if ($onDisk !== $listed) {
        throw new RuntimeException('Vérification du manifeste échouée : fichiers différents (' . implode(', ', array_merge(array_diff($onDisk, $listed), array_diff($listed, $onDisk))) . ')');
    }
}

/** @return list<string> Chemins relatifs triés des fichiers d'un dossier (récursif). */
function list_tree_files(string $dir): array
{
    $files = [];
    $iterator = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($dir, FilesystemIterator::SKIP_DOTS));
    foreach ($iterator as $file) {
        $files[] = substr($file->getPathname(), strlen($dir) + 1);
    }
    sort($files, SORT_STRING);

    return $files;
}

function swap_directories(string $outDir, string $staging, string $previous): void
{
    $hadPrevious = file_exists($outDir);
    if ($hadPrevious && !rename($outDir, $previous)) {
        remove_directory($staging);
        throw new RuntimeException("Échange impossible : {$outDir} n'a pas pu être déplacé, ancien site conservé");
    }
    if (!rename($staging, $outDir)) {
        $restored = $hadPrevious && rename($previous, $outDir);
        remove_directory($staging);
        throw new RuntimeException("Échange impossible vers {$outDir}" . ($restored ? ' (ancien site restauré)' : ' : restaurer à la main depuis ' . $previous));
    }
    if ($hadPrevious) {
        remove_directory($previous);
    }
}
