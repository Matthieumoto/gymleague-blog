<?php

declare(strict_types=1);

const JSON_LD_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_THROW_ON_ERROR;
const FRENCH_MONTHS = [
    'janvier', 'février', 'mars', 'avril', 'mai', 'juin',
    'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre',
];
const WORD_PATTERN = "/[\\p{L}\\p{N}]+(?:['’-][\\p{L}\\p{N}]+)*/u";
// Politique unique des caractères cachés (métadonnées, corps, texte des liens, textes provisoires) :
// contrôles C0 et C1 (sauf tabulation, saut de ligne et retour chariot), tout le format (Cf : largeur nulle,
// bidi, BOM, trait d'union conditionnel, étiquettes U+E0000-E007F, U+2060-2064, U+061C, U+180E, U+FFF9-FFFB),
// usage privé (Co) et points de code non attribués (Cn), sélecteurs de variante, séparateurs de ligne et de
// paragraphe, jonction de graphèmes, remplissages hangul et braille vide. Les espaces insécables (U+00A0,
// U+202F), nécessaires en français avant « : ; ! ? » et dans « », ne sont pas concernés (catégorie Zs).
const HIDDEN_CHARACTER_PATTERN = '/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x{80}-\x{9F}\p{Cf}\p{Co}\p{Cn}\x{FE00}-\x{FE0F}\x{E0100}-\x{E01EF}\x{034F}\x{115F}\x{1160}\x{3164}\x{FFA0}\x{2800}\x{2028}\x{2029}]/u';

/** Échappe un texte pour l'insérer dans du HTML (contenu ou attribut). */
function e(string $text): string
{
    return htmlspecialchars($text, ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML5, 'UTF-8');
}

/** Encode une structure JSON-LD avec les options imposées. */
function json_ld(array $data): string
{
    return json_encode($data, JSON_LD_FLAGS);
}

/** "2026-12-08" devient "8 décembre 2026". */
function french_date(string $iso): string
{
    [$year, $month, $day] = array_map('intval', explode('-', $iso));
    $dayLabel = $day === 1 ? '1er' : (string) $day;

    return $dayLabel . ' ' . FRENCH_MONTHS[$month - 1] . ' ' . $year;
}

function absolute_url(array $config, string $path): string
{
    return rtrim($config['base_url'], '/') . $path;
}

/** Hôte d'une URL sans "www." ni point final (chaîne vide si absent). */
function site_host(string $url): string
{
    $host = parse_url($url, PHP_URL_HOST);
    if (!is_string($host)) {
        return '';
    }

    return preg_replace('/^www\./', '', rtrim(strtolower($host), '.')) ?? '';
}

/** Noms des entrées d'un dossier (triés, sans fichiers cachés). Dossier absent : liste vide. */
function list_entries(string $dir): array
{
    if (!is_dir($dir)) {
        return [];
    }
    $names = scandir($dir);
    if ($names === false) {
        throw new RuntimeException("Lecture du dossier impossible : {$dir}");
    }
    $visible = array_filter($names, static fn(string $name): bool => !str_starts_with($name, '.'));
    sort($visible, SORT_STRING);

    return array_values($visible);
}

function read_file_contents(string $path): string
{
    if (!is_file($path) || !is_readable($path)) {
        throw new RuntimeException("Lecture du fichier impossible : {$path}");
    }
    $content = file_get_contents($path);
    if ($content === false) {
        throw new RuntimeException("Lecture du fichier impossible : {$path}");
    }

    return $content;
}

/**
 * Lit un fichier qui doit rester sous $root : refuse un lien symbolique et tout chemin dont le
 * realpath sort du realpath de $root.
 */
function read_file_within(string $path, string $root): string
{
    if (is_link($path)) {
        throw new RuntimeException("Lien symbolique refusé : {$path}");
    }
    $real = realpath($path);
    $realRoot = realpath($root);
    if ($real === false || $realRoot === false || !str_starts_with($real, rtrim($realRoot, '/') . '/')) {
        throw new RuntimeException("Fichier hors du dossier autorisé ({$root}) : {$path}");
    }

    return read_file_contents($real);
}

/** Tri par date de publication décroissante, puis slug croissant (ordre stable). */
function sort_newest_first(array $articles): array
{
    usort(
        $articles,
        static fn(array $a, array $b): int => [$b['date'], $a['slug']] <=> [$a['date'], $b['slug']]
    );

    return $articles;
}

function count_words(string $html): int
{
    $text = preg_replace('~<[^>]*>~', ' ', $html) ?? '';
    $text = html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    return (int) preg_match_all(WORD_PATTERN, $text);
}

/** Temps de lecture en minutes (arrondi au supérieur, minimum 1). */
function reading_minutes(string $html, int $wordsPerMinute): int
{
    return max(1, (int) ceil(count_words($html) / $wordsPerMinute));
}

/** Chemin d'URL ("/a/b/") vers fichier de sortie ("a/b/index.html"). */
function url_to_output_path(string $urlPath): string
{
    return ltrim($urlPath, '/') . 'index.html';
}
