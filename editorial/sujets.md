# Backlog éditorial : 30 idées d'articles

Ce fichier est la file d'attente des sujets. Ce sont des **idées**, pas des affirmations : aucun chiffre ni résultat d'étude n'y est avancé. Chaque article doit retrouver ses faits dans les sources, comme le décrit `charte.md`.

## Comment lire une idée

- Identifiant : `M` musculation, `F` fitness, `N` nutrition, puis deux chiffres. Le titre est un titre de travail.
- **Mots-clés** : le premier est le mot-clé principal (celui qui sert à la règle de chevauchement).
- **Format** : une valeur de la liste de `charte.md` (guide chiffré, comparatif, mythe vs preuve, technique, programme, méthode pas à pas, checklist, FAQ sourcée, calculateur).
- **Outil** : `aucun`, `existant : <id>` (un identifiant de `config.php`, utilisable tel quel) ou `à créer : <nom>`. Un outil à créer est une tâche de développement séparée (gabarit, script, calcul pur, tests Node, entrée dans `config.php`). Une tâche d'article ne le crée pas : elle publie l'article sans outil.
- **Sources à vérifier** : des pistes, jamais des chiffres. Seuls les domaines de `trusted_source_domains` peuvent être liés (who.int, anses.fr, acsm.org, jissn.biomedcentral.com, pubmed.ncbi.nlm.nih.gov, pmc.ncbi.nlm.nih.gov, doi.org, sante.fr, inserm.fr, europepmc.org, etc.). Un domaine hors liste est signalé « hors liste » : passer par la version DOI, PubMed ou PMC de la source, ou attendre qu'un humain l'ajoute à `reviewed_domains`.
- **Statut** : `à faire`, puis `fait (slug, AAAA-MM-JJ)` une fois l'article publié. Une idée faite reste dans le fichier (historique) ; le test exige au moins 30 idées `à faire`.

## Règle de chevauchement (appliquée à chaque idée ci-dessous)

Deux articles se chevauchent, et le second est refusé ou doit changer d'angle, si l'un de ces points est vrai :

1. **Même question** : même sujet principal **et** même décision ou même population. Se poser la question « un lecteur qui a lu l'un des deux a-t-il encore une raison de lire l'autre ? ». Un changement de population ne suffit que si les sources et les chiffres changent aussi.
2. **Mots-clés** : 3 expressions normalisées (minuscules, sans accents ni ponctuation) en commun, ou le mot-clé principal de l'un présent chez l'autre.
3. **Apprentissages** : plus d'un apprentissage de la liste de l'un reformule un apprentissage de l'autre.
4. **Chiffres déjà publiés** : un chiffre déjà expliqué dans un article du registre se cite par un lien interne (`/rubrique/slug/`), il ne s'explique pas une seconde fois.

Le test `tests/editorial_tests.php` applique les points 2 (sur le registre) et l'unicité de l'intention ; les points 1, 3 et 4 relèvent du jugement de la tâche, avec la charte.

## Ordre conseillé pour les prochaines publications

Les trois articles existants sont des guides chiffrés ou comparatifs pour un adulte en bonne santé, un par rubrique. Pour diversifier : éviter deux fois de suite le même format ou la même cible, et commencer par des idées sans dépendance. Ordre de choix : file prioritaire de la charte, section 2, point 4.

Dépendances : N01 après N02 ; N06, N08 et N10 après la vérification des teneurs Ciqual (voir `revue-articles.md`) ; M05 et M03 renvoient vers l'article séances par un lien interne ; F03 et M04 ne se publient pas à la suite (même format, même cible) ; M06 et F09 non plus.

---

## Musculation

### M01 Squat : jusqu'où descendre ?
- **Intention** : Jusqu'où dois-je descendre au squat pour progresser sans me blesser ?
- **Angle** : Compare ce que disent les revues sur l'amplitude (demi-squat, parallèle, profond) pour la force et le muscle, et sépare ce qui est étayé de la tradition de salle.
- **Format** : technique (exécution en étapes, schéma des trois profondeurs)
- **Audience** : débutant en salle qui s'entraîne seul, sans coach
- **Mots-clés** : profondeur du squat ; squat parallèle ou complet ; amplitude de mouvement musculation ; technique du squat débutant
- **Pas de chevauchement** : aucun article du registre ne traite d'un exercice précis ni de l'amplitude ; l'article développé couché parle de charges, pas de technique.
- **Outil** : aucun
- **Sources à vérifier** : revue systématique sur l'amplitude de mouvement et la croissance musculaire (PubMed : « range of motion resistance training hypertrophy systematic review ») ; prise de position ACSM 2009 sur la progression (déjà dans le registre, à lier).
- **Statut** : fait (profondeur-du-squat, 2026-12-25)

### M02 S'entraîner à l'échec musculaire ?
- **Intention** : Faut-il aller jusqu'à l'échec à chaque série pour prendre du muscle ?
- **Angle** : Résume les méta-analyses qui comparent séries menées à l'échec et séries arrêtées avant, puis montre comment estimer ses répétitions en réserve.
- **Format** : mythe vs preuve
- **Audience** : pratiquant intermédiaire qui s'épuise ou stagne
- **Mots-clés** : échec musculaire ; répétitions en réserve ; s'entraîner à l'échec ou non ; proximité de l'échec hypertrophie
- **Pas de chevauchement** : l'article séances traite fréquence et volume hebdomadaires, pas l'intensité d'effort d'une série ; question et mots-clés différents.
- **Outil** : à créer : échelle de répétitions en réserve, seulement si une échelle sourcée est trouvée ; sinon aucun
- **Sources à vérifier** : méta-analyse échec vs non-échec (PubMed : « resistance training to failure non-failure meta-analysis ») ; études de validité de l'échelle de répétitions en réserve (PubMed : « repetitions in reserve scale validity »).
- **Statut** : à faire

### M03 Charges lourdes ou légères ?
- **Intention** : Vaut-il mieux soulever lourd en peu de répétitions ou léger en beaucoup pour gagner en force et en muscle ?
- **Angle** : Sépare l'effet de la charge sur la force de son effet sur la taille du muscle, d'après les revues, et relie le résultat à ce qui est faisable en salle ou à la maison.
- **Format** : comparatif (tableau charge, répétitions, effet observé par objectif)
- **Audience** : pratiquant qui hésite entre deux programmes, ou qui n'a que de petits poids
- **Mots-clés** : charges lourdes ou légères ; fourchette de répétitions hypertrophie ; nombre de répétitions par série ; charges légères séries longues
- **Pas de chevauchement** : l'article séances cite les fourchettes de répétitions de l'ACSM sans comparer les charges ; ici la question est le choix de la charge, et ses chiffres ACSM se citent par lien interne sans être réexpliqués.
- **Outil** : aucun
- **Sources à vérifier** : méta-analyse charges faibles vs élevées (PubMed : « low-load high-load resistance training meta-analysis ») ; ACSM 2009 (déjà citée).
- **Statut** : à faire

### M04 Première séance en salle : que faire concrètement ?
- **Intention** : Que faire concrètement pendant une séance de musculation quand on débute en salle ?
- **Angle** : Une séance corps entier lisible en tableau (exercices, séries, répétitions, repos), où chaque choix est relié à une source ou signalé comme convention de salle, pas comme preuve.
- **Format** : programme
- **Audience** : débutant à sa première inscription
- **Mots-clés** : programme musculation débutant salle ; séance corps entier débutant ; que faire à la salle de sport ; exercices de base musculation
- **Pas de chevauchement** : l'article séances répond à « combien de séances », pas à « quels exercices et combien de séries » ; ne pas publier juste après F03 (même format, même cible).
- **Outil** : existant : seances-semaine (pour placer ses séances dans la semaine)
- **Sources à vérifier** : ACSM 2009 (déjà citée, à lier) ; lignes directrices OMS 2020 (who.int, tous les grands groupes musculaires) ; revues sur le choix et l'ordre des exercices (PubMed).
- **Statut** : à faire

### M05 Augmenter ses charges : la double progression
- **Intention** : Comment augmenter mes charges d'une semaine à l'autre sans stagner ni me blesser ?
- **Angle** : Méthode pas à pas de la double progression (monter les répétitions, puis la charge), avec exemples chiffrés calculés dans l'article ; la règle est présentée comme une convention d'entraîneur, la seule donnée sourcée étant le repère ACSM déjà publié.
- **Format** : méthode pas à pas
- **Audience** : novice ou intermédiaire dont les charges stagnent
- **Mots-clés** : surcharge progressive ; double progression musculation ; comment augmenter les charges ; progresser en musculation
- **Pas de chevauchement** : l'article séances cite la hausse de 2 à 10 % en une phrase et l'article développé couché donne un conseil générique ; ici c'est tout l'objet, avec un exemple chiffré, et le repère ACSM se cite par lien interne.
- **Outil** : existant : double-progression
- **Sources à vérifier** : ACSM 2009 (déjà citée) ; revue sur la surcharge progressive (PubMed : « progressive overload resistance training review »).
- **Statut** : fait (double-progression-musculation, 2026-12-09)

### M06 Musculation et femmes : questions fréquentes
- **Intention** : Soulever lourd fait-il prendre du volume aux femmes, et leur entraînement doit-il différer de celui des hommes ?
- **Angle** : Cinq questions fréquentes, chacune répondue d'après les revues qui comparent les sexes (force, muscle, récupération), avec le rappel de la faible part de femmes dans les essais.
- **Format** : FAQ sourcée
- **Audience** : femmes débutantes ou hésitantes
- **Mots-clés** : musculation femme ; soulever lourd femme ; différences hommes femmes entraînement ; prise de muscle femme
- **Pas de chevauchement** : aucun article du registre ne s'adresse aux femmes ; l'article développé couché ne les aborde que par des ratios de charge. Ne pas publier juste avant ou après F09 (même audience).
- **Outil** : aucun
- **Sources à vérifier** : méta-analyse sur les différences entre sexes en entraînement en résistance (PubMed : « sex differences resistance training meta-analysis ») ; OMS 2020 pour les repères de santé.
- **Statut** : à faire

### M07 Perdre moins de muscle avec l'âge
- **Intention** : Comment limiter la perte de muscle qui accompagne l'âge, à partir de 40 ans ?
- **Angle** : Distingue ce que disent les consensus sur la perte musculaire liée à l'âge, ce que la musculation change dans les essais chez les adultes d'âge moyen et plus âgés, et ce qui reste mal établi autour de 40 à 50 ans.
- **Format** : guide chiffré
- **Audience** : adultes de 40 ans et plus
- **Mots-clés** : perte de muscle avec l'âge ; musculation après 40 ans ; sarcopénie prévention ; force musculaire et âge
- **Pas de chevauchement** : l'article séances ne cite l'OMS pour les 65 ans et plus qu'en une phrase et signale le manque de données chez les personnes âgées ; ici l'âge est le sujet. Ne pas publier juste avant ou après F05.
- **Outil** : aucun
- **Sources à vérifier** : OMS 2020 (65 ans et plus) ; consensus sur la sarcopénie et méta-analyses d'entraînement chez les adultes âgés (PubMed, doi.org) ; dossiers de l'Inserm (inserm.fr).
- **Statut** : fait (perte-de-muscle-avec-lage, 2026-12-18)

### M08 Cardio et musculation : se gênent-ils ?
- **Intention** : Le cardio freine-t-il la prise de muscle quand on fait aussi de la musculation ?
- **Angle** : Examine ce que montrent les méta-analyses sur la taille du muscle, la force et la capacité aérobie quand les deux entraînements sont combinés, selon le type de cardio.
- **Format** : mythe vs preuve
- **Audience** : pratiquant qui court ou pédale en plus de la salle
- **Mots-clés** : cardio et prise de muscle ; effet d'interférence ; musculation et course à pied ; entraînement concurrent
- **Pas de chevauchement** : l'article séances recommande endurance et renforcement ensemble (OMS) sans traiter leur compatibilité.
- **Outil** : existant : seances-semaine (pour situer sa semaine, à titre indicatif)
- **Sources à vérifier** : méta-analyses sur l'entraînement concurrent (PubMed : « concurrent training meta-analysis hypertrophy strength ») ; OMS 2020.
- **Statut** : à faire

### M09 Les courbatures : signe de progrès ?
- **Intention** : Les courbatures prouvent-elles que la séance était efficace ?
- **Angle** : Confronte l'idée « pas de courbatures, pas de progrès » à ce que disent les revues sur la douleur musculaire retardée et l'adaptation, et donne d'autres repères pour juger une séance.
- **Format** : mythe vs preuve
- **Audience** : débutant, reprise après une pause
- **Mots-clés** : courbatures musculation ; douleur musculaire retardée ; courbatures signe de progrès ; récupération après la séance
- **Pas de chevauchement** : aucun article du registre ne traite de la récupération. Les étirements (F04) ne sont abordés que par un lien interne.
- **Outil** : aucun
- **Sources à vérifier** : revue sur la douleur musculaire retardée et l'hypertrophie (PubMed : « delayed onset muscle soreness hypertrophy review ») ; revue Cochrane sur les étirements et les courbatures (cochranelibrary.com hors liste : passer par PubMed ou le DOI).
- **Statut** : à faire

### M10 Plateau : que vérifier avant de changer de programme ?
- **Intention** : Je ne progresse plus depuis des semaines : que vérifier avant de changer de programme, et une semaine de décharge est-elle utile ?
- **Angle** : Checklist de diagnostic (volume, récupération, calories, technique) qui distingue l'étayé de la pratique de terrain, avec l'aveu explicite des preuves minces sur la décharge.
- **Format** : checklist
- **Audience** : pratiquant intermédiaire
- **Mots-clés** : plateau musculation ; semaine de décharge ; stagnation en musculation ; pourquoi je ne progresse plus
- **Pas de chevauchement** : l'article séances donne fréquence et volume, l'article protéines un seul paragraphe sur la vérification des résultats ; ici le diagnostic complet. Règle d'arrêt : si moins de deux sources solides sur la décharge, ne traiter que le diagnostic et écrire que la décharge n'est pas démontrée.
- **Outil** : aucun
- **Sources à vérifier** : études ou enquêtes sur la décharge (PubMed : « deload resistance training ») ; ACSM 2009.
- **Statut** : à faire

---

### M12 Squat barre haute ou barre basse ?
- **Intention** : Faut-il poser la barre haute ou basse sur le dos au squat quand on débute ?
- **Angle** : Compare les deux positions d'après les études (muscles sollicités, inclinaison du buste, charge soulevée) et dit ce qui relève de la préférence.
- **Format** : comparatif
- **Audience** : débutant en salle qui choisit sa technique
- **Mots-clés** : squat barre haute ou basse ; high bar low bar ; position de la barre au squat ; buste penché au squat
- **Pas de chevauchement** : l'article profondeur du squat traite l'amplitude, pas la position de la barre.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « high bar low bar back squat systematic review ».
- **Statut** : à faire


### M11 Repos entre les séries : combien de temps ?
- **Intention** : Combien de temps dois-je me reposer entre deux séries pour progresser ?
- **Angle** : Confronte les durées de repos usuelles de salle à ce que disent les essais et les revues sur la force et le muscle, et donne une façon de choisir son repos selon l'exercice sans promettre un chiffre unique.
- **Format** : guide chiffré
- **Audience** : pratiquant intermédiaire pressé par le temps
- **Mots-clés** : repos entre les séries musculation ; temps de repos hypertrophie ; pause entre les séries force ; durée d'une séance de musculation
- **Pas de chevauchement** : aucun article du registre ne traite du repos ; l'article double progression parle de charge et de répétitions, pas de récupération entre séries.
- **Outil** : aucun
- **Sources à vérifier** : revue systématique sur la durée de repos entre les séries (PubMed : « rest interval between sets resistance training systematic review ») ; ACSM 2009 et 2026 (déjà dans le registre, à lier).
- **Statut** : fait (repos-entre-les-series, 2026-12-30)

### M13 Tempo : à quelle vitesse faire ses répétitions ?
- **Intention** : Faut-il descendre lentement la charge pour progresser davantage ?
- **Angle** : Résume ce que les synthèses disent de la durée d'une répétition pour le muscle et la force, avec une façon simple de compter.
- **Format** : mythe vs preuve
- **Audience** : pratiquant intermédiaire qui ralentit ses répétitions
- **Mots-clés** : tempo musculation ; vitesse des répétitions ; descente lente musculation ; temps sous tension
- **Pas de chevauchement** : aucun article du registre ne traite de la vitesse d'exécution.
- **Outil** : aucun
- **Sources à vérifier** : revue systématique sur la durée des répétitions (PubMed : « repetition duration muscle hypertrophy systematic review »).
- **Statut** : à faire

## Fitness

### F01 10 000 pas par jour : faut-il vraiment ?
- **Intention** : Faut-il vraiment marcher 10 000 pas par jour pour être en bonne santé ?
- **Angle** : Compare le chiffre populaire aux études de cohortes sur le nombre de pas et la santé, puis le traduit en objectifs réalistes selon son point de départ.
- **Format** : mythe vs preuve
- **Audience** : sédentaire, travail de bureau, débutant complet
- **Mots-clés** : 10 000 pas par jour ; nombre de pas recommandé ; marcher pour la santé ; combien de pas par jour
- **Pas de chevauchement** : l'article séances compte en minutes d'endurance (OMS) et ne parle pas de pas ; ses 150 à 300 minutes se citent par lien interne sans être réexpliquées.
- **Outil** : à créer : conversion pas et minutes, seulement si une cadence est sourcée ; sinon aucun
- **Sources à vérifier** : méta-analyses de cohortes sur les pas et la mortalité (PubMed : « daily steps all-cause mortality meta-analysis ») ; OMS 2020.
- **Statut** : fait (10000-pas-par-jour, 2026-12-13)

### F02 Intensité modérée ou soutenue : comment le savoir ?
- **Intention** : Comment savoir si je fais du cardio d'intensité modérée ou soutenue, sans montre connectée ?
- **Angle** : Compare trois méthodes accessibles (test de la parole, effort perçu, fréquence cardiaque) et ce que disent les études de leur fiabilité ; complète les minutes de l'article séances.
- **Format** : technique
- **Audience** : débutant en cardio, sceptique envers les montres
- **Mots-clés** : intensité modérée ou soutenue ; test de la parole cardio ; échelle d'effort perçu ; fréquence cardiaque maximale
- **Pas de chevauchement** : l'article séances donne les minutes par intensité sans dire comment reconnaître l'intensité.
- **Outil** : à créer : zones d'intensité (formules de fréquence cardiaque maximale comparées, avec avertissement d'imprécision)
- **Sources à vérifier** : OMS 2020 (définitions d'intensité) ; prise de position ACSM sur la quantité et la qualité de l'exercice (acsm.org, à vérifier) ; études de validité du test de la parole et des formules de fréquence cardiaque maximale (PubMed).
- **Statut** : à faire

### F03 S'entraîner chez soi sans aucun matériel
- **Intention** : Quel entraînement faire chez soi, sans aucun matériel, quand on débute ?
- **Angle** : Programme de 4 semaines au poids du corps en tableau de séances avec progressions, et clarté sur ce que les études n'établissent pas entre poids du corps et charges.
- **Format** : programme
- **Audience** : maison sans matériel, débutant, petit budget
- **Mots-clés** : entraînement à la maison sans matériel ; programme poids du corps débutant ; pompes squats gainage débutant ; sport chez soi
- **Pas de chevauchement** : aucun article du registre ne propose d'exercices ; ne pas publier juste après M04 (même format, même cible).
- **Outil** : existant : seances-semaine
- **Sources à vérifier** : ACSM 2009 (déjà citée) ; OMS 2020 (renforcement au moins 2 jours) ; revues sur l'entraînement au poids du corps (PubMed).
- **Statut** : fait (sentrainer-chez-soi-sans-materiel, 2026-12-15)

### F04 S'étirer : avant, après ou jamais ?
- **Intention** : Faut-il s'étirer avant ou après la séance, et pour quel bénéfice ?
- **Angle** : Sépare trois questions que l'on mélange (prévention des blessures, performance, souplesse) et donne pour chacune ce que disent les revues, en tableau.
- **Format** : comparatif
- **Audience** : tout public, personnes raides ou sédentaires
- **Mots-clés** : s'étirer avant ou après le sport ; étirements statiques ; souplesse et mobilité ; échauffement et étirements
- **Pas de chevauchement** : les courbatures (M09) ne sont abordées que par un lien interne ; aucun article du registre ne parle de mobilité.
- **Outil** : aucun
- **Sources à vérifier** : prise de position ACSM sur la quantité et la qualité de l'exercice (volet souplesse, à vérifier) ; revue Cochrane sur les étirements (cochranelibrary.com hors liste : via PubMed ou DOI) ; revues sur étirements et performance (PubMed).
- **Statut** : à faire

### F05 Reprendre le sport après 50 ans
- **Intention** : Comment reprendre une activité physique après 50 ans et une longue période d'inactivité ?
- **Angle** : Plan progressif sur 8 semaines construit à partir des repères de l'OMS, avec points de vigilance et situations où demander un avis médical, sans conseil individuel.
- **Format** : programme
- **Audience** : 50 ans et plus, reprise après arrêt
- **Mots-clés** : reprendre le sport après 50 ans ; activité physique seniors ; reprise après longue inactivité ; marche et renforcement progressifs
- **Pas de chevauchement** : M07 concerne la perte de muscle et la musculation ; F05 concerne la reprise de toute activité (marche, équilibre, force). Ne pas les publier à la suite.
- **Outil** : existant : seances-semaine, à n'utiliser qu'avec la précision que ses repères visent les 18 à 64 ans
- **Sources à vérifier** : OMS 2020 (65 ans et plus : équilibre et force) ; recommandations de la Haute Autorité de Santé (has-sante.fr hors liste) ; dossiers de l'Inserm.
- **Statut** : à faire

### F06 Commencer à courir sans se blesser
- **Intention** : Comment commencer à courir sans se blesser ?
- **Angle** : Examine ce qui est documenté sur les blessures de coureurs débutants et la progression du volume, et présente un plan marche-course comme une convention, pas comme une preuve.
- **Format** : méthode pas à pas
- **Audience** : débutant en course à pied
- **Mots-clés** : commencer à courir débutant ; plan marche course ; blessures course à pied ; progression de la distance
- **Pas de chevauchement** : aucun article de cardio ; M08 porte sur la compatibilité avec la musculation, pas sur le démarrage. Règle d'arrêt : si les sources sur la progression sont minces, l'écrire noir sur blanc.
- **Outil** : aucun
- **Sources à vérifier** : revue sur l'incidence des blessures chez les coureurs (PubMed : « running-related injuries incidence systematic review ») ; OMS 2020 pour l'intensité.
- **Statut** : à faire

### F07 Matériel à petit budget pour s'entraîner chez soi
- **Intention** : Quel matériel acheter pour s'entraîner chez soi avec un budget serré ?
- **Angle** : Compare élastiques, haltères réglables, barre de traction et kettlebell par prix et par exercices possibles, avec des prix relevés et datés, et ce que disent les études sur l'entraînement aux élastiques.
- **Format** : comparatif
- **Audience** : petit budget, maison
- **Mots-clés** : matériel musculation maison petit budget ; élastiques ou haltères ; que acheter pour s'entraîner chez soi ; salle de sport à la maison
- **Pas de chevauchement** : F03 est un programme sans matériel ; F07 est un choix d'achat. Règle d'arrêt : sans prix vérifiables et datés, ne pas publier.
- **Outil** : aucun
- **Sources à vérifier** : revue comparant résistance élastique et charges conventionnelles (PubMed : « elastic resistance versus conventional resistance training meta-analysis ») ; prix relevés par la tâche, datés (aucun lien nécessaire).
- **Statut** : à faire

### F08 Assis toute la journée : que changer ?
- **Intention** : Comment limiter les effets de longues heures assis par jour quand on travaille au bureau ?
- **Angle** : Part de la limite des lignes directrices de l'OMS (preuves trop minces pour fixer un seuil de temps assis, déjà signalée dans l'article séances), examine les études sur les pauses de mouvement et propose une routine chiffrée.
- **Format** : checklist
- **Audience** : bureau et télétravail
- **Mots-clés** : rester assis toute la journée ; pauses de mouvement au bureau ; sédentarité effets sur la santé ; marcher pendant le travail
- **Pas de chevauchement** : l'article séances ne consacre qu'une phrase à la sédentarité ; ici c'est le sujet complet, avec des études ciblées sur les pauses.
- **Outil** : aucun
- **Sources à vérifier** : OMS 2020 (comportement sédentaire) ; essais randomisés sur les pauses de mouvement (PubMed : « breaking up sitting randomized trial »).
- **Statut** : fait (rester-assis-toute-la-journee, 2026-12-21)

### F09 Cycle menstruel : adapter son entraînement ?
- **Intention** : Faut-il adapter son entraînement à son cycle menstruel ?
- **Angle** : Examine ce que disent les revues sur la performance selon les phases du cycle, avec la limite principale annoncée d'avance : études petites et hétérogènes.
- **Format** : mythe vs preuve
- **Audience** : femmes qui s'entraînent régulièrement
- **Mots-clés** : entraînement et cycle menstruel ; sport règles performance ; phases du cycle musculation ; adapter le sport à son cycle
- **Pas de chevauchement** : M06 traite des différences entre sexes en général ; F09 est propre au cycle. Ne pas publier à la suite (même audience). Règle d'arrêt : si les preuves sont trop faibles, l'écrire et renvoyer à l'écoute de ses sensations, sans conseil médical.
- **Outil** : aucun
- **Sources à vérifier** : revue systématique sur la phase du cycle et la performance (PubMed : « menstrual cycle phase exercise performance systematic review ») ; OMS 2020.
- **Statut** : à faire

### F10 Seulement 20 minutes : intervalles ou cardio continu ?
- **Intention** : Quand on n'a que 20 minutes, vaut-il mieux faire des intervalles intenses ou un cardio continu ?
- **Angle** : Compare les essais de HIIT court et de cardio continu sur la capacité aérobie et le temps requis, et signale fatigue et précautions pour les débutants.
- **Format** : comparatif
- **Audience** : emploi du temps chargé, étudiants, parents
- **Mots-clés** : HIIT ou cardio continu ; entraînement de 20 minutes ; sport quand on manque de temps ; intervalles intenses
- **Pas de chevauchement** : l'article séances donne l'équivalence entre minutes soutenues et modérées, qui se cite par lien interne ; ici la question est le choix du format de séance.
- **Outil** : aucun
- **Sources à vérifier** : méta-analyses HIIT contre cardio continu (PubMed : « high-intensity interval training versus moderate-intensity continuous training meta-analysis ») ; OMS 2020.
- **Statut** : à faire

### F11 Fitness ou musculation : quelle différence ?
- **Intention** : Quelle est la différence entre le fitness et la musculation, et lequel choisir selon mon objectif ?
- **Angle** : Compare les deux selon l'objectif (force, muscle, endurance, santé) à partir des repères officiels, avec un tableau de choix.
- **Format** : comparatif
- **Audience** : débutant qui hésite avant de s’inscrire en salle
- **Mots-clés** : différence fitness musculation ; fitness ou musculation ; choisir entre fitness et musculation ; cours de fitness débutant
- **Pas de chevauchement** : aucun article du registre ne compare deux pratiques ; l'article séances donne la fréquence, qui se cite par lien interne.
- **Outil** : aucun
- **Sources à vérifier** : OMS 2020 sur l’activité physique ; positions ACSM sur la force et l’endurance.
- **Statut** : à faire

### F12 Quel est le meilleur moment pour s’entraîner ?
- **Intention** : Vaut-il mieux s'entraîner le matin, le midi ou le soir pour progresser ?
- **Angle** : Sépare ce que montrent les essais comparant matin et soir de la préférence personnelle et de la régularité.
- **Format** : mythe vs preuve
- **Audience** : actifs et étudiants qui cherchent un créneau
- **Mots-clés** : meilleur moment pour faire du sport ; sport le matin ou le soir ; heure idéale pour s’entraîner ; sport et horaires
- **Pas de chevauchement** : aucun article du registre ne traite de l'horaire ; l'article séances traite de la fréquence.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « morning versus evening exercise training meta-analysis ».
- **Statut** : à faire

### F13 Bracelet connecté : fait-il bouger plus ?
- **Intention** : Un podomètre ou une montre connectée aide-t-il vraiment à bouger davantage sur la durée ?
- **Angle** : Examine les essais sur les appareils qui comptent l'activité, leur effet dans le temps et leurs limites de précision.
- **Format** : comparatif
- **Audience** : personnes qui hésitent à acheter un appareil
- **Mots-clés** : montre connectée motivation sport ; podomètre efficacité ; bracelet connecté activité physique ; précision compteur de pas
- **Pas de chevauchement** : l'article sur les 10 000 pas traite du nombre de pas et de la santé, pas de l'effet des appareils ; lien interne.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « wearable activity trackers physical activity meta-analysis ».
- **Statut** : à faire

### F14 Des pompes tous les jours : bonne ou mauvaise idée ?
- **Intention** : Peut-on faire des pompes tous les jours, et combien, sans que ce soit inutile ?
- **Angle** : Confronte les défis quotidiens aux études sur la fréquence et le volume, calcul des séries hebdomadaires à l'appui.
- **Format** : mythe vs preuve
- **Audience** : débutant tenté par un défi de pompes
- **Mots-clés** : pompes tous les jours ; combien de pompes par jour ; défi 100 pompes ; récupération après les pompes
- **Pas de chevauchement** : l'article sur l'entraînement chez soi donne un plan à 3 séances et ne traite pas des défis quotidiens ; l'article séances porte sur la fréquence générale ; liens internes.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « daily resistance training frequency push-up trial » ; ACSM 2026 (PMC).
- **Statut** : à faire

### F15 Monter les escaliers : un vrai exercice ?
- **Intention** : Monter les escaliers chaque jour compte-t-il comme un exercice, et combien d'étages faut-il viser ?
- **Angle** : Examine les cohortes et les essais sur la montée d'escaliers (risque cardiovasculaire, capacité cardio), traduit le résultat en étages par jour et signale que ce sont des associations.
- **Format** : FAQ sourcée
- **Audience** : actifs et étudiants sans salle, immeubles sans ascenseur
- **Mots-clés** : monter les escaliers sport ; combien d'étages par jour ; escaliers et santé du cœur ; monter les escaliers tous les jours
- **Pas de chevauchement** : l'article sur rester assis teste des pauses de marche de 2 minutes contre la glycémie ; l'article sur les 10 000 pas parle du nombre de pas ; ici la question est l'effort court et intense de la montée, avec des sources différentes. Lien interne vers les deux.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « stair climbing cardiorespiratory fitness randomized trial » ; PubMed : « stair climbing cardiovascular disease cohort UK Biobank » ; OMS 2020 (intensité).
- **Statut** : fait (monter-les-escaliers, 2026-12-28)

### F16 Corde à sauter : un cardio efficace ?
- **Intention** : La corde à sauter est-elle un cardio efficace, et comment débuter ?
- **Angle** : Examine les essais sur la corde à sauter et la capacité aérobie, donne une progression en minutes et dit ce qui n'est pas documenté sur les chocs.
- **Format** : méthode pas à pas
- **Audience** : petit budget, peu de place chez soi
- **Mots-clés** : corde à sauter cardio ; corde à sauter débutant ; combien de temps de corde à sauter ; sauter à la corde bienfaits
- **Pas de chevauchement** : aucun article du registre ne traite de la corde ; F06 porte sur la course.
- **Outil** : aucun
- **Sources à vérifier** : PubMed : « jump rope training randomized controlled trial » ; OMS 2020 (intensité).
- **Statut** : à faire

---

## Nutrition

### N01 Déficit calorique : de combien réduire ?
- **Intention** : De combien réduire mes calories pour perdre du gras sans perdre trop de muscle ?
- **Angle** : Relie la taille du déficit, la vitesse de perte et la masse maigre d'après la prise de position de l'ISSN sur les régimes et la composition corporelle, avec un exemple chiffré calculé dans l'article.
- **Format** : guide chiffré
- **Audience** : adulte en bonne santé qui veut perdre du gras, avec rappel de consulter en cas de pathologie ou de surpoids important
- **Mots-clés** : déficit calorique ; perdre du gras sans perdre de muscle ; vitesse de perte de poids ; sèche musculation
- **Pas de chevauchement** : l'article protéines n'a qu'un paragraphe sur les protéines en déficit ; ici ce sont les calories, et ses g/kg se citent par lien interne. À publier après N02.
- **Outil** : aucun
- **Sources à vérifier** : prise de position ISSN sur les régimes et la composition corporelle (jissn.biomedcentral.com) ; références nutritionnelles de l'ANSES (anses.fr) ; revues PubMed sur la vitesse de perte et la masse maigre.
- **Statut** : à faire

### N02 Estimer ses besoins en calories
- **Intention** : Comment estimer mes besoins en calories par jour, et quelle confiance donner aux formules ?
- **Angle** : Compare les formules courantes à des mesures dans les revues, puis donne une méthode pour ajuster sur 2 à 3 semaines à partir de son poids réel.
- **Format** : comparatif
- **Audience** : débutant en nutrition sportive
- **Mots-clés** : besoins caloriques par jour ; calcul du métabolisme de base ; formule Mifflin Harris-Benedict ; dépense énergétique journalière
- **Pas de chevauchement** : N01 répond à « de combien réduire », N02 à « combien je dépense » ; aucun article du registre ne parle de calories.
- **Outil** : à créer : besoins caloriques (calcul pur, avec marge d'erreur affichée)
- **Sources à vérifier** : revue systématique comparant les équations de prédiction du métabolisme de repos (PubMed : « predictive equations resting metabolic rate systematic review ») ; références énergétiques de l'ANSES.
- **Statut** : à faire

### N03 Combien boire pendant l'entraînement ?
- **Intention** : Combien boire pendant l'entraînement, et comment savoir si je bois assez ?
- **Angle** : Méthode de pesée avant et après séance pour estimer ses pertes, confrontée aux recommandations de l'ACSM, avec ce que l'on ne sait pas sur la soif comme guide.
- **Format** : méthode pas à pas
- **Audience** : pratiquants en salle, coureurs, entraînement l'été
- **Mots-clés** : combien boire pendant le sport ; hydratation entraînement ; déshydratation sport ; boire pendant la séance
- **Pas de chevauchement** : aucun article sur l'hydratation, pourtant citée dans la description de la rubrique nutrition.
- **Outil** : à créer : bilan hydrique (pesée avant et après, calcul pur)
- **Sources à vérifier** : prise de position ACSM sur l'exercice et le remplacement des liquides (acsm.org, à vérifier) ; références de l'ANSES ou de l'EFSA sur les apports en eau (efsa.europa.eu hors liste) ; OMS.
- **Statut** : à faire

### N04 Créatine : ce que dit la recherche
- **Intention** : La créatine fonctionne-t-elle vraiment, et que dit la recherche sur son dosage et sa sécurité ?
- **Angle** : Passe en revue la prise de position de l'ISSN sur la créatine et les données de sécurité, avec ce qui est établi pour qui (hommes, femmes, âge) et ce qui ne l'est pas.
- **Format** : mythe vs preuve
- **Audience** : pratiquant adulte tenté par un complément
- **Mots-clés** : créatine musculation ; créatine monohydrate dosage ; créatine effets secondaires ; compléments pour prendre du muscle
- **Pas de chevauchement** : l'article protéines ne dit des compléments que quelques phrases sur les protéines ; ici un autre complément et une autre question.
- **Outil** : aucun
- **Sources à vérifier** : prise de position ISSN sur la créatine (jissn.biomedcentral.com) ; méta-analyses sur la créatine (PubMed) ; avis de l'ANSES sur les compléments (anses.fr, à chercher).
- **Statut** : fait (creatine-ce-que-dit-la-recherche, 2026-12-23)

### N05 S'entraîner à jeun : utile pour perdre du gras ?
- **Intention** : S'entraîner à jeun fait-il perdre plus de gras ?
- **Angle** : Compare les essais qui opposent cardio à jeun et cardio après un repas sur la composition corporelle, et dit pour qui la différence compte, le cas échéant.
- **Format** : comparatif
- **Audience** : pratiquants du matin, personnes en perte de poids
- **Mots-clés** : entraînement à jeun ; cardio à jeun perdre du gras ; manger avant le sport ; sport le matin à jeun
- **Pas de chevauchement** : N01 porte sur le déficit ; N05 sur le moment du repas par rapport à la séance ; l'article protéines ne parle que du moment des protéines.
- **Outil** : aucun
- **Sources à vérifier** : revues et essais sur l'exercice à jeun (PubMed : « fasted exercise body composition systematic review ») ; prise de position ISSN sur le moment des apports (jissn.biomedcentral.com).
- **Statut** : fait (sentrainer-a-jeun-perdre-du-gras, 2026-12-16)

### N06 Protéines en poudre ou aliments : le prix du gramme
- **Intention** : Les protéines en poudre coûtent-elles moins cher que les aliments, gramme pour gramme ?
- **Angle** : Calcule un prix pour 30 g de protéines sur des aliments courants et des poudres, à partir de prix relevés et datés et de teneurs lues dans Ciqual.
- **Format** : comparatif
- **Audience** : petit budget
- **Mots-clés** : prix du gramme de protéines ; whey ou aliments ; protéines pas cher ; courses sportif petit budget
- **Pas de chevauchement** : l'article protéines donne des quantités (g pour 30 g de protéines), pas des prix, et ne compare pas à la poudre ; ses teneurs se citent sans être réexpliquées. Dépend de la vérification des teneurs Ciqual. Règle d'arrêt : sans prix vérifiables et datés, ne pas publier.
- **Outil** : à créer : prix du gramme de protéines (saisie de prix, calcul pur)
- **Sources à vérifier** : table Ciqual lue dans la table elle-même (ciqual.anses.fr) ; prise de position ISSN sur les protéines (déjà citée) ; prix relevés par la tâche, datés.
- **Statut** : à faire

### N07 Fer et sportives : apports et aliments
- **Intention** : Quels apports en fer sont recommandés aux femmes qui s'entraînent, et quels aliments en apportent ?
- **Angle** : Apports de référence, teneurs en fer des aliments (Ciqual) et ce que disent les revues sur la carence chez les sportives ; tout dosage ou symptôme est renvoyé à un médecin.
- **Format** : guide chiffré
- **Audience** : femmes qui s'entraînent, y compris végétariennes
- **Mots-clés** : fer et sportives ; carence en fer sport ; aliments riches en fer ; fatigue et fer
- **Pas de chevauchement** : N08 traite le végétarisme en général sans le fer ; F09 et M06 ne couvrent pas la nutrition. Ne pas publier juste avant ou après un autre sujet destiné aux femmes (M06, F09). Dépend de la vérification des teneurs Ciqual.
- **Outil** : aucun
- **Sources à vérifier** : références nutritionnelles de l'ANSES pour le fer (anses.fr) ; table Ciqual ; revue sur le statut en fer des sportives (PubMed) ; OMS.
- **Statut** : à faire

### N08 Végétarien et sportif : quoi surveiller
- **Intention** : Quels nutriments surveiller quand on est végétarien et qu'on s'entraîne ?
- **Angle** : Liste vérifiable des nutriments à surveiller, confirmée par les références de l'ANSES, sans refaire le calcul des protéines déjà publié.
- **Format** : checklist
- **Audience** : végétariens et végétaliens qui s'entraînent
- **Mots-clés** : végétarien sportif ; vitamine B12 végétarien ; alimentation végétale et musculation ; nutriments à surveiller sans viande
- **Pas de chevauchement** : l'article protéines compare poulet et légumineuses en grammes de protéines ; N08 ne traite pas des quantités de protéines (lien interne) ni du fer (N07).
- **Outil** : aucun
- **Sources à vérifier** : références de l'ANSES (anses.fr) ; prise de position d'une société de nutrition sur les régimes végétariens (PubMed ou doi.org) ; prise de position ISSN sur les protéines (déjà citée). Dépend de la vérification des teneurs Ciqual.
- **Statut** : à faire

### N09 Alcool et entraînement : questions fréquentes
- **Intention** : L'alcool nuit-il à la récupération et à la prise de muscle ?
- **Angle** : Fait le tri entre les repères de santé publique sur l'alcool (OMS) et les études sur la récupération musculaire, en disant clairement quand les preuves sont minces.
- **Format** : FAQ sourcée
- **Audience** : pratiquants qui sortent le week-end
- **Mots-clés** : alcool et musculation ; alcool récupération musculaire ; boire de l'alcool et s'entraîner ; alcool prise de muscle
- **Pas de chevauchement** : aucun article du registre ne parle d'alcool ni de récupération. Règle d'arrêt : moins de deux études solides sur l'alcool et la récupération, alors s'en tenir aux repères de santé publique et écrire que l'effet sur la récupération n'est pas établi, ou abandonner.
- **Outil** : aucun
- **Sources à vérifier** : OMS (who.int) sur l'alcool ; revues sur alcool et récupération (PubMed).
- **Statut** : à faire

### N10 « Riche en protéines » : lire l'étiquette
- **Intention** : Que veut dire « riche en protéines » sur un emballage, et ces produits valent-ils leur prix ?
- **Angle** : Explique la règle européenne des allégations nutritionnelles, puis l'applique pas à pas à des produits concrets lus sur étiquette, avec un calcul fait dans l'article.
- **Format** : méthode pas à pas
- **Audience** : consommateurs en supermarché, petit budget
- **Mots-clés** : riche en protéines étiquette ; allégation nutritionnelle protéines ; lire une étiquette nutritionnelle ; produits protéinés utiles
- **Pas de chevauchement** : N06 compare des prix poudre et aliments ; N10 explique la lecture légale d'une étiquette ; l'article protéines ne traite pas des produits transformés. Dépend de la vérification des teneurs Ciqual.
- **Outil** : à créer : lecteur d'étiquette (saisie des valeurs nutritionnelles, calcul de la part de l'énergie)
- **Sources à vérifier** : règlement européen sur les allégations nutritionnelles (eur-lex.europa.eu hors liste : passer par un document de l'ANSES ou de sante.fr, ou attendre une relecture humaine) ; table Ciqual.
- **Statut** : à faire

### N11 Que faut-il manger chaque jour ?
- **Intention** : Quels groupes d'aliments faut-il manger chaque jour quand on fait du sport ?
- **Angle** : Traduit les repères nutritionnels officiels en une journée type, sans « super-aliment » ni régime.
- **Format** : checklist
- **Audience** : adulte sportif qui veut des repères simples
- **Mots-clés** : aliments à manger tous les jours ; groupes d’aliments ; alimentation équilibrée sportif ; nutriments essentiels
- **Pas de chevauchement** : l'article protéines traite d'un seul nutriment, cité par lien interne ; aucun article ne traite de l'équilibre d'une journée.
- **Outil** : aucun
- **Sources à vérifier** : ANSES (repères alimentaires) ; Santé publique France, via des domaines de la liste autorisée.
- **Statut** : fait (que-manger-chaque-jour, 2026-12-14)

### N12 Fibres : combien par jour et où les trouver
- **Intention** : Combien de fibres faut-il manger par jour, et dans quels aliments les trouver ?
- **Angle** : Part du repère de l'OMS, puis compose une journée qui l'atteint avec des teneurs lues dans Ciqual, calcul à l'appui.
- **Format** : guide chiffré
- **Audience** : adulte qui mange peu de légumes et de céréales complètes
- **Mots-clés** : fibres par jour ; aliments riches en fibres ; manger plus de fibres ; fibres et digestion
- **Pas de chevauchement** : l'article « que manger chaque jour » ne cite le repère de fibres qu'en une ligne ; il se cite par lien interne.
- **Outil** : aucun
- **Sources à vérifier** : OMS (who.int) ; table Ciqual (ciqual.anses.fr) ; revues sur les fibres (PubMed).
- **Statut** : à faire

### N13 Caféine avant la séance : que dit la recherche ?
- **Intention** : La caféine prise avant une séance améliore-t-elle vraiment la performance ?
- **Angle** : Part des méta-analyses sur la force et l'endurance, sépare ce qui est établi de ce qui ne l'est pas, avec les limites de sécurité des autorités sanitaires.
- **Format** : FAQ sourcée
- **Audience** : pratiquant qui boit un café avant de s'entraîner
- **Mots-clés** : caféine avant le sport ; café avant la musculation ; caféine performance ; dose de caféine sportif
- **Pas de chevauchement** : aucun article du registre ne parle de caféine ; N04 porte sur la créatine.
- **Outil** : aucun
- **Sources à vérifier** : prise de position de l'ISSN sur la caféine (jissn.biomedcentral.com) ; avis de l'ANSES sur la caféine (anses.fr).
- **Statut** : à faire

### N14 Protéines après 60 ans : faut-il en manger plus ?
- **Intention** : Combien de protéines faut-il manger par jour après 60 ans pour garder ses muscles ?
- **Angle** : Compare les repères des groupes d'experts pour les personnes âgées à la référence de l'adulte, les convertit en grammes par repas, et dit ce que les essais montrent sur le muscle sans entraînement.
- **Format** : comparatif
- **Audience** : adultes de 60 ans et plus, sans maladie rénale (avis médical en cas de maladie, de dénutrition ou d'hospitalisation)
- **Mots-clés** : protéines après 60 ans ; besoin en protéines personne âgée ; protéines et sarcopénie ; protéines par repas senior
- **Pas de chevauchement** : l'article protéines vise l'adulte qui s'entraîne et ne traite pas les besoins des personnes âgées ; ici les sources et les chiffres changent (consensus gériatriques). L'article sur la perte de muscle avec l'âge y renvoie par un lien. Ne pas publier juste avant ou après F05.
- **Outil** : aucun
- **Sources à vérifier** : consensus PROT-AGE (doi.org) ; recommandations de l'ESPEN sur les protéines et le vieillissement (doi.org) ; références de l'ANSES pour les personnes âgées (anses.fr) ; prise de position de l'ISSN (déjà dans le registre, à lier).
- **Statut** : à faire

### N15 Gainer ou whey : lequel choisir ?
- **Intention** : Faut-il choisir une whey ou un gainer pour prendre du muscle, et dans quels cas chacun a-t-il un intérêt ?
- **Angle** : Compare, à partir des étiquettes et des teneurs lues, les calories et les protéines d'une dose de whey et d'un gainer, et dit pour quels profils les calories en plus servent à quelque chose.
- **Format** : FAQ sourcée
- **Audience** : personne mince qui peine à prendre du poids
- **Mots-clés** : gainer ou whey ; différence gainer whey ; calories d'un gainer ; poudre pour prendre de la masse
- **Pas de chevauchement** : N06 compare le prix du gramme de protéines entre poudre et aliments ; N15 compare deux types de poudre sur les calories et le profil. L'article protéines donne les g/kg, cités par lien interne.
- **Outil** : aucun
- **Sources à vérifier** : prise de position de l'ISSN sur les protéines (déjà dans le registre, à lier) ; étiquettes de produits relevées et datées ; apports caloriques de référence (anses.fr, à chercher). Règle d'arrêt : sans source sur l'intérêt du gainer, ne pas publier.
- **Statut** : à faire
