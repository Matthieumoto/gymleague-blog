<?php

declare(strict_types=1);

/** Une erreur de validation : fichier, champ, raison. */
function make_error(string $file, string $field, string $reason): array
{
    return ['file' => $file, 'field' => $field, 'reason' => $reason];
}

/** Transforme une liste de raisons en erreurs pour un même fichier et un même champ. */
function errors_from_reasons(string $file, string $field, array $reasons): array
{
    return array_map(
        static fn(string $reason): array => make_error($file, $field, $reason),
        array_values($reasons)
    );
}

function display_path(string $path, string $root): string
{
    $prefix = rtrim($root, '/') . '/';

    return str_starts_with($path, $prefix) ? substr($path, strlen($prefix)) : $path;
}

function format_error(array $error, string $root): string
{
    return sprintf(
        '[ERREUR] %s | champ « %s » | %s',
        display_path($error['file'], $root),
        $error['field'],
        $error['reason']
    );
}

/** Numéro de ligne (à partir de $firstLine) d'un décalage en octets dans $text. */
function line_at(string $text, int $offset, int $firstLine): int
{
    return $firstLine + substr_count(substr($text, 0, $offset), "\n");
}
