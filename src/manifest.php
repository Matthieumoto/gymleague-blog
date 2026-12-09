<?php

declare(strict_types=1);

const MANIFEST_FILE = 'manifest.json';

/**
 * Manifeste des fichiers produits (hors manifest.json lui-même), triés par chemin.
 *
 * @param array<string,string> $files chemin relatif => contenu
 */
function build_manifest(array $files): string
{
    $paths = array_keys($files);
    sort($paths, SORT_STRING);
    $entries = array_map(static fn(string $path): array => [
        'path' => $path,
        'sha1' => sha1($files[$path]),
        'size' => strlen($files[$path]),
    ], $paths);

    return json_encode(
        ['version' => 1, 'files' => $entries],
        JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR
    ) . "\n";
}
