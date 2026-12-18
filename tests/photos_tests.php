<?php

declare(strict_types=1);

// Photos de l'accueil : registre photos/photos.php, recadrage, WebP sous budget, crédits.

const PHOTO_TEST_ENTRY = [
    'file' => 'hero.jpg',
    'alt' => 'Barre posée sur son support',
    'credit' => 'Jelmer Assink',
    'credit_url' => 'https://unsplash.com/photos/gzeTjGu3b_k',
];

/** Dossier photos temporaire : registre écrit tel quel et une source JPEG 1920x1280. */
function make_photos_dir(mixed $registry, ?string $jpeg = null): string
{
    $dir = make_temp_dir('photos');
    file_put_contents("{$dir}/hero.jpg", $jpeg ?? make_gd_image('jpg', 1920, 1280));
    file_put_contents("{$dir}/photos.php", '<?php return ' . var_export($registry, true) . ';');

    return $dir;
}

/** Erreurs d'un registre réduit à l'emplacement « hero », avec des champs remplacés. */
function photo_entry_errors(array $override, ?string $jpeg = null): array
{
    return collect_photos(make_photos_dir(['hero' => $override + PHOTO_TEST_ENTRY], $jpeg))['errors'];
}

function plan_with_photos(string $photosDir): array
{
    $paths = ['project' => PROJECT_DIR, 'content' => FIXTURE_SITE, 'static' => TEST_NO_STATIC_DIR, 'photos' => $photosDir];

    return plan_site($paths, test_config(), ['today' => TEST_TODAY]);
}

/** JPEG de bruit (incompressible), déterministe. */
function make_noise_jpeg(int $width, int $height): string
{
    $image = imagecreatetruecolor($width, $height);
    mt_srand(1234);
    for ($y = 0; $y < $height; $y++) {
        for ($x = 0; $x < $width; $x++) {
            imagesetpixel($image, $x, $y, mt_rand(0, 0xFFFFFF));
        }
    }
    mt_srand();
    ob_start();
    imagejpeg($image, null, 95);

    return (string) ob_get_clean();
}

test('photos : recadrage au centre, en largeur comme en hauteur', function (): void {
    assert_same([106, 0, 1707, 1280], photo_crop_box(1920, 1280, 4, 3));
    assert_same([0, 48, 1920, 1440], photo_crop_box(1920, 1536, 4, 3));
    assert_same([0, 0, 1600, 1200], photo_crop_box(1600, 1200, 4, 3));
});

test('photos : le recadrage garde le centre de l\'image', function (): void {
    $image = imagecreatetruecolor(1920, 1280);
    imagefilledrectangle($image, 0, 0, 105, 1279, 0xFF0000);
    imagefilledrectangle($image, 106, 0, 1812, 1279, 0x00FF00);
    imagefilledrectangle($image, 1813, 0, 1919, 1279, 0xFF0000);
    ob_start();
    imagejpeg($image, null, 95);
    $result = collect_photos(make_photos_dir(['hero' => PHOTO_TEST_ENTRY], (string) ob_get_clean()));
    $output = imagecreatefromstring($result['files']['assets/photos/hero-640.webp']);
    foreach ([2, 637] as $x) {
        $color = imagecolorsforindex($output, imagecolorat($output, $x, 240));
        assert_true($color['green'] > 200 && $color['red'] < 60, "bord {$x} hors du centre");
    }
});

test('photos : deux largeurs WebP sous budget et données pour le gabarit', function (): void {
    $result = collect_photos(make_photos_dir(['hero' => PHOTO_TEST_ENTRY]));
    assert_no_errors($result['errors']);
    assert_same(['assets/photos/hero-640.webp', 'assets/photos/hero-1280.webp'], array_keys($result['files']));
    foreach ([640 => 480, 1280 => 960] as $width => $height) {
        $bytes = $result['files']["assets/photos/hero-{$width}.webp"];
        $info = getimagesizefromstring($bytes);
        assert_same([$width, $height, IMAGETYPE_WEBP], [$info[0], $info[1], $info[2]]);
        assert_true(strlen($bytes) <= PHOTO_SLOTS['hero'][$width], "budget {$width}");
    }
    $photo = $result['photos']['hero'];
    assert_contains('/assets/photos/hero-1280.webp?v=', $photo['src']);
    assert_contains('-640.webp?v=', $photo['srcset']);
    assert_contains(' 640w, /assets/photos/hero-1280.webp', $photo['srcset']);
    assert_same([1280, 960], [$photo['width'], $photo['height']]);
    assert_same(PHOTO_TEST_ENTRY['credit_url'], $photo['credit_url']);
    assert_same(PHOTO_TEST_ENTRY['alt'], $photo['alt']);
});

test('photos : aucune métadonnée EXIF dans la sortie', function (): void {
    $exif = "Exif\0\0MM\0*\0\0\0\x08\0\0GPS-SECRET";
    $jpeg = make_gd_image('jpg', 1920, 1280);
    $tagged = substr($jpeg, 0, 2) . "\xFF\xE1" . pack('n', strlen($exif) + 2) . $exif . substr($jpeg, 2);
    $result = collect_photos(make_photos_dir(['hero' => PHOTO_TEST_ENTRY], $tagged));
    assert_no_errors($result['errors']);
    foreach ($result['files'] as $bytes) {
        foreach (['Exif', 'EXIF', 'XMP ', 'ICCP', 'GPS-SECRET'] as $marker) {
            assert_not_contains($marker, $bytes);
        }
    }
});

test('photos : encodage déterministe', function (): void {
    $jpeg = make_gd_image('jpg', 1920, 1280);
    assert_same(photo_encode_variants($jpeg, PHOTO_SLOTS['hero']), photo_encode_variants($jpeg, PHOTO_SLOTS['hero']));
});

test('photos : la qualité baisse par paliers, erreur si le budget est impossible', function (): void {
    $image = imagecreatefromstring(make_noise_jpeg(200, 150));
    $best = (string) photo_webp_within($image, 1_000_000);
    $reduced = photo_webp_within($image, strlen($best) - 1);
    assert_true($reduced !== null && strlen($reduced) < strlen($best), 'palier inférieur');
    assert_true(photo_webp_within($image, 100) === null, 'budget impossible');
    $slots = ['hero' => [640 => 200]];
    $result = collect_photos(make_photos_dir(['hero' => PHOTO_TEST_ENTRY]), $slots);
    assert_has_error($result['errors'], 'budget');
    assert_same([], $result['files']);
    assert_same([], $result['photos']);
});

test('photos : registre absent, aucune photo et aucune erreur', function (): void {
    foreach ([make_temp_dir('sans-photos'), make_temp_dir('sans-photos') . '/absent'] as $dir) {
        assert_same(['files' => [], 'errors' => [], 'photos' => []], collect_photos($dir));
    }
});

test('photos : registre mal formé', function (): void {
    assert_has_error(collect_photos(make_photos_dir('texte'))['errors'], 'tableau');
    assert_has_error(collect_photos(make_photos_dir(['inconnu' => PHOTO_TEST_ENTRY]))['errors'], 'emplacement inconnu');
    assert_has_error(collect_photos(make_photos_dir(['hero' => 'hero.jpg']))['errors'], 'tableau');
    $dir = make_photos_dir([]);
    file_put_contents("{$dir}/photos.php", '<?php return [');
    assert_has_error(collect_photos($dir)['errors'], 'illisible');
});

test('photos : champs obligatoires, texte non vide et sans caractère caché', function (): void {
    foreach (['file', 'alt', 'credit', 'credit_url'] as $field) {
        foreach (['', '   ', null, 12, "a\u{200B}b"] as $bad) {
            assert_has_error(photo_entry_errors([$field => $bad]), "hero.{$field}");
        }
    }
});

test('photos : credit_url https sur unsplash.com ou pexels.com seulement', function (): void {
    foreach (['https://unsplash.com', 'https://www.unsplash.com/@a', 'https://pexels.com/photo/x-1/', 'https://www.pexels.com/@b'] as $url) {
        assert_true(photo_credit_url_is_valid($url), $url);
    }
    $refused = [
        'http://unsplash.com/x', 'https://evil.com/unsplash.com', 'https://unsplash.com.evil.com/x', 'https://images.unsplash.com/x',
        'https://unsplash.com@evil.com/x', 'https://user@unsplash.com/x', 'https://unsplash.com:8443/x', 'https://unsplash.com\\@evil.com',
        'javascript:alert(1)', '//unsplash.com/x', "https://unsplash.com/x\n", 'https://unsplash.com/a b', 'https://UNSPLASH.com.evil/x',
    ];
    foreach ($refused as $url) {
        assert_true(!photo_credit_url_is_valid($url), $url);
    }
    assert_has_error(photo_entry_errors(['credit_url' => 'https://evil.com/x']), 'unsplash.com');
});

test('photos : nom de fichier sans chemin, extension JPEG', function (): void {
    foreach (['../hero.jpg', '/etc/hero.jpg', 'sous/hero.jpg', '.hero.jpg', 'hero.png', 'hero.jpg.php', "hero.jpg\n"] as $name) {
        assert_has_error(photo_entry_errors(['file' => $name]), 'nom de fichier');
    }
    assert_has_error(photo_entry_errors(['file' => 'absent.jpg']), 'introuvable');
});

test('photos : liens symboliques refusés (source, registre, dossier)', function (): void {
    $dir = make_photos_dir(['hero' => ['file' => 'lien.jpg'] + PHOTO_TEST_ENTRY]);
    symlink("{$dir}/hero.jpg", "{$dir}/lien.jpg");
    assert_has_error(collect_photos($dir)['errors'], 'lien symbolique');

    $real = make_photos_dir(['hero' => PHOTO_TEST_ENTRY]);
    $other = make_temp_dir('photos-lien');
    symlink("{$real}/photos.php", "{$other}/photos.php");
    assert_has_error(collect_photos($other)['errors'], 'lien symbolique');
    symlink($real, "{$other}/dossier");
    assert_has_error(collect_photos("{$other}/dossier")['errors'], 'lien symbolique');
});

test('photos : type réel vérifié et dimensions bornées', function (): void {
    assert_has_error(photo_entry_errors([], make_gd_image('png', 1920, 1280)), 'JPEG');
    assert_has_error(photo_entry_errors([], 'pas une image'), 'JPEG');
    assert_has_error(photo_entry_errors([], make_gd_image('jpg', 1200, 900)), 'trop petite');
    assert_has_error(photo_entry_errors([], make_fake_jpeg(5000, 3000)), 'hors limites');
    assert_has_error(photo_entry_errors([], make_fake_jpeg(1920, 1280)), 'illisible');
});

test('photos : publiées, au manifeste et affichées avec leurs crédits', function (): void {
    $plan = plan_with_photos(make_photos_dir(['hero' => PHOTO_TEST_ENTRY]));
    assert_no_errors($plan['errors']);
    assert_true(isset($plan['files']['assets/photos/hero-640.webp'], $plan['files']['assets/photos/hero-1280.webp']), 'fichiers');
    assert_contains('assets/photos/hero-640.webp', $plan['files']['manifest.json']);
    $home = plan_dom($plan);
    $image = $home->querySelector('.hero-media img.hero-photo');
    assert_true($image !== null, 'photo du hero');
    assert_same(PHOTO_TEST_ENTRY['alt'], $image->getAttribute('alt'));
    assert_true($home->querySelector('.credits a[href="' . PHOTO_TEST_ENTRY['credit_url'] . '"]') !== null, 'crédit');
    $out = make_temp_dir('photos-dist') . '/dist';
    write_site($plan['files'], $out);
});

test('photos : une erreur de registre bloque la construction', function (): void {
    $plan = plan_with_photos(make_photos_dir(['hero' => ['credit_url' => 'https://evil.com/x'] + PHOTO_TEST_ENTRY]));
    assert_same([], $plan['files']);
    assert_has_error($plan['errors'], 'hero.credit_url');
});

test('photos : le registre du projet est complet et valide', function (): void {
    $result = collect_photos(PROJECT_DIR . '/photos');
    assert_no_errors($result['errors']);
    assert_same(array_keys(PHOTO_SLOTS), array_keys($result['photos']));
    assert_same(12, count($result['files']));
    assert_true(array_diff(array_keys(test_config()['rubriques']), array_keys(PHOTO_SLOTS)) === [], 'rubriques couvertes');
});
