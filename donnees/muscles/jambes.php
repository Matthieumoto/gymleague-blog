<?php

declare(strict_types=1);

return [
    'fessiers' => [
        'nom' => 'Fessiers',
        'accroche' => 'Hip thrust, squat et fentes.',
        'titre' => 'Muscler ses fessiers : exercices et séance',
        'h1' => 'Comment muscler ses fessiers ?',
        'description' => 'Muscler ses fessiers : hip thrust ou squat, ce que dit l’essai qui les compare, quatre exercices, une séance type et les erreurs.',
        'reponse' => 'Associe une poussée de hanche, comme le hip thrust, et un mouvement où tu descends bas, comme le squat. Les deux font grossir les fessiers.',
        'role' => [
            'Le grand fessier ouvre la hanche : il te redresse quand tu te lèves, montes un escalier ou cours. Le moyen fessier, sur le côté, garde le bassin droit sur une jambe.',
            'Il est très actif dès que la hanche part d’une position fléchie. D’où l’intérêt de descendre bas au squat et en fente.',
        ],
        'exercices' => [
            ['hip-thrust', 'Hip thrust', 'Charge le fessier sans fatiguer le dos.', 'Haut du dos sur un banc, tibias verticaux en haut.'],
            ['squat', 'Squat', 'Fessiers et cuisses ensemble.', 'Descends aussi bas que ta technique le permet.'],
            ['sdt-roumain', 'Soulevé de terre roumain', 'Travaille le fessier étiré.', 'Recule les fesses, barre près des jambes.'],
            [null, 'Fente arrière', 'Une jambe à la fois, peu de matériel.', 'Grand pas en arrière, buste légèrement penché.'],
        ],
        'etude' => [
            'question' => 'Hip thrust ou squat pour les fessiers ?',
            'textes' => [
                'Les deux se valent pour la taille du muscle. Un essai a suivi 34 débutants pendant 9 semaines, avec le même nombre de séries. Le grand fessier a grossi de façon proche dans les deux groupes. Le squat a davantage développé les cuisses.',
                'Descendre bas compte aussi. Dans un autre essai, sur 17 hommes et 10 semaines, le grand fessier gagne 6,7 % en squat complet et 2,2 % en demi-squat. À savoir : deux auteurs du premier essai vendent des produits liés à l’entraînement, et ils le déclarent.',
            ],
        ],
        'seance' => [
            ['Hip thrust', '3 × 8 à 12', '2 min'],
            ['Squat', '3 × 6 à 10', '2 min'],
            ['Fente arrière', '2 × 10 par jambe', '1 min 30'],
        ],
        'erreurs' => [
            ['Cambrer en haut du hip thrust', 'Termine en serrant les fessiers, côtes basses. Le bas du dos ne pousse pas.'],
            ['Placer les pieds trop loin', 'L’arrière des cuisses prend le travail. Cherche des tibias verticaux en haut.'],
            ['Rester sur l’élastique', 'Les petits gestes échauffent. Pour progresser, il faut une charge qui augmente.'],
        ],
        'repere' => 'Dans le barème de Gym League, un hip thrust à deux fois ton poids de corps, barre comprise, correspond au rang Gold. Un débutant part souvent bien plus bas.',
        'faq' => [
            ['Peut-on muscler ses fessiers sans grossir des cuisses ?', 'Le hip thrust va dans ce sens : dans l’essai cité, les cuisses ont moins grossi qu’avec le squat. Les fessiers, eux, ont progressé de façon proche.'],
            ['Comment muscler ses fessiers à la maison ?', 'Fais des ponts fessiers à une jambe, des fentes arrière et des montées sur une marche. Ajoute un sac chargé quand tu dépasses 15 répétitions.'],
            ['La marche muscle-t-elle les fessiers ?', 'Sur terrain plat, l’effort reste faible. Les côtes et les escaliers demandent plus, mais ils ne remplacent pas un exercice que tu peux charger.'],
        ],
        'sources' => ['hip-thrust', 'squat-profondeur', 'volume'],
        'lies' => ['profondeur-du-squat', 'monter-les-escaliers'],
    ],
    'quadriceps' => [
        'nom' => 'Quadriceps',
        'accroche' => 'Squat, presse et leg extension.',
        'titre' => 'Muscler ses quadriceps : exercices et séance',
        'h1' => 'Comment muscler ses quadriceps ?',
        'description' => 'Muscler ses quadriceps : pourquoi associer squat et leg extension, chiffres d’un essai de 2026, une séance type et les erreurs.',
        'reponse' => 'Construis ta séance autour d’un squat ou d’une presse, puis termine par une leg extension. Les deux ne développent pas les mêmes parties de la cuisse.',
        'role' => [
            'Le quadriceps tend le genou. Il compte quatre chefs, dont le droit fémoral, au centre de la cuisse, qui croise aussi la hanche.',
            'Au squat, la hanche et le genou bougent ensemble. Le droit fémoral y travaille donc moins que les trois autres chefs.',
        ],
        'exercices' => [
            ['squat', 'Squat', 'La base, cuisses et fessiers.', 'Même profondeur à chaque répétition, talons au sol.'],
            ['front-squat', 'Front squat', 'Buste plus droit, genoux plus en avant.', 'Coudes hauts, barre posée sur les épaules.'],
            [null, 'Presse à cuisses', 'Charge lourde sans tenir la barre.', 'Descends sans décoller le bas du dos du dossier.'],
            [null, 'Leg extension', 'Cible le droit fémoral.', 'Tends complètement, puis redescends lentement.'],
        ],
        'etude' => [
            'question' => 'La leg extension est-elle utile si tu fais déjà du squat ?',
            'textes' => [
                'Oui, pour le centre de la cuisse. Un essai publié en 2026 a suivi 63 femmes débutantes pendant 8 semaines. Au milieu du droit fémoral, la leg extension donne +12,3 % d’épaisseur, contre +5,7 % au squat guidé.',
                'Le squat gagne ailleurs : +18,2 % contre +11,2 % sur le bas du vaste externe, au-dessus du genou. Associer les deux couvre donc mieux la cuisse.',
            ],
        ],
        'seance' => [
            ['Squat', '3 × 6 à 10', '2 min 30'],
            ['Presse à cuisses', '3 × 10 à 12', '2 min'],
            ['Leg extension', '3 × 10 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Charger en descendant moins', 'Un squat plus court n’est pas un squat plus fort. Fixe ta profondeur avant d’ajouter du poids.'],
            ['Verrouiller brutalement la presse', 'Garde une légère flexion en haut et contrôle le chariot.'],
            ['Comparer presse et squat en kilos', 'La presse guide la charge et l’incline. Suis chaque exercice à part.'],
        ],
        'repere' => 'Dans le barème de Gym League, un squat à 1,25 fois ton poids de corps, barre comprise, correspond au rang Gold. Pour 80 kg, cela fait 100 kg.',
        'faq' => [
            ['Comment muscler ses cuisses sans squat ?', 'La presse, les fentes et la leg extension suffisent pour une séance complète. À la maison, remplace-les par des fentes et des montées sur une marche.'],
            ['Le vélo muscle-t-il les quadriceps ?', 'Il les fait travailler longtemps avec une résistance modérée. Pour gagner de la force, garde des séries lourdes de squat ou de presse.'],
            ['Pourquoi mes genoux me gênent-ils au squat ?', 'La cause varie d’une personne à l’autre. Allège, vérifie que les talons restent au sol, et consulte un professionnel de santé si la douleur persiste.'],
        ],
        'sources' => ['leg-extension', 'squat-profondeur', 'volume'],
        'lies' => ['profondeur-du-squat', 'double-progression-musculation'],
    ],
    'ischios' => [
        'nom' => 'Ischio-jambiers',
        'accroche' => 'Ouvrir la hanche, plier le genou.',
        'titre' => 'Muscler ses ischio-jambiers : exercices, séance',
        'h1' => 'Comment muscler ses ischio-jambiers ?',
        'description' => 'Muscler ses ischio-jambiers : soulevé de terre roumain et leg curl, assis ou allongé selon un essai de 12 semaines, avec une séance type.',
        'reponse' => 'Il faut deux gestes : ouvrir la hanche et plier le genou. Un soulevé de terre roumain et un leg curl assis couvrent les deux.',
        'role' => [
            'Les ischio-jambiers occupent l’arrière de la cuisse. Ils plient le genou et ramènent la jambe vers l’arrière.',
            'La plupart croisent la hanche et le genou. Ils s’étirent donc quand tu te penches en avant, jambes presque tendues.',
        ],
        'exercices' => [
            ['sdt-roumain', 'Soulevé de terre roumain', 'Charge l’arrière de la cuisse en étirement.', 'Recule les fesses, arrête quand le dos veut s’arrondir.'],
            [null, 'Leg curl assis', 'Flexion du genou, hanche pliée.', 'Cuisses bien calées, retour lent.'],
            [null, 'Leg curl allongé', 'L’alternative si la machine assise manque.', 'Bassin plaqué sur le banc.'],
            ['sdt-classique', 'Soulevé de terre', 'Un complément lourd.', 'Pousse le sol, barre contre les jambes.'],
        ],
        'etude' => [
            'question' => 'Leg curl assis ou allongé ?',
            'textes' => [
                'Assis, si tu as le choix. Pendant 12 semaines, 20 adultes ont entraîné une jambe assis et l’autre allongé. Les ischio-jambiers ont grossi de 14 % en position assise, contre 9 % allongé.',
                'L’explication proposée est l’étirement : assis, la hanche est pliée et le muscle travaille plus long. Le squat ne les remplace pas. Dans un essai de 10 semaines, il ne les a pas fait grossir, même en descendant bas.',
            ],
        ],
        'seance' => [
            ['Soulevé de terre roumain', '3 × 8 à 10', '2 min'],
            ['Leg curl assis', '3 × 10 à 12', '1 min 30'],
        ],
        'erreurs' => [
            ['Compter sur le squat', 'Il développe surtout l’avant des cuisses et les fessiers. Prévois un exercice dédié.'],
            ['Plier trop les genoux au roumain', 'Le geste devient un soulevé classique. Garde la même légère flexion du début à la fin.'],
            ['Lâcher la descente du leg curl', 'Freine le retour pendant deux à trois secondes.'],
        ],
        'repere' => 'Dans le barème de Gym League, un soulevé de terre roumain à 1,25 fois ton poids de corps correspond au rang Gold. La barre est comprise.',
        'faq' => [
            ['Comment muscler ses ischios sans machine ?', 'Fais du soulevé de terre roumain avec des haltères. Au sol, allonge-toi sur le dos, talons sur une serviette qui glisse, puis ramène-les vers les fesses.'],
            ['Pourquoi mes ischios sont-ils raides ?', 'Une sensation de raideur ne dit pas à elle seule si le muscle est court ou faible. Travaille l’amplitude avec une charge légère et progresse doucement.'],
            ['Faut-il les travailler le même jour que les quadriceps ?', 'C’est possible et pratique. Commence par le muscle que tu veux faire progresser, tant que tu es frais.'],
        ],
        'sources' => ['leg-curl', 'squat-profondeur', 'volume'],
        'lies' => ['profondeur-du-squat', 'combien-de-seances-par-semaine'],
    ],
    'adducteurs' => [
        'nom' => 'Adducteurs',
        'accroche' => 'L’intérieur des cuisses.',
        'titre' => 'Muscler ses adducteurs : exercices et séance',
        'h1' => 'Comment muscler ses adducteurs ?',
        'description' => 'Muscler ses adducteurs, à l’intérieur des cuisses : machine, squat profond et exercice de Copenhague, une séance courte et les erreurs.',
        'reponse' => 'Descends bas au squat, puis ajoute la machine à adducteurs. Sans matériel, l’exercice de Copenhague les renforce avec le seul poids du corps.',
        'role' => [
            'Les adducteurs ramènent la cuisse vers l’intérieur et stabilisent le bassin quand tu marches ou changes de direction.',
            'Le plus gros, le grand adducteur, aide aussi à remonter du bas d’un squat. C’est pourquoi ils courbaturent après un squat profond.',
        ],
        'exercices' => [
            ['machine_adducteurs', 'Machine à adducteurs', 'Les cible directement.', 'Règle un écartement confortable et freine l’ouverture.'],
            ['squat', 'Squat profond', 'Les charge lourd avec les cuisses.', 'Descends sous la parallèle si ta technique tient.'],
            [null, 'Squat sumo', 'Pieds larges, pointes ouvertes.', 'Genoux dans l’axe des pieds.'],
            [null, 'Planche de Copenhague', 'Au poids du corps, très exigeante.', 'Sur le côté, jambe du haut sur un banc. Commence genou posé.'],
        ],
        'etude' => [
            'question' => 'Peut-on renforcer ses adducteurs sans machine ?',
            'textes' => [
                'Oui. Un essai de 8 semaines a suivi 24 jeunes footballeurs. Avec l’exercice de Copenhague, la force de freinage des adducteurs a augmenté de 35,7 %. Le groupe qui gardait son entraînement habituel n’a pas progressé.',
                'Le squat les fait aussi grossir. En 10 semaines, 17 hommes ont gagné 6,2 % de volume avec le squat complet et 2,7 % avec le demi-squat.',
            ],
        ],
        'seance' => [
            ['Squat profond', '3 × 8 à 10', '2 min'],
            ['Machine à adducteurs', '3 × 12 à 15', '1 min'],
            ['Planche de Copenhague, genou posé', '2 × 15 à 20 s par côté', '1 min'],
        ],
        'erreurs' => [
            ['Ouvrir trop la machine', 'L’aine supporte mal un étirement forcé. Élargis d’un cran après plusieurs séances.'],
            ['Commencer par Copenhague jambe tendue', 'Cette version est dure. Pose d’abord le genou sur le banc, puis passe au pied.'],
            ['Croire que la machine affine la cuisse', 'Elle renforce le muscle. Elle ne retire pas la graisse qui le couvre.'],
        ],
        'repere' => 'Dans le barème de Gym League, la machine à adducteurs à 0,9 fois ton poids de corps correspond au rang Gold. Les machines diffèrent : sers-t’en pour suivre tes propres progrès.',
        'faq' => [
            ['Comment affiner l’intérieur des cuisses ?', 'Aucun exercice ne retire la graisse à un endroit choisi. Le muscle se renforce avec l’entraînement, et la graisse baisse sur tout le corps avec l’alimentation et l’activité.'],
            ['Que faire en cas de douleur à l’aine ?', 'Arrête les exercices qui la déclenchent et consulte un professionnel de santé. Ne force pas l’écartement pour assouplir.'],
            ['Combien de séries par semaine pour les adducteurs ?', 'Commence par 3 à 6 séries dédiées, car le squat et les fentes les sollicitent déjà. Augmente si tu récupères bien.'],
        ],
        'sources' => ['copenhague', 'squat-profondeur', 'volume'],
        'lies' => ['profondeur-du-squat'],
    ],
    'mollets' => [
        'nom' => 'Mollets',
        'accroche' => 'Extensions debout avant tout.',
        'titre' => 'Muscler ses mollets : exercices et séance type',
        'h1' => 'Comment muscler ses mollets ?',
        'description' => 'Muscler ses mollets : pourquoi l’extension debout l’emporte sur l’assise dans un essai de 12 semaines, une séance type et les erreurs.',
        'reponse' => 'Donne la priorité aux extensions debout, jambe tendue, avec toute l’amplitude. L’extension assise vient en complément.',
        'role' => [
            'Le mollet réunit deux muscles. Le gastrocnémien, visible, croise le genou et la cheville. Le soléaire, dessous, ne croise que la cheville.',
            'Genou plié, le gastrocnémien est raccourci et pousse moins. Genou tendu, les deux travaillent.',
        ],
        'exercices' => [
            ['calf-raise-debout', 'Extension de mollets debout', 'L’exercice principal.', 'Descends le talon sous la marche, monte sur la pointe.'],
            [null, 'Extension sur une jambe', 'Sans machine, sur une marche.', 'Tiens-toi d’une main, garde le genou tendu.'],
            [null, 'Extension à la presse', 'Lourd et stable.', 'Avant du pied sur le plateau, genoux presque tendus.'],
            [null, 'Extension assise', 'Vise surtout le soléaire.', 'Pause d’une seconde en bas, sans rebond.'],
        ],
        'etude' => [
            'question' => 'Mollets debout ou assis ?',
            'textes' => [
                'Debout, nettement. Pendant 12 semaines, 14 débutants ont travaillé une jambe debout et l’autre assis. Le volume du mollet a gagné 5,6 % debout, contre 2,1 % assis.',
                'L’écart vient du gastrocnémien : 12,4 % contre 1,7 % pour sa partie externe. Le soléaire progresse autant dans les deux cas. L’essai est petit, mais chaque personne servait de comparaison à elle-même.',
            ],
        ],
        'seance' => [
            ['Extension debout', '4 × 8 à 12', '1 min 30'],
            ['Extension sur une jambe, sur une marche', '2 × 12 à 15', '1 min'],
        ],
        'erreurs' => [
            ['Rebondir en bas', 'Le tendon renvoie la charge à la place du muscle. Marque une pause d’une seconde.'],
            ['Raccourcir le mouvement', 'La course de la cheville est courte. Baisse le poids et descends vraiment le talon.'],
            ['Les bâcler en fin de séance', 'Passe-les en premier une fois sur deux si tu veux qu’ils progressent.'],
        ],
        'repere' => 'Dans le barème de Gym League, l’extension debout à 1,5 fois ton poids de corps correspond au rang Gold. Les machines diffèrent : compare-toi surtout à toi-même.',
        'faq' => [
            ['Pourquoi mes mollets ne grossissent-ils pas ?', 'Le mollet répond moins que d’autres muscles à la musculation, comme le notent les auteurs de l’essai cité. Vérifie d’abord l’amplitude, puis le nombre de séries lourdes.'],
            ['La course à pied muscle-t-elle les mollets ?', 'Elle les fait beaucoup travailler, mais avec le même effort répété. Pour gagner en volume, ajoute des extensions que tu peux charger de plus en plus.'],
            ['Combien de fois par semaine travailler ses mollets ?', 'Deux fois par semaine, comme dans l’essai cité. Chaque jambe y faisait 5 séries de 10 répétitions par séance.'],
        ],
        'sources' => ['mollets', 'volume', 'charge'],
        'lies' => ['monter-les-escaliers', '10000-pas-par-jour'],
    ],
];
