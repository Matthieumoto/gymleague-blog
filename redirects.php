<?php

declare(strict_types=1);

// Anciennes URL de l'application (jadis sous gymleague.fr) → https://app.gymleague.fr, redirection 301.
// Liste = pages du sitemap de l'application (62 URL dont l'accueil, volontairement exclu : 47 chemins), toutes vérifiées HTTP 200, canonical auto-référente, sans noindex le 2026-12-09.
// Ajouter ici toute ancienne route retrouvée (journaux, Search Console) : le build produit le script de redirection.
// Un chemin sans équivalent réel ne doit PAS figurer ici (il reste 404).
// « 'site' => 'blog' » : la page vit désormais sur gymleague.fr (section /muscles/, produite par src/muscles.php).
return [
    'destination' => 'https://app.gymleague.fr',
    'routes' => [
        'actus.php' => ['to' => '/actus.php'],
        'exercices/' => ['to' => '/exercices/'],
        'exercices/barre-au-front.php' => ['to' => '/exercices/barre-au-front.php'],
        'exercices/calf-raise-debout.php' => ['to' => '/exercices/calf-raise-debout.php'],
        'exercices/close-grip-bench.php' => ['to' => '/exercices/close-grip-bench.php'],
        'exercices/crunch-leste.php' => ['to' => '/exercices/crunch-leste.php'],
        'exercices/curl-barre.php' => ['to' => '/exercices/curl-barre.php'],
        'exercices/curl-halteres.php' => ['to' => '/exercices/curl-halteres.php'],
        'exercices/developpe-couche-halteres.php' => ['to' => '/exercices/developpe-couche-halteres.php'],
        'exercices/developpe-couche.php' => ['to' => '/exercices/developpe-couche.php'],
        'exercices/developpe-incline-barre.php' => ['to' => '/exercices/developpe-incline-barre.php'],
        'exercices/developpe-militaire.php' => ['to' => '/exercices/developpe-militaire.php'],
        'exercices/elevations-laterales.php' => ['to' => '/exercices/elevations-laterales.php'],
        'exercices/front-squat.php' => ['to' => '/exercices/front-squat.php'],
        'exercices/haussements-epaules.php' => ['to' => '/exercices/haussements-epaules.php'],
        'exercices/hip-thrust.php' => ['to' => '/exercices/hip-thrust.php'],
        'exercices/machine_adducteurs.php' => ['to' => '/exercices/machine_adducteurs.php'],
        'exercices/rowing-barre.php' => ['to' => '/exercices/rowing-barre.php'],
        'exercices/sdt-classique.php' => ['to' => '/exercices/sdt-classique.php'],
        'exercices/sdt-roumain.php' => ['to' => '/exercices/sdt-roumain.php'],
        'exercices/squat.php' => ['to' => '/exercices/squat.php'],
        'exercices/tirage-vertical.php' => ['to' => '/exercices/tirage-vertical.php'],
        'exercices/tractions-lestees.php' => ['to' => '/exercices/tractions-lestees.php'],
        'exercices/wrist_curl.php' => ['to' => '/exercices/wrist_curl.php'],
        'guides/' => ['to' => '/guides/'],
        'guides/comprendre-le-1rm-estime.php' => ['to' => '/guides/comprendre-le-1rm-estime.php'],
        'guides/comprendre-le-score.php' => ['to' => '/guides/comprendre-le-score.php'],
        'guides/machines-ou-poids-libres.php' => ['to' => '/guides/machines-ou-poids-libres.php'],
        'guides/passer-de-silver-a-gold.php' => ['to' => '/guides/passer-de-silver-a-gold.php'],
        'leaderboard.php' => ['to' => '/leaderboard.php', 'params' => ['muscle' => '/^[a-z_]{1,50}$/D']],
        'mentions-legales.php' => ['to' => '/mentions-legales.php'],
        'muscles/abdos.php' => ['to' => '/muscles/abdos/', 'site' => 'blog'],
        'muscles/adducteurs.php' => ['to' => '/muscles/adducteurs/', 'site' => 'blog'],
        'muscles/avant_bras.php' => ['to' => '/muscles/avant-bras/', 'site' => 'blog'],
        'muscles/biceps.php' => ['to' => '/muscles/biceps/', 'site' => 'blog'],
        'muscles/dos.php' => ['to' => '/muscles/dos/', 'site' => 'blog'],
        'muscles/epaules.php' => ['to' => '/muscles/epaules/', 'site' => 'blog'],
        'muscles/fessiers.php' => ['to' => '/muscles/fessiers/', 'site' => 'blog'],
        'muscles/ischios.php' => ['to' => '/muscles/ischios/', 'site' => 'blog'],
        'muscles/lombaires.php' => ['to' => '/muscles/lombaires/', 'site' => 'blog'],
        'muscles/mollets.php' => ['to' => '/muscles/mollets/', 'site' => 'blog'],
        'muscles/pectoraux.php' => ['to' => '/muscles/pectoraux/', 'site' => 'blog'],
        'muscles/quadriceps.php' => ['to' => '/muscles/quadriceps/', 'site' => 'blog'],
        'muscles/trapeze.php' => ['to' => '/muscles/trapeze/', 'site' => 'blog'],
        'muscles/triceps.php' => ['to' => '/muscles/triceps/', 'site' => 'blog'],
        'simulateur.php' => ['to' => '/simulateur.php'],
    ],
];
