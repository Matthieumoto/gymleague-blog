# Gym Tycoon : histoire, boucles, entraînement, endgame

Document de game design, version 1. Il part de ce qui existe (quêtes Q01 à Q40, trois fins, simulation de caisse et de clients) et dit à chaque fois ce qui change.

## 0. Ce que ça change par rapport à l'existant

| Sujet | Aujourd'hui | Avec ta base |
|---|---|---|
| Vue | Dessus incliné, panneaux | Première personne. Gros chantier : déplacement, interactions en main, pose à la souris. La simulation (clients, caisse, quêtes) ne change pas. |
| Intro | **Fait (J3b-1)** : la rue, la fuite, la première nuit | Fuite, salle abandonnée, rénovation. Q01 à Q03 se refont en rénovation. Les achats guidés deviennent des découvertes (draps, courant, eau). |
| Protagoniste | Neutre, sans corps | Un corps avec des stats. Nouveau système, branché sur la caisse et la réputation. |
| Marc | **Fait** : ancien gérant, il habite en face | Il appelle le premier soir ; il ne passe la porte que dans la dernière scène (voir §1). |
| Ton de la campagne | Gestion lucide, pas de vengeance | Émotion portée par les harceleurs qui reviennent et par les membres. Pas de revanche (voir §1). |
| Revenus | Abonnements | Abonnements, plus distributeurs de marque, publicité, prêts. Les prêts existent déjà dans la campagne (Q21, Q30). |

## 1. L'histoire

**Principe.** L'émotion de l'intro doit revenir toutes les quelques heures de jeu, jamais seulement au début. Chaque palier de la salle répond à une humiliation précise du début.

**Pas de vengeance, une révélation.** Une revanche (les humilier à leur tour) casse la salle : tout ce que tu construis est un lieu où l'on n'est pas jugé. Le moment fort est l'inverse : ils reviennent, tu les accueilles comme n'importe qui, et c'est eux qui regardent le sol. Le joueur gagne parce qu'il tient la porte.

**Personnage.** Prénom au choix du joueur. Il ne s'est jamais senti à sa place dans une salle. Moteur : « personne ne m'a jamais dit où commencer ». C'est ce que sa salle fera pour les autres (Q17 « Un programme entier », Q18 « Le coach »).

**Actes (calés sur les arcs existants).**
1. **La fuite et la salle (intro, Q01 à Q03).** Poussière, draps, toiles. Il trouve le carnet de Louise, la gérante d'avant, dans le bureau : les gens qui sont passés, ce qui marchait. Fil rouge : le carnet est la mémoire de la salle. Marc, son fils et l'ancien gérant, appelle d'en face : un camion doit tout vider demain. « Ne le faites pas venir. » Il laisse la nuit, puis les clés dans le bonnet retrouvé. Textes et règles : `J3B-HISTOIRE.md`.
2. **Ouvrir (Q04 à Q08).** Premiers clients, premiers départs. Aucun client ne se moque : ils ne réagissent qu'à la salle et au service. Le « 18 h 12 » reste le moment pivot.
3. **Le miroir (Arc 2, Q09 à Q16, J3 à J14).** Première séance du joueur : il ne tient pas deux minutes sur le tapis. Un client le voit et ne dit rien d'humiliant. Le carnet de la gérante donne la première règle : « personne ne compte tes répétitions ». Il se met à s'entraîner la nuit, salle fermée.
4. **Les anciens visages (Arc 3, Q17 à Q24).** Premier harceleur (Dylan, vers J20) : à 18 h 12, trois notes sifflées devant la porte, qui s'arrêtent. Il entre et demande un essai. Le joueur peut le reconnaître ou non. Choix : le dire à Dylan (scène courte, sans punition), ou le garder. Dans les deux cas Dylan voit la salle et ce que l'équipe fait pour les débutants. Effet de jeu : sa satisfaction compte comme n'importe quel client. Si le service est mauvais, il repart. Le joueur ne peut pas le « battre » en le servant mal.
5. **Le contrat des Forges (Arc 4, Q25 à Q32).** Le groupe d'Élodie contient le deuxième, Enzo : celui qui disait « Laisse. Viens. » Pic d'émotion : vingt-quatre personnes à 18 h 12. Le joueur est maintenant coach débutant (stat Charisme, voir §3) : il présente le circuit lui-même. Le harceleur se retrouve dans la file derrière quelqu'un que la salle a aidé.
6. **Le vote (Arc 5, Q33 à Q40).** Suzanne tranche le sort de la salle. Le joueur est devenu coach référent : les trois fins existantes se jouent avec lui devant la salle. Dernière scène : le carnet reprend, avec le nom de chaque personne passée par la salle. Le joueur y ajoute le sien en dernière ligne, avec sa première répétition.

**Réputation de la salle.** Une jauge publique (avis, bouche-à-oreille) alimentée par ce que les clients ont terminé, pas par la pub. Elle est lue par Axial (Q36) et par Suzanne (Q40). Elle ne baisse que si des promesses sont rompues. Cela garde l'émotion : la salle est bonne parce qu'elle est juste.

**Fins.** Les trois fins existantes restent. Le corps du joueur change leur scène finale (quel poids il porte, qui il coache), pas leurs conditions.

## 2. Boucles de jeu

### Courte (une à trois minutes)
Une tâche manuelle, un résultat visible, un petit gain. Exemples :
- Nettoyer une machine : la saleté part sous le jet, la machine passe de grise à brillante, +1 point de propreté.
- Repeindre un mur : rouleau, seau, trois passes, la couleur du club apparaît.
- Poser un tapis : aimantation à la grille, clic, la pièce se met en place.
- Une série sur ta propre machine (voir §3).
- Lire une pensée de client au-dessus de sa tête et réagir (passer un coup de serpillière, annoncer un ordre de passage).

**Règle de plaisir :** chaque action courte donne un son, un changement d'état visible et un chiffre qui monte. Aucune barre de chargement sans geste.

### Moyenne (une journée de jeu, 15 à 20 minutes réelles)
1. **Matin, 8 à 10 minutes de préparation** : lire les avis de la veille, passer une commande, poser, nettoyer, peindre, une série d'entraînement.
2. **Soir, ouverture de 17 h 30 à 19 h 30, pointe à 18 h 12** (le premier soir : 18 h à 19 h ; quand la salle est vide et que plus personne n'est attendu, le joueur baisse le rideau) : accueillir au comptoir, réagir aux pensées, intervenir (rotation, attente, report), gérer un incident (WC, panne, groupe).
3. **Clôture** : bilan, caisse, nouveau besoin repéré. Ce besoin devient la préparation du lendemain.

Équilibre actuel du prototype : 100 % gestion. Cible : 50 % tâches manuelles le matin, 50 % gestion le soir, la gestion se réduisant à mesure que le personnel arrive.

### Longue (progression globale)
- Salle : propre, équipée, agrandie, spécialisée (§4).
- Corps du joueur : niveaux de force, endurance, charisme (§3).
- Équipe : entretien, accueil, coachs. Chaque embauche retire une tâche manuelle, jamais la décision.
- Argent : abonnements, distributeurs, prêts.
- Histoire : Q09 à Q40 et les trois fins, plus la réputation.

**Équilibre manuel / gestion.** Toute tâche manuelle devient déléguable, mais seulement quand le joueur l'a faite assez de fois (compteur par tâche). On ne délègue que ce qu'on sait faire. La gestion pure (prêts, prix, planning) arrive par paliers, jamais avant la première semaine.

## 3. L'entraînement du joueur

**Ce que montre ta capture Roblox** (sélecteur de poids, « Recommended » par muscle, Auto Load, entraînement automatique, bonus de galaxie) : le plaisir vient du choix du poids, de la recommandation qui dit quoi viser et de l'automatisation. Ce qui ennuie : cliquer sans fin. Je garde les trois premiers et je remplace le clic par un geste de rythme.

### Le geste : la série à rythme
Au banc ou à la machine : un anneau de rythme apparaît (comme un timing de pêche). À chaque répétition, tu appuies quand l'anneau est dans la zone verte.
- Vert plein : répétition propre, +100 % de gain.
- Vert à moitié : +60 %.
- Raté : répétition sale, pas de gain, la fatigue monte quand même.
- Une série dure 8 à 12 répétitions, environ 20 secondes. Pas de cliquer-spam.

**Le choix du poids** (comme sur ta capture) : liste de charges (1, 2, 4, 8, 15, 25, 40, 60, 80, 100 kg). Le jeu affiche une charge recommandée pour ton niveau (« Recommended ») et ce que chaque muscle peut encaisser. Trop léger : peu de gain. Trop lourd : zone verte plus petite, risque de rater. Le bon choix crée de la tension sans frustration.

**Fatigue et repos.** Une jauge de fatigue se vide en dormant (passer au jour suivant) ou en mangeant (distributeur de marque, voir §4). Le joueur ne peut pas s'entraîner en boucle : il alterne entraînement et gestion. C'est ce qui protège l'équilibre du jeu.

### Stats et effets concrets
| Stat | Comment elle monte | Avantage de jeu |
|---|---|---|
| Force | Séries de poussée et de tirage | Porter plus lourd : déplacer les machines sans chariot, poser plus vite. |
| Endurance | Cardio (tapis, vélo, rameur) | Nettoyer et peindre plus longtemps sans fatigue, vitesse de marche. |
| Charisme | Coacher des clients (voir plus bas), pas l'entraînement seul | Persuasion au comptoir, probabilité de signature, réaction des clients difficiles. |
| Mobilité | Étirements, séries lentes | Moins de risque de blessure, accès aux coachs de yoga. |
| Réputation du coach | Clients menés à bout d'un programme | Débloque les formules Accompagné, les coachs référents, les sponsors. |

### Corps : l'apparence suit les stats
Trois états de modèle (silhouette large, intermédiaire, athlétique) plus des détails : posture, souffle, vitesse de marche. Le changement se voit sur la durée, pas à chaque série. Jamais de moquerie : les clients réagissent à ce que tu fais, pas à ton corps. La perte de gras et le gain de muscle sont deux courbes, comme tu le décris.

### Verrou « devenir coach »
Seuil à définir par stat (par exemple Force 20, Endurance 15, Charisme 10). Atteint, une scène t'ouvre le badge de coach : tu peux alors accompagner un client sur sa série. Accompagner = jouer sa série à sa place avec un anneau plus grand : ses gains deviennent les tiens en charisme. C'est la mécanique qui relie ton corps à la gestion.

### Entraînement automatique
Comme sur la capture : une fois une machine maîtrisée (200 séries réussies), un bouton « Entraînement auto » lance des séries à 60 % d'efficacité pendant que tu fais autre chose. Pas de gain de charisme en auto.

## 4. Endgame : paliers après la première salle propre

1. **Salle 1 (J1 à J30)** : rénovation, ouverture, 4 à 10 abonnés, Q01 à Q24.
2. **Agrandissement (J30 à J60)** : cloison mitoyenne (Q26), deuxième zone. Choix : cardio, poids libres ou circuit. Une salle ne peut pas tout faire tout de suite.
3. **Services** : vestiaires améliorés, fontaines à eau, distributeurs de marque (revenus passifs, à approvisionner), spa (grosse dépense, grosse réputation).
4. **Équipe** : entretien, accueil, coachs. Plannings et fatigue. Q28, Q31, Q32 existent déjà.
5. **Marketing** : affiches, partenariats, essais gratuits. Ils attirent des clients, pas des clients adaptés : un mauvais ciblage fait chuter la satisfaction.
6. **Prêts** : agrandir plus vite contre un remboursement mensuel (Q21, Q30). Risque réel : un mois creux se paie.
7. **Compétition et tournois (Q34, Q35)** : jour d'événement, jauge limitée.
8. **Sponsoring** : une marque finance une zone si ta réputation est assez haute.
9. **Les trois fins (Q40)** : indépendance, partenariat Axial, club coopératif.
10. **Après la fin** : mode libre. Franchise : ouvrir un deuxième établissement avec un responsable formé (Q32), défis rejouables (sauver trois renouvellements avec 200 €, tenir une journée de compétition sans dégrader les séances).

Le joueur ne s'ennuie pas parce que chaque palier ajoute une contrainte (capacité, personnel, argent, réputation) avant d'ajouter une récompense.

## 5. Risques et décisions pour toi

- **La vue à la première personne est le plus gros chantier.** Il touche le rendu, les déplacements, les interactions en main, les pose et la peinture. La simulation reste valable. Je propose de commencer par la rénovation et l'entraînement, car ce sont eux qui font l'identité du jeu.
- **Le protagoniste en obésité** : à traiter avec respect. Pas de moquerie dans le jeu en dehors des flash-backs courts de l'intro, pas de « gros » comme insulte, et les clients ne jugent que ce que tu fais. Les harceleurs ne sont pas punis par la violence.
- **Aucun achat de stats** : les stats ne s'achètent pas, elles se jouent. Sinon l'émotion disparaît.
- **Sauvegarde** : le corps (stats, fatigue, apparence) s'ajoute à l'état enregistré sur le compte. Le serveur borne ces valeurs comme la caisse.
- **Tranché le 22/12/2026** : le carnet de Louise, Dylan et Enzo, Marc ancien gérant et fils de Louise.

## 6. Ordre de travail proposé
1. Rénovation en première personne (draps, poussière, courant, peinture) : Q01 à Q03 jouables.
2. Série à rythme et sélecteur de charge, avec fatigue et stats.
3. Verrou coach, charisme, coacher un client.
4. Distributeurs, prêts, équipe.
5. Harceleurs et carnet (scènes), puis Q09 à Q40 branchées une à une.
