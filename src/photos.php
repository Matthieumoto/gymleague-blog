<?php

declare(strict_types=1);

// Photos de l'accueil : sources JPEG et registre dans photos/ (non publié). Chaque photo est recadrée au
// centre puis réencodée par GD en WebP (fichiers neufs, sans métadonnées) dans assets/photos/.

const PHOTO_REGISTRY = 'photos.php';
const PHOTO_OUTPUT_PREFIX = 'assets/photos/';
const PHOTO_RATIO = [4, 3]; // ratio des blocs de l'accueil et de .rubrique-photo (assets/accueil.css)
const PHOTO_WIDE_BUDGETS = [640 => 60_000, 1280 => 170_000];
const PHOTO_CARD_BUDGETS = [480 => 55_000, 960 => 160_000];
/** Emplacement => (largeur => poids maximal en octets), largeurs croissantes. */
const PHOTO_SLOTS = [
    'hero' => PHOTO_WIDE_BUDGETS,
    'appli' => PHOTO_WIDE_BUDGETS,
    'pourquoi' => PHOTO_WIDE_BUDGETS,
    'musculation' => PHOTO_CARD_BUDGETS,
    'fitness' => PHOTO_CARD_BUDGETS,
    'nutrition' => PHOTO_CARD_BUDGETS,
];
const PHOTO_QUALITIES = [82, 74, 66, 58, 50];
const PHOTO_FIELDS = ['file', 'alt', 'credit', 'credit_url'];
const PHOTO_FILE_PATTERN = '/^[a-z0-9][a-z0-9_-]*\.jpe?g$/D';
// Seuls hôtes admis pour un crédit ; le motif exclut port, identifiants, espaces et barres inversées.
const PHOTO_CREDIT_URL_PATTERN = '~^https://(?:www\.)?(?:unsplash|pexels)\.com(?:/[A-Za-z0-9._\~@%/?=&+-]*)?$~D';

function photo_credit_url_is_valid(string $url): bool
{
    return preg_match(PHOTO_CREDIT_URL_PATTERN, $url) === 1;
}

/** Plus grand rectangle au ratio demandé, centré. @return array{int,int,int,int} x, y, largeur, hauteur */
function photo_crop_box(int $width, int $height, int $ratioWidth, int $ratioHeight): array
{
    $cropWidth = min($width, (int) round($height * $ratioWidth / $ratioHeight));
    $cropHeight = min($height, (int) round($width * $ratioHeight / $ratioWidth));

    return [intdiv($width - $cropWidth, 2), intdiv($height - $cropHeight, 2), $cropWidth, $cropHeight];
}

/** WebP à la meilleure qualité qui tient dans le budget, ou null si aucun palier n'y tient. */
function photo_webp_within(GdImage $image, int $budget): ?string
{
    foreach (PHOTO_QUALITIES as $quality) {
        ob_start();
        try {
            $written = imagewebp($image, null, $quality);
        } finally {
            $bytes = (string) ob_get_clean();
        }
        if ($written && $bytes !== '' && strlen($bytes) <= $budget) {
            return $bytes;
        }
    }

    return null;
}

/** Recadrage au centre puis redimensionnement. */
function photo_resize(GdImage $source, int $width): GdImage
{
    [$x, $y, $cropWidth, $cropHeight] = photo_crop_box(imagesx($source), imagesy($source), ...PHOTO_RATIO);
    $height = intdiv($width * PHOTO_RATIO[1], PHOTO_RATIO[0]);
    $target = imagecreatetruecolor($width, $height);
    imagecopyresampled($target, $source, 0, 0, $x, $y, $width, $height, $cropWidth, $cropHeight);

    return $target;
}

/** Raison de refus d'une source (type réel, dimensions, mémoire, GD), sinon null. */
function photo_source_problem(string $bytes, int $maxWidth): ?string
{
    if (!raster_gd_supports('jpg') || !raster_gd_supports('webp')) {
        return 'extension GD avec JPEG et WebP requise pour préparer les photos';
    }
    $info = str_starts_with($bytes, "\xFF\xD8\xFF") ? getimagesizefromstring($bytes) : false;
    if ($info === false || $info[2] !== IMAGETYPE_JPEG) {
        return 'le fichier n\'est pas une image JPEG';
    }
    [$width, $height] = $info;
    if ($width < 1 || $height < 1 || $width > MAX_RASTER_DIMENSION || $height > MAX_RASTER_DIMENSION) {
        return "dimensions {$width}x{$height} hors limites (" . MAX_RASTER_DIMENSION . ' px par côté au plus)';
    }
    if (photo_crop_box($width, $height, ...PHOTO_RATIO)[2] < $maxWidth) {
        return "image {$width}x{$height} trop petite pour une largeur de {$maxWidth} px sans agrandissement";
    }

    return raster_memory_problem($width, $height);
}

/**
 * @param array<int,int> $budgets largeur => poids maximal
 * @return array{files: array<int,string>, problem: ?string}
 */
function photo_encode_variants(string $bytes, array $budgets): array
{
    $failure = static fn(string $reason): array => ['files' => [], 'problem' => $reason];
    $files = [];
    try {
        $problem = photo_source_problem($bytes, max(array_keys($budgets)));
        if ($problem !== null) {
            return $failure($problem);
        }
        $source = imagecreatefromstring($bytes);
        if ($source === false) {
            return $failure('image illisible : décodage GD impossible');
        }
        foreach ($budgets as $width => $budget) {
            $webp = photo_webp_within(photo_resize($source, $width), $budget);
            if ($webp === null) {
                return $failure("impossible de tenir le budget de {$budget} octets à {$width} px");
            }
            $files[$width] = $webp;
        }
    } catch (ErrorException | ValueError $error) {
        return $failure('image illisible : ' . $error->getMessage());
    }

    return ['files' => $files, 'problem' => null];
}

/** Même résultat, mémorisé : un même processus (tests, plans successifs) n'encode qu'une fois. */
function photo_variants(string $bytes, array $budgets): array
{
    static $cache = [];
    $key = sha1($bytes) . ':' . json_encode($budgets);

    return $cache[$key] ??= photo_encode_variants($bytes, $budgets);
}

/** Erreurs de champs d'une entrée du registre. @return list<array> */
function photo_entry_field_errors(mixed $entry, string $slot, string $registry): array
{
    if (!is_array($entry)) {
        return [make_error($registry, $slot, 'l\'emplacement doit être un tableau (' . implode(', ', PHOTO_FIELDS) . ')')];
    }
    $errors = [];
    foreach (PHOTO_FIELDS as $field) {
        $value = $entry[$field] ?? null;
        $reason = match (true) {
            !is_string($value) || trim($value) === '' => 'texte obligatoire',
            preg_match(HIDDEN_CHARACTER_PATTERN, $value) !== 0 => 'caractère caché ou encodage invalide',
            $field === 'file' && preg_match(PHOTO_FILE_PATTERN, $value) !== 1 => 'nom de fichier refusé (sans chemin, minuscules, extension .jpg ou .jpeg)',
            $field === 'credit_url' && !photo_credit_url_is_valid($value) => 'adresse refusée : https sur unsplash.com ou pexels.com seulement',
            default => null,
        };
        if ($reason !== null) {
            $errors[] = make_error($registry, "{$slot}.{$field}", $reason);
        }
    }

    return $errors;
}

/**
 * Fichiers publiés et données de gabarit d'un emplacement validé.
 *
 * @return array{files: array<string,string>, errors: list<array>, photo: ?array}
 */
function build_photo(string $slot, array $entry, string $dir, array $budgets): array
{
    $path = $dir . '/' . $entry['file'];
    $failure = static fn(string $reason): array => ['files' => [], 'errors' => [make_error($path, "{$slot}.file", $reason)], 'photo' => null];
    if (is_link($path)) {
        return $failure('lien symbolique interdit');
    }
    if (!is_file($path)) {
        return $failure('fichier introuvable');
    }
    $variants = photo_variants(read_file_within($path, $dir), $budgets);
    if ($variants['problem'] !== null) {
        return $failure($variants['problem']);
    }
    $files = [];
    $sources = [];
    foreach ($variants['files'] as $width => $bytes) {
        $output = PHOTO_OUTPUT_PREFIX . "{$slot}-{$width}.webp";
        $files[$output] = $bytes;
        $sources[$width] = '/' . $output . '?v=' . substr(sha1($bytes), 0, 10);
    }
    $largest = array_key_last($sources);
    $photo = [
        'src' => $sources[$largest],
        'srcset' => implode(', ', array_map(static fn(int $width): string => "{$sources[$width]} {$width}w", array_keys($sources))),
        'width' => $largest,
        'height' => intdiv($largest * PHOTO_RATIO[1], PHOTO_RATIO[0]),
        'alt' => $entry['alt'],
        'credit' => $entry['credit'],
        'credit_url' => $entry['credit_url'],
    ];

    return ['files' => $files, 'errors' => [], 'photo' => $photo];
}

/** @return array{entries: array, errors: list<array>} Registre absent : ni entrée ni erreur. */
function load_photo_registry(string $dir): array
{
    $registry = $dir . '/' . PHOTO_REGISTRY;
    $failure = static fn(string $reason): array => ['entries' => [], 'errors' => [make_error($registry, 'photos', $reason)]];
    if (is_link($dir) || is_link($registry)) {
        return $failure('lien symbolique interdit');
    }
    if (!is_file($registry)) {
        return ['entries' => [], 'errors' => []];
    }
    try {
        $entries = require $registry;
    } catch (Throwable $error) {
        return $failure('registre illisible : ' . $error->getMessage());
    }
    if (!is_array($entries)) {
        return $failure('le registre doit retourner un tableau');
    }
    $unknown = array_diff(array_map('strval', array_keys($entries)), array_keys(PHOTO_SLOTS));

    return $unknown === [] ? ['entries' => $entries, 'errors' => []] : $failure('emplacement inconnu : ' . implode(', ', $unknown));
}

/**
 * Toutes les photos du registre. À la moindre erreur, aucun fichier ni photo n'est retourné.
 *
 * @param array<string,array<int,int>> $slots emplacement => budgets par largeur
 * @return array{files: array<string,string>, errors: list<array>, photos: array<string,array>}
 */
function collect_photos(string $dir, array $slots = PHOTO_SLOTS): array
{
    ['entries' => $entries, 'errors' => $errors] = load_photo_registry($dir);
    $files = [];
    $photos = [];
    foreach (array_intersect_key($slots, $entries) as $slot => $budgets) {
        $fieldErrors = photo_entry_field_errors($entries[$slot], $slot, $dir . '/' . PHOTO_REGISTRY);
        $built = $fieldErrors === []
            ? build_photo($slot, $entries[$slot], $dir, $budgets)
            : ['files' => [], 'errors' => $fieldErrors, 'photo' => null];
        $files = [...$files, ...$built['files']];
        $errors = [...$errors, ...$built['errors']];
        if ($built['photo'] !== null) {
            $photos = [...$photos, $slot => $built['photo']];
        }
    }

    return $errors === [] ? ['files' => $files, 'errors' => [], 'photos' => $photos] : ['files' => [], 'errors' => $errors, 'photos' => []];
}
