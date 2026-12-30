# Revue des 3 articles existants : valeur pour le lecteur

Revue faite le 2026-12-08 contre la liste bloquante de `charte.md` (section 3). Les articles n'ont pas été modifiés. Lecture : articles, `work/<slug>/sources.md` et `plan.md`, outils (`templates/outils`, `assets/outils/lib`).

Étiquettes des améliorations :

- **Restructuration** : réorganiser, relier ou reformuler avec les faits déjà dans l'article ou dans `sources.md`. Aucune nouvelle source.
- **Fait à sourcer** : demande un fait ou une vérification dans une source ouverte avant d'écrire. Aucun fait n'est donné ici : c'est à la tâche de mise à jour de le lire et de le citer.

## Vue d'ensemble

| Point de la charte | Séances (fitness) | Développé couché (musculation) | Protéines (nutrition) |
|---|---|---|---|
| 1. Réponse dans le premier paragraphe | OK | OK | OK |
| 2. Apprentissages concrets | OK | OK | OK |
| 3. Élément pratique | OK (tableaux, outil, figure) | OK (tableaux, outil), sans exemple calculé du test de force | OK (tableaux, outil) |
| 4. Chaque chiffre sourcé | Partiel : l'outil utilise une équivalence absente du texte et des sources ; une étude mal vérifiée | OK, sauf le protocole de test de force, sans source | **Échec** : teneurs des aliments attribuées à Ciqual, jamais lues dans Ciqual |
| 5. Ce que les preuves ne montrent pas | OK | OK (section solide) | Partiel : incertitude du seuil de Morton non reprise |
| 6. Pas de remplissage | Partiel : tableau récapitulatif redondant | Partiel : durées de progression sur-interprétées | Partiel : le seuil de Morton est répété 5 fois, dernière puce vide |
| 7. « Que faire concrètement » | Partiel : pas d'objectif de séries, pas de niveau avancé | Partiel : étapes génériques, pas de section dédiée | Partiel : pas de journée type, conseil de vérification sans source |
| 8. Chiffres relayés signalés | Partiel (signalé dans `sources.md`, pas dans l'article) | OK | Partiel (signalé dans `sources.md`, pas dans l'article) |

Avec la charte actuelle, l'article protéines échouerait aux points 4 et 8, et l'article séances au point 4 (équivalence de l'outil non sourcée). Le développé couché passerait. Ces corrections se font sans nouvel article.

---

## 1. Combien de séances de sport par semaine pour progresser ? (`combien-de-seances-par-semaine`)

### Ce que le lecteur apprend vraiment

- Les repères de l'OMS (150 à 300 minutes d'endurance modérée, renforcement au moins 2 jours) et ceux de l'ACSM par niveau (2 à 3, 3 à 4, 4 à 5 séances).
- À volume égal, la fréquence ne change pas significativement le résultat (méta-analyse de 2019) ; chaque série hebdomadaire en plus est associée à un gain relatif de 0,37 %.
- Il peut organiser ses séances en 2 ou 3 jours par muscle sans perdre de résultat, d'après les études citées.

### Faiblesses

| Faiblesse | Où |
|---|---|
| L'outil convertit 1 minute soutenue en 2 minutes modérées. Le texte et `sources.md` ne donnent ni cette règle ni sa source : un lecteur qui lit l'article seul ne la voit pas. | Outil, texte de l'OMS |
| La section « volume » conclut sans objectif : le lecteur n'apprend pas combien de séries viser par muscle. | « Le volume compte plus que le calendrier » |
| Le lecteur doit choisir un niveau (novice, intermédiaire, avancé), mais l'article ne dit pas comment le reconnaître. L'article développé couché définit ces mots autrement (durée de pratique et rang). | Tableau ACSM, outil |
| « Que faire concrètement » couvre débutant et intermédiaire, pas l'avancé, et ne donne ni séries ni répétitions. La figure ne montre que des séances de musculation, pas l'endurance de l'OMS. | Fin d'article |
| Redondance : chaque étude est décrite en paragraphe, reprise dans un tableau, puis dans le résumé. | Section études, résumé |
| L'introduction parle de « séries difficiles » : les études citées mesurent des séries hebdomadaires, pas la proximité de l'échec. | Premier paragraphe |
| L'étude de Grgic (2018) n'a été lue que par un résumé de moteur de recherche (`sources.md`, S6) ; le texte la cite et la range dans le tableau. | Section force, tableau |
| Titre « séances de sport » et rubrique fitness, mais le contenu est surtout de la fréquence de musculation. La description reprend le titre mot pour mot. | Front matter |

### Améliorations prioritaires

| # | Amélioration | Type |
|---|---|---|
| 1 | Sourcer l'équivalence entre minutes soutenues et modérées utilisée par l'outil (lire le texte de l'OMS ou de Bull 2020), l'écrire dans l'article, ou la retirer de l'outil. | Fait à sourcer |
| 2 | Donner un objectif chiffré de séries par muscle et par semaine, en relisant l'étude de 2017 sur le volume (et ses catégories de volume, s'il y en a). | Fait à sourcer |
| 3 | Remplacer « Que faire concrètement » par une semaine complète chiffrée par niveau, endurance de l'OMS comprise, avec les chiffres déjà publiés : minutes d'endurance et jours de renforcement de l'OMS, 2 à 3 / 3 à 4 / 4 à 5 séances de l'ACSM. Ajouter l'avancé. Lien vers l'article développé couché en précisant que ses niveaux ont une autre définition. | Restructuration |
| 4 | Relire Grgic 2018 dans le texte ou un résumé d'éditeur ; si le résultat n'est pas confirmé, retirer sa ligne du tableau et sa phrase. | Fait à sourcer |
| 5 | Supprimer le tableau récapitulatif des études ou les paragraphes qui le doublent ; remplacer « séries difficiles » par « séries par muscle » ; réécrire la description sans répéter le titre ; décider si la question du titre est la musculation (rubrique) ou le sport en général. | Restructuration |

---

## 2. Développé couché : combien soulever selon son poids et son niveau ? (`developpe-couche-poids-selon-niveau`)

### Ce que le lecteur apprend vraiment

- Les ratios par niveau de Strength Level (novice à 1,00 fois le poids de corps chez l'homme, 0,50 chez la femme, etc.) et ce que « niveau » veut dire : un rang parmi des pratiquants qui notent leurs charges, pas une moyenne.
- Deux bases publiques ne donnent pas les mêmes charges pour la même personne (l'écart grandit avec le niveau).
- Chez les femmes, un ratio unique fausse la lecture quand le poids de corps change (d'après StrengthLog).
- Comment estimer son maximum avec Brzycki, et pourquoi il faut comparer des conditions comparables.

C'est l'article dont le lecteur repart avec le plus de savoir utilisable : la section « Ce que ces chiffres ne disent pas » est un modèle pour la charte.

### Faiblesses

| Faiblesse | Où |
|---|---|
| La formule de Brzycki est donnée sans exemple calculé, alors que c'est le geste pratique principal (estimer sans tester). | « Estimer le maximum » |
| L'article conclut « considère chaque niveau comme une fourchette » mais ne donne jamais les fourchettes, alors que les deux tables sont déjà côte à côte. | « Deux sources, deux réponses » |
| « Passer au niveau suivant » présente des durées (un mois, six mois, deux ans) comme un rythme. Ce sont les historiques d'entraînement qui définissent chaque niveau, pas des délais pour l'atteindre ; le texte nuance, mais la phrase d'ouverture annonce un rythme. Le conseil de progression est générique. | Avant-dernière section |
| Le protocole de test de force (échauffement, paliers, repos de plusieurs minutes, partenaire) n'a aucune source. | « Tester un maximum » |
| Le tableau par poids de corps ne montre que le niveau intermédiaire pour 3 poids par sexe ; un lecteur à 70 ou 90 kg doit sortir de l'article. | « Ton poids de corps change le ratio » |
| Pas de section nommée « Que faire concrètement » ; les étapes sont réparties entre deux sections. | Structure |
| Le tableau à 5 colonnes de la section « Deux sources » est dense : 20 chiffres sans lecture guidée. | Même section |
| Le rythme de progression (petits paliers) est dit sans chiffre, alors que l'article séances en cite un (2 à 10 %, ACSM) : aucun lien entre les deux articles. | Progression |

### Améliorations prioritaires

| # | Amélioration | Type |
|---|---|---|
| 1 | Ajouter un exemple calculé de Brzycki avec la formule de l'article : par exemple 80 kg × 8 répétitions, soit 80 × 36 ÷ (37 − 8), environ 99 kg, puis le ratio et le niveau lu dans le tableau. | Restructuration |
| 2 | Ajouter une ligne ou une colonne « fourchette » par niveau (le plus bas et le plus haut des deux tables, pour les deux profils déjà chiffrés) et une phrase de lecture. | Restructuration |
| 3 | Réécrire « Passer au niveau suivant » : dire que les durées décrivent des historiques de pratiquants, pas des délais ; renvoyer à l'article séances pour la progression de charge (lien interne) ; grouper les étapes sous un intertitre « Que faire concrètement ». | Restructuration |
| 4 | Sourcer le protocole de test (prise de position sur les tests de force, à chercher) ou le formuler sans chiffre ni consigne détaillée. | Fait à sourcer |
| 5 | Compléter le tableau par poids de corps avec d'autres poids et niveaux, en relisant la page StrengthLog et en notant la date de consultation. | Fait à sourcer |

---

## 3. Combien de protéines par jour pour prendre du muscle ? (`proteines-par-jour-prise-de-muscle`)

### Ce que le lecteur apprend vraiment

- Trois repères qui ne mesurent pas la même chose : 0,83 g/kg (adulte en bonne santé), environ 1,6 g/kg (seuil de la méta-analyse de Morton), 1,4 à 2,0 g/kg (ISSN).
- Sa cible en grammes pour 60 à 90 kg, et la répartition par repas (0,25 g/kg ou 20 à 40 g).
- Les quantités d'aliments pour environ 30 g de protéines.
- L'existence d'une fourchette plus haute en déficit calorique (prise de position, pas prescription).

### Faiblesses

| Faiblesse | Où |
|---|---|
| **Les teneurs en protéines viennent d'un site relais** (`sources.md`, S4), qui contient lui-même une incohérence (25 g ou 9 g pour les lentilles). L'article les attribue à « la table de composition Ciqual de l'ANSES » et cite ciqual.anses.fr sans que la table ait été lue. Toutes les quantités pour 30 g en dépendent. | Tableau des aliments, sources |
| L'intervalle d'incertitude du seuil de 1,62 g/kg n'a pas été vérifié (`sources.md`) ; l'article le présente comme un chiffre net en intro, dans le tableau et dans le résumé. | Intro, tableau, résumé |
| Le seuil de Morton est répété 5 fois (intro, tableau, section dédiée, « Vérifier que ça marche », résumé), avec deux arrondis différents (« environ 1,6 » et « 1,62 »). | Tout l'article |
| La comparaison animal / végétal ne porte que sur les grammes (« l'écart saute aux yeux ») : rien sur la qualité des protéines ni sur les autres apports, ce qui peut conduire à une mauvaise conclusion. | Section aliments |
| Pas de journée type : le lecteur a 112 g à répartir mais voit des quantités en grammes d'œuf (215 g) plutôt qu'en œufs. | Section répartition |
| « Vérifier que ça marche » conseille de regarder calories et récupération avant d'ajouter des protéines, sans source. La dernière puce du résumé (« les quantités varient beaucoup ») n'apprend rien. | Fin d'article |
| Un seul profil de lecteur, l'adulte en bonne santé : rien pour les végétariens, les plus de 60 ans, les femmes. | Audience |
| La description reprend le titre mot pour mot. | Front matter |

### Améliorations prioritaires

| # | Amélioration | Type |
|---|---|---|
| 1 | Lire les 6 aliments dans la table Ciqual elle-même (le téléchargement du fichier demande l'accord du propriétaire) et corriger les valeurs si besoin. À défaut, écrire dans l'article « valeurs relayées, non recoupées avec Ciqual » et retirer l'attribution à l'ANSES. Priorité absolue : quatre idées du backlog en dépendent (N06, N07, N08, N10). | Fait à sourcer |
| 2 | Ajouter une journée type à 70 kg (112 g en 4 repas) avec les aliments du tableau, en grammes ; la conversion en unités de ménage (œufs, cuillères) demande une source de poids. | Restructuration (grammes) ; fait à sourcer (unités) |
| 3 | Ajouter une phrase sur ce que la comparaison animal / végétal ne couvre pas (qualité des protéines, autres nutriments), ou la sourcer pleinement dans un autre article (N08). | Restructuration (phrase) ; fait à sourcer (contenu) |
| 4 | Ne donner le seuil de Morton qu'une fois en détail, le rappeler ailleurs sans chiffre, harmoniser en « 1,62 », et lire l'intervalle dans le texte complet avant de l'écrire. | Restructuration ; fait à sourcer (intervalle) |
| 5 | Sourcer ou retirer le conseil de vérification (calories, récupération) ; supprimer la puce finale sans information ; réécrire la description sans répéter le titre. | Fait à sourcer / restructuration |

---

## Entre les 3 articles

| Constat | Amélioration | Type |
|---|---|---|
| Aucun lien interne (0 sur 3), alors que séances et développé couché partagent les niveaux et la progression, et que séances et protéines concernent le même lecteur. | Ajouter 1 à 2 liens `/rubrique/slug/` par article, là où un chiffre est déjà expliqué ailleurs. | Restructuration |
| Même gabarit partout : réponse chiffrée, 3 tableaux, outil « où en suis-je », limites, résumé de 5 puces. Deux guides chiffrés sur trois, un comparatif. | Les prochains articles doivent varier de format (mythe vs preuve, méthode, programme, FAQ) : voir `sujets.md`. | Charte |
| Même lecteur implicite : adulte en bonne santé, données surtout masculines. | Viser femmes, plus de 40 ans, débutants, petit budget dans les prochaines idées (déjà prévu dans `sujets.md`). | Charte |
| Deux descriptions sur trois commencent par le titre. | Réécrire en apportant un fait chiffré au lieu de répéter le titre. | Restructuration |
| Les mots « novice » et « intermédiaire » ont deux définitions (ACSM dans séances, Strength Level dans développé couché) sans que le lecteur le sache. | Un renvoi croisé dans chaque article. | Restructuration |
| Les trois outils sont tous du type « où en suis-je par rapport à un repère ». | Prévoir un outil d'un autre type (planificateur, convertisseur) parmi les idées « à créer » de `sujets.md`. | Décision du propriétaire |

## Ordre de traitement conseillé

1. Protéines, amélioration 1 (teneurs Ciqual) : faille la plus grave, et le backlog en dépend.
2. Séances, améliorations 1 et 4 (équivalence de l'outil, étude de Grgic) : cohérence entre l'outil et l'article.
3. Restructurations sans nouvelle source : séances 3 et 5, développé couché 1 à 3, protéines 2 à 4 (partie grammes), liens internes.
4. Faits à sourcer restants : séances 2, développé couché 4 et 5, protéines 3 et 5.

---

## Mise à jour du 2026-12-09 (phase de croissance SEO)

L'article développé couché a été optimisé : requête « poids moyen » (96 kg hommes, 51 kg femmes, avec âge, poids de corps et représentativité), tableau intermédiaire par poids de corps dans les deux sources, exemple de Brzycki calculé, section « Que faire concrètement » et liens internes vers le guide double progression et le tableau de suivi. Cela traite les points « Restructuration » de sa revue (étapes génériques, pas de section dédiée). Les revues des articles séances et protéines ne sont pas concernées et restent à traiter.

## Revue SEO du 2026-12-12 : double progression (`double-progression-musculation`)

Source : Semrush SEO Writing Assistant (note 5,6/10), traité avec `/seo-revue`.

| Changement | Détail |
|---|---|
| Mots-clés ajoutés | « long terme », « mis en place », « dynamic double progression » |
| Déjà présents | « double progression », « la fourchette », « une série », « la charge », « une charge », « le palier », 60 kg, 1 kg, 10 kg, 12 kg |
| Écartés | « lave linge 12 kg », « quantité de linge », « classe énergétique », « 18 ans », « prendre en charge », « add weight », « rep range », « working sets », « rep target », « add reps », « top of the rep » |
| Contenu | Section sur la variante dynamique, présentée comme une convention d'entraîneurs, sans étude. Définition lue le 2026-12-12 sur strive-workout.com (blog d'une application), non citée en source |
| Image | Schéma `progression-60kg.svg` avec `alt` descriptif (le corps n'avait aucune image) |
| Lisibilité | Phrases longues découpées dans l'introduction, la recherche et les limites |

## Revue SEO du 2026-12-12 : tableau et niveaux au développé couché

| Point | Détail |
|---|---|
| Expressions | feuille de suivi, carnet d'entraînement, suivi des charges, poids du corps |
| Contenu | « En bref » à la place de « En résumé », 4 schémas SVG, lien vers l'article séances |
| 4 axes | OK sur les deux (auto-contrôle, note Semrush non mesurée) |

## Revue SEO du 2026-12-12 : séances et protéines

| Point | Détail |
|---|---|
| Contenu | « En bref », un schéma chacun, liens internes ; protéines : risque (ISSN) et dose chez les personnes âgées |
| 4 axes | OK sur les deux (auto-contrôle, note Semrush non mesurée) |
| À revoir | valeurs Ciqual relayées, intervalle du seuil de Morton, objectif de séries hebdomadaires |

## 2026-12-13 : 10000-pas-par-jour (article neuf, revue SEO)

| Mot-clé | Décision |
|---|---|
| 10 000 pas par jour | gardé : titre, description, premier paragraphe, H2 |
| combien de pas par jour | gardé : H2 « Combien de pas par jour après 60 ans ? » |
| marcher / marche au quotidien | gardé : H2 bienfaits |
| 10 000 pas en calories, perte de poids | écarté : non mesuré par les sources lues |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (12 mots par phrase) |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas avec alt |
| Originalité | OK : tableaux, calcul minutes-pas, 2 schémas, plan de départ ; aucune phrase reprise |
| Ton | OK : tutoiement, sans promesse |

Images : couverture + 2 schémas SVG. Liens PMC préférés au DOI quand le texte y a été lu.

## 2026-12-14 : que-manger-chaque-jour (article neuf, revue SEO)

| Mot-clé | Décision |
|---|---|
| que manger chaque jour | gardé : titre, description, premier paragraphe, H2 « Que manger chaque jour : que faire concrètement ? » |
| groupes d'aliments | gardé : H2 |
| aliments à manger tous les jours, alimentation équilibrée | gardés : H2 et texte |
| hydratation, compléments, avant/après la séance | écartés : aucune source lue |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas avec alt |
| Originalité | OK : journée type, calcul 5 × 80 g = 400 g, seuils de score séparés des repères, 2 schémas |
| Ton | OK : tutoiement, sans promesse |

À revoir : repères de 2017 relayés par une étude (ANSES non lu) ; aucun chiffre propre au sportif.

## 2026-12-15 : sentrainer-chez-soi-sans-materiel (article neuf, revue SEO)

| Mot-clé | Décision |
|---|---|
| s'entraîner chez soi sans matériel | gardé : titre, description, premier paragraphe, H2 |
| se muscler sans matériel, fitness chez soi, séance, programme | gardés : H2 |
| poids du corps, pompes, squats, planche, débutant | gardés : texte |
| perte de poids, cardio, abdos | écartés : hors angle, aucune source lue |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas avec alt, 1 photo |
| Originalité | OK : charge par variante calculée pour 70 kg, plan de 4 semaines, volume hebdomadaire |
| Ton | OK : tutoiement, sans promesse |

À revoir : échauffement et plan sont nos propositions ; essais sur les pompes petits et masculins.

## 2026-12-16 : sentrainer-a-jeun-perdre-du-gras (article neuf, revue SEO)

| Mot-clé | Décision |
|---|---|
| s’entraîner à jeun | gardé : titre, description, premier paragraphe, H2 |
| sport à jeun, cardio, perdre du gras, muscle | gardés : H2 et texte |
| manger avant le sport | gardé : 2 H2 |
| jeûne intermittent, ramadan | écartés : hors angle |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (11 mots par phrase) |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas avec alt, 1 photo |
| Originalité | OK : écarts calculés, conversion en kcal, tableaux, schéma de décision |
| Ton | OK : tutoiement, sans promesse |

À revoir : essais courts et petits ; repères de la section « concrètement » sans étude.

## 2026-12-18 : perte-de-muscle-avec-lage (article neuf, revue SEO)

| Mot-clé | Décision |
|---|---|
| perte de muscle avec l'âge | gardé : titre, description, premier paragraphe, H2 « Combien de muscle perd-on avec l'âge ? » et H2 « que faire concrètement ? » |
| sarcopénie, force musculaire, masse musculaire | gardés : H2, H3 et texte |
| se muscler après 60 ans, musculation après 40 ans | gardés : H2 question et FAQ |
| test de chaise, force de préhension | gardés : H3 et tableau des seuils |
| protéines, vitamine D, hormones | écartés : aucune source lue (lien interne protéines seulement) |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (11,8 mots par phrase) |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas avec alt, 1 photo |
| Originalité | OK : trajectoire calculée sur 10 ans, test des 5 levers de chaise, 3 tableaux, section sur les limites ; aucune phrase reprise |
| Ton | OK : tutoiement, sans promesse |

À revoir : consensus EWGSOP2 financé par Abbott et corrigé (correctif non lu) ; Mitchell lu aux deux tiers ; chiffres OMS 65 ans et plus non relus (PDF en 403) ; Dodds 2014 non lu ; méta-analyse de Peterson sans chiffre de force lu, avec comptes de cohortes incohérents.

---

## Revue SEO de « Rester assis toute la journée : que changer au bureau ? » (`rester-assis-toute-la-journee`), 2026-12-21

Article neuf : pas de champ `updated`. Expressions de `work/rester-assis-toute-la-journee/seo.md`.

| Expression | Décision |
|---|---|
| rester assis toute la journée (requête principale) | gardée : titre, description, introduction (reprise de la question), H2 |
| pauses de mouvement au bureau, marcher pendant le travail | gardées : H2 « Que changent les pauses de mouvement au bureau ? », checklist |
| sédentarité, comportement sédentaire | gardées : intitulés et corps (temps assis, limites de l'OMS) |
| marcher après le repas, tapis de marche | gardées : H3 en questions |
| bureau assis-debout, TMS, ergonomie | écartées : aucune source lue (pas d'ajout sans source) |
| alterner assis et debout | partiellement : seule la comparaison debout/marche de Brocklebank est citée |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (`php tools/lisibilite.php`) |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas SVG avec alt, 1 photo ; couverture SVG sans équivalent raster (avertissement connu) |
| Originalité | OK : calcul 24 pauses / 48 minutes, tableau des essais, tableau de durées, checklist par profil ; aucune phrase reprise |
| Ton | OK : tutoiement, sans promesse |

À revoir : Brocklebank, Larsen, Han et Li et Ekelund lus via leur résumé (Europe PMC) ; page Anses sur 5 minutes de marche toutes les 30 minutes illisible (contrôle anti-robot), à lire pour une mise à jour ; unité de l'aire sous la courbe de Dunstan non précisée dans l'article.

---

## Revue SEO de « Créatine en musculation : ce que dit la recherche » (`creatine-ce-que-dit-la-recherche`), 2026-12-23

Article neuf : pas de champ `updated`. Expressions de `work/creatine-ce-que-dit-la-recherche/seo.md`.

| Expression | Décision |
|---|---|
| créatine musculation (requête principale) | gardée : titre, description, introduction, H2 |
| créatine monohydrate, dose de créatine par jour | gardées : H2 « Quelle dose de créatine prendre par jour ? », tableaux |
| phase de charge | gardée : H3 en question |
| effets secondaires, reins, cheveux, prise de poids | gardées : H2 et H3 en questions |
| compléments pour prendre du muscle, créatine après 50 ans | écartées ou partielles : aucune source lue sur les compléments en général ; l'âge est traité via la méta-analyse sur adultes âgés |
| créatine femmes, jours de repos, moment de la prise | écartées : aucune source primaire lue ; questions ajoutées à la banque |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (`php tools/lisibilite.php`, 14,0 mots par phrase) |
| SEO | OK : requête dans titre, description, intro et H2 ; 3 liens internes ; 2 schémas SVG avec alt, 1 photo ; couverture SVG sans équivalent raster (avertissement connu) |
| Originalité | OK : calcul de charge par poids (60, 80, 100 kg), 3 tableaux, 2 schémas, section sur les limites (conflits d'intérêts, hommes seulement) ; aucune phrase reprise |
| Ton | OK : tutoiement, sans promesse |

À revoir : avis Anses 2023-SA-0216 (dose maximale) non lu (PDF servi comme page anti-robot), à lire pour une mise à jour ; résumé de Kreider 2025 écrit 4,9 % pour les troubles digestifs sous créatine alors que le tableau 2 donne 9,2 % (l'article reprend le tableau) ; pas de chiffre sur les femmes ni sur le moment de la prise.

---

## Revue SEO de « Profondeur du squat : jusqu’où descendre ? » (`profondeur-du-squat`), 2026-12-25

Article neuf : pas de champ `updated`. Expressions de `work/profondeur-du-squat/seo.md`.

| Expression | Décision |
|---|---|
| profondeur du squat (principale) | gardée : titre, description, introduction, H2 |
| squat parallèle, demi-squat, squat complet, amplitude complète | gardées : titres et tableaux |
| genoux, fessiers, adducteurs, quadriceps | gardées |
| squat barre haute, cale sous les talons | écartées : autre sujet (M12) |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (`php tools/lisibilite.php`) |
| SEO | OK : requête dans titre, description, intro, H2 ; 3 liens internes ; 2 schémas SVG, 1 photo ; couverture SVG sans raster (avertissement connu) |
| Originalité | OK : calcul 120° à la parallèle, tableau des gains de 1RM, tableau de repères vidéo, 2 schémas |
| Ton | OK : tutoiement, sans promesse |

À revoir : études lues via leur résumé ; aucune comparaison parallèle contre plus bas trouvée ; le repère « cuisses parallèles » est une lecture Gym League.

---

## Revue SEO de « Monter les escaliers : combien d’étages par jour ? » (`monter-les-escaliers`), 2026-12-28

Article neuf : pas de champ `updated`. Expressions de `work/monter-les-escaliers/seo.md`.

| Expression | Décision |
|---|---|
| monter les escaliers (principale) | gardée : titre, description, introduction, H2 |
| étages par jour, marches par jour, calories, cœur, VO2 pic, maigrir | gardées |
| genoux, muscles travaillés | écartées : aucune source lue |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (`php tools/lisibilite.php`, 9,9 mots par phrase) |
| SEO | OK : requête dans titre, description, intro, H2 ; 3 liens internes ; 2 schémas SVG, 1 photo ; couverture SVG sans raster (avertissement connu) |
| Originalité | OK : conversion volées/étages, calcul des calories, tableau, 2 schémas |
| Ton | OK : tutoiement, sans promesse |

À revoir : études lues via leur résumé ; commentaire publié sur Paddock (2026-12-23) non lu.

---

## Revue SEO de « Temps de repos entre les séries : combien de minutes ? » (`repos-entre-les-series`), 2026-12-30

Article neuf : pas de champ `updated`. Expressions de `work/repos-entre-les-series/seo.md`.

| Expression | Décision |
|---|---|
| temps de repos entre les séries (principale) | gardée : titre, description, introduction, H2 |
| force, muscle, superset, durée de séance, répétitions, chrono | gardées |
| créatine phosphate, hormone de croissance, acide lactique | écartées : aucune source lue |

| Axe | Résultat |
|---|---|
| Lisibilité | OK : 0 problème (`php tools/lisibilite.php`, 10,2 mots par phrase) |
| SEO | OK : requête dans titre, description, intro, H2 ; 3 liens internes et /muscles/ ; 2 schémas SVG, 1 photo |
| Originalité | OK : calcul de durée de séance, 2 tableaux, 2 schémas |
| Ton | OK : tutoiement, sans promesse |

À revoir : études lues via leur résumé ; photo verticale, haute à l'écran.
