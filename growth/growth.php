<?php

declare(strict_types=1);

/**
 * Suivi de prospection Gym League. Aucun envoi : le programme prépare, l'humain valide et envoie.
 *
 * Usage : php growth/growth.php <commande> [args]
 *   import-cdf            importe growth/data/cdf_raw.json (API clubsdeforce.fr) ; dédoublonne
 *   add <url> <nom> <type> [source]   ajoute un prospect à la main (club|asso|coach|blog|media|edu|annuaire)
 *   enrich [--limit=N]    explore les sites (robots.txt, ~1 req/s) et qualifie
 *   list [statut]         tableau trié par score
 *   draft <domaine>       génère le brouillon (refusé si opposition, sans contact pro ou sans observation)
 *   queue                 file de validation humaine (brouillons à relire)
 *   approve <domaine>     validation humaine du brouillon
 *   sent <domaine>        enregistre un envoi fait à la main (exige une validation)
 *   followup <domaine>    enregistre l'unique relance (10 jours minimum)
 *   reply <domaine> <repondu|refus|opposition|sans_reponse|lien_obtenu> [note]
 *   optout <domaine|email> ajoute à la liste d'opposition
 *   backlinks             cherche un lien vers gymleague.fr sur les pages des prospects contactés
 *   kpi <cle> <valeur>    saisit un KPI externe (dr, impressions, clics, visiteurs, domaines_referents)
 *   curate <fichier.json> applique la relecture humaine {domaine: {url_page, ressource, observation, justification}}
 *   export                écrit growth/data/prospects.csv (qualifiés et en cours)
 *   purge                 écarte les prospects dont le domaine n'est pas un site propre (presse, annuaire, plateforme)
 *   dashboard             écrit growth/data/dashboard.html
 */

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require __DIR__ . '/src/lib.php';
require __DIR__ . '/src/crawl.php';

const DATA = __DIR__ . '/data';
const CONTACTED = ['envoye', 'relance', 'repondu', 'refus', 'opposition', 'sans_reponse', 'lien_obtenu'];

function load(string $name, mixed $default): mixed
{
    $f = DATA . "/$name.json";

    return is_file($f) ? json_decode((string) file_get_contents($f), true, 512, JSON_THROW_ON_ERROR) : $default;
}

function save(string $name, mixed $data): void
{
    if (!is_dir(DATA)) {
        mkdir(DATA, 0700, true);
    }
    $tmp = DATA . "/$name.json.tmp";
    file_put_contents($tmp, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    rename($tmp, DATA . "/$name.json");
}

function today(): string
{
    return (new DateTimeImmutable('now', new DateTimeZone('Europe/Paris')))->format('Y-m-d');
}

/** @return array<string,mixed> */
function new_prospect(string $url, string $name, string $type, string $source): array
{
    return [
        'domaine' => growth_domain($url), 'nom' => $name, 'type' => $type, 'url_accueil' => $url, 'url_page' => null,
        'contact' => ['type' => 'aucun', 'value' => '', 'source' => ''], 'dr' => null, 'trafic' => null,
        'signals' => [], 'ressource' => null, 'justification' => '', 'observation' => '', 'source' => $source,
        'score' => 0, 'score_detail' => [], 'statut' => 'candidat', 'relances' => 0, 'historique' => [],
        'backlink' => null, 'brouillon' => null,
    ];
}

/** @param array<string,mixed> $p */
function guess_resource(array $p): ?string
{
    if (($p['signals']['thematique'] ?? 0) < 0.15) {
        return null;
    }

    return match ($p['type']) {
        'club', 'asso' => ($p['signals']['force'] ?? false) ? 'suivi-developpe' : 'double-progression',
        'edu' => 'standards-force',
        default => 'double-progression',
    };
}

/**
 * @param array<string,mixed> $p
 * @return array<string,mixed>
 */
function mark(array $p, string $to, string $note): array
{
    $p['statut'] = $to;
    $p['historique'][] = ['date' => today(), 'statut' => $to, 'note' => $note];
    if ($to === 'ecarte') {
        $p['raison_ecart'] = $note;
    }

    return $p;
}

function cmd_import_cdf(): void
{
    $list = load('prospects', []);
    [$added, $dup, $skipped] = [0, 0, 0];
    foreach (load('cdf_raw', []) as $c) {
        $url = growth_normalize_url((string) ($c['cdf_site_web'] ?? ''));
        if ($url === null || growth_is_non_own_host(growth_domain($url)) || growth_is_competitor(growth_domain($url))) {
            ++$skipped;
            continue;
        }
        $p = new_prospect($url, (string) $c['title']['raw'], 'club', 'clubsdeforce.fr (annuaire public, ' . ($c['city'] ?? '') . ')');
        $p['signals']['force'] = str_contains((string) json_encode($c['cdf_federations'] ?? ''), 'FFForce');
        [$list, $ok] = growth_add_prospect($list, $p);
        $ok ? ++$added : ++$dup;
    }
    save('prospects', $list);
    echo "importés $added, doublons $dup, écartés (annuaire/concurrent/URL invalide) $skipped\n";
}

/**
 * @param array<string,mixed> $p
 * @return array<string,mixed>
 */
function enrich_one(array $p): array
{
    $url = $p['url_accueil'];
    if (!growth_robots_allow($url)) {
        return mark($p, 'ecarte', 'robots.txt interdit');
    }
    $r = growth_fetch($url);
    if ($r['code'] === 0 && str_starts_with($url, 'http://')) {
        $r = growth_fetch('https://' . substr($url, 7));
    }
    if ($r['code'] < 200 || $r['code'] >= 400 || strlen($r['body']) < 500) {
        return mark($p, 'ecarte', "site inaccessible (HTTP {$r['code']})");
    }
    $home = growth_parse_page($r['body'], $r['url']);
    $own = growth_domain($r['url']);
    $p['url_accueil'] = $r['url'];
    $p['signals']['thematique'] = round(growth_theme_score($home['text'] . ' ' . $home['title']), 2);
    $p['signals']['force'] = ($p['signals']['force'] ?? false) || preg_match('~force athl|powerlifting|développé couché~iu', $home['text']) === 1;
    $modified = $home['modified'] ?? ($r['lastmod'] ? date('Y-m-d', strtotime($r['lastmod']) ?: 0) : null);
    $p['signals']['maj'] = $modified;
    $p['signals']['jours_depuis_maj'] = growth_days_since($modified, today());

    $page = growth_find_link($home['links'], $own, '~(ressource|outil|calculat|liens|blog|actualit|conseil|programme|le-mag|articles?)~');
    $p['signals']['page_utile'] = $page !== null;
    $p['url_page'] = $page;
    $p['signals']['liens_sortants_outils'] = count(array_filter($home['links'], fn ($l) => growth_is_competitor(growth_domain($l['href'])))) > 0;

    $mails = $home['mailtos'];
    $contactUrl = growth_find_link($home['links'], $own, '~contact~');
    if ($contactUrl !== null && growth_robots_allow($contactUrl)) {
        $c = growth_fetch($contactUrl);
        if ($c['code'] === 200) {
            $mails = array_merge($mails, growth_parse_page($c['body'], $c['url'])['mailtos']);
        }
    }
    $p['contact'] = ['type' => 'aucun', 'value' => '', 'source' => ''];
    foreach ($mails as $m) {
        if (growth_classify_email($m, $own) === 'generique_domaine_propre') {
            $p['contact'] = ['type' => 'email_generique', 'value' => $m, 'source' => $contactUrl ?? $p['url_accueil']];
            break;
        }
    }
    if ($p['contact']['type'] === 'aucun' && $contactUrl !== null) {
        $p['contact'] = ['type' => 'formulaire', 'value' => $contactUrl, 'source' => 'page contact du site'];
    }

    $p['ressource'] = guess_resource($p);
    $s = growth_score($p);
    $p['score'] = $s['total'];
    $p['score_detail'] = $s['detail'];

    if ($p['signals']['thematique'] < 0.15) {
        return mark($p, 'ecarte', 'hors sujet (thématique faible)');
    }
    if (!growth_has_usable_contact($p)) {
        return mark($p, 'ecarte', 'aucun contact professionnel public');
    }

    return mark($p, 'qualifie', 'site vivant, thématique et contact pro vérifiés');
}

function cmd_enrich(int $limit): void
{
    $list = load('prospects', []);
    $done = 0;
    foreach ($list as $i => $p) {
        if ($p['statut'] !== 'candidat' || $done >= $limit) {
            continue;
        }
        ++$done;
        $list[$i] = enrich_one($p);
        echo sprintf("%-40s %3d %s\n", $p['domaine'], $list[$i]['score'], $list[$i]['statut']);
        save('prospects', $list); // reprise possible si interrompu
    }
}

function cmd_list(?string $status): void
{
    $list = array_filter(load('prospects', []), fn ($p) => $status === null || $p['statut'] === $status);
    usort($list, fn ($a, $b) => $b['score'] <=> $a['score']);
    foreach ($list as $p) {
        echo sprintf("%3d  %-12s %-34s %-18s %s\n", $p['score'], $p['statut'], $p['domaine'], (string) $p['ressource'], $p['contact']['type']);
    }
    echo count($list) . " prospects\n";
}

function with_prospect(string $domain, callable $fn): void
{
    $list = load('prospects', []);
    foreach ($list as $i => $p) {
        if ($p['domaine'] === $domain) {
            $list[$i] = $fn($p);
            save('prospects', $list);

            return;
        }
    }
    throw new InvalidArgumentException("Prospect introuvable : $domain");
}

function cmd_draft(string $domain): void
{
    $resources = json_decode((string) file_get_contents(__DIR__ . '/resources.json'), true, 512, JSON_THROW_ON_ERROR);
    $optout = load('optout', []);
    $sender = (string) (getenv('GROWTH_SENDER') ?: 'le fondateur de Gym League');
    with_prospect($domain, function (array $p) use ($resources, $optout, $sender): array {
        if (!isset($resources[$p['ressource'] ?? ''])) {
            throw new InvalidArgumentException('Aucune ressource choisie pour ce prospect');
        }
        $d = growth_make_draft($p, $resources[$p['ressource']], $optout, $sender);
        $p['brouillon'] = $d;
        echo "À: {$p['contact']['value']}\nObjet: {$d['sujet']}\n\n{$d['corps']}\n";

        return growth_transition($p, 'brouillon', today(), 'brouillon généré');
    });
}

function cmd_reply(string $domain, string $to, string $note): void
{
    with_prospect($domain, function (array $p) use ($to, $note): array {
        $p = growth_transition($p, $to, today(), $note);
        if ($to === 'opposition') {
            $o = load('optout', []);
            $o[] = $p['domaine'];
            save('optout', array_values(array_unique($o)));
        }

        return $p;
    });
}

function cmd_backlinks(): void
{
    $list = load('prospects', []);
    foreach ($list as $i => $p) {
        if (!in_array($p['statut'], ['envoye', 'relance', 'repondu', 'lien_obtenu'], true)) {
            continue;
        }
        foreach (array_filter([$p['url_page'], $p['url_accueil']]) as $u) {
            if (!growth_robots_allow($u)) {
                continue;
            }
            $r = growth_fetch($u);
            foreach (growth_parse_page($r['body'], $r['url'])['links'] as $l) {
                if (growth_domain($l['href']) !== 'gymleague.fr') {
                    continue;
                }
                $p['backlink'] ??= ['page' => $u, 'cible' => $l['href'], 'vu_le' => today()];
                echo "Lien détecté : {$p['domaine']} → {$l['href']}\n";
                $list[$i] = $p['statut'] === 'lien_obtenu' ? $p : mark($p, 'lien_obtenu', 'détecté automatiquement');
                $list[$i]['backlink'] = $p['backlink'];
                continue 3;
            }
        }
    }
    save('prospects', $list);
}

function cmd_purge(): void
{
    $list = load('prospects', []);
    $n = 0;
    foreach ($list as $i => $p) {
        if (!in_array($p['statut'], ['candidat', 'qualifie'], true) || !growth_is_non_own_host($p['domaine'])) {
            continue;
        }
        $list[$i] = mark($p, 'ecarte', 'pas le site propre du prospect (presse, annuaire ou plateforme)');
        ++$n;
    }
    save('prospects', $list);
    echo "$n écartés\n";
}

function cmd_curate(string $file): void
{
    $edits = json_decode((string) file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    $resources = json_decode((string) file_get_contents(__DIR__ . '/resources.json'), true, 512, JSON_THROW_ON_ERROR);
    $list = load('prospects', []);
    foreach ($list as $i => $p) {
        if (!isset($edits[$p['domaine']])) {
            continue;
        }
        foreach ($edits[$p['domaine']] as $k => $v) {
            if (!in_array($k, ['url_page', 'ressource', 'observation', 'justification', 'type', 'nom'], true)) {
                throw new InvalidArgumentException("Champ non modifiable : $k");
            }
            if ($k === 'ressource' && !isset($resources[$v])) {
                throw new InvalidArgumentException("Ressource inconnue : $v");
            }
            $p[$k] = $v;
        }
        $p['signals']['relu'] = today();
        $p['signals']['page_utile'] = !empty($p['url_page']); // page confirmée à la lecture
        $s = growth_score($p);
        $p['score'] = $s['total'];
        $p['score_detail'] = $s['detail'];
        $list[$i] = $p;
    }
    save('prospects', $list);
}

function cmd_export(): void
{
    $fh = fopen(DATA . '/prospects.csv', 'w');
    $cols = ['nom', 'domaine', 'type', 'url_page', 'contact_type', 'contact', 'source_contact', 'dr', 'trafic', 'thematique', 'maj_site', 'ressource', 'justification', 'score', 'statut'];
    fputcsv($fh, $cols, ',', '"', '');
    $list = array_filter(load('prospects', []), fn ($p) => $p['statut'] !== 'ecarte');
    usort($list, fn ($a, $b) => $b['score'] <=> $a['score']);
    foreach ($list as $p) {
        fputcsv($fh, array_map('csv_safe', [
            $p['nom'], $p['domaine'], $p['type'], $p['url_page'], $p['contact']['type'], $p['contact']['value'], $p['contact']['source'],
            $p['dr'] ?? 'non disponible', $p['trafic'] ?? 'non disponible', $p['signals']['thematique'] ?? '', $p['signals']['maj'] ?? '',
            $p['ressource'], $p['justification'], $p['score'], $p['statut'],
        ]), ',', '"', '');
    }
    fclose($fh);
    echo count($list) . " lignes dans growth/data/prospects.csv\n";
}

function cmd_dashboard(): void
{
    $list = load('prospects', []);
    $kpi = load('kpi', []);
    $by = array_count_values(array_column($list, 'statut'));
    $links = array_filter($list, fn ($p) => $p['backlink'] !== null);
    $rows = [
        'Prospects en base' => count($list), 'Qualifiés' => $by['qualifie'] ?? 0, 'Brouillons à relire' => $by['brouillon'] ?? 0,
        'Validés' => $by['valide'] ?? 0,
        'Contactés' => count(array_filter($list, fn ($p) => in_array($p['statut'], CONTACTED, true))),
        'Réponses' => count(array_filter($list, fn ($p) => in_array($p['statut'], ['repondu', 'lien_obtenu', 'refus'], true))),
        'Backlinks obtenus' => count($links), 'Oppositions' => $by['opposition'] ?? 0,
    ];
    foreach (['domaines_referents', 'dr', 'impressions', 'clics', 'visiteurs'] as $k) {
        $rows[$k] = $kpi[$k] ?? 'non renseigné';
    }
    $h = '<!doctype html><meta charset="utf-8"><title>Prospection</title><style>body{font:16px system-ui;margin:2rem;max-width:42rem}td,th{padding:.4rem .8rem;border-bottom:1px solid #ddd;text-align:left}</style><h1>Prospection Gym League</h1><p>Mis à jour le ' . today() . '</p><table>';
    foreach ($rows as $k => $v) {
        $h .= '<tr><th>' . htmlspecialchars((string) $k) . '</th><td>' . htmlspecialchars((string) $v) . '</td></tr>';
    }
    $h .= '</table><h2>Liens obtenus</h2><ul>';
    foreach ($links as $p) {
        $h .= '<li>' . htmlspecialchars($p['domaine'] . ' → ' . $p['backlink']['cible']) . ' (' . $p['backlink']['vu_le'] . ')</li>';
    }
    file_put_contents(DATA . '/dashboard.html', $h . '</ul>');
    echo "growth/data/dashboard.html écrit\n";
}

$cmd = $argv[1] ?? 'help';
$args = array_slice($argv, 2);
try {
    switch ($cmd) {
        case 'import-cdf': cmd_import_cdf(); break;
        case 'add':
            $url = growth_normalize_url($args[0] ?? '') ?? throw new InvalidArgumentException('URL invalide');
            [$list, $ok] = growth_add_prospect(load('prospects', []), new_prospect($url, $args[1] ?? $url, $args[2] ?? 'blog', $args[3] ?? 'ajout manuel'));
            save('prospects', $list);
            echo $ok ? "ajouté\n" : "doublon ignoré\n";
            break;
        case 'enrich': cmd_enrich(preg_match('~--limit=(\d+)~', implode(' ', $args), $m) ? (int) $m[1] : PHP_INT_MAX); break;
        case 'list': cmd_list($args[0] ?? null); break;
        case 'draft': cmd_draft($args[0] ?? ''); break;
        case 'queue': cmd_list('brouillon'); break;
        case 'approve': with_prospect($args[0] ?? '', fn ($p) => growth_transition($p, 'valide', today(), 'validé par un humain')); break;
        case 'sent': with_prospect($args[0] ?? '', fn ($p) => growth_transition($p, 'envoye', today(), 'envoi manuel')); break;
        case 'followup': with_prospect($args[0] ?? '', fn ($p) => growth_register_followup($p, today())); break;
        case 'reply': cmd_reply($args[0] ?? '', $args[1] ?? '', $args[2] ?? ''); break;
        case 'optout':
            $o = load('optout', []);
            $o[] = strtolower($args[0] ?? '');
            save('optout', array_values(array_unique(array_filter($o))));
            break;
        case 'backlinks': cmd_backlinks(); break;
        case 'kpi':
            $k = load('kpi', []);
            $k[$args[0] ?? ''] = $args[1] ?? '';
            save('kpi', $k);
            break;
        case 'curate': cmd_curate($args[0] ?? ''); break;
        case 'export': cmd_export(); break;
        case 'purge': cmd_purge(); break;
        case 'dashboard': cmd_dashboard(); break;
        default: echo substr((string) file_get_contents(__FILE__), 0, 2300) . "\n";
    }
} catch (InvalidArgumentException $e) {
    fwrite(STDERR, 'Refusé : ' . $e->getMessage() . "\n");
    exit(1);
}
