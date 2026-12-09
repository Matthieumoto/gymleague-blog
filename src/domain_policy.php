<?php

declare(strict_types=1);

// Politique des domaines externes : tout lien http(s) doit viser un domaine de trusted_source_domains
// (config.php) ou de reviewed_domains (domaines approuvés par un humain). Les hôtes non ASCII (IDN,
// homographes) sont refusés : seule la forme punycode (xn--…), écrite telle quelle dans le lien et
// listée dans reviewed_domains, est admise.

const DOMAIN_LABEL_PATTERN = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const HOST_PATTERN = '/^(?:' . DOMAIN_LABEL_PATTERN . '\.)*' . DOMAIN_LABEL_PATTERN . '$/D';
const CONFIG_DOMAIN_PATTERN = '/^(?:' . DOMAIN_LABEL_PATTERN . '\.)+(?:[a-z]{2,}|xn--[a-z0-9-]+)$/D';
const MAX_HOST_LENGTH = 253;
const DOMAIN_FIELD = 'liens externes (domaine)';
// Règles de chemin par domaine (sous-domaines inclus) : un lien vers ce domaine n'est admis que si son chemin
// correspond. doi.org ne sert qu'à résoudre un DOI (/10.XXXX/identifiant), pas à héberger d'autres pages.
const DOMAIN_PATH_RULES = [
    'doi.org' => ['pattern' => '~^/10\.\d{4,9}/\S+$~D', 'expected' => 'un DOI (/10.XXXX/identifiant)'],
];

/** Domaines acceptés : trusted_source_domains puis reviewed_domains (liste vide par défaut). @return list<string> */
function allowed_domains(array $config): array
{
    return [...($config['trusted_source_domains'] ?? []), ...($config['reviewed_domains'] ?? [])];
}

/** Vrai si l'hôte (déjà en minuscules, sans point final) est un domaine listé ou l'un de ses sous-domaines. */
function host_is_allowed(string $host, array $domains): bool
{
    foreach ($domains as $domain) {
        if ($host === $domain || str_ends_with($host, '.' . $domain)) {
            return true;
        }
    }

    return false;
}

/**
 * Nature du problème d'un hôte : 'unreadable', 'non_ascii', 'invalid' (jamais rétrogradés), 'unknown'
 * (domaine non listé) ou null (hôte accepté).
 */
function host_problem_kind(string $host, array $domains): ?string
{
    return match (true) {
        $host === '' => 'unreadable',
        preg_match('/[^\x00-\x7f]/', $host) === 1 => 'non_ascii',
        strlen($host) > MAX_HOST_LENGTH || preg_match(HOST_PATTERN, $host) !== 1 => 'invalid',
        !host_is_allowed($host, $domains) => 'unknown',
        default => null,
    };
}

/** Chemin d'un lien externe (entités décodées, espaces retirés comme pour link_host), « / » si absent. */
function link_path(string $href): string
{
    $decoded = html_entity_decode($href, ENT_QUOTES | ENT_HTML5, 'UTF-8');
    $path = parse_url(preg_replace('/[\x00-\x20\x7f]+/', '', $decoded) ?? '', PHP_URL_PATH);

    return is_string($path) && $path !== '' ? $path : '/';
}

/** Vrai si le chemin contient un segment « . » ou « .. » (même encodé) : le navigateur le normaliserait. */
function path_has_dot_segment(string $path): bool
{
    foreach (explode('/', $path) as $segment) {
        if (in_array(rawurldecode($segment), ['.', '..'], true)) {
            return true;
        }
    }

    return false;
}

/** Raison de refus si le chemin du lien viole la règle de son domaine, sinon null. */
function path_rule_problem(string $host, string $href): ?string
{
    foreach (DOMAIN_PATH_RULES as $domain => $rule) {
        if (!host_is_allowed($host, [$domain])) {
            continue;
        }
        $path = link_path($href);
        if (preg_match($rule['pattern'], $path) !== 1 || path_has_dot_segment($path)) {
            return "lien « {$href} » refusé : sur {$domain}, le chemin doit être {$rule['expected']}";
        }
    }

    return null;
}

/**
 * Contrôle les domaines de tous les liens externes d'un corps (texte et <ol class="sources">).
 * Hôtes illisibles, non ASCII ou invalides : toujours des erreurs. Domaines non listés : erreurs,
 * ou un seul avertissement si $allowUntrusted (--allow-untrusted-domains). Chemin contraire à la règle
 * de son domaine (DOMAIN_PATH_RULES) : toujours une erreur, pour chaque lien.
 *
 * @param list<array> $tags Résultat de scan_tags du corps
 * @return array{errors: list<array>, warnings: list<string>}
 */
function external_domain_findings(array $tags, array $config, bool $allowUntrusted, string $file): array
{
    $domains = allowed_domains($config);
    $errors = [];
    $unknown = [];
    $reported = [];
    foreach (external_link_tags($tags) as $link) {
        $host = link_host($link['href']);
        $kind = host_problem_kind($host, $domains);
        if ($kind === null) {
            $pathProblem = path_rule_problem($host, $link['href']);
            if ($pathProblem !== null) {
                $errors[] = make_error($file, DOMAIN_FIELD, $pathProblem);
            }
            continue;
        }
        if ($host !== '' && isset($reported[$host])) {
            continue;
        }
        $reported[$host] = true;
        if ($kind === 'unknown') {
            $unknown[] = $host;
        } else {
            $errors[] = make_error($file, DOMAIN_FIELD, host_problem_reason($kind, $host, $link['href']));
        }
    }
    sort($unknown, SORT_STRING);

    return unknown_domain_findings($unknown, $allowUntrusted, $file, $errors);
}

/** @param list<string> $unknown @param list<array> $errors @return array{errors: list<array>, warnings: list<string>} */
function unknown_domain_findings(array $unknown, bool $allowUntrusted, string $file, array $errors): array
{
    if ($unknown === []) {
        return ['errors' => $errors, 'warnings' => []];
    }
    if ($allowUntrusted) {
        return ['errors' => $errors, 'warnings' => [$file . ' : domaines externes hors de trusted_source_domains et de reviewed_domains (--allow-untrusted-domains) : ' . implode(', ', $unknown)]];
    }
    foreach ($unknown as $host) {
        $errors[] = make_error($file, DOMAIN_FIELD, "domaine « {$host} » absent de trusted_source_domains et de reviewed_domains : relecture humaine requise, puis l'ajouter à reviewed_domains (config.php), ou --allow-untrusted-domains pour un aperçu");
    }

    return ['errors' => $errors, 'warnings' => []];
}

function host_problem_reason(string $kind, string $host, string $href): string
{
    return match ($kind) {
        'unreadable' => "hôte illisible dans le lien « {$href} »",
        'non_ascii' => "hôte « {$host} » non ASCII (IDN ou homographe) refusé : écrire le lien avec la forme punycode (xn--…) et la lister dans reviewed_domains après relecture humaine",
        default => "hôte « {$host} » invalide (lettres minuscules, chiffres, tirets et points seulement)",
    };
}
