<?php

declare(strict_types=1);

/**
 * Exploration légère des sites prospects : robots.txt respecté, ~1 requête/s,
 * agent générique (sans coordonnées personnelles), délais courts.
 */

const GROWTH_USER_AGENT = 'GymLeagueBot/1.0 (+https://gymleague.fr)';
const GROWTH_THEME_WORDS = [
    'force athlétique', 'force athletique', 'powerlifting', 'musculation', 'développé couché', 'developpe couche',
    'squat', 'soulevé de terre', 'souleve de terre', 'haltérophilie', 'halterophilie', 'fitness', 'entraînement', 'coach sportif', 'crossfit',
];

const GROWTH_MAX_REDIRECTS = 4;

/** Vrai si l'adresse IP est publique : ni privée, ni loopback, ni link-local, ni réservée, ni CGNAT. */
function growth_ip_is_public(string $ip): bool
{
    $bin = @inet_pton($ip);
    if ($bin === false) {
        return false;
    }
    if (strlen($bin) === 16 && str_starts_with($bin, str_repeat("\0", 10) . "\xff\xff")) {
        return growth_ip_is_public((string) inet_ntop(substr($bin, 12))); // IPv4 mappée en IPv6
    }
    if (strlen($bin) === 16 && (str_starts_with($bin, str_repeat("\0", 12)) || str_starts_with($bin, "\x00\x64\xff\x9b"))) {
        return false; // ::/96 (compatible IPv4), 64:ff9b::/32 (NAT64)
    }
    if (strlen($bin) === 4) {
        $n = unpack('N', $bin)[1];
        if (($n & 0xFFC00000) === 0x64400000) {
            return false; // 100.64.0.0/10 (CGNAT)
        }
        foreach ([[0xC6120000, 0xFFFE0000], [0xC0000000, 0xFFFFFF00], [0xC0586300, 0xFFFFFF00]] as [$net, $mask]) {
            if (($n & $mask) === $net) {
                return false; // 198.18.0.0/15 (tests), 192.0.0.0/24 (IETF), 192.88.99.0/24 (relais 6to4)
            }
        }
        if ($n >= 0xE0000000) {
            return false; // multicast et réservé (224.0.0.0 et au-delà)
        }
    }
    if (strlen($bin) === 16) {
        $head = substr($bin, 0, 4);
        if (str_starts_with($head, "\x20\x02") || $head === "\x20\x01\x00\x00" || (ord($bin[0]) === 0xFE && (ord($bin[1]) & 0xC0) === 0xC0)) {
            return false; // 2002::/16 (6to4), 2001::/32 (Teredo), fec0::/10 (site-local)
        }
    }
    if (strlen($bin) === 16 && $bin[0] === "\xff") {
        return false; // ff00::/8 (multicast)
    }

    return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
}

/** @return list<string> adresses IPv4 et IPv6 d'un nom d'hôte (vide si introuvable) */
function growth_dns_lookup(string $host): array
{
    $ips = gethostbynamel($host) ?: [];
    foreach (@dns_get_record($host, DNS_AAAA) ?: [] as $rec) {
        if (isset($rec['ipv6'])) {
            $ips[] = (string) $rec['ipv6'];
        }
    }

    return array_values(array_unique($ips));
}

/**
 * Adresses d'un hôte si elles sont toutes publiques, sinon null.
 *
 * @param (callable(string):list<string>)|null $resolver remplaçable pour les tests
 * @return list<string>|null
 */
function growth_public_ips(string $host, ?callable $resolver = null): ?array
{
    $host = trim($host, '[]');
    if ($host === '') {
        return null;
    }
    $ips = filter_var($host, FILTER_VALIDATE_IP) !== false ? [$host] : ($resolver ?? 'growth_dns_lookup')($host);
    if ($ips === []) {
        return null;
    }
    foreach ($ips as $ip) {
        if (!growth_ip_is_public($ip)) {
            return null;
        }
    }

    return $ips;
}

/** @return array{code:int,body:string,url:string,lastmod:?string} */
function growth_fetch(string $url, int $maxBytes = 1_500_000, ?callable $resolver = null, ?callable $once = null): array
{
    static $last = 0.0;
    $wait = 1.0 - (microtime(true) - $last);
    if ($wait > 0) {
        usleep((int) ($wait * 1_000_000));
    }
    $last = microtime(true);

    $current = $url;
    for ($hop = 0; $hop <= GROWTH_MAX_REDIRECTS; $hop++) {
        $r = ($once ?? 'growth_fetch_once')($current, $maxBytes, $resolver);
        if ($r['location'] === null) {
            return ['code' => $r['code'], 'body' => $r['body'], 'url' => $current, 'lastmod' => $r['lastmod']];
        }
        $next = growth_absolute($r['location'], $current);
        if ($next === null) {
            break;
        }
        $current = $next;
    }

    return ['code' => 0, 'body' => '', 'url' => $current, 'lastmod' => null];
}

/**
 * Une seule requête, sans suivre les redirections : schéma http/https, hôte public, adresse épinglée
 * (le DNS n'est pas résolu une seconde fois par curl).
 *
 * @return array{code:int,body:string,lastmod:?string,location:?string}
 */
function growth_fetch_once(string $url, int $maxBytes, ?callable $resolver): array
{
    $refused = ['code' => 0, 'body' => '', 'lastmod' => null, 'location' => null];
    $p = parse_url($url);
    $scheme = strtolower((string) ($p['scheme'] ?? ''));
    if ($p === false || !in_array($scheme, ['http', 'https'], true) || empty($p['host'])) {
        return $refused;
    }
    $ips = growth_public_ips($p['host'], $resolver);
    if ($ips === null) {
        return $refused;
    }
    $port = (int) ($p['port'] ?? ($scheme === 'https' ? 443 : 80));

    $ch = curl_init($url);
    $body = '';
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROXY => '', CURLOPT_NOPROXY => '*', CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS, CURLOPT_REDIR_PROTOCOLS => CURLPROTO_HTTP | CURLPROTO_HTTPS,
        CURLOPT_RESOLVE => [trim($p['host'], '[]') . ':' . $port . ':' . implode(',', $ips)],
        CURLOPT_USERAGENT => GROWTH_USER_AGENT, CURLOPT_HTTPHEADER => ['Accept: text/html,*/*;q=0.5', 'Accept-Language: fr'],
        CURLOPT_WRITEFUNCTION => static function ($c, string $chunk) use (&$body, $maxBytes): int {
            $body .= $chunk;

            return strlen($body) > $maxBytes ? 0 : strlen($chunk);
        },
    ]);
    $lastmod = null;
    $location = null;
    curl_setopt($ch, CURLOPT_HEADERFUNCTION, static function ($c, string $h) use (&$lastmod, &$location): int {
        if (stripos($h, 'last-modified:') === 0) {
            $lastmod = trim(substr($h, 14));
        } elseif (stripos($h, 'location:') === 0) {
            $location = trim(substr($h, 9));
        }

        return strlen($h);
    });
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if ($code < 300 || $code > 399 || $location === '') {
        $location = null;
    }

    return ['code' => $code, 'body' => $body, 'lastmod' => $lastmod, 'location' => $location];
}

function growth_robots_allow(string $url): bool
{
    static $cache = [];
    $p = parse_url($url);
    $origin = ($p['scheme'] ?? 'https') . '://' . ($p['host'] ?? '');
    if (!isset($cache[$origin])) {
        $r = growth_fetch($origin . '/robots.txt', 100_000);
        $rules = [];
        if ($r['code'] === 200) {
            $applies = false;
            foreach (preg_split('~\R~', $r['body']) ?: [] as $line) {
                $line = trim(preg_replace('~#.*$~', '', $line) ?? '');
                if (preg_match('~^user-agent:\s*(.+)$~i', $line, $m)) {
                    $applies = trim($m[1]) === '*';
                } elseif ($applies && preg_match('~^disallow:\s*(.*)$~i', $line, $m) && trim($m[1]) !== '') {
                    $rules[] = trim($m[1]);
                }
            }
        }
        $cache[$origin] = $rules;
    }
    $path = ($p['path'] ?? '/') ?: '/';
    foreach ($cache[$origin] as $rule) {
        if (str_starts_with($path, $rule)) {
            return false;
        }
    }

    return true;
}

/**
 * @return array{title:string,text:string,links:list<array{href:string,text:string}>,mailtos:list<string>,modified:?string}
 */
function growth_parse_page(string $html, string $baseUrl): array
{
    $doc = new DOMDocument();
    @$doc->loadHTML('<?xml encoding="utf-8"?>' . $html, LIBXML_NOERROR | LIBXML_NOWARNING);
    $links = [];
    $mailtos = [];
    foreach ($doc->getElementsByTagName('a') as $a) {
        $href = trim($a->getAttribute('href'));
        if ($href === '') {
            continue;
        }
        if (stripos($href, 'mailto:') === 0) {
            $mailtos[] = strtolower(trim(explode('?', substr($href, 7))[0]));
            continue;
        }
        $abs = growth_absolute($href, $baseUrl);
        if ($abs !== null) {
            $links[] = ['href' => $abs, 'text' => trim(preg_replace('~\s+~', ' ', $a->textContent) ?? '')];
        }
    }
    $title = trim($doc->getElementsByTagName('title')->item(0)?->textContent ?? '');
    foreach (['script', 'style', 'noscript'] as $tag) {
        while (($n = $doc->getElementsByTagName($tag)->item(0)) !== null) {
            $n->parentNode?->removeChild($n);
        }
    }
    $text = trim(preg_replace('~\s+~', ' ', $doc->textContent ?? '') ?? '');

    $modified = null;
    if (preg_match('~(?:modified_time|dateModified)["\']?\s*(?:content=|:)\s*["\'](\d{4}-\d{2}-\d{2})~i', $html, $m)) {
        $modified = $m[1];
    } elseif (preg_match_all('~(?:©|&copy;|copyright)[^<]{0,40}?(20[12]\d)~iu', $html, $m)) {
        $modified = max($m[1]) . '-01-01';
    }

    return ['title' => $title, 'text' => $text, 'links' => $links, 'mailtos' => array_values(array_unique($mailtos)), 'modified' => $modified];
}

function growth_absolute(string $href, string $base): ?string
{
    if (preg_match('~^(javascript:|tel:|#|data:)~i', $href)) {
        return null;
    }
    if (preg_match('~^https?://~i', $href)) {
        return $href;
    }
    $b = parse_url($base);
    if ($b === false || empty($b['host'])) {
        return null;
    }
    $origin = ($b['scheme'] ?? 'https') . '://' . $b['host'] . (isset($b['port']) ? ':' . $b['port'] : '');
    if (str_starts_with($href, '//')) {
        return ($b['scheme'] ?? 'https') . ':' . $href;
    }
    if (str_starts_with($href, '/')) {
        return $origin . $href;
    }
    $dir = rtrim(dirname(($b['path'] ?? '/') . 'x'), '/');

    return $origin . $dir . '/' . $href;
}

function growth_theme_score(string $text): float
{
    $t = mb_strtolower($text);
    $hits = 0;
    foreach (GROWTH_THEME_WORDS as $w) {
        $hits += min(3, substr_count($t, $w));
    }

    return min(1.0, $hits / 8);
}

/** @param list<array{href:string,text:string}> $links */
function growth_find_link(array $links, string $domain, string $regex): ?string
{
    foreach ($links as $l) {
        if (growth_domain($l['href']) !== $domain) {
            continue;
        }
        if (preg_match($regex, strtolower(rawurldecode($l['href']) . ' ' . $l['text']))) {
            return $l['href'];
        }
    }

    return null;
}

function growth_days_since(?string $date, string $today): ?int
{
    if ($date === null || strtotime($date) === false) {
        return null;
    }

    return (int) floor((strtotime($today) - strtotime($date)) / 86400);
}
