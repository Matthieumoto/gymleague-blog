<?php

declare(strict_types=1);

const ALLOWED_TAGS = [
    'p', 'h2', 'h3', 'ul', 'ol', 'li', 'strong', 'em', 'mark', 'a', 'figure', 'img', 'figcaption',
    'table', 'thead', 'tbody', 'tr', 'th', 'td', 'blockquote', 'br',
];
const VOID_TAGS = ['img', 'br'];
// Attributs admis par balise ("class" est traité à part : uniquement class="sources" sur <ol>).
const ALLOWED_ATTRIBUTES = [
    'a' => ['href', 'rel', 'title'],
    'img' => ['src', 'alt', 'width', 'height', 'loading', 'decoding'],
    'th' => ['colspan', 'rowspan', 'scope'],
    'td' => ['colspan', 'rowspan'],
    'ol' => ['class', 'start'],
    'h2' => ['id'],
    'h3' => ['id'],
];
const ALLOWED_HREF_KINDS = ['fragment', 'root', 'external', 'mailto'];
const MAX_BODY_TAGS = 20000;
const INTEGER_ATTRIBUTES = ['width', 'height', 'start', 'colspan', 'rowspan'];
const MAX_HIDDEN_CHARACTER_REPORTS = 20;
// Mot du texte d'un lien qui ressemble à un domaine : labels, puis extension de lettres (ex. who.int).
const DOMAIN_LIKE_PATTERN = '/^(?:[\p{L}\p{N}-]+\.)+\p{L}{2,}$/u';

/**
 * Valide un corps d'article ou de page.
 *
 * @param list<string> $imageFiles Fichiers présents dans content/images/<slug>/
 * @param string       $siteHost   Hôte du site (liens absolus vers lui-même refusés)
 * @param list<string> $toolIds    Identifiants d'outils admis (marqueur <div data-outil="ID"></div>) ; aucun par défaut
 * @return array{errors: list<array>, internal_links: list<string>, images: list<string>, tags: list<array>, tools: list<array{id: string, offset: int}>}
 */
function analyze_body(string $body, string $file, int $firstLine, array $imageFiles, string $siteHost, array $toolIds = []): array
{
    $empty = ['internal_links' => [], 'images' => [], 'tags' => [], 'tools' => []];
    if (trim($body) === '') {
        return ['errors' => [make_error($file, 'corps', 'corps vide')]] + $empty;
    }
    if (substr_count($body, '<') > MAX_BODY_TAGS) {
        return ['errors' => [make_error($file, 'corps', 'trop de balises (maximum ' . MAX_BODY_TAGS . ')')]] + $empty;
    }
    try {
        $allTags = scan_tags($body);
    } catch (RuntimeException $error) {
        return ['errors' => [make_error($file, 'corps', $error->getMessage())]] + $empty;
    }
    $markers = collect_tool_markers($allTags, $toolIds);
    $tags = array_values(array_diff_key($allTags, $markers['skip']));
    $problems = [
        ...collect_stray_problems($body, $allTags),
        ...$markers['problems'],
        ...collect_tag_problems($tags),
        ...collect_nesting_problems($tags),
        ...collect_image_problems($tags, $imageFiles),
        ...collect_structure_problems($tags, $siteHost),
        ...collect_hidden_character_problems($body),
        ...collect_link_text_problems($body, $tags, $siteHost),
    ];
    usort($problems, static fn(array $a, array $b): int => $a['offset'] <=> $b['offset']);

    return [
        'errors' => array_map(
            static fn(array $problem): array => make_error(
                $file,
                'corps (ligne ' . line_at($body, $problem['offset'], $firstLine) . ')',
                $problem['reason']
            ),
            $problems
        ),
        'internal_links' => collect_internal_links($tags),
        'images' => collect_image_sources($tags),
        'tags' => $tags,
        'tools' => $markers['tools'],
    ];
}

function make_problem(int $offset, string $reason): array
{
    return ['offset' => $offset, 'reason' => $reason];
}

function collect_stray_problems(string $body, array $tags): array
{
    return array_map(static function (int $offset) use ($body): array {
        $snippet = str_replace("\n", ' ', mb_strcut($body, $offset, 30));

        return make_problem($offset, "balise mal formée, commentaire ou « < » isolé près de « {$snippet} » (utiliser &lt; pour un chevron littéral)");
    }, find_stray_brackets($body, $tags));
}

/** Caractères de contrôle, de largeur nulle ou bidi dans le corps (les 20 premiers sont signalés). */
function collect_hidden_character_problems(string $body): array
{
    $problems = [];
    $offset = 0;
    while (count($problems) < MAX_HIDDEN_CHARACTER_REPORTS) {
        $found = preg_match(HIDDEN_CHARACTER_PATTERN, $body, $match, PREG_OFFSET_CAPTURE, $offset);
        if ($found === false) {
            return [...$problems, make_problem($offset, hidden_character_reason(''))];
        }
        if ($found === 0) {
            break;
        }
        $problems[] = make_problem($match[0][1], hidden_character_reason($match[0][0]));
        $offset = $match[0][1] + strlen($match[0][0]);
    }

    return $problems;
}

/** Un lien dont le texte affiche un domaine ou une URL différent de celui du href est trompeur. */
function collect_link_text_problems(string $body, array $tags, string $siteHost): array
{
    $problems = [];
    $open = null;
    foreach ($tags as $tag) {
        if ($tag['name'] !== 'a') {
            continue;
        }
        if (!$tag['closing']) {
            $open = $tag;
            continue;
        }
        if ($open === null) {
            continue;
        }
        $start = $open['offset'] + strlen($open['raw']);
        $text = visible_link_text(substr($body, $start, $tag['offset'] - $start));
        $target = link_target_host($open['attrs']['href'] ?? '', $siteHost);
        foreach (domains_shown_in_text($text) as $shown) {
            if (!hosts_are_related($shown, $target)) {
                $problems[] = make_problem($open['offset'], sprintf(
                    'texte du lien « %s » affiche le domaine « %s » mais le lien mène vers « %s »',
                    mb_strimwidth($text, 0, 60, '…'),
                    $shown,
                    $target === '' ? 'une destination inconnue' : $target
                ));
                break;
            }
        }
        $open = null;
    }

    return $problems;
}

/** Texte visible d'un lien : balises retirées, entités décodées, caractères invisibles retirés, espaces réduits. */
function visible_link_text(string $html): string
{
    $text = html_entity_decode(preg_replace('~<[^>]*>~', '', $html) ?? '', ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $text = preg_replace(HIDDEN_CHARACTER_PATTERN, '', $text) ?? $text;

    return trim(preg_replace('/\s+/u', ' ', $text) ?? $text);
}

/** Hôte réel d'un href : lien externe, site lui-même (chemin ou ancre) ou domaine d'une adresse mailto. */
function link_target_host(string $href, string $siteHost): string
{
    return match (url_kind($href)) {
        'external' => link_host($href),
        'root', 'fragment', 'relative' => $siteHost,
        'mailto' => preg_match('/@([^?\s]+)/', normalize_url_value($href), $match) === 1 ? rtrim($match[1], '.') : '',
        default => '',
    };
}

/**
 * Domaines que le texte d'un lien affiche (mots de type « who.int » ou « https://who.int/x », adresses
 * e-mail exclues), en minuscules.
 *
 * @return list<string>
 */
function domains_shown_in_text(string $text): array
{
    $shown = [];
    foreach (preg_split('/\s+/u', $text, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $word) {
        $word = preg_replace('/^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/u', '', $word) ?? $word;
        $host = $word === '' || str_contains($word, '@') ? null : word_domain($word);
        if ($host !== null) {
            $shown[] = $host;
        }
    }

    return $shown;
}

/** Domaine affiché par un mot (URL http(s) ou nom de domaine, port et chemin retirés), ou null. */
function word_domain(string $word): ?string
{
    if (preg_match('~^https?://([^/?#:]+)~iu', $word, $match) === 1) {
        return mb_strtolower(rtrim($match[1], '.'));
    }
    $candidate = preg_replace('~(?::\d+)?(?:[/?#].*)?$~u', '', $word);

    return is_string($candidate) && preg_match(DOMAIN_LIKE_PATTERN, $candidate) === 1
        ? mb_strtolower(rtrim($candidate, '.'))
        : null;
}

/** Même hôte (sans « www. »), ou l'un sous-domaine de l'autre. */
function hosts_are_related(string $shown, string $target): bool
{
    $shown = preg_replace('/^www\./', '', $shown) ?? $shown;
    $target = preg_replace('/^www\./', '', $target) ?? $target;

    return $shown === $target || str_ends_with($shown, '.' . $target) || str_ends_with($target, '.' . $shown);
}

function collect_tag_problems(array $tags): array
{
    $problems = [];
    foreach ($tags as $tag) {
        foreach (tag_reasons($tag) as $reason) {
            $problems[] = make_problem($tag['offset'], $reason);
        }
    }

    return $problems;
}

/** @return list<string> */
function tag_reasons(array $tag): array
{
    $name = $tag['name'];
    if (!in_array($name, ALLOWED_TAGS, true)) {
        return $tag['closing']
            ? ["balise fermante </{$name}> interdite"]
            : array_merge(["balise interdite <{$name}>"], attribute_event_reasons($tag));
    }
    if ($tag['closing']) {
        return closing_tag_reasons($tag);
    }
    $reasons = $tag['selfclosing'] && !in_array($name, VOID_TAGS, true)
        ? ["auto-fermeture interdite sur <{$name}>"]
        : [];

    return [...$reasons, ...attribute_reasons($tag), ...required_attribute_reasons($tag)];
}

function attribute_event_reasons(array $tag): array
{
    $reasons = [];
    foreach ($tag['attrs'] as $attr => $value) {
        $reasons = [...$reasons, ...dangerous_attribute_reasons((string) $attr, $value)];
    }

    return $reasons;
}

function closing_tag_reasons(array $tag): array
{
    $name = $tag['name'];
    if (in_array($name, VOID_TAGS, true)) {
        return ["balise fermante </{$name}> invalide (balise vide)"];
    }

    return $tag['has_attrs'] ? ["balise fermante </{$name}> avec attributs"] : [];
}

/** Attributs d'événement (on*) et schéma javascript: : interdits partout. */
function dangerous_attribute_reasons(string $attr, string $value): array
{
    $reasons = [];
    if (str_starts_with($attr, 'on')) {
        $reasons[] = "attribut d'événement interdit « {$attr} »";
    }
    if (str_contains(normalize_url_value($value), 'javascript:')) {
        $reasons[] = "« javascript: » interdit dans l'attribut « {$attr} »";
    }

    return $reasons;
}

function attribute_reasons(array $tag): array
{
    $name = $tag['name'];
    $reasons = array_map(
        static fn(string $dup): string => "attribut « {$dup} » en double sur <{$name}>",
        $tag['duplicates']
    );
    foreach ($tag['attrs'] as $attr => $value) {
        $reasons = [...$reasons, ...single_attribute_reasons($name, (string) $attr, $value)];
    }

    return $reasons;
}

function single_attribute_reasons(string $tagName, string $attr, string $value): array
{
    $dangerous = dangerous_attribute_reasons($attr, $value);
    if ($dangerous !== []) {
        return $dangerous;
    }
    if ($attr === 'class') {
        return ($tagName === 'ol' && trim($value) === 'sources')
            ? []
            : ['attribut class interdit (seul class="sources" sur <ol> est autorisé)'];
    }
    if (!in_array($attr, ALLOWED_ATTRIBUTES[$tagName] ?? [], true)) {
        return ["attribut « {$attr} » non autorisé sur <{$tagName}>"];
    }

    return value_reasons($tagName, $attr, $value);
}

function value_reasons(string $tagName, string $attr, string $value): array
{
    if ($tagName === 'a' && $attr === 'href') {
        return href_reasons($value);
    }
    if ($attr === 'rel' && preg_match('/^\s*[a-z-]+(\s+[a-z-]+)*\s*$/iD', $value) !== 1) {
        return ['attribut « rel » : mots simples séparés par des espaces uniquement'];
    }
    if (in_array($attr, INTEGER_ATTRIBUTES, true) && preg_match('/^\d+$/D', $value) !== 1) {
        return ["attribut « {$attr} » doit être un nombre entier"];
    }

    return [];
}

/** @return list<string> */
function href_reasons(string $value): array
{
    $kind = url_kind($value);
    if (!in_array($kind, ALLOWED_HREF_KINDS, true)) {
        return ["lien « {$value} » refusé (type : {$kind} ; admis : #ancre, /chemin/, http(s)://, mailto:)"];
    }
    $decoded = html_entity_decode($value, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $hasCredentials = $kind === 'external' && parse_url(preg_replace('/\s+/', '', $decoded) ?? '', PHP_URL_USER) !== null;
    if (str_contains($decoded, '\\') || $hasCredentials) {
        return ["lien « {$value} » refusé (antislash ou identifiants dans l'URL)"];
    }

    return [];
}

function required_attribute_reasons(array $tag): array
{
    $attrs = $tag['attrs'];
    return match ($tag['name']) {
        'img' => [
            ...(trim($attrs['alt'] ?? '') === '' ? ['attribut alt manquant ou vide sur <img>'] : []),
            ...(trim($attrs['src'] ?? '') === '' ? ['attribut src manquant sur <img>'] : []),
        ],
        'a' => trim($attrs['href'] ?? '') === '' ? ['attribut href manquant sur <a>'] : [],
        default => [],
    };
}

/** Vérifie l'ouverture et la fermeture des balises (pile). */
function collect_nesting_problems(array $tags): array
{
    $problems = [];
    $stack = [];
    foreach ($tags as $tag) {
        $name = $tag['name'];
        if (!in_array($name, ALLOWED_TAGS, true) || in_array($name, VOID_TAGS, true) || $tag['selfclosing']) {
            continue;
        }
        if (!$tag['closing']) {
            $stack[] = $tag;
            continue;
        }
        $step = close_tag($stack, $tag);
        $stack = $step['stack'];
        $problems = [...$problems, ...$step['problems']];
    }
    foreach ($stack as $open) {
        $problems[] = make_problem($open['offset'], "balise <{$open['name']}> jamais fermée");
    }

    return $problems;
}

/** @return array{stack: list<array>, problems: list<array>} */
function close_tag(array $stack, array $closing): array
{
    $top = end($stack);
    if ($top !== false && $top['name'] === $closing['name']) {
        return ['stack' => array_slice($stack, 0, -1), 'problems' => []];
    }
    $reason = "balise fermante </{$closing['name']}> sans ouverture correspondante";
    if ($top !== false) {
        $reason = "balise fermante </{$closing['name']}> inattendue (balise ouverte : <{$top['name']}>)";
    }

    return ['stack' => $stack, 'problems' => [make_problem($closing['offset'], $reason)]];
}

/** Chaque <img src> doit être un chemin relatif simple désignant un fichier du dossier images. */
function collect_image_problems(array $tags, array $imageFiles): array
{
    $problems = [];
    foreach ($tags as $tag) {
        if ($tag['name'] !== 'img' || $tag['closing'] || !isset($tag['attrs']['src'])) {
            continue;
        }
        $reason = image_source_problem($tag['attrs']['src'], $imageFiles);
        if ($reason !== null) {
            $problems[] = make_problem($tag['offset'], $reason);
        }
    }

    return $problems;
}

function image_source_problem(string $src, array $imageFiles): ?string
{
    if (trim($src) === '') {
        return null;
    }
    $kind = url_kind($src);
    if ($kind !== 'relative') {
        return "image « {$src} » refusée : seules les images locales relatives sont admises (type : {$kind})";
    }
    if (preg_match('~[/\\\\?#]|^\.~', $src) === 1) {
        return "image « {$src} » refusée : indiquer uniquement le nom du fichier du dossier content/images/<slug>/";
    }

    return in_array($src, $imageFiles, true) ? null : "image « {$src} » introuvable dans content/images/<slug>/";
}

/** @return list<string> Chemins racine ("/…") cités par des liens <a>, sans paramètre ni ancre. */
function collect_internal_links(array $tags): array
{
    $links = [];
    foreach ($tags as $tag) {
        $href = $tag['attrs']['href'] ?? null;
        if ($tag['name'] === 'a' && !$tag['closing'] && $href !== null && url_kind($href) === 'root') {
            $links[] = url_path($href);
        }
    }

    return array_values(array_unique($links));
}

/** @return list<string> */
function collect_image_sources(array $tags): array
{
    $sources = [];
    foreach ($tags as $tag) {
        if ($tag['name'] === 'img' && !$tag['closing'] && isset($tag['attrs']['src'])) {
            $sources[] = $tag['attrs']['src'];
        }
    }

    return array_values(array_unique($sources));
}
