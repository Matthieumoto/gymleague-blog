<?php

declare(strict_types=1);

/**
 * IndexNow : prévenir Bing (et les moteurs qui relaient le protocole) qu'une
 * page vient d'être publiée ou réellement modifiée.
 *
 * Rien n'est notifié « pour voir » : on compare le plan du site en ligne à
 * l'état mémorisé lors du dernier envoi, et seules les URL nouvelles ou dont
 * la signature a changé partent. Voir tools/indexnow.php.
 */

const INDEXNOW_ENDPOINT = 'https://api.indexnow.org/indexnow';
const INDEXNOW_MAX_URLS = 10000;

/** Une clé IndexNow : 8 à 128 caractères, lettres, chiffres ou tirets. */
function indexnow_key_valid(string $key): bool
{
    return preg_match('~^[A-Za-z0-9-]{8,128}$~D', $key) === 1;
}

/**
 * URL => lastmod ('' si le plan du site n'en donne pas) d'un sitemap XML.
 *
 * @return array<string,string>
 */
function indexnow_sitemap_entries(string $xml): array
{
    $entries = [];
    if (preg_match_all('~<url>(.*?)</url>~s', $xml, $blocks) < 1) {
        return $entries;
    }
    foreach ($blocks[1] as $block) {
        if (preg_match('~<loc>([^<]+)</loc>~', $block, $loc) !== 1) {
            continue;
        }
        $lastmod = preg_match('~<lastmod>([^<]+)</lastmod>~', $block, $mod) === 1 ? trim($mod[1]) : '';
        $entries[html_entity_decode(trim($loc[1]), ENT_QUOTES | ENT_XML1, 'UTF-8')] = $lastmod;
    }

    return $entries;
}

/**
 * Ne garde que les URL https de l'hôte attendu (sans identifiants ni port) : une entrée du sitemap ne peut pas
 * faire visiter un autre hôte, un schéma local ou une adresse interne.
 *
 * @param array<string,string> $entries
 * @return array<string,string>
 */
function indexnow_same_host_entries(array $entries, string $base): array
{
    $host = strtolower((string) parse_url($base, PHP_URL_HOST));
    $kept = [];
    foreach ($entries as $url => $signature) {
        $p = parse_url((string) $url);
        if ($p !== false && ($p['scheme'] ?? '') === 'https' && strtolower($p['host'] ?? '') === $host
            && !isset($p['user']) && !isset($p['pass']) && !isset($p['port'])) {
            $kept[$url] = $signature;
        }
    }

    return $kept;
}

/**
 * URL nouvelles ou dont la signature (lastmod, ou empreinte du contenu) a changé.
 * Une page disparue n'est jamais notifiée.
 *
 * @param array<string,string> $previous
 * @param array<string,string> $current
 * @return list<string>
 */
function indexnow_changed(array $previous, array $current): array
{
    $changed = [];
    foreach ($current as $url => $signature) {
        if (!array_key_exists($url, $previous) || $previous[$url] !== $signature) {
            $changed[] = $url;
        }
    }

    return $changed;
}

/**
 * Corps de la requête IndexNow. Les URL d'un autre hôte sont écartées : le
 * protocole n'accepte que celles du site qui porte le fichier clé.
 *
 * @param list<string> $urls
 * @return array{host: string, key: string, keyLocation: string, urlList: list<string>}
 */
function indexnow_payload(string $baseUrl, string $key, array $urls): array
{
    $host = (string)parse_url($baseUrl, PHP_URL_HOST);
    $own = array_values(array_filter(
        $urls,
        static fn(string $url): bool => parse_url($url, PHP_URL_HOST) === $host
    ));

    return [
        'host' => $host,
        'key' => $key,
        'keyLocation' => "https://{$host}/{$key}.txt",
        'urlList' => array_slice($own, 0, INDEXNOW_MAX_URLS),
    ];
}
