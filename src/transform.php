<?php

declare(strict_types=1);

const TABLE_WRAPPER_OPEN = '<div class="table-scroll" role="region" aria-label="Tableau, défilement horizontal" tabindex="0">';
const TABLE_WRAPPER_CLOSE = '</div>';
const EXTERNAL_REL_TOKENS = ['nofollow', 'noopener', 'noreferrer'];
// Lien payé : « sponsored » est le signal attendu par Google.
const SPONSORED_REL_TOKENS = ['sponsored', ...EXTERNAL_REL_TOKENS];

/**
 * Transforme un corps déjà validé :
 * - impose rel="nofollow noopener noreferrer" (jetons existants conservés) aux liens externes ;
 * - enveloppe chaque table dans un conteneur défilable (mobile) ;
 * - remplace chaque marqueur d'outil <div data-outil="ID"></div> par un jeton (voir outils.php). Le corps
 *   étant validé, tout <div> ouvrant est un marqueur ; seules de vraies balises sont remplacées, jamais un
 *   texte de valeur d'attribut. Seul le </div> collé au jeton est retiré.
 */
function transform_body(string $body, string $baseUrl, bool $sponsored = false): string
{
    $siteHost = site_host($baseUrl);
    $rel = $sponsored ? SPONSORED_REL_TOKENS : EXTERNAL_REL_TOKENS;
    $result = preg_replace_callback(
        TAG_PATTERN,
        static fn(array $match): string => transform_tag($match, $siteHost, $rel),
        $body
    );
    if ($result === null) {
        throw new RuntimeException('Transformation du corps impossible : ' . preg_last_error_msg());
    }

    return remove_marker_closers($result);
}

/**
 * Retire le </div> collé à un jeton d'outil, et lui seul. Un </div> ailleurs est conservé (le validateur
 * le refuse en amont). Le jeton contient \x01, jamais présent dans un corps validé.
 */
function remove_marker_closers(string $html): string
{
    $result = preg_replace('~(\x01outil:[a-z0-9-]+\x01)</div>~', '$1', $html);
    if ($result === null) {
        throw new RuntimeException('Transformation du corps impossible : ' . preg_last_error_msg());
    }

    return $result;
}

function transform_tag(array $match, string $siteHost, array $rel): string
{
    $name = strtolower($match[2]);
    if ($match[1] === '/') {
        return $name === 'table' ? $match[0] . TABLE_WRAPPER_CLOSE : $match[0];
    }

    return match ($name) {
        'a' => add_noopener($match, $siteHost, $rel),
        'table' => TABLE_WRAPPER_OPEN . $match[0],
        'div' => tool_token(parse_attributes($match[3])['attrs']['data-outil'] ?? ''),
        default => $match[0],
    };
}

function is_external_link(string $href, string $siteHost): bool
{
    if (url_kind($href) !== 'external') {
        return false;
    }
    $decoded = html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    $host = link_host($decoded);

    // Un sous-domaine du site (ex. app.gymleague.fr) est un lien interne : pas de nofollow.
    return $host !== $siteHost && !($siteHost !== '' && str_ends_with($host, '.' . $siteHost));
}

/** Impose les jetons $rel (nofollow, noopener, noreferrer, et sponsored) sur un lien externe sans toucher aux autres attributs. */
function add_noopener(array $match, string $siteHost, array $rel): string
{
    $attributes = $match[3];
    $parsed = parse_attributes($attributes);
    $href = $parsed['attrs']['href'] ?? '';
    if (!is_external_link($href, $siteHost)) {
        return $match[0];
    }
    $nameAsWritten = $match[2];
    $tail = substr($match[0], 1 + strlen($nameAsWritten) + strlen($attributes));
    if (!array_key_exists('rel', $parsed['attrs'])) {
        return '<' . $nameAsWritten . $attributes . ' rel="' . implode(' ', $rel) . '"' . $tail;
    }

    return '<' . $nameAsWritten . replace_rel_attribute($attributes, $rel) . $tail;
}

/** Remplace uniquement l'attribut rel (repéré par sa position) en y ajoutant les jetons manquants. */
function replace_rel_attribute(string $attributes, array $rel): string
{
    preg_match_all(ATTR_PATTERN, $attributes, $sets, PREG_SET_ORDER | PREG_OFFSET_CAPTURE);
    foreach ($sets as $set) {
        if (strtolower($set[1][0]) !== 'rel') {
            continue;
        }
        $current = ($set[2][0] ?? '') . ($set[3][0] ?? '') . ($set[4][0] ?? '');
        $tokens = preg_split('/\s+/', trim($current), -1, PREG_SPLIT_NO_EMPTY) ?: [];
        $present = array_map('strtolower', $tokens);
        $merged = [...$tokens, ...array_values(array_diff($rel, $present))];

        return substr($attributes, 0, $set[0][1])
            . 'rel="' . e(implode(' ', $merged)) . '"'
            . substr($attributes, $set[0][1] + strlen($set[0][0]));
    }

    return $attributes;
}
