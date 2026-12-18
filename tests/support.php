<?php

declare(strict_types=1);

// Aides de test : images minimales, copie des fixtures, articles valides, dossiers temporaires.

const TEST_TODAY = '2026-12-08';
const TEST_SITE_HOST = 'gymleague.fr';
// Dossier static/ inexistant : les tests de plan ne dépendent pas du vrai static/ du projet (le jeu y évolue).
const TEST_NO_STATIC_DIR = __DIR__ . '/fixtures/no-static';
const PAGE_DESCRIPTION = 'Page de test : description de cent vingt à cent soixante caractères, utilisée par les tests automatiques du générateur de site statique Gym League.';
const FILLER_SENTENCE = "Cette phrase de remplissage décrit un principe d'entraînement simple, répétable et mesurable, afin que le texte de test dépasse le seuil minimal de longueur imposé aux articles. ";

/** PNG valide de $width x $height pixels (en-tête réel, données compressées minuscules). */
function make_png(int $width, int $height): string
{
    $chunk = static fn(string $type, string $data): string => pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
    $rows = str_repeat("\0" . str_repeat("\x07\x07\x07", $width), $height);

    return "\x89PNG\r\n\x1a\n" . $chunk('IHDR', pack('NNCCCCC', $width, $height, 8, 2, 0, 0, 0))
        . $chunk('IDAT', gzcompress($rows) ?: '') . $chunk('IEND', '');
}

/** JPEG minimal à structure stricte valide (SOI, APP0, SOF0, SOS + données, EOI) : non décodable par GD. */
function make_fake_jpeg(int $width, int $height): string
{
    return "\xFF\xD8\xFF\xE0" . pack('n', 16) . "JFIF\0\x01\x01\0" . pack('nn', 1, 1) . "\0\0"
        . "\xFF\xC0" . pack('n', 17) . "\x08" . pack('nn', $height, $width) . "\x03\x01\x22\x00\x02\x11\x01\x03\x11\x01"
        . "\xFF\xDA" . pack('n', 12) . "\x03\x01\x00\x02\x11\x03\x11\x00\x3f\x00" . str_repeat("\x12\x34", 8)
        . "\xFF\xD9";
}

/** WebP minimal (conteneur RIFF + chunk VP8L à en-tête valide) : non décodable par GD. */
function make_fake_webp(int $width, int $height): string
{
    $lossless = "\x2f" . pack('V', ($width - 1) | (($height - 1) << 14)) . str_repeat("\x11", 40);
    $payload = 'WEBP' . 'VP8L' . pack('V', strlen($lossless)) . $lossless;

    return 'RIFF' . pack('V', strlen($payload)) . $payload;
}

/** Image réelle encodée par GD (extension png, jpg ou webp). */
function make_gd_image(string $extension, int $width, int $height): string
{
    $image = imagecreatetruecolor($width, $height);
    imagefilledrectangle($image, 0, 0, $width - 1, $height - 1, 0x336699);
    ob_start();
    match ($extension) {
        'png' => imagepng($image),
        'jpg' => imagejpeg($image, null, 85),
        'webp' => imagewebp($image, null, 85),
    };

    return (string) ob_get_clean();
}

function gd_can_encode(string $extension): bool
{
    return match ($extension) {
        'png' => function_exists('imagepng'),
        'jpg' => function_exists('imagejpeg'),
        'webp' => function_exists('imagewebp'),
        default => false,
    };
}

/** JPEG décodable si GD est disponible, sinon JPEG à structure stricte. */
function make_jpeg(int $width, int $height): string
{
    return gd_can_encode('jpg') ? make_gd_image('jpg', $width, $height) : make_fake_jpeg($width, $height);
}

/** WebP décodable si GD est disponible, sinon WebP à structure stricte. */
function make_webp(int $width, int $height): string
{
    return gd_can_encode('webp') ? make_gd_image('webp', $width, $height) : make_fake_webp($width, $height);
}

function copy_tree(string $source, string $destination): void
{
    mkdir($destination, 0775, true);
    foreach (list_entries($source) as $name) {
        is_dir("{$source}/{$name}")
            ? copy_tree("{$source}/{$name}", "{$destination}/{$name}")
            : copy("{$source}/{$name}", "{$destination}/{$name}");
    }
}

/** Copie modifiable du contenu de fixtures valide ; retourne le dossier content/ de la copie. */
function fixture_copy(string $label = 'fixture'): string
{
    $content = make_temp_dir($label) . '/content';
    copy_tree(FIXTURE_SITE, $content);

    return $content;
}

/** Plan du site pour un dossier de contenu, avec l'horloge de test. */
function plan_content(string $content, array $options = []): array
{
    return plan_site(['project' => PROJECT_DIR, 'content' => $content, 'static' => TEST_NO_STATIC_DIR], test_config(), $options + ['today' => TEST_TODAY]);
}

/** Section FAQ valide (3 questions) : obligatoire dans tout article de la rédaction. */
function valid_faq(): string
{
    $answer = 'Voici une réponse de test claire et directe, assez longue pour dépasser le minimum de quinze mots exigé par le générateur.';

    return "<h2 id=\"faq\">Questions fréquentes</h2>\n<h3>Première question de test ?</h3>\n<p>{$answer}</p>\n"
        . "<h3>Deuxième question de test ?</h3>\n<p>{$answer}</p>\n<h3>Troisième question de test ?</h3>\n<p>{$answer}</p>\n";
}

/** Corps d'article valide : intertitre, 300+ mots, FAQ, deux sources. */
function valid_body(string $extra = ''): string
{
    return "<h2>Repères</h2>\n" . str_repeat('<p>' . FILLER_SENTENCE . "</p>\n", 13) . $extra . valid_faq()
        . "<h2>Sources</h2>\n<ol class=\"sources\"><li><a href=\"https://doi.org/10.1000/a\">Source A</a></li>"
        . "<li><a href=\"https://doi.org/10.1000/b\">Source B</a></li></ol>\n";
}

/** Fichier article complet (front matter + corps). */
function article_text(array $meta = [], ?string $body = null): string
{
    $meta += [
        'title' => 'Article de test',
        'description' => 'Description de test, unique, assez longue pour respecter la plage de cent vingt à cent soixante caractères exigée par le générateur de site statique.',
        'date' => '2026-12-01',
        'image' => 'couverture.svg',
        'image_alt' => 'Couverture de test',
    ];
    $lines = array_map(static fn(string $key, string $value): string => "{$key}: {$value}", array_keys($meta), $meta);

    return "---\n" . implode("\n", $lines) . "\n---\n" . ($body ?? valid_body());
}

/** Écrit un article valide (avec couverture SVG 16/9) dans une copie de contenu. */
function write_test_article(string $content, string $slug, string $text, string $rubrique = 'fitness'): void
{
    make_directory("{$content}/articles/{$rubrique}");
    make_directory("{$content}/images/{$slug}");
    file_put_contents("{$content}/articles/{$rubrique}/{$slug}.html", $text);
    copy(FIXTURE_SITE . '/images/squat-technique/couverture.svg', "{$content}/images/{$slug}/couverture.svg");
}

/** Dossier temporaire dans le dossier temporaire système (nettoyé en fin de run). */
function make_system_temp_dir(string $label): string
{
    $dir = rtrim((string) realpath(sys_get_temp_dir()), '/') . '/gymleague-test-' . $label . '-' . bin2hex(random_bytes(4));
    mkdir($dir, 0775, true);
    system_temp_registry($dir);

    return $dir;
}

/** @return list<string> */
function system_temp_registry(?string $add = null): array
{
    static $dirs = [];
    if ($add !== null) {
        $dirs[] = $add;
    }

    return $dirs;
}

function cleanup_system_temp_dirs(): void
{
    foreach (system_temp_registry() as $dir) {
        remove_tree_under($dir, dirname($dir));
    }
}

/** Erreurs d'un contenu modifié : liste vide si le contenu est valide. */
function content_errors(string $content, array $options = []): array
{
    return plan_content($content, $options)['errors'];
}
