<?php

declare(strict_types=1);

return [
    'pectoraux' => [
        'nom' => 'Pectoraux',
        'accroche' => 'Poussée à plat, inclinée et écartés.',
        'titre' => 'Muscler ses pectoraux : exercices et séance',
        'h1' => 'Comment muscler ses pectoraux ?',
        'description' => 'Muscler ses pectoraux : trois exercices à associer, l’angle de banc testé en étude, une séance type et les erreurs qui freinent.',
        'reponse' => 'Associe une poussée à plat, une poussée inclinée et un écarté. Place la poussée à plat en premier : c’est elle qui accepte le plus de charge.',
        'role' => [
            'Le grand pectoral couvre l’avant du thorax. Il ramène le bras vers l’avant et vers l’intérieur.',
            'Il travaille rarement seul. Au développé couché, les triceps et l’avant de l’épaule poussent avec lui. Si l’un des deux lâche, la série s’arrête avant que les pectoraux aient fini.',
        ],
        'exercices' => [
            ['developpe-couche', 'Développé couché', 'La base, facile à charger par petits paliers.', 'Omoplates serrées, pieds au sol, barre au bas des pectoraux.'],
            ['developpe-incline-barre', 'Développé incliné', 'Insiste sur le haut des pectoraux.', 'Banc autour de 30 degrés, coudes sous la barre.'],
            ['developpe-couche-halteres', 'Développé haltères', 'Chaque bras porte sa propre charge.', 'Descends lentement, sans cogner les haltères en haut.'],
            [null, 'Écarté à la poulie', 'Travaille les pectoraux sans fatiguer les triceps.', 'Coudes légèrement pliés, angle fixe pendant toute la série.'],
        ],
        'etude' => [
            'question' => 'Quelle inclinaison de banc pour le haut des pectoraux ?',
            'textes' => [
                'Environ 30 degrés. Chez 30 adultes entraînés, l’activité électrique du haut des pectoraux est la plus forte à cet angle. Au-delà de 45 degrés, l’épaule prend le relais.',
                'Un essai de 8 semaines sur 47 hommes débutants a comparé trois programmes : couché, incliné, ou les deux. Il va dans le même sens, avec prudence. L’incliné fait davantage grossir une seule des trois zones mesurées, en haut du pectoral. La force progresse autant dans les trois groupes.',
            ],
        ],
        'seance' => [
            ['Développé couché', '3 × 8 à 10', '2 min'],
            ['Développé incliné aux haltères', '3 × 8 à 12', '2 min'],
            ['Écarté à la poulie', '2 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Régler le banc trop droit', 'À 60 degrés, c’est l’avant de l’épaule qui travaille le plus. Compte deux crans plutôt que quatre.'],
            ['Faire rebondir la barre', 'Le rebond aide au moment le plus dur. Marque un court arrêt sur la poitrine.'],
            ['Ne faire que du couché à plat', 'Tu progresses sur un geste, pas sur tout le muscle. Ajoute l’incliné ou l’écarté.'],
        ],
        'repere' => 'Dans le barème de Gym League, un développé couché égal à ton poids de corps correspond au rang Gold. La moitié de ton poids de corps correspond au rang Bronze.',
        'faq' => [
            ['Peut-on muscler ses pectoraux sans matériel ?', 'Oui, avec les pompes. Surélève les pieds ou ralentis la descente quand elles deviennent faciles. L’important est de finir la série près de ta limite.'],
            ['Pourquoi je sens surtout mes triceps au développé couché ?', 'Tes triceps poussent avec tes pectoraux, c’est normal. S’ils lâchent en premier, ajoute un écarté en fin de séance : le coude y bouge très peu.'],
            ['Incliné ou plat : lequel faire en premier ?', 'Commence par celui que tu veux faire progresser. Pour un débutant, le développé couché à plat reste le plus simple à apprendre et à charger.'],
        ],
        'sources' => ['inclinaison', 'incline-8-semaines', 'volume'],
        'lies' => ['developpe-couche-poids-selon-niveau', 'tableau-progression-developpe-couche'],
    ],
    'dos' => [
        'nom' => 'Dos',
        'accroche' => 'Tirage vertical et tirage horizontal.',
        'titre' => 'Muscler son dos : exercices et séance type',
        'h1' => 'Comment muscler son dos ?',
        'description' => 'Muscler son dos : un tirage vertical, un tirage horizontal, la largeur de prise testée en étude, une séance type et les erreurs fréquentes.',
        'reponse' => 'Combine un tirage vertical, comme les tractions, et un tirage horizontal, comme le rowing. Le premier vise surtout le grand dorsal, le second le milieu du dos.',
        'role' => [
            'Le dos réunit plusieurs muscles. Le grand dorsal ramène le bras vers le corps. Les rhomboïdes et le milieu du trapèze rapprochent les omoplates.',
            'Les biceps et la prise participent à chaque tirage. Ils sont plus petits et fatiguent souvent avant le dos.',
        ],
        'exercices' => [
            ['tirage-vertical', 'Tirage vertical', 'Charge réglable, idéal avant les tractions.', 'Amène la barre en haut de la poitrine, buste presque droit.'],
            ['tractions-lestees', 'Tractions, puis tractions lestées', 'La suite logique quand le tirage devient facile.', 'Pars bras tendus et monte le menton au-dessus de la barre.'],
            ['rowing-barre', 'Rowing barre', 'Le tirage horizontal le plus facile à charger.', 'Dos plat, buste penché et immobile, coudes vers l’arrière.'],
            [null, 'Tirage à la barre fixe basse', 'Sollicite fort le dos en ménageant les lombaires.', 'Corps gainé, talons au sol, poitrine vers la barre.'],
        ],
        'etude' => [
            'question' => 'Prise large ou prise serrée pour élargir le dos ?',
            'textes' => [
                'La largeur change peu de chose. Chez 15 hommes, le grand dorsal s’active de façon proche avec trois prises, de une à deux fois la largeur des épaules. La prise large oblige seulement à tirer un peu moins lourd.',
                'Pour les rowings, une étude sur 7 hommes compare trois versions. Le tirage à la barre fixe basse active le plus le grand dorsal. Le rowing penché charge le plus le bas du dos.',
            ],
        ],
        'seance' => [
            ['Tractions ou tirage vertical', '3 × 6 à 10', '2 min'],
            ['Rowing barre', '3 × 8 à 10', '2 min'],
            ['Tirage horizontal à la poulie', '2 × 10 à 12', '1 min 30'],
        ],
        'erreurs' => [
            ['Tirer avec les bras', 'Pense à amener les coudes vers les hanches. Les mains ne font qu’accrocher la barre.'],
            ['Balancer le buste', 'L’élan soulève la charge à ta place. Baisse le poids jusqu’à pouvoir rester immobile.'],
            ['Oublier l’un des deux tirages', 'Quatre rowings ne remplacent pas une traction. Garde une version verticale et une horizontale.'],
        ],
        'repere' => 'Dans le barème de Gym League, un rowing barre égal à ton poids de corps correspond au rang Gold.',
        'faq' => [
            ['Comment muscler son dos sans barre de traction ?', 'Fais du rowing avec un haltère, un sac chargé ou un élastique. Évite de te suspendre à une table : elle peut basculer.'],
            ['Tirage vertical ou tractions ?', 'Les deux entraînent le même geste. Le tirage permet de régler la charge. Passe aux tractions quand tu peux en faire plusieurs sans élan.'],
            ['Le soulevé de terre suffit-il pour le dos ?', 'Non. Le dos y maintient la position, il ne tire pas la charge vers toi. Garde au moins un tirage vertical et un rowing.'],
        ],
        'sources' => ['prise-tirage', 'rowings', 'volume'],
        'lies' => ['double-progression-musculation'],
    ],
    'epaules' => [
        'nom' => 'Épaules',
        'accroche' => 'Avant, côté et arrière du deltoïde.',
        'titre' => 'Muscler ses épaules : exercices et séance',
        'h1' => 'Comment muscler ses épaules ?',
        'description' => 'Muscler ses épaules : un exercice par faisceau, haltères ou poulie pour les élévations latérales, une séance type et les erreurs à éviter.',
        'reponse' => 'Travaille les trois faisceaux : une poussée au-dessus de la tête pour l’avant, des élévations latérales pour le côté, un oiseau pour l’arrière.',
        'role' => [
            'Le deltoïde a trois parties. L’avant lève le bras devant toi, le côté l’écarte du corps, l’arrière le ramène en arrière.',
            'Le développé couché fait déjà travailler l’avant, et les rowings une partie de l’arrière. Le côté, lui, ne reçoit presque rien sans exercice dédié.',
        ],
        'exercices' => [
            ['developpe-militaire', 'Développé militaire', 'Le mouvement lourd de l’épaule.', 'Serre les fessiers et garde les côtes basses, sans cambrer.'],
            ['elevations-laterales', 'Élévations latérales', 'Ciblent le côté, qui donne la largeur.', 'Monte jusqu’à l’horizontale, coudes légèrement pliés.'],
            [null, 'Oiseau aux haltères', 'Cible l’arrière d’épaule.', 'Buste penché, ouvre les bras sans élan.'],
            [null, 'Tirage visage à la poulie', 'Arrière d’épaule et haut du dos ensemble.', 'Tire la corde vers le front, coudes hauts.'],
        ],
        'etude' => [
            'question' => 'Élévations latérales : haltères ou poulie ?',
            'textes' => [
                'Les deux se valent. Un essai de 2025 a comparé un bras aux haltères et l’autre à la poulie chez 24 pratiquants entraînés, pendant 8 semaines. Le côté de l’épaule a épaissi de 3,3 à 4,6 %, sans écart net entre les deux.',
                'Chaque séance comptait 5 séries menées près de l’échec, deux fois par semaine. Choisis donc le matériel disponible dans ta salle, et tiens le même geste.',
            ],
        ],
        'seance' => [
            ['Développé militaire', '3 × 6 à 10', '2 min'],
            ['Élévations latérales', '3 × 12 à 15', '1 min'],
            ['Oiseau aux haltères', '3 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Charger trop les élévations latérales', 'Si tu dois donner un coup de hanche, l’épaule ne travaille plus. Prends plus léger.'],
            ['Ajouter des élévations frontales par réflexe', 'L’avant travaille déjà dans tes développés. Donne ces séries au côté ou à l’arrière.'],
            ['Pousser derrière la nuque', 'Cette version demande beaucoup de souplesse. La barre devant le visage convient à plus de monde.'],
        ],
        'repere' => 'Dans le barème de Gym League, un développé militaire à 0,7 fois ton poids de corps correspond au rang Gold. C’est moins qu’au développé couché, et c’est normal.',
        'faq' => [
            ['Comment avoir des épaules plus larges ?', 'Mets la priorité sur les élévations latérales : elles visent le côté du deltoïde. Deux séances par semaine ont suffi à l’épaissir dans l’essai de 2025 cité plus haut.'],
            ['Le développé couché muscle-t-il les épaules ?', 'Il fait travailler l’avant de l’épaule, surtout quand le banc est incliné. Il ne remplace pas le travail du côté ni de l’arrière.'],
            ['Que faire si une épaule fait mal ?', 'Arrête l’exercice qui déclenche la douleur. Si elle dure ou revient, demande l’avis d’un professionnel de santé avant de reprendre des charges.'],
        ],
        'sources' => ['elevations', 'inclinaison', 'volume'],
        'lies' => ['combien-de-seances-par-semaine'],
    ],
    'trapeze' => [
        'nom' => 'Trapèzes',
        'accroche' => 'Haut, milieu et bas du trapèze.',
        'titre' => 'Muscler ses trapèzes : exercices et séance',
        'h1' => 'Comment muscler ses trapèzes ?',
        'description' => 'Muscler ses trapèzes : haussements d’épaules pour le haut, rowing et élévations en Y pour le reste, séance courte et erreurs à éviter.',
        'reponse' => 'Fais des haussements d’épaules pour le haut et un rowing, omoplates serrées, pour le milieu. Ajoute des élévations en Y pour le bas.',
        'role' => [
            'Le trapèze part de la nuque et descend jusqu’au milieu du dos. Le haut hausse les épaules, le milieu rapproche les omoplates, le bas les abaisse.',
            'La partie visible près du cou n’est donc qu’une partie du muscle. Elle soutient aussi la charge au soulevé de terre et quand tu portes des sacs.',
        ],
        'exercices' => [
            ['haussements-epaules', 'Haussements d’épaules', 'Isolent le haut du trapèze.', 'Monte droit vers les oreilles, pause d’une seconde en haut.'],
            ['rowing-barre', 'Rowing barre', 'Travaille le milieu avec le reste du dos.', 'Serre les omoplates à la fin de chaque répétition.'],
            [null, 'Élévations en Y, à plat ventre', 'Visent le bas du trapèze.', 'Bras tendus en Y sur un banc, pouces vers le haut, charge très légère.'],
            [null, 'Marche du fermier', 'Garde le trapèze sous tension.', 'Épaules basses et stables, petits pas, dos droit.'],
        ],
        'etude' => [
            'question' => 'Quels exercices activent le plus le trapèze ?',
            'textes' => [
                'Cela dépend de la partie visée. Une étude a mesuré 10 exercices chez 30 personnes en bonne santé. Le haussement d’épaule à un bras active le plus le haut du trapèze.',
                'Le bas répond surtout au bras levé dans l’axe du muscle, à plat ventre. C’est le geste en Y du tableau. Cette étude mesure l’activité électrique, pas la prise de muscle.',
            ],
        ],
        'seance' => [
            ['Rowing barre', '3 × 8 à 10', '2 min'],
            ['Haussements d’épaules aux haltères', '3 × 10 à 15', '1 min 30'],
            ['Élévations en Y', '2 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Faire rouler les épaules', 'La charge tire vers le bas, pas vers l’arrière. Un trajet droit suffit.'],
            ['Charger au point de ne plus monter', 'Un petit mouvement avec une barre énorme travaille surtout la prise. Allège et monte complètement.'],
            ['Ne travailler que le haut', 'Ajoute un rowing ou des élévations en Y pour le milieu et le bas.'],
        ],
        'repere' => 'Dans le barème de Gym League, des haussements d’épaules à 0,6 fois ton poids de corps, barre comprise, correspondent au rang Gold.',
        'faq' => [
            ['Le soulevé de terre suffit-il pour les trapèzes ?', 'Il les fait travailler pour tenir la charge, sans les faire bouger. Ajoute deux ou trois séries de haussements si tu veux les développer.'],
            ['À quelle séance rattacher les trapèzes ?', 'À la séance de dos, après les tirages. Le rowing a déjà préparé le milieu, et ta prise n’est plus nécessaire pour un gros exercice ensuite.'],
            ['Haltères ou barre pour les haussements ?', 'Les deux conviennent. Les haltères passent le long du corps et ne frottent pas les cuisses. La barre permet de charger davantage.'],
        ],
        'sources' => ['trapeze', 'rowings', 'volume'],
        'lies' => ['double-progression-musculation'],
    ],
];
