<?php

declare(strict_types=1);

// Nettoyage des images raster (png, jpg, webp) avant publication.
//  - GD disponible : l'image est décodée puis réencodée ; le fichier publié est un fichier neuf, sans
//    métadonnées, commentaires ni octets en trop, de mêmes dimensions.
//  - GD absent : contrôle strict de la structure (fin exacte du fichier, chunks et CRC, tailles
//    cohérentes), refus de tout balisage (<html, <script, <!doctype, <svg) et, pour un PNG, de tout
//    chunk hors liste blanche (PNG_ALLOWED_CHUNKS : texte, EXIF, profils refusés) ; le fichier
//    publié est tel quel.

const MAX_RASTER_PIXELS = MAX_RASTER_DIMENSION * MAX_RASTER_DIMENSION;
const MIN_RASTER_PIXELS_PER_BYTE = 16384;
const RASTER_MARKUP_PATTERN = '/<(?:html|script|!doctype|svg)/i';
// Chunks PNG admis en mode strict : image, palette, transparence, gamma, espace colorimétrique, résolution.
const PNG_ALLOWED_CHUNKS = ['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND', 'gAMA', 'sRGB', 'pHYs'];
const GD_PNG_COMPRESSION = 9;
const GD_JPEG_QUALITY = 90;
const GD_WEBP_QUALITY = 90;
const GD_MEMORY_BYTES_PER_PIXEL = 5;

/** Force le contrôle strict même si GD est chargé (tests). Sans argument : lit l'état. */
function raster_force_strict(?bool $force = null): bool
{
    static $forced = false;
    if ($force !== null) {
        $forced = $force;
    }

    return $forced;
}

/** Vrai si GD sait décoder et encoder ce format (extension png, jpg ou webp). */
function raster_gd_supports(string $extension): bool
{
    if (!function_exists('imagecreatefromstring')) {
        return false;
    }
    $info = gd_info();

    return match ($extension) {
        'png' => function_exists('imagepng') && ($info['PNG Support'] ?? false),
        'jpg' => function_exists('imagejpeg') && ($info['JPEG Support'] ?? false),
        'webp' => function_exists('imagewebp') && ($info['WebP Support'] ?? false),
        default => false,
    };
}

/** Chemin actif pour un format : 'gd' (réencodage) ou 'strict' (contrôle de structure). */
function raster_backend(string $extension): string
{
    return !raster_force_strict() && raster_gd_supports($extension) ? 'gd' : 'strict';
}

/**
 * Contrôle puis nettoie une image dont l'en-tête (type, dimensions) est déjà validé.
 *
 * @return array{bytes: ?string, problems: list<string>} octets à publier, ou null avec les problèmes
 */
function raster_clean(string $bytes, string $extension, int $width, int $height): array
{
    if (raster_backend($extension) === 'gd') {
        return raster_reencode($bytes, $extension, $width, $height);
    }
    $problems = raster_strict_problems($bytes, $extension, $width, $height);

    return $problems === [] ? ['bytes' => $bytes, 'problems' => []] : ['bytes' => null, 'problems' => $problems];
}

/** @return array{bytes: ?string, problems: list<string>} */
function raster_reencode(string $bytes, string $extension, int $width, int $height): array
{
    $failure = static fn(string $reason): array => ['bytes' => null, 'problems' => [$reason]];
    $memory = raster_memory_problem($width, $height);
    if ($memory !== null) {
        return $failure($memory);
    }
    try {
        $image = imagecreatefromstring($bytes);
        if ($image === false || imagesx($image) !== $width || imagesy($image) !== $height) {
            return $failure('image illisible : décodage GD impossible ou dimensions incohérentes');
        }
        $encoded = raster_encode_gd($image, $extension);
    } catch (ErrorException | ValueError $error) {
        return $failure('image illisible ou non réencodable : ' . $error->getMessage());
    }
    $info = $encoded === null ? false : getimagesizefromstring($encoded);
    if ($info === false || $info[0] !== $width || $info[1] !== $height || $info[2] !== RASTER_IMAGE_TYPES[$extension]) {
        return $failure('réencodage GD impossible ou dimensions modifiées');
    }

    return ['bytes' => $encoded, 'problems' => []];
}

/** Octets encodés par GD (sortie capturée), ou null en cas d'échec. */
function raster_encode_gd(GdImage $image, string $extension): ?string
{
    $level = ob_get_level();
    ob_start();
    try {
        $written = match ($extension) {
            'png' => imagealphablending($image, false) && imagesavealpha($image, true) && imagepng($image, null, GD_PNG_COMPRESSION),
            'jpg' => imagejpeg($image, null, GD_JPEG_QUALITY),
            'webp' => imagepalettetotruecolor($image) && imagesavealpha($image, true) && imagewebp($image, null, GD_WEBP_QUALITY),
            default => false,
        };
        $data = ob_get_contents();
    } finally {
        while (ob_get_level() > $level) {
            ob_end_clean();
        }
    }

    return $written && is_string($data) && $data !== '' ? $data : null;
}

/** Refuse une image dont le décodage dépasserait memory_limit (évite une erreur fatale). */
function raster_memory_problem(int $width, int $height): ?string
{
    $limit = memory_limit_bytes();
    $needed = $width * $height * GD_MEMORY_BYTES_PER_PIXEL;
    if ($limit === null || memory_get_usage() + $needed <= $limit) {
        return null;
    }

    return sprintf('image %dx%d trop lourde à décoder avec memory_limit=%s (environ %d Mo nécessaires)', $width, $height, (string) ini_get('memory_limit'), intdiv($needed, 1048576));
}

/** memory_limit en octets, ou null si illimitée. */
function memory_limit_bytes(): ?int
{
    $limit = strtolower(trim((string) ini_get('memory_limit')));
    if ($limit === '' || $limit === '-1') {
        return null;
    }
    $multiplier = ['k' => 1024, 'm' => 1024 ** 2, 'g' => 1024 ** 3][substr($limit, -1)] ?? 1;

    return (int) $limit * $multiplier;
}

/**
 * Contrôle strict (sans GD) : balisage interdit, structure du format, taille plausible.
 *
 * @return list<string>
 */
function raster_strict_problems(string $bytes, string $extension, int $width, int $height): array
{
    $problems = [];
    if (preg_match(RASTER_MARKUP_PATTERN, $bytes) === 1) {
        $problems[] = 'le fichier contient du balisage (<html, <script, <!doctype ou <svg)';
    }
    $structure = match ($extension) {
        'png' => png_structure_problem($bytes),
        'jpg' => jpeg_structure_problem($bytes),
        'webp' => webp_structure_problem($bytes),
        default => 'format inconnu',
    };
    if ($structure !== null) {
        $problems[] = $structure;
    }
    if ($extension !== 'png' && strlen($bytes) < intdiv($width * $height, MIN_RASTER_PIXELS_PER_BYTE)) {
        $problems[] = sprintf('taille de fichier implausible (%d octets pour %dx%d pixels)', strlen($bytes), $width, $height);
    }

    return $problems;
}

/** PNG : chunks bien formés (CRC compris), IHDR en premier, au moins un IDAT, fin exacte à IEND, chunks de la liste blanche seulement. */
function png_structure_problem(string $bytes): ?string
{
    $length = strlen($bytes);
    $offset = 8;
    $hasData = false;
    $isFirst = true;
    while ($offset + 12 <= $length) {
        $size = unpack('N', substr($bytes, $offset, 4))[1];
        $type = substr($bytes, $offset + 4, 4);
        $end = $offset + 12 + $size;
        if ($end > $length || preg_match('/^[A-Za-z]{4}$/D', $type) !== 1) {
            return 'chunk PNG tronqué ou invalide';
        }
        if ($isFirst && ($type !== 'IHDR' || $size !== 13)) {
            return 'le premier chunk PNG doit être IHDR';
        }
        if (!in_array($type, PNG_ALLOWED_CHUNKS, true)) {
            return "chunk PNG « {$type} » non autorisé (admis : " . implode(', ', PNG_ALLOWED_CHUNKS) . ')';
        }
        $crc = unpack('N', substr($bytes, $end - 4, 4))[1];
        if (crc32($type . substr($bytes, $offset + 8, $size)) !== $crc) {
            return "CRC invalide dans le chunk PNG {$type}";
        }
        $isFirst = false;
        $hasData = $hasData || $type === 'IDAT';
        $offset = $end;
        if ($type === 'IEND') {
            return match (true) {
                $offset !== $length => 'octets après le chunk IEND (le PNG doit se terminer exactement à IEND)',
                !$hasData => 'aucun chunk IDAT (pas de données image)',
                default => null,
            };
        }
    }

    return 'chunk IEND absent (PNG tronqué)';
}

/** JPEG : segments bien formés, au moins un SOS, fin exacte à EOI (FFD9), aucun octet ensuite. */
function jpeg_structure_problem(string $bytes): ?string
{
    $length = strlen($bytes);
    $offset = 2;
    $hasScan = false;
    while ($offset + 1 < $length) {
        if ($bytes[$offset] !== "\xFF") {
            return 'marqueur JPEG attendu';
        }
        $marker = ord($bytes[$offset + 1]);
        if ($marker === 0xFF) {
            $offset++;
        } elseif ($marker === 0xD9) {
            return match (true) {
                $offset + 2 !== $length => 'octets après EOI (le JPEG doit se terminer exactement à EOI FFD9)',
                !$hasScan => 'aucune donnée image (SOS absent)',
                default => null,
            };
        } elseif ($marker === 0x00) {
            return 'marqueur JPEG invalide (FF00)';
        } elseif ($marker === 0x01 || ($marker >= 0xD0 && $marker <= 0xD8)) {
            $offset += 2;
        } else {
            $size = $offset + 4 <= $length ? unpack('n', substr($bytes, $offset + 2, 2))[1] : 0;
            if ($size < 2 || $offset + 2 + $size > $length) {
                return 'segment JPEG tronqué ou invalide';
            }
            $offset += 2 + $size;
            if ($marker === 0xDA) {
                $hasScan = true;
                $offset = jpeg_next_marker($bytes, $offset);
                if ($offset === null) {
                    return 'EOI absent (JPEG tronqué)';
                }
            }
        }
    }

    return 'EOI absent (JPEG tronqué)';
}

/** Décalage du prochain marqueur après des données entropiques (hors FF00 et RSTn), ou null. */
function jpeg_next_marker(string $bytes, int $from): ?int
{
    return preg_match('/\xFF+[\x01-\xCF\xD8-\xFE]/', $bytes, $match, PREG_OFFSET_CAPTURE, $from) === 1 ? $match[0][1] : null;
}

/** WebP : taille RIFF + 8 égale à la taille du fichier, chunks bien formés, données image présentes. */
function webp_structure_problem(string $bytes): ?string
{
    $length = strlen($bytes);
    if ($length < 20 || unpack('V', substr($bytes, 4, 4))[1] + 8 !== $length) {
        return 'taille RIFF + 8 différente de la taille du fichier WebP';
    }
    $offset = 12;
    $hasImage = false;
    while ($offset + 8 <= $length) {
        $size = unpack('V', substr($bytes, $offset + 4, 4))[1];
        $end = $offset + 8 + $size;
        if ($end > $length) {
            return 'chunk WebP tronqué ou de taille invalide';
        }
        $hasImage = $hasImage || in_array(substr($bytes, $offset, 4), ['VP8 ', 'VP8L', 'ANMF'], true);
        $offset = $end + ($size & 1);
    }

    return match (true) {
        $offset !== $length && $offset !== $length + 1 => 'chunks WebP incohérents avec la taille du fichier',
        !$hasImage => 'aucune donnée image WebP (VP8, VP8L)',
        default => null,
    };
}
