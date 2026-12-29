<?php

declare(strict_types=1);

// Anciennes URL de l'application (jadis sous gymleague.fr) → https://app.gymleague.fr, redirection 301.
// Liste = pages du sitemap de l'application (62 URL dont l'accueil, volontairement exclu : 47 chemins), toutes vérifiées HTTP 200, canonical auto-référente, sans noindex le 2026-12-09.
// Ajouter ici toute ancienne route retrouvée (journaux, Search Console) : le build produit le script de redirection.
// Un chemin sans équivalent réel ne doit PAS figurer ici (il reste 404).
// « 'site' => 'blog' » : la page vit désormais sur gymleague.fr (sections /muscles/ et /exercices/).
return [
    'destination' => 'https://app.gymleague.fr',
    'routes' => [
        'actus.php' => ['to' => '/actus.php'],
        'exercices/barre-au-front.php' => ['to' => '/exercices/barre-au-front/', 'site' => 'blog'],
        'exercices/calf-raise-debout.php' => ['to' => '/exercices/mollets-debout/', 'site' => 'blog'],
        'exercices/close-grip-bench.php' => ['to' => '/exercices/developpe-couche-prise-serree/', 'site' => 'blog'],
        'exercices/crunch-leste.php' => ['to' => '/exercices/crunch-leste/', 'site' => 'blog'],
        'exercices/curl-barre.php' => ['to' => '/exercices/curl-barre/', 'site' => 'blog'],
        'exercices/curl-halteres.php' => ['to' => '/exercices/curl-halteres/', 'site' => 'blog'],
        'exercices/developpe-couche-halteres.php' => ['to' => '/exercices/developpe-couche-halteres/', 'site' => 'blog'],
        'exercices/developpe-couche.php' => ['to' => '/exercices/developpe-couche/', 'site' => 'blog'],
        'exercices/developpe-incline-barre.php' => ['to' => '/exercices/developpe-incline/', 'site' => 'blog'],
        'exercices/developpe-militaire.php' => ['to' => '/exercices/developpe-militaire/', 'site' => 'blog'],
        'exercices/elevations-laterales.php' => ['to' => '/exercices/elevations-laterales/', 'site' => 'blog'],
        'exercices/front-squat.php' => ['to' => '/exercices/front-squat/', 'site' => 'blog'],
        'exercices/haussements-epaules.php' => ['to' => '/exercices/haussements-epaules/', 'site' => 'blog'],
        'exercices/hip-thrust.php' => ['to' => '/exercices/hip-thrust/', 'site' => 'blog'],
        'exercices/machine_adducteurs.php' => ['to' => '/exercices/machine-adducteurs/', 'site' => 'blog'],
        'exercices/rowing-barre.php' => ['to' => '/exercices/rowing-barre/', 'site' => 'blog'],
        'exercices/sdt-classique.php' => ['to' => '/exercices/souleve-de-terre/', 'site' => 'blog'],
        'exercices/sdt-roumain.php' => ['to' => '/exercices/souleve-de-terre-roumain/', 'site' => 'blog'],
        'exercices/squat.php' => ['to' => '/exercices/squat/', 'site' => 'blog'],
        'exercices/tirage-vertical.php' => ['to' => '/exercices/tirage-vertical/', 'site' => 'blog'],
        'exercices/tractions-lestees.php' => ['to' => '/exercices/tractions-lestees/', 'site' => 'blog'],
        'exercices/wrist_curl.php' => ['to' => '/exercices/wrist-curl/', 'site' => 'blog'],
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
