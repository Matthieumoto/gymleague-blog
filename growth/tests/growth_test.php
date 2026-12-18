<?php

declare(strict_types=1);

require __DIR__ . '/../src/lib.php';

$fail = 0;
function check(string $name, bool $ok): void
{
    global $fail;
    echo ($ok ? 'OK    ' : 'ERREUR ') . $name . "\n";
    $fail += $ok ? 0 : 1;
}
function throws(callable $f): bool
{
    try {
        $f();
    } catch (InvalidArgumentException) {
        return true;
    }

    return false;
}

$base = [
    'domaine' => 'club-exemple.fr', 'nom' => 'Club Exemple', 'url_page' => 'https://club-exemple.fr/liens/',
    'contact' => ['type' => 'email_generique', 'value' => 'contact@club-exemple.fr'],
    'observation' => 'vous listez des outils gratuits pour les licenciés',
    'statut' => 'qualifie', 'relances' => 0, 'historique' => [],
];
$res = ['titre' => 'Calculateur de double progression', 'url' => 'https://gymleague.fr/x/', 'description' => 'Gratuit.'];

// URL et domaines
check('url https://http:// réparée', growth_normalize_url('https://http://freefightacademy.net') === 'http://freefightacademy.net/');
check('url invalide refusée', growth_normalize_url('pas une url') === null);
check('www retiré', growth_domain('https://www.Club-Exemple.fr/a') === 'club-exemple.fr');
check('sous-domaine wixsite distinct', growth_domain('https://monclub.wixsite.com/site') === 'monclub.wixsite.com');
check('annuaire détecté', growth_is_non_own_host('sports-et-loisirs.fr'));
check('concurrent détecté', growth_is_competitor('macalculatriceenligne.com'));

// Contacts
check('générique domaine propre', growth_classify_email('contact@club-exemple.fr', 'club-exemple.fr') === 'generique_domaine_propre');
check('gmail refusé', growth_classify_email('jean@gmail.com', 'club-exemple.fr') === 'messagerie_gratuite');
check('nominatif non utilisable', growth_classify_email('jean.dupont@club-exemple.fr', 'club-exemple.fr') === 'nominatif');
check('autre domaine invalide', growth_classify_email('contact@autre.fr', 'club-exemple.fr') === 'invalide');

// Déduplication
[$list, $added] = growth_add_prospect([], $base);
[$list, $addedAgain] = growth_add_prospect($list, $base);
check('premier ajout accepté', $added);
check('doublon rejeté', !$addedAgain && count($list) === 1);

// Opposition : bloque le brouillon (par domaine, par adresse)
check('opposition par domaine bloque le brouillon', throws(fn () => growth_make_draft($base, $res, ['club-exemple.fr'], 'Moi')));
check('opposition par adresse bloque le brouillon', throws(fn () => growth_make_draft($base, $res, ['contact@club-exemple.fr'], 'Moi')));
check('sans opposition le brouillon est généré', str_contains(growth_make_draft($base, $res, [], 'Moi')['corps'], 'club-exemple.fr/liens/'));
$noContact = $base;
$noContact['contact'] = ['type' => 'aucun', 'value' => ''];
check('sans contact pro : pas de brouillon', throws(fn () => growth_make_draft($noContact, $res, [], 'Moi')));
$noObs = $base;
$noObs['observation'] = '';
check('sans observation précise : pas de brouillon', throws(fn () => growth_make_draft($noObs, $res, [], 'Moi')));
check('le message contient la mention de désinscription', str_contains(growth_make_draft($base, $res, [], 'Moi')['corps'], "liste d'opposition"));

// Cycle de vie et relance unique
$p = growth_transition($base, 'brouillon', '2026-12-10');
$p = growth_transition($p, 'valide', '2026-12-10');
check('envoi impossible sans validation', throws(fn () => growth_transition($base, 'envoye', '2026-12-10')));
$p = growth_transition($p, 'envoye', '2026-12-10');
check('relance trop tôt refusée', throws(fn () => growth_register_followup($p, '2026-12-15')));
$p = growth_register_followup($p, '2026-12-21');
check('première relance acceptée', $p['statut'] === 'relance' && $p['relances'] === 1);
check('deuxième relance refusée', throws(fn () => growth_register_followup($p, '2027-01-15')));
$q = growth_transition(growth_transition(growth_transition($base, 'brouillon', 'd'), 'valide', 'd'), 'envoye', '2026-12-10');
$q = growth_transition($q, 'repondu', '2026-12-12');
check('pas de relance après réponse', throws(fn () => growth_register_followup($q, '2027-01-30')));

// Score
$s = growth_score($base + ['signals' => ['thematique' => 1.0, 'page_utile' => true, 'jours_depuis_maj' => 30], 'dr' => null, 'ressource' => 'x']);
check('score max sans DR = 90 (autorité jamais estimée)', $s['total'] === 90);
check('poids = 100', array_sum(GROWTH_SCORE_WEIGHTS) === 100);

echo $fail === 0 ? "\nTous les tests passent.\n" : "\n$fail test(s) en échec.\n";
exit($fail === 0 ? 0 : 1);
