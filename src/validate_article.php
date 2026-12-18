<?php

declare(strict_types=1);

const MIN_ARTICLE_WORDS = 300;
const MIN_SOURCES = 2;
const MIN_ARTICLE_H2 = 1;
const MAX_EXTERNAL_LINKS = 20;
const MIN_ALT_LENGTH = 15;
const FILE_NAME_ALT_PATTERN = '/\.(?:svg|png|jpe?g|webp|gif)$/i';

/**
 * Règles propres aux articles : sources, longueur, intertitre, nombre de liens externes.
 *
 * @param list<array> $tags Résultat de scan_tags du corps
 * @param bool        $sponsored Article d'annonceur : aucune source exigée
 * @return list<array>
 */
function article_rule_errors(string $body, array $tags, string $file, bool $sponsored = false): array
{
    $errors = [];
    $words = count_words($body);
    if ($words < MIN_ARTICLE_WORDS) {
        $errors[] = make_error($file, 'corps (longueur)', "{$words} mots hors balises (minimum " . MIN_ARTICLE_WORDS . ')');
    }
    $h2 = count(array_filter($tags, static fn(array $tag): bool => $tag['name'] === 'h2' && !$tag['closing']));
    if ($h2 < MIN_ARTICLE_H2) {
        $errors[] = make_error($file, 'corps (h2)', 'au moins un intertitre <h2> est obligatoire');
    }
    $sources = count_sources($tags);
    if (!$sponsored && $sources < MIN_SOURCES) {
        $errors[] = make_error($file, 'sources', "{$sources} source(s) : <ol class=\"sources\"> avec au moins " . MIN_SOURCES . ' <li> contenant un lien http(s) obligatoire');
    }

    return [...$errors, ...faq_errors($body, $tags, $file, !$sponsored), ...external_link_cap_errors($tags, $file, 'article')];
}

/**
 * Un alt d'article décrit l'image : ni trop court, ni nom de fichier. L'absence d'alt est signalée ailleurs.
 *
 * @param list<array> $tags
 * @return list<array>
 */
function alt_text_errors(string $coverAlt, array $tags, string $file): array
{
    $alts = ['image_alt' => $coverAlt];
    foreach ($tags as $index => $tag) {
        if ($tag['name'] === 'img' && !$tag['closing']) {
            $alts["corps (image {$index})"] = $tag['attrs']['alt'] ?? '';
        }
    }
    $errors = [];
    foreach ($alts as $field => $alt) {
        $text = trim(html_entity_decode($alt, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        if ($text === '') {
            continue;
        }
        if (mb_strlen($text) < MIN_ALT_LENGTH || preg_match(FILE_NAME_ALT_PATTERN, $text) === 1) {
            $errors[] = make_error($file, str_starts_with($field, 'corps') ? 'corps (alt)' : $field, "alt non descriptif « {$text} » : décrire ce que montre l'image (" . MIN_ALT_LENGTH . ' caractères au moins)');
        }
    }

    return $errors;
}

/** Plafond de liens externes (http/https), identique pour les articles et les pages. @return list<array> */
function external_link_cap_errors(array $tags, string $file, string $kind): array
{
    $external = count(external_link_tags($tags));
    if ($external <= MAX_EXTERNAL_LINKS) {
        return [];
    }

    return [make_error($file, 'liens externes', "{$external} liens externes (maximum " . MAX_EXTERNAL_LINKS . " par {$kind})")];
}

/** Nombre de <li> de <ol class="sources"> qui contiennent un lien http(s). */
function count_sources(array $tags): int
{
    $lists = [];
    $itemHasLink = null;
    $count = 0;
    foreach ($tags as $tag) {
        $name = $tag['name'];
        $inSources = $lists !== [] && end($lists) === true;
        if ($name === 'ol') {
            $tag['closing'] ? array_pop($lists) : $lists[] = trim($tag['attrs']['class'] ?? '') === 'sources';
        } elseif ($name === 'li' && $inSources) {
            $count += ($tag['closing'] && $itemHasLink === true) ? 1 : 0;
            $itemHasLink = $tag['closing'] ? null : false;
        } elseif ($name === 'a' && !$tag['closing'] && $itemHasLink === false) {
            $itemHasLink = url_kind($tag['attrs']['href'] ?? '') === 'external';
        }
    }

    return $count;
}
