<?php

declare(strict_types=1);

/** Une balise HTML bien formée : <nom attrs> ou </nom> ou <nom attrs/>. */
const TAG_PATTERN = '~<(/?)([A-Za-z][A-Za-z0-9]*)((?:\s+[^\s"\'<>/=]+(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s"\'=<>`]+))?+)*+)\s*(/?)>~';
const ATTR_PATTERN = '~([^\s"\'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|\'([^\']*)\'|([^\s"\'=<>`]+)))?~';

/**
 * @return array{attrs: array<string,string>, duplicates: list<string>}
 */
function parse_attributes(string $attributes): array
{
    $found = preg_match_all(ATTR_PATTERN, $attributes, $sets, PREG_SET_ORDER);
    if ($found === false) {
        throw new RuntimeException('Analyse des attributs impossible : ' . preg_last_error_msg());
    }
    $attrs = [];
    $duplicates = [];
    foreach ($sets as $set) {
        $name = strtolower($set[1]);
        if (array_key_exists($name, $attrs)) {
            $duplicates[] = $name;
            continue;
        }
        $attrs[$name] = ($set[2] ?? '') . ($set[3] ?? '') . ($set[4] ?? '');
    }

    return ['attrs' => $attrs, 'duplicates' => $duplicates];
}

/**
 * Liste les balises bien formées d'un fragment HTML.
 *
 * @return list<array{raw:string, offset:int, name:string, closing:bool, selfclosing:bool, has_attrs:bool, attrs:array<string,string>, duplicates:list<string>}>
 */
function scan_tags(string $html): array
{
    $found = preg_match_all(TAG_PATTERN, $html, $sets, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
    if ($found === false) {
        throw new RuntimeException('Analyse HTML impossible : ' . preg_last_error_msg());
    }

    return array_map(static function (array $set): array {
        $parsed = parse_attributes($set[3][0]);

        return [
            'raw' => $set[0][0],
            'offset' => $set[0][1],
            'name' => strtolower($set[2][0]),
            'closing' => $set[1][0] === '/',
            'selfclosing' => $set[4][0] === '/',
            'has_attrs' => trim($set[3][0]) !== '',
            'attrs' => $parsed['attrs'],
            'duplicates' => $parsed['duplicates'],
        ];
    }, $sets);
}

/**
 * Décalages des "<" qui ne débutent pas une balise bien formée (et ne sont pas dans une balise).
 *
 * @return list<int>
 */
function find_stray_brackets(string $html, array $tags): array
{
    preg_match_all('/</', $html, $matches, PREG_OFFSET_CAPTURE);
    $stray = [];
    foreach ($matches[0] as [, $position]) {
        if (!position_in_tags($position, $tags)) {
            $stray[] = $position;
        }
    }

    return $stray;
}

function position_in_tags(int $position, array $tags): bool
{
    foreach ($tags as $tag) {
        if ($position >= $tag['offset'] && $position < $tag['offset'] + strlen($tag['raw'])) {
            return true;
        }
    }

    return false;
}

/** Valeur d'attribut normalisée pour détecter les schémas dangereux (entités, espaces, casse). */
function normalize_url_value(string $value): string
{
    $decoded = html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    return strtolower(preg_replace('/[\x00-\x20\x7f]+/', '', $decoded) ?? '');
}

/** Nature d'une URL : fragment, protocol-relative, root, external, mailto, other-scheme, relative, empty. */
function url_kind(string $value): string
{
    $url = normalize_url_value($value);

    return match (true) {
        $url === '' => 'empty',
        str_starts_with($url, '#') => 'fragment',
        str_starts_with($url, '//') => 'protocol-relative',
        str_starts_with($url, '/') => 'root',
        preg_match('~^https?://~', $url) === 1 => 'external',
        str_starts_with($url, 'mailto:') => 'mailto',
        preg_match('~^[a-z][a-z0-9+.-]*:~', $url) === 1 => 'other-scheme',
        default => 'relative',
    };
}

/** Chemin d'une URL racine sans paramètre ni fragment. */
function url_path(string $url): string
{
    $decoded = html_entity_decode($url, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    return explode('#', explode('?', $decoded)[0])[0];
}
