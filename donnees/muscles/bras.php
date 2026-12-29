<?php

declare(strict_types=1);

return [
    'biceps' => [
        'nom' => 'Biceps',
        'accroche' => 'Tirages d’abord, curls ensuite.',
        'titre' => 'Muscler ses biceps : exercices et séance type',
        'h1' => 'Comment muscler ses biceps ?',
        'description' => 'Muscler ses biceps : les curls utiles, ce que changent vraiment les exercices d’isolation selon deux essais, une séance type et les erreurs.',
        'reponse' => 'Fais des tractions ou des tirages, puis un ou deux curls en fin de séance, avec une descente lente. Les tirages font déjà une bonne partie du travail.',
        'role' => [
            'Le biceps plie le coude et tourne la paume vers le haut. Le brachial, situé dessous, plie aussi le coude et épaissit le bras.',
            'Les deux participent à chaque traction et à chaque rowing. C’est pourquoi une séance de dos les fatigue avant même le premier curl.',
        ],
        'exercices' => [
            ['curl-barre', 'Curl barre', 'Le plus simple à charger et à suivre.', 'Coudes contre les flancs, buste immobile.'],
            ['curl-halteres', 'Curl haltères', 'Chaque bras travaille séparément.', 'Tourne la paume vers le haut pendant la montée.'],
            [null, 'Curl incliné', 'Étire le biceps en bas du mouvement.', 'Dos sur un banc incliné, bras pendants vers l’arrière.'],
            [null, 'Curl marteau', 'Insiste sur le brachial et l’avant-bras.', 'Paumes face à face du début à la fin.'],
        ],
        'etude' => [
            'question' => 'Les curls sont-ils indispensables pour prendre des bras ?',
            'textes' => [
                'Pas au début. Dans un essai de 10 semaines, 29 hommes débutants ont fait du tirage et du développé couché. La moitié environ ajoutait des exercices de bras. Les fléchisseurs du coude ont épaissi de 6,5 % sans curls et de 7,0 % avec : l’écart n’est pas significatif.',
                'Un essai de 8 semaines chez 20 hommes entraînés ne trouve pas non plus de différence. Ces groupes sont petits et suivis peu de temps. Les curls restent utiles si tes bras sont ta priorité, pas une obligation.',
            ],
        ],
        'seance' => [
            ['Tractions ou tirage vertical', '3 × 6 à 10', '2 min'],
            ['Curl barre', '3 × 8 à 12', '1 min 30'],
            ['Curl marteau', '2 × 10 à 12', '1 min'],
        ],
        'erreurs' => [
            ['Balancer le buste', 'Le dos soulève la barre à la place du biceps. Appuie-toi contre un mur pour vérifier.'],
            ['Laisser retomber la charge', 'La descente fait partie de la série. Prends deux à trois secondes.'],
            ['Empiler cinq sortes de curls', 'Deux variantes bien faites suffisent. Ajoute d’abord du poids ou des répétitions.'],
        ],
        'repere' => 'Dans le barème de Gym League, un curl barre à 0,6 fois ton poids de corps, barre comprise, correspond au rang Gold. Pour 80 kg, cela fait 48 kg.',
        'faq' => [
            ['Peut-on travailler ses biceps tous les jours ?', 'Ce n’est pas utile. Laisse au moins un jour entre deux séances qui les sollicitent, tirages compris. Deux passages par semaine suffisent pour répartir les séries.'],
            ['Barre droite ou barre EZ ?', 'Prends celle qui ne gêne pas tes poignets. La barre EZ tourne un peu les mains vers l’intérieur, ce que beaucoup trouvent plus confortable.'],
            ['Pourquoi mes bras ne grossissent-ils plus ?', 'Vérifie que ta charge ou tes répétitions montent d’un mois à l’autre. Regarde aussi tes repas : sans assez de protéines et d’énergie, le muscle progresse mal.'],
        ],
        'sources' => ['isolation-debutants', 'isolation-entraines', 'volume'],
        'lies' => ['proteines-par-jour-prise-de-muscle', 'double-progression-musculation'],
    ],
    'triceps' => [
        'nom' => 'Triceps',
        'accroche' => 'Une poussée et une extension bras levés.',
        'titre' => 'Muscler ses triceps : exercices et séance',
        'h1' => 'Comment muscler ses triceps ?',
        'description' => 'Muscler ses triceps : pourquoi garder un exercice bras au-dessus de la tête, les mouvements utiles, une séance type et les erreurs.',
        'reponse' => 'Associe une poussée lourde et une extension avec les bras au-dessus de la tête. Cette position a donné plus de muscle dans l’essai qui l’a testée.',
        'role' => [
            'Le triceps tend le coude. Il forme la plus grande partie du volume du bras, davantage que le biceps.',
            'Il a trois chefs. Le chef long s’attache à l’omoplate : il s’étire donc quand tu lèves le bras au-dessus de la tête.',
        ],
        'exercices' => [
            ['close-grip-bench', 'Développé couché prise serrée', 'La version lourde.', 'Mains à largeur d’épaules, coudes près du corps.'],
            [null, 'Extension au-dessus de la tête', 'Étire le chef long.', 'À la poulie ou à l’haltère, coudes fixes vers le plafond.'],
            ['barre-au-front', 'Barre au front', 'Isole l’extension du coude.', 'Descends vers le front ou juste derrière, bras immobiles.'],
            [null, 'Extension à la poulie haute', 'Facile à doser en fin de séance.', 'Coudes contre les flancs, tends complètement les bras.'],
        ],
        'etude' => [
            'question' => 'Bras au-dessus de la tête ou le long du corps ?',
            'textes' => [
                'Au-dessus de la tête, d’après un essai de 12 semaines. Chez 21 adultes, un bras s’entraînait levé, l’autre le long du corps. Le triceps a grossi de 19,9 % bras levé, contre 13,9 % bras baissé.',
                'La charge était pourtant plus faible de 34 à 39 % en position levée. Ne compare donc pas tes kilos entre les deux exercices.',
            ],
        ],
        'seance' => [
            ['Développé couché prise serrée', '3 × 6 à 10', '2 min'],
            ['Extension au-dessus de la tête, à la poulie', '3 × 10 à 12', '1 min 30'],
            ['Extension à la poulie haute', '2 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Écarter les coudes', 'Les pectoraux et les épaules prennent alors le travail. Garde les coudes fixes.'],
            ['Travailler les triceps avant le couché', 'Fatigués, ils limitent tous tes développés. Place-les après les pectoraux ou les épaules.'],
            ['Oublier la position bras levés', 'La poulie haute seule n’étire pas le chef long. Remplace une série sur deux.'],
        ],
        'repere' => 'Dans le barème de Gym League, une barre au front à 0,6 fois ton poids de corps correspond au rang Gold. La barre est comprise.',
        'faq' => [
            ['Triceps ou biceps : lequel grossit le plus le bras ?', 'Le triceps, car il occupe la plus grande partie du bras. Si tu manques de temps, garde une extension au-dessus de la tête avant d’ajouter un curl.'],
            ['Les dips sont-ils bons pour les triceps ?', 'Oui, ils tendent le coude avec une charge importante. Garde le buste assez droit. Arrête si l’avant de l’épaule te fait mal.'],
            ['La barre au front fait mal aux coudes, que faire ?', 'Remplace-la par une extension à la poulie et allège. Si la douleur persiste, consulte un professionnel de santé.'],
        ],
        'sources' => ['triceps-au-dessus', 'isolation-debutants', 'volume'],
        'lies' => ['developpe-couche-poids-selon-niveau'],
    ],
    'avant-bras' => [
        'nom' => 'Avant-bras',
        'accroche' => 'Poignets et force de prise.',
        'titre' => 'Muscler ses avant-bras : exercices et séance',
        'h1' => 'Comment muscler ses avant-bras ?',
        'description' => 'Muscler ses avant-bras : curl de poignet, curl inversé et marche du fermier, l’effet des sangles sur la prise et une séance de dix minutes.',
        'reponse' => 'Trois gestes suffisent : plier le poignet, le tendre, et tenir une charge lourde. Dix minutes après la séance de dos couvrent l’essentiel.',
        'role' => [
            'La face interne ferme la main et plie le poignet. La face externe l’ouvre et le redresse. Le long supinateur, sur le côté du pouce, aide à plier le coude.',
            'Chaque tirage et chaque soulevé de terre les sollicite. Si ta main s’ouvre avant que ton dos fatigue, c’est ta prise qui limite la série.',
        ],
        'exercices' => [
            ['wrist_curl', 'Curl de poignet', 'Face interne de l’avant-bras.', 'Avant-bras posés, paumes vers le haut, laisse rouler la barre.'],
            [null, 'Extension de poignet', 'Face externe, souvent oubliée.', 'Même position, paumes vers le bas, charge plus légère.'],
            [null, 'Curl inversé', 'Long supinateur et face externe.', 'Prise paumes vers le bas, coudes fixes.'],
            [null, 'Marche du fermier', 'Force de prise, main fermée longtemps.', 'Un haltère lourd dans chaque main, 20 à 40 secondes.'],
        ],
        'etude' => [
            'question' => 'Les sangles empêchent-elles de progresser en prise ?',
            'textes' => [
                'Elles réduisent la fatigue de la prise. Chez 16 hommes au soulevé de terre, la force de la main baissait moins avec des sangles. L’étude porte sur une séance : elle ne dit rien de l’effet à long terme.',
                'En pratique, garde tes séries légères sans sangles et réserve-les aux plus lourdes. Nous n’avons pas trouvé d’essai solide qui compare les exercices d’avant-bras entre eux.',
            ],
        ],
        'seance' => [
            ['Marche du fermier', '3 × 30 s', '1 min 30'],
            ['Curl de poignet', '2 × 12 à 15', '1 min'],
            ['Extension de poignet', '2 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Les travailler en début de séance', 'Une prise fatiguée gêne ensuite tous les tirages. Garde-les pour la fin.'],
            ['Ne faire que la face interne', 'Ajoute autant d’extensions que de flexions. La face externe se charge moins lourd.'],
            ['Mettre des sangles partout', 'Ta main ne travaille plus. Enlève-les sur l’échauffement et les séries modérées.'],
        ],
        'repere' => 'Dans le barème de Gym League, un curl de poignet à 0,25 fois ton poids de corps correspond au rang Gold. Pour 80 kg, cela fait 20 kg.',
        'faq' => [
            ['Peut-on muscler ses avant-bras à la maison ?', 'Oui. Suspends-toi à une barre, porte des sacs lourds ou enroule une corde lestée autour d’un bâton. Vise 20 à 40 secondes d’effort par série.'],
            ['Combien de fois par semaine les travailler ?', 'Deux passages courts suffisent, car tes tirages les sollicitent déjà. Ajoute des séries seulement si ta prise reste le point faible.'],
            ['Pourquoi ma main lâche-t-elle au soulevé de terre ?', 'La barre est plus lourde que ce que ta prise peut tenir. Ajoute des marches du fermier et garde tes séries d’échauffement sans sangles.'],
        ],
        'sources' => ['sangles', 'volume'],
        'lies' => ['combien-de-seances-par-semaine'],
    ],
];
