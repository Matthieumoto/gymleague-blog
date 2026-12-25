<?php

declare(strict_types=1);

return [
    'base_url' => 'https://gymleague.fr',
    // Clé IndexNow : le build publie /<clé>.txt à la racine ; tools/indexnow.php s'en sert pour notifier Bing.
    // Vérification de propriété Linkavista : balise posée sur l'accueil seulement.
    'linkavista_verification' => '31beb1b4876602e8d731b104da9739eba3881b6e',
    'indexnow_key' => 'cde3016bd9920c097cbda59353eed0ae',
    'site_name' => 'Gym League',
    // Signature en fin d'article et auteur des données structurées.
    'author' => 'Matthieu KREMER',
    'lang' => 'fr',
    'locale' => 'fr_FR',
    'tagline' => 'Musculation, fitness et nutrition',
    'description' => 'Gym League publie des articles de musculation, fitness et nutrition fondés sur des sources citées, rédigés avec l\'aide d\'outils d\'IA puis relus.',
    'home_intro' => 'Des articles clairs sur la musculation, le fitness et la nutrition. Chaque article cite ses sources.',
    'words_per_minute' => 230,
    'latest_count' => 4,
    // Nombre d'articles par page de /blog/.
    'blog_page_size' => 24,
    'related_count' => 3,
    // Domaines de sources reconnus (sous-domaines inclus). Un lien externe vers tout autre domaine est une
    // erreur bloquante, sauf si le domaine figure dans reviewed_domains (ou avec --allow-untrusted-domains).
    // doi.org n'accepte que des chemins de DOI (/10.XXXX/identifiant), voir DOMAIN_PATH_RULES (src/domain_policy.php).
    'trusted_source_domains' => [
        'pubmed.ncbi.nlm.nih.gov', 'pmc.ncbi.nlm.nih.gov', 'doi.org', 'who.int', 'iris.who.int',
        'anses.fr', 'ciqual.anses.fr', 'inserm.fr', 'sante.fr', 'acsm.org', 'jissn.biomedcentral.com',
        'link.springer.com', 'journals.lww.com', 'bjsm.bmj.com', 'europepmc.org', 'strengthlevel.com',
        'strengthlog.com',
    ],
    // Domaines approuvés par un humain après relecture (vide par défaut ; sous-domaines inclus).
    // Un nom de domaine internationalisé s'écrit en punycode (xn--…), tel qu'il figure dans le lien.
    'reviewed_domains' => ['app.gymleague.fr'],
    'rubriques' => [
        'musculation' => [
            'label' => 'Musculation',
            'description' => 'Programmes, techniques d\'exécution et principes d\'entraînement pour progresser en force et en masse musculaire, expliqués simplement.',
        ],
        'fitness' => [
            'label' => 'Fitness',
            'description' => 'Cardio, mobilité et entraînement à la maison : des conseils pour bouger régulièrement, avec méthode et sans matériel compliqué.',
        ],
        'nutrition' => [
            'label' => 'Nutrition',
            'description' => 'Protéines, calories, hydratation et repères alimentaires pour soutenir l\'entraînement, expliqués à partir de sources vérifiables.',
        ],
    ],
    // Outils interactifs (identifiant => libellé). Un article ne peut placer que ces outils, avec
    // <div data-outil="ID"></div> (1 par outil, 3 au plus par article). Chaque identifiant exige
    // templates/outils/ID.php, assets/outils/ID.js et assets/outils/lib/ID-calc.js.
    'outils' => [
        'niveau-developpe-couche' => 'Où te situes-tu au développé couché ?',
        'proteines-par-jour' => 'Combien de protéines pour ton poids ?',
        'seances-semaine' => 'Où en es-tu cette semaine ?',
        // Outils à mémoire locale : le journal reste dans le navigateur (localStorage), rien n'est envoyé.
        'double-progression' => 'Prochaine séance : monter les répétitions ou la charge ?',
        'suivi-developpe-couche' => 'Ton tableau de progression au développé couché',
    ],
    // Pages obligatoires (liées dans le pied de page) : slug => libellé.
    'footer_pages' => [
        'a-propos' => 'À propos',
        'contact' => 'Contact',
        'politique-de-confidentialite' => 'Confidentialité',
        'mentions-legales' => 'Mentions légales',
    ],
];
