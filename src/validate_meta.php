<?php

declare(strict_types=1);

const SLUG_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/D';
const ARTICLE_REQUIRED_KEYS = ['title', 'description', 'date', 'image', 'image_alt'];
const ARTICLE_OPTIONAL_KEYS = ['updated', 'sponsorise'];
/** Seule valeur admise de « sponsorise » : article payé par un annonceur. */
const SPONSORED_VALUE = 'oui';
const PAGE_REQUIRED_KEYS = ['title', 'description'];
const DESCRIPTION_MIN_LENGTH = 120;
const DESCRIPTION_MAX_LENGTH = 155;
const TITLE_MAX_LENGTH = 60;
const ENTITY_PATTERN = '/&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[A-Za-z][A-Za-z0-9]*);/';
const IMAGE_EXTENSIONS = ['svg', 'webp', 'jpg', 'png'];
const IMAGE_NAME_PATTERN = '/^[A-Za-z0-9][A-Za-z0-9._-]*$/D';

function validate_slug(string $slug, string $file): array
{
    if (preg_match(SLUG_PATTERN, $slug) === 1) {
        return [];
    }

    return [make_error($file, 'slug', "slug invalide « {$slug} » (attendu : minuscules, chiffres et tirets, ex. mon-slug)")];
}

function validate_rubrique(string $rubrique, array $config, string $file): array
{
    if (array_key_exists($rubrique, $config['rubriques'])) {
        return [];
    }
    $known = implode(', ', array_keys($config['rubriques']));

    return [make_error($file, 'rubrique', "rubrique inconnue « {$rubrique} » (rubriques connues : {$known})")];
}

/** Clés obligatoires présentes et non vides, aucune clé inconnue. */
function validate_keys(array $meta, array $required, array $optional, string $file): array
{
    $errors = [];
    foreach ($required as $key) {
        if (!array_key_exists($key, $meta) || trim($meta[$key]) === '') {
            $errors[] = make_error($file, $key, 'clé obligatoire manquante ou vide');
        }
    }
    foreach (array_diff(array_keys($meta), $required, $optional) as $key) {
        $errors[] = make_error($file, (string) $key, 'clé inconnue (clés admises : ' . implode(', ', [...$required, ...$optional]) . ')');
    }

    return $errors;
}

function is_valid_iso_date(string $value): bool
{
    if (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/D', $value, $match) !== 1) {
        return false;
    }

    return checkdate((int) $match[2], (int) $match[3], (int) $match[1]);
}

function validate_date_field(array $meta, string $key, string $file): array
{
    if (!array_key_exists($key, $meta) || trim($meta[$key]) === '') {
        return [];
    }
    if (is_valid_iso_date($meta[$key])) {
        return [];
    }

    return [make_error($file, $key, "date invalide « {$meta[$key]} » (format AAAA-MM-JJ, date réelle)")];
}

function validate_description(array $meta, string $file): array
{
    if (!isset($meta['description']) || trim($meta['description']) === '') {
        return [];
    }
    $length = mb_strlen($meta['description']);
    if ($length >= DESCRIPTION_MIN_LENGTH && $length <= DESCRIPTION_MAX_LENGTH) {
        return [];
    }

    return [make_error($file, 'description', sprintf(
        'longueur %d caractères (attendu : %d à %d)',
        $length,
        DESCRIPTION_MIN_LENGTH,
        DESCRIPTION_MAX_LENGTH
    ))];
}

/** Nom de fichier d'image valide (pas de chemin, extension autorisée). */
function image_file_problem(string $name): ?string
{
    if (preg_match(IMAGE_NAME_PATTERN, $name) !== 1) {
        return "nom de fichier invalide « {$name} » (lettres, chiffres, point, tiret, souligné ; pas de chemin ni d'espace)";
    }
    $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if (!in_array($extension, IMAGE_EXTENSIONS, true)) {
        return "extension interdite « {$extension} » (admises : " . implode(', ', IMAGE_EXTENSIONS) . ')';
    }

    return null;
}

function validate_image_field(array $meta, string $file): array
{
    if (!isset($meta['image']) || trim($meta['image']) === '') {
        return [];
    }
    $problem = image_file_problem($meta['image']);

    return $problem === null ? [] : [make_error($file, 'image', $problem)];
}

function validate_update_order(array $meta, string $file): array
{
    $date = $meta['date'] ?? '';
    $updated = $meta['updated'] ?? '';
    if (!is_valid_iso_date($date) || !is_valid_iso_date($updated) || $updated >= $date) {
        return [];
    }

    return [make_error($file, 'updated', "la date de mise à jour ({$updated}) précède la date de publication ({$date})")];
}

/** Une date valide ne doit pas dépasser demain ($today : AAAA-MM-JJ, horloge injectée). */
function validate_not_in_future(array $meta, string $key, string $today, string $file): array
{
    $value = $meta[$key] ?? '';
    if (!is_valid_iso_date($value)) {
        return [];
    }
    $limit = (new DateTimeImmutable($today))->modify('+1 day')->format('Y-m-d');

    return $value > $limit
        ? [make_error($file, $key, "date dans le futur ({$value} ; limite : {$limit}, aujourd'hui + 1 jour)")]
        : [];
}

function validate_title_length(array $meta, string $file): array
{
    $length = mb_strlen($meta['title'] ?? '');

    return $length > TITLE_MAX_LENGTH
        ? [make_error($file, 'title', sprintf('titre de %d caractères (maximum %d)', $length, TITLE_MAX_LENGTH))]
        : [];
}

/** Les métadonnées sont du texte brut : pas d'entités &...; (écrire le caractère). */
function validate_no_entities(array $meta, string $file): array
{
    $errors = [];
    foreach ($meta as $key => $value) {
        if (preg_match(ENTITY_PATTERN, (string) $value) === 1) {
            $errors[] = make_error($file, (string) $key, 'entité HTML « &...; » interdite dans les métadonnées (écrire le caractère lui-même)');
        }
    }

    return $errors;
}

/** Libellé « U+202E » d'un caractère (ou « octet invalide » si le texte n'est pas de l'UTF-8). */
function hidden_character_label(string $character): string
{
    $code = $character === '' ? false : mb_ord($character, 'UTF-8');

    return $code === false ? 'UTF-8 invalide' : sprintf('U+%04X', $code);
}

/** Raison de refus d'un caractère caché ou de contrôle. */
function hidden_character_reason(string $character): string
{
    return 'caractère de contrôle ou invisible interdit (' . hidden_character_label($character) . ')';
}

/** Aucun caractère de contrôle, invisible ou bidi dans les métadonnées (toutes les valeurs). */
function validate_no_hidden_characters(array $meta, string $file): array
{
    $errors = [];
    foreach ($meta as $key => $value) {
        $found = preg_match(HIDDEN_CHARACTER_PATTERN, (string) $value, $match);
        if ($found !== 0) {
            $errors[] = make_error($file, (string) $key, hidden_character_reason($match[0] ?? ''));
        }
    }

    return $errors;
}

function is_sponsored(array $meta): bool
{
    return ($meta['sponsorise'] ?? '') === SPONSORED_VALUE;
}

/** Une faute de frappe ne doit pas publier un article payé sans mention : « oui » ou pas de clé. */
function validate_sponsored_field(array $meta, string $file): array
{
    if (!array_key_exists('sponsorise', $meta) || is_sponsored($meta)) {
        return [];
    }

    return [make_error($file, 'sponsorise', 'valeur refusée : écrire « sponsorise: oui », ou retirer la ligne pour un article de la rédaction')];
}

/** Valide le front matter d'un article (hors existence des fichiers images). */
function validate_article_meta(array $meta, string $file, string $today): array
{
    return [
        ...validate_keys($meta, ARTICLE_REQUIRED_KEYS, ARTICLE_OPTIONAL_KEYS, $file),
        ...validate_date_field($meta, 'date', $file),
        ...validate_date_field($meta, 'updated', $file),
        ...validate_not_in_future($meta, 'date', $today, $file),
        ...validate_not_in_future($meta, 'updated', $today, $file),
        ...validate_update_order($meta, $file),
        ...validate_description($meta, $file),
        ...validate_image_field($meta, $file),
        ...validate_sponsored_field($meta, $file),
        ...validate_title_length($meta, $file),
        ...validate_no_entities($meta, $file),
        ...validate_no_hidden_characters($meta, $file),
    ];
}

function validate_page_meta(array $meta, string $file): array
{
    return [
        ...validate_keys($meta, PAGE_REQUIRED_KEYS, [], $file),
        ...validate_description($meta, $file),
        ...validate_title_length($meta, $file),
        ...validate_no_entities($meta, $file),
        ...validate_no_hidden_characters($meta, $file),
    ];
}
