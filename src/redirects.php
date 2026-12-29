<?php

declare(strict_types=1);

/**
 * Redirections permanentes des anciennes URL de l'application (autrefois sous gymleague.fr)
 * vers https://app.gymleague.fr. Source de vérité : redirects.php à la racine du projet.
 *
 * Chaque route produit un petit script PHP dans la sortie : nginx exécute déjà les chemins en .php,
 * un dossier (ex. « muscles/ ») reçoit un index.php. Destination fixe, seuls les paramètres listés
 * et conformes à leur motif sont transmis : aucune redirection ouverte.
 */

const REDIRECT_DESTINATION_HOST = 'https://app.gymleague.fr';
const REDIRECT_BLOG_HOST = 'https://gymleague.fr';
const REDIRECT_ROUTE_PATTERN = '~^[a-z0-9_]+(?:-[a-z0-9_]+)*(?:/[a-z0-9_]+(?:-[a-z0-9_]+)*)*(?:\.php|/)$~D';

/**
 * @param array{destination?: mixed, routes?: mixed} $redirects
 * @param array<string,string> $existingFiles fichiers déjà prévus dans la sortie
 * @return list<array>
 */
function redirect_errors(array $redirects, array $existingFiles, string $source): array
{
    $errors = [];
    if (($redirects['destination'] ?? null) !== REDIRECT_DESTINATION_HOST) {
        $errors[] = make_error($source, 'redirections', 'destination attendue : ' . REDIRECT_DESTINATION_HOST);
    }
    $routes = $redirects['routes'] ?? null;
    if (!is_array($routes)) {
        return [...$errors, make_error($source, 'redirections', 'clé « routes » absente ou invalide')];
    }
    $outputs = [];
    foreach ($routes as $from => $route) {
        $from = (string) $from;
        $target = redirect_output_path($from);
        if (isset($outputs[$target])) {
            $errors[] = make_error($source, 'redirections', "{$from} : doublon avec « {$outputs[$target]} » (même fichier produit)");
            continue;
        }
        $outputs[$target] = $from;
        if (preg_match(REDIRECT_ROUTE_PATTERN, $from) !== 1) {
            $errors[] = make_error($source, 'redirections', "chemin invalide : {$from}");
            continue;
        }
        $to = is_array($route) ? ($route['to'] ?? null) : null;
        if (!is_string($to) || preg_match('~^/[A-Za-z0-9_/.-]*$~D', $to) !== 1 || str_contains($to, '//') || str_contains($to, '..')) {
            $errors[] = make_error($source, 'redirections', "{$from} : destination « to » invalide (chemin absolu simple attendu)");
            continue;
        }
        if (!in_array($route['site'] ?? 'app', ['app', 'blog'], true)) {
            $errors[] = make_error($source, 'redirections', "{$from} : « site » vaut « app » ou « blog »");
        }
        foreach ((is_array($route['params'] ?? []) ? ($route['params'] ?? []) : []) as $name => $pattern) {
            if (preg_match('~^[a-z_]+$~D', (string) $name) !== 1 || !is_string($pattern) || @preg_match($pattern, '') === false) {
                $errors[] = make_error($source, 'redirections', "{$from} : paramètre « {$name} » ou motif invalide");
            }
        }
        if (isset($existingFiles[redirect_output_path($from)])) {
            $errors[] = make_error($source, 'redirections', "{$from} : collision avec le fichier produit « " . redirect_output_path($from) . ' »');
        }
    }

    return $errors;
}

/** Hôte de destination : l'application, ou le blog pour une route marquée « 'site' => 'blog' ». */
function redirect_host(array $route): string
{
    return ($route['site'] ?? 'app') === 'blog' ? REDIRECT_BLOG_HOST : REDIRECT_DESTINATION_HOST;
}

/** Chemin du script produit : « muscles/ » → muscles/index.php, « leaderboard.php » → leaderboard.php. */
function redirect_output_path(string $from): string
{
    return str_ends_with($from, '/') ? $from . 'index.php' : $from;
}

/**
 * @param array{routes: array<string,array{to:string,site?:string,params?:array<string,string>}>} $redirects
 * @return array<string,string> chemin de sortie => contenu
 */
function redirect_files(array $redirects): array
{
    $files = [];
    foreach ($redirects['routes'] as $from => $route) {
        $files[redirect_output_path((string) $from)] = redirect_stub(redirect_host($route) . $route['to'], $route['params'] ?? []);
    }
    ksort($files, SORT_STRING);

    return $files;
}

/** @param array<string,string> $params nom => motif PCRE de la valeur admise */
function redirect_stub(string $target, array $params): string
{
    $allowed = var_export($params, true);
    $url = var_export($target, true);

    return <<<PHP
        <?php

        declare(strict_types=1);

        // Redirection permanente générée par le build (redirects.php) : ne pas modifier à la main.
        \$method = \$_SERVER['REQUEST_METHOD'] ?? 'GET';
        if (\$method !== 'GET' && \$method !== 'HEAD') {
            header('Allow: GET, HEAD');
            http_response_code(405);
            exit;
        }
        \$query = [];
        foreach ({$allowed} as \$name => \$pattern) {
            \$value = \$_GET[\$name] ?? null;
            if (is_string(\$value) && preg_match(\$pattern, \$value) === 1) {
                \$query[\$name] = \$value;
            }
        }
        header('Location: ' . {$url} . (\$query === [] ? '' : '?' . http_build_query(\$query)), true, 301);
        header('Cache-Control: public, max-age=3600');
        exit;

        PHP;
}
