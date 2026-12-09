<?php

declare(strict_types=1);

// Outils interactifs : le corps d'un article ne contient qu'un marqueur <div data-outil="ID"></div>.
// Le marqueur est validé ici, remplacé par un jeton à la transformation, puis par le gabarit
// templates/outils/ID.php au rendu. Le gabarit, le script et le style viennent uniquement de fichiers
// du projet : jamais du contenu de l'article.

const MAX_TOOLS_PER_ARTICLE = 3;
const TOOL_ID_PATTERN = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/D';
const TOOL_MARKER_OPEN_PATTERN = '/^<div data-outil="([^"]*)">$/D';
// Jeton laissé par transform_body : \x01 est un caractère de contrôle refusé dans tout corps validé,
// il ne peut donc jamais provenir de l'article.
const TOOL_TOKEN_PATTERN = "/\x01outil:([a-z0-9-]+)\x01/";
const TOOL_STYLESHEET = 'assets/outils/outils.css';

/**
 * Relève les marqueurs d'outils d'un corps déjà scanné.
 *
 * @param list<array> $tags Résultat de scan_tags
 * @param list<string> $allowedIds Identifiants admis (clés de config « outils »)
 * @return array{tools: list<array{id: string, offset: int}>, problems: list<array>, skip: array<int, true>}
 */
function collect_tool_markers(array $tags, array $allowedIds): array
{
    $tools = [];
    $problems = [];
    $skip = [];
    $stack = [];
    $seen = [];
    foreach ($tags as $index => $tag) {
        if (isset($skip[$index])) {
            continue;
        }
        if ($tag['name'] === 'div' && !$tag['closing'] && array_key_exists('data-outil', $tag['attrs'])) {
            $skip[$index] = true;
            if (closes_marker_at_once($tag, $tags[$index + 1] ?? null)) {
                // Le </div> qui appartient au marqueur est consommé avec lui : tout autre </div> est une erreur.
                $skip[$index + 1] = true;
            }
            $reasons = tool_marker_reasons($tag, $tags[$index + 1] ?? null, $stack, $allowedIds);
            $id = $tag['attrs']['data-outil'];
            if ($reasons === []) {
                $reasons = tool_quota_reasons($id, $seen, count($tools));
            }
            foreach ($reasons as $reason) {
                $problems[] = make_problem($tag['offset'], $reason);
            }
            if ($reasons === []) {
                $tools[] = ['id' => $id, 'offset' => $tag['offset']];
                $seen[$id] = true;
            }
            continue;
        }
        $stack = update_open_stack($stack, $tag);
    }

    return ['tools' => $tools, 'problems' => $problems, 'skip' => $skip];
}

/** Vrai si la balise suivante est exactement « </div> », collée au marqueur d'ouverture. */
function closes_marker_at_once(array $open, ?array $next): bool
{
    return $next !== null && $next['name'] === 'div' && $next['closing'] && $next['raw'] === '</div>'
        && $next['offset'] === $open['offset'] + strlen($open['raw']);
}

/** Pile des balises ouvertes (balises admises, hors balises vides et auto-fermées). */
function update_open_stack(array $stack, array $tag): array
{
    if (!is_container_open($tag)) {
        return $stack;
    }
    if (!$tag['closing']) {
        return [...$stack, $tag['name']];
    }

    return ($stack !== [] && end($stack) === $tag['name']) ? array_slice($stack, 0, -1) : $stack;
}

/** @return list<string> */
function tool_marker_reasons(array $tag, ?array $next, array $stack, array $allowedIds): array
{
    $id = $tag['attrs']['data-outil'];
    $format = 'écrire exactement <div data-outil="ID"></div> (un seul attribut, guillemets doubles, aucun contenu)';
    if (count($tag['attrs']) !== 1 || $tag['duplicates'] !== [] || preg_match(TOOL_MARKER_OPEN_PATTERN, $tag['raw']) !== 1) {
        return ["marqueur d'outil invalide : {$format}"];
    }
    if (!in_array($id, $allowedIds, true)) {
        $available = $allowedIds === [] ? 'aucun outil n\'est disponible ici' : 'outils disponibles : ' . implode(', ', $allowedIds);

        return ["outil « {$id} » inconnu ({$available})"];
    }
    if (!closes_marker_at_once($tag, $next)) {
        return ["marqueur d'outil « {$id} » : <div> doit être vide et fermé aussitôt par </div> ({$format})"];
    }
    if ($stack !== []) {
        return ["marqueur d'outil « {$id} » placé dans <" . end($stack) . '> : le mettre entre deux blocs'];
    }

    return [];
}

/** @return list<string> */
function tool_quota_reasons(string $id, array $seen, int $count): array
{
    if (isset($seen[$id])) {
        return ["outil « {$id} » déjà placé dans cet article (un seul exemplaire par outil)"];
    }
    if ($count >= MAX_TOOLS_PER_ARTICLE) {
        return ["trop d'outils (maximum " . MAX_TOOLS_PER_ARTICLE . ' par article)'];
    }

    return [];
}

/** Jeton qui remplace un marqueur validé dans le corps transformé. */
function tool_token(string $id): string
{
    if (preg_match(TOOL_ID_PATTERN, $id) !== 1) {
        throw new RuntimeException("Identifiant d'outil invalide : {$id}");
    }

    return "\x01outil:{$id}\x01";
}

/** Remplace chaque jeton par le gabarit de confiance de l'outil (jamais par du texte de l'article). */
function inject_tools(string $html, array $config, array $env): string
{
    $result = preg_replace_callback(TOOL_TOKEN_PATTERN, static function (array $match) use ($config, $env): string {
        $id = $match[1];
        $label = $config['outils'][$id] ?? null;
        if (!is_string($label)) {
            throw new RuntimeException("Outil non déclaré dans config.php : {$id}");
        }

        return rtrim(render_template($env['templates'], 'outils/' . $id, ['id' => $id, 'label' => $label])) . "\n";
    }, $html);
    if ($result === null) {
        throw new RuntimeException('Injection des outils impossible : ' . preg_last_error_msg());
    }

    return $result;
}

/**
 * Chemins d'assets à charger pour une liste d'outils : feuille de style puis un script par outil.
 *
 * @param list<string> $toolIds
 * @return array{styles: list<string>, scripts: list<string>}
 */
function tool_page_assets(array $toolIds): array
{
    if ($toolIds === []) {
        return ['styles' => [], 'scripts' => []];
    }

    return [
        'styles' => [TOOL_STYLESHEET],
        'scripts' => array_map(static fn(string $id): string => "assets/outils/{$id}.js", $toolIds),
    ];
}

/** Chaque outil déclaré doit avoir son gabarit, son script et son module de calcul. @return list<array> */
function tool_files_errors(string $projectDir, array $outils): array
{
    $errors = [];
    foreach (array_keys($outils) as $id) {
        foreach (["templates/outils/{$id}.php", "assets/outils/{$id}.js", "assets/outils/lib/{$id}-calc.js"] as $file) {
            if (!is_file($projectDir . '/' . $file)) {
                $errors[] = make_error($projectDir . '/' . $file, 'fichier', "{$file} absent (obligatoire pour l'outil « {$id} »)");
            }
        }
    }

    return $errors;
}
