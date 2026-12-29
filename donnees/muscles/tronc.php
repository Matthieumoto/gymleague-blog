<?php

declare(strict_types=1);

return [
    'abdos' => [
        'nom' => 'Abdos',
        'accroche' => 'Enrouler, relever, résister.',
        'titre' => 'Muscler ses abdos : exercices et séance type',
        'h1' => 'Comment muscler ses abdos ?',
        'description' => 'Muscler ses abdos : trois types d’exercices, ce qu’un essai de 6 semaines montre sur la graisse du ventre, une séance type et les erreurs.',
        'reponse' => 'Combine un enroulement du buste, un relevé de jambes et un gainage. Rends-les plus durs avec le temps, au lieu d’ajouter des répétitions sans fin.',
        'role' => [
            'Le grand droit, devant, enroule le buste. Les obliques, sur les côtés, le tournent et l’inclinent. Le transverse, en profondeur, serre la taille.',
            'Au quotidien, ils servent surtout à empêcher le dos de se cambrer ou de tourner quand tu portes une charge.',
        ],
        'exercices' => [
            ['crunch-leste', 'Crunch lesté', 'Se charge par petits paliers.', 'Enroule le haut du dos, sans tirer sur la nuque.'],
            [null, 'Relevé de jambes', 'Insiste sur l’enroulement du bassin.', 'Au sol, puis suspendu. Remonte le bassin, pas seulement les cuisses.'],
            [null, 'Planche', 'Apprend à résister à la cambrure.', 'Fessiers serrés, bassin légèrement rentré, 20 à 45 secondes.'],
            [null, 'Roue abdominale', 'Une planche en mouvement, plus difficile.', 'Commence à genoux et arrête avant que le dos se creuse.'],
        ],
        'etude' => [
            'question' => 'Les abdos font-ils perdre le ventre ?',
            'textes' => [
                'Non, pas à eux seuls. Dans un essai de 6 semaines, 24 personnes sédentaires ont été réparties en deux groupes. L’un faisait 7 exercices d’abdos, 5 jours par semaine. Ni la graisse du ventre ni le tour de taille n’ont baissé de façon nette par rapport à l’autre.',
                'Leur endurance, elle, a progressé : 47 redressements contre 32. Une revue de 2020 relève aussi que les exercices avec charges libres activent le plus le grand droit et les obliques externes.',
            ],
        ],
        'seance' => [
            ['Crunch lesté', '3 × 10 à 15', '1 min'],
            ['Relevé de jambes', '3 × 8 à 12', '1 min'],
            ['Planche', '2 × 30 à 45 s', '1 min'],
        ],
        'erreurs' => [
            ['Enchaîner 100 crunchs', 'Quand tu dépasses 20 répétitions, ajoute un poids ou passe à une version plus dure.'],
            ['Tirer sur la nuque', 'Pose les mains sur la poitrine ou les tempes. C’est le buste qui s’enroule.'],
            ['Tenir la planche trop longtemps', 'Une minute propre vaut mieux que trois minutes le dos creusé. Lève un pied pour durcir.'],
        ],
        'repere' => 'Dans le barème de Gym League, un crunch lesté avec 20 kg correspond au rang Gold. Ton poids de corps ne compte pas ici.',
        'faq' => [
            ['Combien de temps pour voir ses abdos ?', 'Cela dépend surtout de la graisse qui les couvre, donc de ton point de départ et de ton alimentation. Aucun nombre de semaines ne vaut pour tout le monde.'],
            ['Faut-il faire des abdos tous les jours ?', 'Non. Deux ou trois séances courtes par semaine suffisent pour progresser. Traite-les comme les autres muscles, avec des séries difficiles et du repos.'],
            ['Peut-on viser le bas des abdos ?', 'Le grand droit est un seul muscle. Les relevés de jambes insistent sur l’enroulement du bassin, mais ils ne font pas fondre la graisse à cet endroit.'],
        ],
        'sources' => ['abdos-graisse', 'tronc', 'volume'],
        'lies' => ['que-manger-chaque-jour', 'sentrainer-chez-soi-sans-materiel'],
    ],
    'lombaires' => [
        'nom' => 'Lombaires',
        'accroche' => 'Extension au banc et soulevé de terre.',
        'titre' => 'Muscler ses lombaires : exercices et séance',
        'h1' => 'Comment muscler ses lombaires ?',
        'description' => 'Muscler ses lombaires : commencer au banc, apprendre le soulevé de terre, charge lourde ou légère selon une étude, et les précautions.',
        'reponse' => 'Commence par l’extension au banc à lombaires, sans charge. Ajoute ensuite un soulevé de terre léger, et ne monte la charge que si ton dos reste plat à chaque répétition.',
        'role' => [
            'Les érecteurs du rachis longent la colonne. Ils redressent le buste et empêchent le dos de s’arrondir.',
            'Ils travaillent déjà pour te stabiliser au squat, au rowing penché et au soulevé de terre. Une étude sur 7 hommes a comparé trois rowings : le rowing penché charge le plus le bas du dos. Compte cette fatigue avant d’ajouter des séries.',
        ],
        'exercices' => [
            [null, 'Extension au banc à lombaires', 'Le point de départ, au poids du corps.', 'Remonte jusqu’à l’alignement du corps, sans te cambrer en arrière.'],
            ['sdt-classique', 'Soulevé de terre', 'À apprendre léger, puis à charger peu à peu.', 'Barre contre les tibias, dos plat avant de tirer.'],
            ['sdt-roumain', 'Soulevé de terre roumain', 'Le dos tient, la hanche bouge.', 'Recule les fesses, genoux à peine pliés.'],
            [null, 'Bird dog', 'Contrôle du tronc sans charge.', 'À quatre pattes, tends le bras et la jambe opposés.'],
        ],
        'etude' => [
            'question' => 'Charge lourde ou légère pour le bas du dos ?',
            'textes' => [
                'Les deux donnent des gains de force proches. Dans un essai de 6 semaines, 26 personnes en bonne santé ont fait une seule série par semaine, sur une machine dédiée. La charge était de 80 % ou de 50 % de leur force maximale.',
                'La charge légère demandait 26 répétitions en moyenne, contre 8, et elle était jugée plus pénible. Débuter léger reste raisonnable pour apprendre le geste. Une revue sur le soulevé de terre rappelle que la version roumaine sollicite moins les lombaires que l’arrière des cuisses.',
            ],
        ],
        'seance' => [
            ['Extension au banc à lombaires', '2 × 10 à 15', '1 min 30'],
            ['Soulevé de terre, léger', '3 × 8 à 10', '2 min'],
            ['Bird dog', '2 × 8 par côté', '1 min'],
        ],
        'erreurs' => [
            ['Se cambrer en haut du banc', 'Arrête-toi quand le corps est droit. Aller plus haut n’apporte rien.'],
            ['Continuer quand le dos s’arrondit', 'La série est finie à ce moment. Baisse la charge à la suivante.'],
            ['Cumuler squat, rowing et soulevé lourds', 'Le bas du dos travaille dans les trois. Répartis-les sur deux jours.'],
        ],
        'repere' => 'Dans le barème de Gym League, un soulevé de terre à 1,5 fois ton poids de corps correspond au rang Gold. Le rang Bronze commence à ton poids de corps.',
        'faq' => [
            ['Peut-on muscler ses lombaires quand on a mal au dos ?', 'Demande d’abord l’avis d’un médecin ou d’un kinésithérapeute. Cette page s’adresse à des personnes sans douleur et ne remplace pas une consultation.'],
            ['Comment muscler ses lombaires à la maison ?', 'Le bird dog et le pont fessier demandent seulement un tapis. Fais 2 ou 3 séries lentes, avec le dos immobile pendant tout le mouvement.'],
            ['Une ceinture est-elle nécessaire ?', 'Pas pour apprendre. Travaille d’abord avec une charge que tu tiens dos plat sans aide. La ceinture se discute ensuite, pour les séries très lourdes.'],
        ],
        'sources' => ['lombaires-charge', 'souleve', 'rowings'],
        'lies' => ['rester-assis-toute-la-journee'],
    ],
];
