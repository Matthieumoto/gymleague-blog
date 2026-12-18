<?php

declare(strict_types=1);

/** Vérifie config.php. @return list<array> */
function validate_config(array $config, string $file): array
{
    $reasons = [];
    foreach (['base_url', 'site_name', 'author', 'lang', 'locale', 'tagline', 'description', 'home_intro'] as $key) {
        if (!isset($config[$key]) || !is_string($config[$key]) || trim($config[$key]) === '') {
            $reasons[$key] = 'valeur texte obligatoire';
        }
    }
    if (!isset($reasons['base_url']) && preg_match('~^https://[^/\s]+$~D', $config['base_url']) !== 1) {
        $reasons['base_url'] = 'doit être une URL https:// sans slash final (ex. https://gymleague.fr)';
    }
    if (isset($config['indexnow_key']) && (!is_string($config['indexnow_key']) || !indexnow_key_valid($config['indexnow_key']))) {
        $reasons['indexnow_key'] = 'clé de 8 à 128 caractères (lettres, chiffres, tirets)';
    }
    foreach (['words_per_minute', 'latest_count', 'related_count', 'blog_page_size'] as $key) {
        if (!isset($config[$key]) || !is_int($config[$key]) || $config[$key] < 1) {
            $reasons[$key] = 'entier positif obligatoire';
        }
    }
    $errors = array_map(
        static fn(string $key): array => make_error($file, $key, $reasons[$key]),
        array_keys($reasons)
    );

    return [
        ...$errors,
        ...validate_config_rubriques($config, $file),
        ...validate_config_footer($config, $file),
        ...validate_config_outils($config, $file),
        ...validate_config_domains($config, $file),
    ];
}

function validate_config_rubriques(array $config, string $file): array
{
    $rubriques = $config['rubriques'] ?? null;
    if (!is_array($rubriques) || $rubriques === []) {
        return [make_error($file, 'rubriques', 'au moins une rubrique est obligatoire')];
    }
    $errors = [];
    foreach ($rubriques as $key => $rubrique) {
        if (preg_match(SLUG_PATTERN, (string) $key) !== 1) {
            $errors[] = make_error($file, "rubriques.{$key}", 'clé invalide (slug attendu)');
        }
        foreach (['label', 'description'] as $field) {
            if (!isset($rubrique[$field]) || trim((string) $rubrique[$field]) === '') {
                $errors[] = make_error($file, "rubriques.{$key}.{$field}", 'valeur obligatoire');
            }
        }
    }

    return $errors;
}

function validate_config_footer(array $config, string $file): array
{
    $pages = $config['footer_pages'] ?? null;
    if (!is_array($pages)) {
        return [make_error($file, 'footer_pages', 'tableau slug => libellé obligatoire')];
    }
    $errors = [];
    foreach ($pages as $slug => $label) {
        if (preg_match(SLUG_PATTERN, (string) $slug) !== 1 || !is_string($label) || trim($label) === '') {
            $errors[] = make_error($file, "footer_pages.{$slug}", 'slug valide et libellé non vide obligatoires');
        }
    }

    return $errors;
}

/** outils (facultatif) : identifiant (slug) => libellé non vide. */
function validate_config_outils(array $config, string $file): array
{
    $outils = $config['outils'] ?? [];
    if (!is_array($outils)) {
        return [make_error($file, 'outils', 'tableau identifiant => libellé attendu')];
    }
    $errors = [];
    foreach ($outils as $id => $label) {
        if (preg_match(TOOL_ID_PATTERN, (string) $id) !== 1 || !is_string($label) || trim($label) === '') {
            $errors[] = make_error($file, "outils.{$id}", 'identifiant (slug) et libellé texte non vide obligatoires');
        }
    }

    return $errors;
}

/** trusted_source_domains (obligatoire) et reviewed_domains (facultatif, vide par défaut) : listes de domaines en minuscules, IDN en punycode. */
function validate_config_domains(array $config, string $file): array
{
    $errors = [];
    foreach (['trusted_source_domains' => true, 'reviewed_domains' => false] as $key => $required) {
        $domains = $config[$key] ?? ($required ? null : []);
        if (!is_array($domains)) {
            $errors[] = make_error($file, $key, 'liste de domaines obligatoire');
            continue;
        }
        foreach ($domains as $domain) {
            if (!is_string($domain) || preg_match(CONFIG_DOMAIN_PATTERN, $domain) !== 1) {
                $errors[] = make_error($file, $key, 'domaine invalide (minuscules, ex. who.int ; IDN en punycode xn--) : ' . json_encode($domain));
            }
        }
    }

    return $errors;
}
