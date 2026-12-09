<?php

declare(strict_types=1);

// Détection des textes provisoires, après normalisation : balises et entités retirées, caractères
// invisibles (HIDDEN_CHARACTER_PATTERN) supprimés, espaces réduits, casse ignorée. Les sauts de ligne sont
// conservés sous forme de sentinelle pour retrouver le numéro de ligne d'une occurrence.

const NEWLINE_SENTINEL = "\u{E000}";
const INLINE_TAGS_PATTERN = 'a|abbr|b|bdi|bdo|cite|code|data|dfn|em|font|i|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|u|var|wbr';
const PLACEHOLDER_GAP = '[\s\x{E000}]';
const PLACEHOLDER_PATTERNS = [
    '[À COMPLÉTER' => '/\[' . PLACEHOLDER_GAP . '*[àa]' . PLACEHOLDER_GAP . '*compl[ée]ter/u',
    'TODO' => '/(?<!\p{L})(?:todo|t' . PLACEHOLDER_GAP . '+o' . PLACEHOLDER_GAP . '+d' . PLACEHOLDER_GAP . '+o)(?!\p{L})/u',
    'lorem' => '/(?<!\p{L})lorem/u',
    '[SOURCE' => '/\[' . PLACEHOLDER_GAP . '*source/u',
    'XXX' => '/(?<!\p{L})x{3,}(?!\p{L})/u',
];

/** Texte normalisé pour la détection (sauts de ligne remplacés par NEWLINE_SENTINEL). */
function normalize_for_placeholders(string $raw): string
{
    $text = str_replace(["\r\n", "\r"], "\n", $raw);
    // Balises en ligne retirées sans espace (« TO<b></b>DO »), les autres comptent comme une séparation.
    $text = preg_replace('~</?(?:' . INLINE_TAGS_PATTERN . ')\b[^<>]*>~i', '', $text) ?? $text;
    $text = preg_replace('~</?[A-Za-z][^<>]*>~', ' ', $text) ?? $text;
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    // Caractères invisibles retirés avant la sentinelle : elle est en usage privé (U+E000), donc elle-même
    // « cachée » pour HIDDEN_CHARACTER_PATTERN. Le saut de ligne n'en fait pas partie.
    $text = preg_replace(HIDDEN_CHARACTER_PATTERN, '', $text) ?? $text;
    $text = str_replace("\n", NEWLINE_SENTINEL, $text);
    $text = preg_replace('/\h+/u', ' ', $text) ?? $text;

    return mb_convert_case($text, MB_CASE_FOLD, 'UTF-8');
}

/**
 * Textes provisoires : [À COMPLÉTER, TODO (aussi « T O D O »), lorem, [SOURCE, XXX (3 x ou plus).
 *
 * @return list<array{marker: string, line: int}> triés par ligne
 */
function find_placeholders(string $raw): array
{
    $text = normalize_for_placeholders($raw);
    $found = [];
    foreach (PLACEHOLDER_PATTERNS as $marker => $pattern) {
        if (preg_match_all($pattern, $text, $matches, PREG_OFFSET_CAPTURE) === false) {
            throw new RuntimeException('Recherche des textes provisoires impossible : ' . preg_last_error_msg());
        }
        foreach ($matches[0] as [, $offset]) {
            $found[] = ['marker' => $marker, 'line' => 1 + substr_count(substr($text, 0, $offset), NEWLINE_SENTINEL)];
        }
    }
    usort($found, static fn(array $a, array $b): int => $a['line'] <=> $b['line']);

    return $found;
}

/**
 * Erreurs (ou avertissements avec --allow-placeholders) pour les textes provisoires d'un fichier.
 *
 * @return array{errors: list<array>, warnings: list<string>}
 */
function placeholder_findings(string $raw, string $file, bool $allowed): array
{
    $errors = [];
    $warnings = [];
    foreach (find_placeholders($raw) as $item) {
        if ($allowed) {
            $warnings[] = "{$file} : texte provisoire « {$item['marker']} » (ligne {$item['line']}) à compléter avant publication";
        } else {
            $errors[] = make_error($file, "texte provisoire (ligne {$item['line']})", "« {$item['marker']} » interdit avant publication (--allow-placeholders pour l'aperçu local)");
        }
    }

    return ['errors' => $errors, 'warnings' => $warnings];
}
