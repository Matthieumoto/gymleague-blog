<?php

declare(strict_types=1);

const MAX_RASTER_BYTES = 2 * 1024 * 1024;
const MAX_RASTER_DIMENSION = 4000;
const RASTER_IMAGE_TYPES = ['png' => IMAGETYPE_PNG, 'jpg' => IMAGETYPE_JPEG, 'webp' => IMAGETYPE_WEBP];
const RASTER_EXTENSIONS = ['png', 'jpg', 'webp'];

/** Vrai si les premiers octets correspondent à l'extension (png, jpg, webp). */
function raster_magic_matches(string $bytes, string $extension): bool
{
    return match ($extension) {
        'png' => str_starts_with($bytes, "\x89PNG\r\n\x1a\n"),
        'jpg' => str_starts_with($bytes, "\xFF\xD8\xFF"),
        'webp' => strlen($bytes) >= 12 && str_starts_with($bytes, 'RIFF') && substr($bytes, 8, 4) === 'WEBP',
        default => false,
    };
}

/**
 * Contrôle d'une image raster : octets magiques, décodage de l'en-tête, type, dimensions, puis
 * nettoyage (réencodage GD, ou contrôle strict de la structure sans GD : voir raster_clean.php).
 *
 * @return array{problems: list<string>, ratio: ?float, clean: ?string} clean : octets à publier
 */
function inspect_raster(string $bytes, string $extension): array
{
    $failure = static fn(string $reason): array => ['problems' => [$reason], 'ratio' => null, 'clean' => null];
    if (!raster_magic_matches($bytes, $extension)) {
        return $failure("le contenu ne correspond pas à l'extension .{$extension} (octets magiques invalides)");
    }
    try {
        $info = getimagesizefromstring($bytes);
    } catch (ErrorException $error) {
        return $failure('image illisible : ' . $error->getMessage());
    }
    if ($info === false || ($info[2] ?? null) !== RASTER_IMAGE_TYPES[$extension]) {
        return $failure("image illisible ou de type différent de .{$extension}");
    }
    [$width, $height] = $info;
    if ($width < 1 || $height < 1 || $width > MAX_RASTER_DIMENSION || $height > MAX_RASTER_DIMENSION || $width * $height > MAX_RASTER_PIXELS) {
        return $failure("dimensions {$width}x{$height} hors limites (1 à " . MAX_RASTER_DIMENSION . ' px par côté, 4000x4000 pixels au plus)');
    }
    $cleaned = raster_clean($bytes, $extension, $width, $height);
    if ($cleaned['problems'] !== []) {
        return ['problems' => $cleaned['problems'], 'ratio' => null, 'clean' => null];
    }

    return ['problems' => [], 'ratio' => (float) ($width / $height), 'clean' => $cleaned['bytes']];
}

/**
 * Analyse le dossier d'images d'un article.
 *
 * @return array{files: list<string>, errors: list<array>, ratios: array<string,?float>, data: array<string,string>}
 *         data : octets à publier (SVG tel quel, raster nettoyé)
 */
function scan_image_dir(string $dir, string $root): array
{
    $files = [];
    $errors = [];
    $ratios = [];
    $data = [];
    foreach (list_entries($dir) as $name) {
        $inspected = inspect_image_entry($dir . '/' . $name, $name, $root);
        $errors = [...$errors, ...$inspected['errors']];
        if ($inspected['errors'] === []) {
            $files[] = $name;
            $ratios[$name] = $inspected['ratio'];
            $data[$name] = $inspected['data'];
        }
    }

    return ['files' => $files, 'errors' => $errors, 'ratios' => $ratios, 'data' => $data];
}

/** @return array{errors: list<array>, ratio: ?float, data: ?string} */
function inspect_image_entry(string $path, string $name, string $root): array
{
    $failure = static fn(string $reason): array => ['errors' => [make_error($path, 'image', $reason)], 'ratio' => null, 'data' => null];
    if (is_link($path)) {
        return $failure('lien symbolique interdit');
    }
    if (is_dir($path)) {
        return $failure('sous-dossier non supporté (les images doivent être à plat dans le dossier)');
    }
    $problem = image_file_problem($name);
    if ($problem !== null) {
        return $failure($problem);
    }
    $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    $size = filesize($path);
    $limit = $extension === 'svg' ? SVG_MAX_BYTES : MAX_RASTER_BYTES;
    if ($size === false || $size > $limit) {
        return $failure(sprintf('fichier trop volumineux (maximum %d Ko)', intdiv($limit, 1024)));
    }
    $bytes = read_file_within($path, $root);
    if ($extension === 'svg') {
        return ['errors' => validate_svg($bytes, $path), 'ratio' => svg_aspect_ratio($bytes), 'data' => $bytes];
    }
    $raster = inspect_raster($bytes, $extension);

    return ['errors' => errors_from_reasons($path, 'image', $raster['problems']), 'ratio' => $raster['ratio'], 'data' => $raster['clean']];
}
