<?php

declare(strict_types=1);

const FRONT_MATTER_DELIMITER = '---';
const FRONT_MATTER_LINE = '/^([A-Za-z_][A-Za-z0-9_-]*):[ \t]*(.*)$/';

/**
 * Découpe un document "front matter + corps".
 *
 * @return array{meta: array<string,string>, body: string, body_line: int, errors: list<array>}
 */
function parse_document(string $raw, string $file): array
{
    $text = str_replace(["\r\n", "\r"], "\n", preg_replace('/^\xEF\xBB\xBF/', '', $raw) ?? $raw);
    $lines = explode("\n", $text);
    if (rtrim($lines[0]) !== FRONT_MATTER_DELIMITER) {
        return document_failure($file, 'le fichier doit commencer par une ligne "---" (front matter)');
    }
    $end = find_closing_delimiter($lines);
    if ($end === null) {
        return document_failure($file, 'ligne de fermeture "---" du front matter introuvable');
    }
    $parsed = parse_meta_lines(array_slice($lines, 1, $end - 1), $file);
    $body = split_body(array_slice($lines, $end + 1), $end + 2);

    return [
        'meta' => $parsed['meta'],
        'body' => $body['text'],
        'body_line' => $body['line'],
        'errors' => $parsed['errors'],
    ];
}

function document_failure(string $file, string $reason): array
{
    return [
        'meta' => [],
        'body' => '',
        'body_line' => 1,
        'errors' => [make_error($file, 'front matter', $reason)],
    ];
}

function find_closing_delimiter(array $lines): ?int
{
    for ($index = 1; $index < count($lines); $index++) {
        if (rtrim($lines[$index]) === FRONT_MATTER_DELIMITER) {
            return $index;
        }
    }

    return null;
}

/**
 * @param list<string> $lines Lignes situées entre les deux "---"
 * @return array{meta: array<string,string>, errors: list<array>}
 */
function parse_meta_lines(array $lines, string $file): array
{
    $meta = [];
    $errors = [];
    foreach ($lines as $index => $line) {
        if (trim($line) === '') {
            continue;
        }
        $lineNumber = $index + 2;
        if (preg_match(FRONT_MATTER_LINE, $line, $match) !== 1) {
            $errors[] = make_error($file, "front matter (ligne {$lineNumber})", "ligne invalide, attendu « clé: valeur » : {$line}");
            continue;
        }
        if (array_key_exists($match[1], $meta)) {
            $errors[] = make_error($file, $match[1], "clé en double (ligne {$lineNumber})");
            continue;
        }
        $meta[$match[1]] = unquote(trim($match[2]));
    }

    return ['meta' => $meta, 'errors' => $errors];
}

/**
 * Retire une paire de guillemets qui entoure toute la valeur, si l'intérieur ne contient
 * pas ce même guillemet ("A" vs "B" reste intact).
 */
function unquote(string $value): string
{
    if (strlen($value) < 2) {
        return $value;
    }
    $quote = $value[0];
    if (($quote !== '"' && $quote !== "'") || !str_ends_with($value, $quote)) {
        return $value;
    }
    $inside = substr($value, 1, -1);

    return str_contains($inside, $quote) ? $value : $inside;
}

/**
 * @param list<string> $lines Lignes après le front matter
 * @return array{text: string, line: int} Corps nettoyé et numéro de sa première ligne
 */
function split_body(array $lines, int $firstLine): array
{
    $skipped = 0;
    while ($skipped < count($lines) && trim($lines[$skipped]) === '') {
        $skipped++;
    }

    return [
        'text' => trim(implode("\n", array_slice($lines, $skipped))),
        'line' => $firstLine + $skipped,
    ];
}
