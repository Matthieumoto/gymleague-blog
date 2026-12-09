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

/** @return array{code:int,body:string,url:string,lastmod:?string} */
function growth_fetch(string $url, int $maxBytes = 1_500_000): array
{
    static $last = 0.0;
    $wait = 1.0 - (microtime(true) - $last);
    if ($wait > 0) {
        usleep((int) ($wait * 1_000_000));
    }
    $last = microtime(true);

    $ch = curl_init($url);
    $body = '';
    curl_setopt_array($ch, [
        CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXREDIRS => 4, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_USERAGENT => GROWTH_USER_AGENT, CURLOPT_HTTPHEADER => ['Accept: text/html,*/*;q=0.5', 'Accept-Language: fr'],
        CURLOPT_WRITEFUNCTION => static function ($c, string $chunk) use (&$body, $maxBytes): int {
            $body .= $chunk;

            return strlen($body) > $maxBytes ? 0 : strlen($chunk);
        },
    ]);
    $lastmod = null;
    curl_setopt($ch, CURLOPT_HEADERFUNCTION, static function ($c, string $h) use (&$lastmod): int {
        if (stripos($h, 'last-modified:') === 0) {
            $lastmod = trim(substr($h, 14));
        }

        return strlen($h);
    });
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $final = (string) curl_getinfo($ch, CURLINFO_EFFECTIVE_URL);

    return ['code' => $code, 'body' => $body, 'url' => $final !== '' ? $final : $url, 'lastmod' => $lastmod];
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
    $origin = ($b['scheme'] ?? 'https') . '://' . $b['host'];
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
