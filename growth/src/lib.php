<?php

declare(strict_types=1);

/**
 * Prospection Gym League : fonctions pures (testables), sans réseau ni E/S.
 * Les règles de conformité (déduplication, opposition, relance unique,
 * contacts professionnels uniquement) vivent ici.
 */

const GROWTH_FOLLOWUP_DELAY_DAYS = 10;
const GROWTH_MAX_FOLLOWUPS = 1;

/** Pondérations du score de priorité (total 100). */
const GROWTH_SCORE_WEIGHTS = [
    'thematique' => 30,   // le site traite de force / musculation / sport
    'page_utile' => 20,   // page ressources, outils, liens ou blog présente
    'fraicheur' => 15,    // site mis à jour récemment
    'contact_pro' => 15,  // contact professionnel public trouvé
    'autorite' => 10,     // DR connu (sinon 0 : jamais estimé)
    'adequation' => 10,   // une ressource Gym League colle au site
];

const GROWTH_GENERIC_LOCALS = [
    'contact', 'info', 'infos', 'bonjour', 'hello', 'club', 'secretariat', 'accueil',
    'direction', 'communication', 'partenariat', 'partenariats', 'presse', 'redaction',
];

const GROWTH_FREE_MAIL_DOMAINS = [
    'gmail.com', 'orange.fr', 'free.fr', 'laposte.net', 'hotmail.com', 'hotmail.fr',
    'yahoo.com', 'yahoo.fr', 'outlook.com', 'outlook.fr', 'sfr.fr', 'wanadoo.fr',
    'live.fr', 'icloud.com', 'neuf.fr', 'bbox.fr',
];

/** Annuaires et réseaux : jamais le site propre d'un club. */
const GROWTH_NON_OWN_HOSTS = [
    'sports-et-loisirs.fr', 'facebook.com', 'instagram.com', 'linktr.ee', 'tiktok.com',
    'youtube.com', 'google.com', 'pagesjaunes.fr', 'helloasso.com', 'pass-education.fr',
    // presse régionale et plateformes : l'annuaire pointe vers un article, pas vers le site du club
    'lejdc.fr', 'lepopulaire.fr', 'lamontagne.fr', 'franceinfo.fr', 'ouest-france.fr', 'kananas.com', 'cerfapp.fr',
];

/** Sites de calcul concurrents des outils Gym League : jamais des partenaires. */
const GROWTH_COMPETITOR_HOSTS = [
    'macalculatriceenligne.com', 'miniwebtool.com', 'omnicalculator.com', 'protealpes.com',
    'visu.network', 'prommer.net', 'getfitcraft.com', 'arvo.guru', 'strengthlevel.com',
];

/** Plateformes d'hébergement : le sous-domaine est un prospect distinct. */
const GROWTH_PLATFORM_DOMAINS = [
    'wixsite.com', 'jimdofree.com', 'over-blog.com', 'free.fr', 'e-monsite.com',
    'blogspot.com', 'weebly.com', 'webnode.fr', 'site123.me',
];

function growth_normalize_url(string $raw): ?string
{
    $u = trim($raw);
    if ($u === '') {
        return null;
    }
    $u = preg_replace('~^(https?://)+(?=https?://)~i', '', $u) ?? $u; // https://http://x
    if (!preg_match('~^https?://~i', $u)) {
        $u = 'https://' . ltrim($u, '/');
    }
    $parts = parse_url($u);
    if ($parts === false || empty($parts['host']) || !str_contains($parts['host'], '.')) {
        return null;
    }
    $host = strtolower($parts['host']);
    $path = $parts['path'] ?? '/';

    return strtolower($parts['scheme']) . '://' . $host . $path . (isset($parts['query']) ? '?' . $parts['query'] : '');
}

/** Domaine canonique : sans www, deux derniers libellés (suffisant pour .fr/.com/.org). */
function growth_domain(string $urlOrHost): string
{
    $host = str_contains($urlOrHost, '/') ? (string) parse_url($urlOrHost, PHP_URL_HOST) : $urlOrHost;
    $host = preg_replace('~^www\.~', '', strtolower($host)) ?? '';
    $labels = explode('.', $host);
    if (count($labels) >= 3 && in_array(implode('.', array_slice($labels, -2)), GROWTH_PLATFORM_DOMAINS, true)) {
        return $host;
    }

    return implode('.', array_slice($labels, -2));
}

function growth_is_non_own_host(string $domain): bool
{
    return in_array($domain, GROWTH_NON_OWN_HOSTS, true);
}

function growth_is_competitor(string $domain): bool
{
    return in_array($domain, GROWTH_COMPETITOR_HOSTS, true);
}

/**
 * @return string 'generique_domaine_propre' (utilisable), 'nominatif', 'messagerie_gratuite' ou 'invalide'
 */
function growth_classify_email(string $email, string $siteDomain): string
{
    $email = strtolower(trim($email));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        return 'invalide';
    }
    [$local, $domain] = explode('@', $email, 2);
    if (in_array($domain, GROWTH_FREE_MAIL_DOMAINS, true)) {
        return 'messagerie_gratuite';
    }
    if (growth_domain($domain) !== growth_domain($siteDomain)) {
        return 'invalide';
    }

    return in_array($local, GROWTH_GENERIC_LOCALS, true) ? 'generique_domaine_propre' : 'nominatif';
}

/** @param array<string,mixed> $p */
function growth_has_usable_contact(array $p): bool
{
    $c = $p['contact'] ?? [];

    return in_array($c['type'] ?? '', ['email_generique', 'formulaire'], true) && !empty($c['value']);
}

/**
 * @param array<string,mixed> $p
 * @return array{total:int,detail:array<string,int>}
 */
function growth_score(array $p): array
{
    $w = GROWTH_SCORE_WEIGHTS;
    $s = $p['signals'] ?? [];
    $detail = [];

    $detail['thematique'] = (int) round($w['thematique'] * min(1.0, max(0.0, (float) ($s['thematique'] ?? 0))));
    $detail['page_utile'] = !empty($s['page_utile']) ? $w['page_utile'] : (!empty($s['liens_sortants_outils']) ? (int) ($w['page_utile'] / 2) : 0);

    $age = $s['jours_depuis_maj'] ?? null;
    $detail['fraicheur'] = $age === null ? 0 : ($age <= 180 ? $w['fraicheur'] : ($age <= 540 ? (int) ($w['fraicheur'] / 2) : 0));

    $detail['contact_pro'] = growth_has_usable_contact($p) ? $w['contact_pro'] : 0;

    $dr = $p['dr'] ?? null;
    $detail['autorite'] = $dr === null ? 0 : (int) round($w['autorite'] * min(1.0, $dr / 40));

    $detail['adequation'] = !empty($p['ressource']) ? $w['adequation'] : 0;

    return ['total' => array_sum($detail), 'detail' => $detail];
}

/** Statuts et transitions autorisées ('relance' passe par growth_register_followup). */
const GROWTH_TRANSITIONS = [
    'qualifie' => ['brouillon', 'ecarte'],
    'brouillon' => ['valide', 'ecarte'],
    'valide' => ['envoye', 'ecarte'],
    'envoye' => ['relance', 'repondu', 'refus', 'opposition', 'sans_reponse', 'lien_obtenu'],
    'relance' => ['repondu', 'refus', 'opposition', 'sans_reponse', 'lien_obtenu'],
    'repondu' => ['lien_obtenu', 'refus', 'opposition', 'sans_reponse'],
];

/**
 * @param array<string,mixed> $p
 * @return array<string,mixed>
 */
function growth_transition(array $p, string $to, string $now, string $note = ''): array
{
    $from = (string) ($p['statut'] ?? '');
    if (!in_array($to, GROWTH_TRANSITIONS[$from] ?? [], true)) {
        throw new InvalidArgumentException("Transition interdite : $from → $to");
    }
    if ($to === 'relance') {
        throw new InvalidArgumentException('Utiliser growth_register_followup()');
    }
    $p['statut'] = $to;
    $p['historique'][] = ['date' => $now, 'statut' => $to, 'note' => $note];

    return $p;
}

/**
 * Relance unique, 10 jours minimum après l'envoi, jamais après réponse ou opposition.
 *
 * @param array<string,mixed> $p
 * @return array<string,mixed>
 */
function growth_register_followup(array $p, string $now): array
{
    if (($p['statut'] ?? '') !== 'envoye') {
        throw new InvalidArgumentException('Relance possible uniquement après un envoi sans réponse');
    }
    if (($p['relances'] ?? 0) >= GROWTH_MAX_FOLLOWUPS) {
        throw new InvalidArgumentException('Une seule relance autorisée');
    }
    $sentAt = growth_last_date($p, 'envoye');
    if ($sentAt === null || (strtotime($now) - strtotime($sentAt)) < GROWTH_FOLLOWUP_DELAY_DAYS * 86400) {
        throw new InvalidArgumentException('Relance trop tôt (' . GROWTH_FOLLOWUP_DELAY_DAYS . ' jours minimum)');
    }
    $p['relances'] = ($p['relances'] ?? 0) + 1;
    $p['statut'] = 'relance';
    $p['historique'][] = ['date' => $now, 'statut' => 'relance', 'note' => 'relance unique'];

    return $p;
}

/** @param array<string,mixed> $p */
function growth_last_date(array $p, string $statut): ?string
{
    foreach (array_reverse($p['historique'] ?? []) as $h) {
        if (($h['statut'] ?? '') === $statut) {
            return $h['date'];
        }
    }

    return null;
}

/**
 * @param array<string,mixed> $p
 * @param list<string> $optout domaines ou adresses
 */
function growth_is_opted_out(array $p, array $optout): bool
{
    $domain = $p['domaine'] ?? '';
    $email = strtolower((string) ($p['contact']['value'] ?? ''));
    foreach ($optout as $entry) {
        $e = strtolower(trim($entry));
        if ($e !== '' && ($e === $domain || $e === $email || (str_contains($e, '@') && str_ends_with($e, '@' . $domain)))) {
            return true;
        }
    }

    return false;
}

/**
 * Ajoute un prospect s'il est nouveau (domaine canonique).
 *
 * @param list<array<string,mixed>> $list
 * @param array<string,mixed> $p
 * @return array{0:list<array<string,mixed>>,1:bool} [liste, ajouté]
 */
function growth_add_prospect(array $list, array $p): array
{
    foreach ($list as $existing) {
        if (($existing['domaine'] ?? '') === ($p['domaine'] ?? null)) {
            return [$list, false];
        }
    }
    $list[] = $p;

    return [$list, true];
}

/**
 * Génère un brouillon. Refuse : opposition, contact non professionnel,
 * absence d'observation précise tirée de la page du prospect.
 *
 * @param array<string,mixed> $p
 * @param array<string,mixed> $resource {titre, url, description}
 * @param list<string> $optout
 * @return array{sujet:string,corps:string}
 */
function growth_make_draft(array $p, array $resource, array $optout, string $sender): array
{
    if (growth_is_opted_out($p, $optout)) {
        throw new InvalidArgumentException("Prospect sur liste d'opposition : aucun brouillon");
    }
    if (!growth_has_usable_contact($p)) {
        throw new InvalidArgumentException('Pas de contact professionnel public : aucun brouillon');
    }
    $obs = trim((string) ($p['observation'] ?? ''));
    if ($obs === '') {
        throw new InvalidArgumentException('Observation précise manquante : lire la page avant de rédiger');
    }
    $page = (string) ($p['url_page'] ?? $p['url_accueil'] ?? '');
    $name = (string) $p['nom'];
    $body = "Bonjour,\n\n"
        . "Je m'appelle $sender et je tiens Gym League (gymleague.fr), un site français sur la musculation. Les articles et les outils sont gratuits, sans compte à créer.\n\n"
        . "Je vous écris à propos de $page : " . rtrim($obs, '.') . ".\n\n"
        . "Cela m'a fait penser à une ressource gratuite publiée sur le site : {$resource['titre']} ({$resource['url']}). {$resource['description']}\n\n"
        . "Si elle vous semble utile à vos adhérents ou lecteurs, vous pouvez la mentionner ou la lier ; sinon, aucun souci. Je ne demande aucune contrepartie.\n\n"
        . "Cordialement,\n$sender\nGym League : https://gymleague.fr\n\n"
        . "—\nVous recevez ce message unique (et une relance au plus) parce que votre structure publie un contact professionnel sur son site. "
        . "Pour ne plus être contacté, répondez simplement « stop » : votre adresse sera inscrite sur une liste d'opposition.";

    return ['sujet' => "Une ressource gratuite pour $name : {$resource['titre']}", 'corps' => $body];
}

/** Neutralise l'injection de formule : une cellule texte qui commence par = + - @ tabulation ou retour chariot reçoit une apostrophe. */
function csv_safe(mixed $cell): mixed
{
    return is_string($cell) && preg_match('~^[=+\-@\t\r]~', $cell) === 1 ? "'" . $cell : $cell;
}
