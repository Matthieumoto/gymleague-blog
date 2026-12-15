<?php

declare(strict_types=1);

// Règles de structure du corps HTML : parents, blocs/inlines, id, ancres, liens vers le site.

const REQUIRED_PARENTS = [
    'li' => ['ul', 'ol'],
    'tr' => ['table', 'thead', 'tbody'],
    'thead' => ['table'],
    'tbody' => ['table'],
    'th' => ['tr'],
    'td' => ['tr'],
    'figcaption' => ['figure'],
];
const BLOCK_TAGS = ['p', 'h2', 'h3', 'ul', 'ol', 'figure', 'table', 'blockquote'];
const INLINE_CONTAINERS = ['p', 'a', 'strong', 'em', 'mark', 'h2', 'h3'];
const ID_PATTERN = '/^[a-z0-9-]+$/D';
const RESERVED_ID_PREFIX = 'gl-';

/**
 * @param list<array> $tags Résultat de scan_tags
 * @return list<array{offset:int, reason:string}>
 */
function collect_structure_problems(array $tags, string $siteHost): array
{
    return [
        ...collect_context_problems($tags),
        ...collect_id_problems($tags),
        ...collect_anchor_problems($tags),
        ...collect_own_domain_problems($tags, $siteHost),
    ];
}

/** Ouvertures de balises autorisées, hors balises vides et auto-fermées. */
function is_container_open(array $tag): bool
{
    return in_array($tag['name'], ALLOWED_TAGS, true)
        && !in_array($tag['name'], VOID_TAGS, true)
        && !$tag['selfclosing'];
}

/** Parents imposés, blocs interdits dans un paragraphe ou un élément en ligne, <a> dans <a>. */
function collect_context_problems(array $tags): array
{
    $problems = [];
    $stack = [];
    foreach ($tags as $tag) {
        if (in_array($tag['name'], ALLOWED_TAGS, true) && !$tag['closing']) {
            $problems = [...$problems, ...context_reasons($tag, $stack)];
        }
        if (!is_container_open($tag)) {
            continue;
        }
        if (!$tag['closing']) {
            $stack[] = $tag['name'];
        } elseif ($stack !== [] && end($stack) === $tag['name']) {
            array_pop($stack);
        }
    }

    return $problems;
}

/** @param list<string> $stack Noms des balises ouvertes @return list<array{offset:int, reason:string}> */
function context_reasons(array $tag, array $stack): array
{
    $name = $tag['name'];
    $reasons = [];
    $parents = REQUIRED_PARENTS[$name] ?? null;
    if ($parents !== null && !in_array($stack === [] ? '' : end($stack), $parents, true)) {
        $reasons[] = "<{$name}> doit être directement dans <" . implode('> ou <', $parents) . '>';
    }
    if (in_array($name, BLOCK_TAGS, true)) {
        $container = current(array_intersect($stack, INLINE_CONTAINERS));
        if ($container !== false) {
            $reasons[] = "bloc <{$name}> interdit dans <{$container}>";
        }
    }
    if ($name === 'a' && in_array('a', $stack, true)) {
        $reasons[] = '<a> interdit dans un autre <a>';
    }

    return array_map(static fn(string $reason): array => make_problem($tag['offset'], $reason), $reasons);
}

/** id : ^[a-z0-9-]+$, unique dans le corps, sans le préfixe gl- réservé aux gabarits. */
function collect_id_problems(array $tags): array
{
    $problems = [];
    $seen = [];
    foreach ($tags as $tag) {
        if ($tag['closing'] || !isset($tag['attrs']['id'])) {
            continue;
        }
        $id = $tag['attrs']['id'];
        foreach (id_reasons($id, isset($seen[$id])) as $reason) {
            $problems[] = make_problem($tag['offset'], $reason);
        }
        $seen[$id] = true;
    }

    return $problems;
}

/** @return list<string> */
function id_reasons(string $id, bool $duplicate): array
{
    $reasons = [];
    if (preg_match(ID_PATTERN, $id) !== 1) {
        $reasons[] = "id « {$id} » invalide (attendu : minuscules, chiffres et tirets)";
    }
    if (str_starts_with($id, RESERVED_ID_PREFIX)) {
        $reasons[] = "id « {$id} » interdit : le préfixe « " . RESERVED_ID_PREFIX . ' » est réservé aux gabarits';
    }
    if ($duplicate) {
        $reasons[] = "id « {$id} » en double dans le corps";
    }

    return $reasons;
}

/** Chaque href="#x" doit viser un id du corps. */
function collect_anchor_problems(array $tags): array
{
    $ids = [];
    foreach ($tags as $tag) {
        if (!$tag['closing'] && isset($tag['attrs']['id'])) {
            $ids[$tag['attrs']['id']] = true;
        }
    }
    $problems = [];
    foreach ($tags as $tag) {
        $href = $tag['attrs']['href'] ?? null;
        if ($tag['name'] !== 'a' || $tag['closing'] || $href === null || url_kind($href) !== 'fragment') {
            continue;
        }
        $fragment = substr(html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8'), 1);
        if (!isset($ids[$fragment])) {
            $problems[] = make_problem($tag['offset'], "ancre « #{$fragment} » sans id correspondant dans le corps");
        }
    }

    return $problems;
}

/** Hôte d'un lien http(s) tel que le lira un navigateur (espaces et entités retirés). */
function link_host(string $href): string
{
    $decoded = html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8');

    return site_host(preg_replace('/[\x00-\x20\x7f]+/', '', $decoded) ?? '');
}

/** @return list<array{offset:int, href:string}> Liens <a> externes (http/https) */
function external_link_tags(array $tags): array
{
    $links = [];
    foreach ($tags as $tag) {
        $href = $tag['attrs']['href'] ?? null;
        if ($tag['name'] === 'a' && !$tag['closing'] && $href !== null && url_kind($href) === 'external') {
            $links[] = ['offset' => $tag['offset'], 'href' => $href];
        }
    }

    return $links;
}

/** Un lien absolu vers le site lui-même est refusé : utiliser le chemin /rubrique/slug/. */
function collect_own_domain_problems(array $tags, string $siteHost): array
{
    $problems = [];
    foreach (external_link_tags($tags) as $link) {
        if ($siteHost !== '' && link_host($link['href']) === $siteHost) {
            $problems[] = make_problem($link['offset'], "lien absolu vers le site « {$link['href']} » refusé : utiliser le chemin /rubrique/slug/");
        }
    }

    return $problems;
}
