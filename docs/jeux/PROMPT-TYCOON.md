# Giga prompt : reprendre Gym Tycoon (à coller tel quel dans une nouvelle conversation)

> **Mise à jour du 21/12/2026 (choix de Matt).** Gym Tycoon passe **entièrement en première personne**, réaliste, libéré de la charte du site (machines modélisées par script dans Blender, ordinateur d'abord). Ces choix **remplacent les §7.2 (charte du site) et §7.6 (première personne en dernier)** ci-dessous. Le plan suivi est `docs/jeux/PLAN-PREMIERE-PERSONNE.md`, le contrat de l'état sauvegardé `docs/jeux/etat-v2.md`, l'état courant `docs/jeux/ETAT.md`. La branche de travail est `feat/tycoon-premiere-personne` dans les deux dépôts (partie de `claude/project-thread-hjd822`).

Tu reprends **Gym Tycoon**, un jeu de gestion de salle de sport en 3D dans le navigateur, édité par **Gym League** (le site de Matt, étudiant en BUT MMI à Troyes). Ton seul travail : faire avancer ce jeu, le rendre beau, stylé et agréable à jouer, puis le préparer à l'ouverture. Réponds en français, phrases courtes, résultat d'abord.

Avant d'agir : lis ce document en entier, puis `docs/jeux/ETAT.md` et `docs/jeux/gym-tycoon-design.md` (dépôt du blog), puis le code de `static/jeux/gym-tycoon/` (environ 2 500 lignes, c'est court). Ouvre le jeu en mode local et joue une soirée avant de modifier quoi que ce soit.

---

## 1. Où est quoi

| Élément | Emplacement |
|---|---|
| Dépôt du blog et des jeux (front) | https://github.com/Matthieumoto/gymleague-blog (sur le Mac de Matt : `/Users/matthieu/Projets/gymleague-blog`) |
| Dépôt de l'application (compte, API, base) | https://github.com/Matthieumoto/gymleague (sur le Mac : `/Users/matthieu/Projets/gymleague`) |
| Branche du chantier jeux | `claude/project-thread-hjd822` dans les deux dépôts. Pull requests ouvertes : blog n°4 (https://github.com/Matthieumoto/gymleague-blog/pull/4), app n°3 (https://github.com/Matthieumoto/gymleague/pull/3). Non fusionnées. |
| Ancienne branche de rendu | `claude/project-thread-1sccu8` (blog) : **déjà fusionnée** dans `claude/project-thread-hjd822`. Ne repars pas d'elle. |
| Code de Gym Tycoon | `static/jeux/gym-tycoon/` (blog). Simulation : `js/sim/`. Données : `js/data/`. Interface et rendu : `js/ui/`. Façade : `js/game.js`. |
| Bench Clicker (l'autre jeu, ne pas casser) | `static/jeu/` (blog). Gym Tycoon réutilise son `vendor/three/`, `js/sync.js` et `js/account-api.js`. |
| Côté serveur des jeux | dépôt app : `includes/games.php`, `api/games/*`, `mes-jeux.php`, `database/migration_35_jeux.sql`, `scripts/test_games.php` |
| Documents | `docs/jeux/ETAT.md` (état et décisions), `docs/jeux/gym-tycoon-design.md` (histoire, boucles, entraînement, endgame), `docs/jeu/game-design.md` (Bench Clicker) |

### En ligne aujourd'hui
- **Bench Clicker** : https://gymleague.fr/jeu, avec sauvegarde sur le compte Gym League.
- **Page « Mes jeux »** de l'espace membre : https://app.gymleague.fr/mes-jeux.php (Gym Tycoon y apparaît « En développement », sans lien).
- **API des parties** : `https://app.gymleague.fr/api/games/*`.
- **Base de production** : migration 35 appliquée (tables `game_saves`, `game_save_history`, `game_operations`, `game_public_profiles`).

### Pas en ligne (volontairement)
Gym Tycoon (`/jeux/gym-tycoon/`), la page catalogue `/jeux/`, le lien « Jeux » du menu, le contrôle d'accès Tycoon et les règles de caisse de `includes/games.php`, le fichier `config/tycoon.php`, le lien « Mes jeux » du menu de l'app, les mentions légales des jeux. Tout est prêt dans le dépôt.

---

## 2. Le jeu en une phrase

Un joueur reprend une salle de quartier ruinée, **Les Forges** (nom modifiable). Il la remet en état, l'équipe, l'ouvre, accueille des clients, encaisse des abonnements et apprend à lire pourquoi les gens partent : chaque départ a une cause visible (poste manquant, file, panne, vestiaires sales, prix). La bonne réponse n'est jamais « baisser le prix » par réflexe.

Inspirations de Matt : *Supermarket Simulator*, *House Flipper*, *PowerWash Simulator*, *Planet Coaster* (pensées des clients), *Satisfactory* (pose qui se construit), et les simulateurs de musculation Roblox (choix du poids, progression du corps). **Jeu original** : on s'inspire de mécaniques, on ne recopie aucun jeu, nom, personnage, logo ou visuel.

---

## 3. L'histoire

### Ce qui est jouable aujourd'hui (arc A1 « Les clés », Q01 à Q08)
- **L'intro** : un soir d'octobre, deux garçons barrent le trottoir au héros. Il court, se cache dans une salle fermée depuis un an. Q01 se joue de nuit, la salle ouvre le lendemain. Contrat complet : `docs/jeux/J3B-HISTOIRE.md`.
- **Marc**, l'ancien gérant, habite juste en face. Il appelle quand la lumière revient : un camion devait tout vider, ses 600 euros restent dans la caisse. Appels sous-titrés, trois répliques au plus, réponses au choix. Après la clôture, il demande combien il reste.
- **Louise**, sa mère, a tenu la salle 28 ans. Son carnet est sur le bureau : dix pages, ouvertes par les missions.
- **Jo**, femme à tout faire, a caché le banc bleu derrière la porte grise (la réserve).
- **Inès** compte les entrées à la porte (le logiciel disait 38, elle en a compté 52). **Yann** : maintenance. **Élodie** : réseau **Axial** (franchise rivale), propose un groupe de 24 salariés. **Suzanne** : reçoit le dossier final.
- Les quatre premiers clients, scriptés : **Nora** (18 h 12, banc obligatoire, fidèle), **Malik** (18 h 14, banc, écrit un avis), **Lucie** (18 h 17, course, accepte un vélo), **Sami** (18 h 21, portage, accepte haltères ou kettlebells).
- Q01 Les clés (rideau, courant, appel, draps, ménage) · Q02 Le banc bleu · Q03 Ouvrir à l'heure (lot de spécialité, casiers, WC, eau, horaires) · Q04 18 h 12 · Q05 Le premier embouteillage · Q06 La caisse · Q07 « J'ai payé pour courir » · Q08 La deuxième visite.

### La suite, écrite mais pas jouable
- Arcs A2 « Le prix de la pointe » (J3 à J14), A3 « Les premiers départs » (J15 à J32), A4 « Le contrat des Forges » (J33 à J60), A5 « Ce que vaut la salle » (J61 à J90). Les missions **Q09 à Q40** sont en données dans `js/data/campaign.js` (déclencheur, objectif, validation, conséquence, repli ; statut « écrit »).
- Trois fins : **Indépendance** (racheter le club : 1 800 € de trésorerie, budget positif, 70 % de rétention d'une cohorte d'au moins 10), **Partenariat Axial** (franchise : 1 200 € d'entrée, 8 % de redevance), **Club coopératif** (12 soutiens réels, 80 % des dossiers d'au moins 5 cas, 2 encadrants stables, budget viable). Ensuite, mode libre.

### La vision de Matt (à intégrer, décrite dans `docs/jeux/gym-tycoon-design.md`)
- **Protagoniste** : un jeune homme en situation d'obésité, bousculé et moqué dans la rue. Il s'enfuit en pleurant et se réfugie par hasard dans une **vieille salle abandonnée**.
- **Intro** : faite (J3b-1), jouée en vue subjective, 80 s, jamais imposée.
- **Rénovation** (esprit PowerWash / House Flipper) : enlever les draps, nettoyer poussière et toiles, réparer les machines, remettre le courant, puis choisir le **nom de l'enseigne** et ouvrir.
- **Pas de vengeance, une révélation** : les anciens harceleurs reviennent plus tard comme clients ; le joueur les accueille comme n'importe qui. Le carnet de l'ancienne gérante (nom proposé : « le carnet de Louise ») sert de fil rouge émotionnel jusqu'à la scène finale.
- **Corps du joueur** : il commence en surpoids et s'entraîne sur ses propres machines. Stats Force, Endurance, Charisme, Mobilité, Réputation du coach. Il doit atteindre un niveau pour devenir coach et inspirer ses clients.
- **Série à rythme** (remplace le clic répété) : sélecteur de charge (1 à 100 kg, charge recommandée affichée), anneau de rythme à viser, série d'environ 20 secondes, jauge de fatigue qui oblige à alterner entraînement et gestion. Entraînement automatique après 200 séries réussies (60 % d'efficacité, jamais de charisme en auto).
- **Gestion** : pensées des clients en temps réel, PC de gestion (machines, déco, peinture, sols), actions manuelles (peindre au rouleau, poser des dalles), **grille aimantée activable**, personnel (entretien, accueil, coachs), marketing, distributeurs de la marque du club, fontaines, vestiaires, toilettes, **prêts bancaires**.
- **Vue à la première personne** : c'est la cible de Matt. C'est le plus gros chantier (déplacement, interactions en main, pose et peinture). La simulation actuelle reste valable telle quelle.
- **Endgame** : agrandissement (cloison mitoyenne, Q26), zones (cardio, poids libres, circuit, spa), services, équipe, marketing, prêts, tournois (Q34, Q35), sponsoring, trois fins, puis franchise et défis rejouables.
- **Respect** : aucune moquerie en dehors des flash-backs courts de l'intro, les clients ne jugent que ce que le joueur fait, aucune stat ne s'achète.

Ton général : sobre, concret, humain. Pas de blagues forcées. Pas d'IA dans le jeu : les phrases des clients viennent d'un dictionnaire de variantes (`js/data/texts.js`).

---

## 4. Comment le jeu fonctionne aujourd'hui

### Boucle
Le joueur achète au **PC du bureau** (onglets Aujourd'hui, Catalogue, Stock et salle, Avis, Finances, Club), place les machines, ouvre, sert les clients au **comptoir** (vente d'abonnement, essai, congé, promesse de réservation, carte ou espèces avec rendu de monnaie), tranche quand un client attend trop (attendre, alterner, reporter), répond aux appels de Marc, puis **clôture la caisse** et passe au jour suivant. Les points d'action de l'objectif en cours apparaissent comme des pastilles dans la salle (rideau, disjoncteur, chariot, eau, horaires, ticket, WC).

### Commandes
- Clic sur une pastille : faire l'action. Clic sur un client : sa fiche (ce qu'il fait, ses trois dernières pensées). Survol d'une machine : nom et état (libre, occupé, hors service).
- Pose : la machine suit la souris (fantôme vert ou rouge, emprise et zone d'usage au sol), clic pour poser, **R** pivoter, **M** ou bouton « Aimant » pour passer du pas de 50 cm au pas de 25 cm, **Échap** annuler.
- Vue : **Q / E** tournent de 45°, **molette** pour zoomer, **G** affiche la grille. Le mur qui fait face à la caméra s'abaisse automatiquement.
- Vitesses ×1, ×2, « Calme » (accéléré seulement quand la salle est vide). Le temps s'arrête pendant les dialogues, la pose et les feuilles ouvertes.

### Règles chiffrées
- Argent en **centimes**. Départ 600 €. Frais fixes 15 €/jour. Abonnement « Libre » 42 €/mois. Consommables par visite. Journées 17 h à 20 h, pointe du premier soir 17 h 30 à 19 h. Mois de 30 jours.
- Satisfaction d'une visite : programme 45, attente 20, propreté 15, service 10, prix 10 ; signature au-dessus de 60. Chaque client a des besoins, des alternatives acceptées ou non, une patience, un budget, une fidélité.
- Les clients pensent (« J'attends le banc depuis 6 minutes »…) : les pensées sont dans l'état (`state.thoughts`, `person.thoughts`) et s'affichent en bulles au-dessus des têtes pendant une vingtaine de secondes de jeu.
- Le catalogue (`state.flags.catalogOpen`) s'ouvre à la fin de Q03. Les achats du tutoriel passent par `quests.flags.tutorialShop`.

### Architecture (à respecter)
- **Simulation déterministe** (`js/sim/`, graine fixe, mulberry32), sans DOM ni Three.js : caisse en registre de centimes, plan 12 × 10 m sur grille de 25 cm, chemins A*, validation de pose, machine à états des visiteurs, quêtes en données. **Aucune règle dans le rendu.**
- `js/game.js` : façade. Toutes les commandes passent par `run()` et renvoient `{ ok, message }`. `devSkipTo(jour)` n'existe qu'en mode développement.
- `js/ui/app.js` : interface (barre, feuilles, comptoir, appels, décisions, pose, pastilles, bulles, fiche client, infobulle). `js/ui/dom.js` : `h()` sans innerHTML.
- `js/ui/render.js` : scène Three.js (r187, `static/jeu/vendor/three/`, importmap vers `/jeu/vendor/three/three.module.js`). Repère : `P(x, z, y) = Vector3(x, y, -z)`, x vers la droite, z s'éloigne de la façade. Rotation d'un objet : `rotation.y = rot × π/2`.
- `js/ui/machines.js` : modèles 3D et animation de fabrication. `js/ui/people.js` : personnages articulés et leurs poses sur chaque machine.
- Coordonnées fixes : porte x 5 à 7, comptoir, réserve, bureau (`js/sim/geometry.js`, `FIXED`).

### Sauvegarde et accès
- La partie vit **sur le serveur** (compte Gym League) ; le navigateur n'a jamais de sauvegarde de référence. Un seul onglet écrit (bail) ; l'ancien onglet affiche « Partie ouverte ailleurs ». Toute écriture est rejouable sans double effet (identifiant d'opération). Révision comparée à chaque écriture (409 en cas d'écart). En-tête CSRF `X-GL-CSRF`. CORS limité à l'origine exacte `https://gymleague.fr`, jamais `*`.
- Le serveur **revalide la caisse** de Gym Tycoon : chaque écriture du registre a un type connu et un montant fixé (`opening_float` 60 000, achat = prix de l'offre, abonnement 4 200, frais fixes −1 500, consommables, revente bornée à 18 000) et la somme doit égaler la caisse. Les prix de `js/data/catalog.js` sont **dupliqués** dans `GL_TYCOON_OFFERS` (`includes/games.php`) : toute modification de prix se fait des deux côtés.
- Gym Tycoon est **fermé par défaut** (`403 tycoon_closed`). Accès test : fichier serveur `config/tycoon.php`, hors git : `<?php return ['open' => false, 'testers' => [identifiant, …]];`.
- **Mode local** sans compte : lancer `php -S 127.0.0.1:8099` dans `static/`, puis `http://127.0.0.1:8099/jeux/gym-tycoon/?local=1` (localhost seulement). `window.__tycoon = { game, renderer }` est exposé.

---

## 5. Les machines et leur modèle 3D

Tous les modèles sont construits **en code** (`js/ui/machines.js`) avec des boîtes, cylindres, tubes et disques : aucun fichier externe, **aucune marque, aucun logo**. Ce sont des machines génériques de types réels. Repère local : l'avant de la machine regarde vers −z de la scène (vers +z du jeu à la rotation 0). Les cotes sont celles du catalogue (`DEFS`). Couleurs : cadre à la couleur `def.color`, rembourrage `#23262b`, acier chromé `#b9bec6`, disques noirs `#1a1c20`.

| Référence | Nom | Emprise l × p (m) | Zone d'usage (m) | Modèle 3D | Fournit | Prix (centimes) | Revente |
|---|---|---|---|---|---|---|---|
| `bench` | Banc bleu | 1,3 × 1,32 | 1,9 × 3,0 | Banc plat rembourré sur poutre, deux pieds, deux montants avec supports, barre chromée avec un disque à chaque bout | banc | kit de remise en service 18 000 (tutoriel), deuxième banc 15 000 | 6 000 |
| `dumbbell_rack` | Support d'haltères | 1,2 × 0,5 | 1,6 × 1,6 | Râtelier à deux étages, cinq haltères noirs de tailles croissantes | haltères | lot Force 8 000 (tutoriel), lot d'haltères 11 000 | 3 500 |
| `kettlebell_rack` | Rack de kettlebells | 1,0 × 0,5 | 1,4 × 1,5 | Deux étagères, quatre kettlebells avec poignée acier | kettlebells | dans le lot Hybride 8 000 | 3 000 |
| `carry_lane` | Couloir de portage | 1,0 × 4,0 | 1,0 × 4,0 | Bande jaune au sol, six traits noirs ; franchissable | portage | lot Hybride ou kit 9 000 | 2 500 |
| `bike_upright` | Vélo droit | 0,6 × 1,1 | 1,1 × 1,7 | Cadre vert en diagonale, selle, guidon, écran, volant chromé | vélo, cardio | lot Cardio 8 000 | 3 500 |
| `treadmill` | Tapis de course reconditionné | 0,92 × 2,09 | 1,4 × 3,0 | Plateau, bande noire, deux montants, mains courantes chromées, console inclinée avec écran vert | course, cardio | reconditionné 16 000, neuf 29 000 (livré le lendemain), démonstration gratuite une journée | 9 000 |
| `lockers` | Module de quatre casiers | 2,0 × 0,5 | 2,0 × 1,2 | Quatre colonnes grises, portes plus claires, poignées noires | 4 casiers | 6 000 | 3 000 |
| `wc` | Cabine WC et lavabo | 1,6 × 1,6 | 1,6 × 2,4 | Sol carrelé, deux cloisons, cuvette et réservoir blancs, lavabo | WC | remise en service 4 500 | 2 500 |
| `pec_fly` | Pec deck / oiseau à charge guidée | 1,15 × 1,35 | 1,9 × 2,3 | Colonne et carter de plaques à l'arrière, lisse au sol, assise, dossier, deux bras articulés avec coussins d'avant-bras et poignées | poitrine | 28 000 | 14 000 |
| `lat_pulldown` | Tirage vertical iso-latéral à disques | 1,5 × 1,9 | 2,2 × 2,6 | Cadre au sol bleu nuit, montants inclinés en A, deux bras de tirage **rouges** avec poignées, disques sur manchons, assise, appuie-cuisses, repose-pieds | dos (tirage) | 34 000 | 18 000 |
| `leg_curl` | Leg curl assis à disques | 1,0 × 1,9 | 1,5 × 2,6 | Cadre bas, assise, dossier incliné, rouleau de mollets, bras de levier chromé avec disque, plaque de pieds inclinée | jambes | 24 000 | 12 000 |

Ces trois dernières machines sont achetables dès que le catalogue s'ouvre (fin de Q03), si la caisse le permet. Aucune quête ne les met encore en scène.

**Pistes pour aller vers des modèles plus fidèles** (demande de Matt : « refaire les machines qui existent en 3D, mais exact ») : établir un catalogue par familles réelles (charges guidées : presse à cuisses, leg extension, chest press, shoulder press, poulie double, Smith machine ; disques : hack squat, rowing iso-latéral, presse inclinée ; cardio : rameur, elliptique, vélo allongé, stepper ; libre : rack à squat, banc inclinable, haltères hexagonaux, plateforme d'haltérophilie), avec des cotes réelles moyennes et des pièces mobiles animées (bras, câbles, pile de plaques qui monte). Toujours génériques, sans logo ni silhouette de modèle déposé. Si tu passes à des fichiers glTF, ils doivent être faits par nous ou sous licence libre vérifiée (CC0), et légers (moins de 300 Ko par machine).

### Animation de fabrication (« impression 3D », demandée par Matt)
Quand une machine est posée (achat, sortie de réserve ou déplacement), elle ne s'affiche pas d'un coup : elle se construit **du bas vers le haut** en 1,9 s, avec une **bande bleue lumineuse** (`#2f7bff`, émissive `#1f5bff`, 16 cm d'épaisseur) qui marque la couche en cours, comme dans Satisfactory. Technique : plans de découpe locaux (`renderer.localClippingEnabled = true`), matériaux réels clonés et coupés au-dessus de la couche, clone bleu limité à la bande, puis retour aux matériaux d'origine. Aucune animation au chargement d'une partie, seulement sur les nouvelles poses.

### Personnages (`js/ui/people.js`)
Silhouette articulée (tête, yeux, cheveux, buste, bras, jambes, chaussures), haut tiré d'une palette de 12 couleurs, peau et cheveux variés selon l'identifiant. Poses : marche, attente, course sur le tapis, développé couché allongé sur le banc, vélo, pec deck, tirage, leg curl, curl aux haltères, swing aux kettlebells, portage. En séance, la personne est placée sur le siège de la machine (table `SEATS`, repère de la machine). Une diode au-dessus de chaque machine dit libre (vert), occupé (orange) ou hors service (rouge).

### Décor (`js/ui/render.js`)
Dehors : trottoir et rue. Dedans : dalles de caoutchouc (texture dessinée en canvas), parquet côté accueil, tapis d'entrée, murs blancs hauts au fond et sur les côtés, façade basse vitrée, bandeau à la couleur du club, grand miroir, néons, comptoir (plateau clair, terminal de paiement, caisse, plante), réserve avec étagère et cartons, bureau avec écran et chaise, porte vitrée et **enseigne au nom du club**. Rideau métallique baissé au début, levé à moitié puis en entier ; néons qui battent deux fois quand le courant revient ; drap blanc sur le châssis du banc tant qu'il est en réserve. Ombres douces, reflets d'environnement, tonalité ACES, lumière plus chaude le soir.

---

## 6. État au moment de ce prompt

| Domaine | État |
|---|---|
| Simulation, caisse, comptoir, appels, Q01 à Q08 | fait ; état et tests à jour dans `docs/jeux/ETAT.md` |
| Intro, première nuit, carnet, prénom, touche « laisser passer le temps » | fait (J3b-1, 22/12/2026) |
| Sauvegarde sur le compte, bail d'écriture, accès test, revalidation de la caisse | fait ; 57 tests serveur, 8 tests navigateur de bout en bout (création, reprise sur un autre navigateur, perte du bail) |
| Rendu 3D : machines, fabrication, personnages assis sur les machines, décor, vue orientable, murs coupés, grille et aimant, bulles de pensée, fiche client, infobulle | fait et vérifié en captures en mode local ; non mesuré en images par seconde |
| Campagne Q09 à Q40 et trois fins | écrites en données, **aucune jouable** |
| Vision de Matt : première personne, rénovation, histoire | fait (J1 à J3b-1) |
| Vision de Matt : corps du joueur, série à rythme, peinture, sols, personnel, prêts, distributeurs | **rien de codé**, conception dans `docs/jeux/gym-tycoon-design.md` |
| Mise en ligne de Gym Tycoon | **non faite**, attend l'accord de Matt |

Mesure de charge (simulation seule) : 0,007 ms par pas en moyenne, 13 personnes présentes au pic, 28 ms de calcul pour une heure de jeu.

---

## 7. Ce que tu dois faire, dans l'ordre

1. **Reprendre proprement** : `git fetch` puis travailler sur `claude/project-thread-hjd822` (ou une branche qui en part). Lancer tous les tests. Ouvrir le jeu en mode local et **jouer la première soirée complète** (Q01 à Q08). Noter et corriger tout ce qui accroche : lisibilité, caméra, clics, textes, rythme, feuilles qui cachent la salle, appels qui interrompent trop.
2. **Beau et plaisant** : sons synthétisés en WebAudio (clic, caisse, fabrication, néon, pas ; jamais de fichier protégé), retour visuel à chaque action (pièces à l'encaissement, étincelles en fin de fabrication), files d'attente lisibles, caméra qui suit un client sélectionné, personnages plus variés (silhouettes, tenues), modèles de machines plus détaillés et pièces mobiles. Garder la charte du site : clair, plat, pilules, lignes fines, accent orange `#ff6a13`, police système type SF Pro.
3. **La rénovation d'intro** (vision de Matt), **faite en J3a et J3b-1** : machines sous des draps à retirer, poussière et toiles à nettoyer (jet ou chiffon, avec un pourcentage qui monte), machines à réparer, courant à remettre, nom de l'enseigne à choisir, puis ouverture. Refaire Q01 à Q03 dans ce sens sans casser Q04 à Q08 ni la caisse.
4. **Le corps du joueur et la série à rythme** : stats, sélecteur de charge avec recommandation, anneau de rythme, fatigue, apparence qui évolue en trois états, verrou « coach ». Le corps s'ajoute à l'état sauvegardé ; le serveur borne ces valeurs comme la caisse (`gl_games_validate_tycoon`).
5. **La campagne** : Q09 à Q40 une par une, en commençant par l'arc A2. Pour chaque mission : déclenchement dans la simulation, validation jugée sur l'état (pas sur un clic), repli si la solution existe déjà, **un test automatique qui la joue** avant de passer à la suivante. Puis les trois fins.
6. **Première personne** : seulement quand 1 à 5 tiennent. Prototype d'abord (déplacement ZQSD, regard à la souris, interaction en visant), en gardant la vue de dessus pour la gestion.
7. **Tests** : parité automatique des prix entre `catalog.js` et `includes/games.php`, test navigateur de bout en bout pour Q07 et Q08, mesure d'images par seconde (ordinateur modeste et téléphone).
8. **Préparer l'ouverture test** : liste exacte des fichiers à envoyer (`static/jeux/`, `includes/games.php` et les fichiers d'API modifiés), création de `config/tycoon.php` avec l'identifiant de compte de Matt, mentions légales. **Demander l'accord de Matt avant tout envoi.**
9. Finir chaque étape par un rapport court : ce qui marche (preuve : tests et captures), ce qui reste, le lien de la branche.

---

## 8. Commandes de test

| Quoi | Commande | Attendu |
|---|---|---|
| Simulation Tycoon | `node --test tests/tycoon/*.test.mjs` (blog) | 26 réussis |
| Bench Clicker | `node --test tests/jeu/*.test.mjs` (blog) | 296 réussis |
| Serveur des jeux | `php scripts/test_games.php --db=GymLeague_test` (app, MariaDB locale) | 57 réussis |
| Intro et première nuit | `GL_PORT=8164 node tests/tycoon/intro-navigateur.mjs` (blog) | aucun écart |
| Tycoon de bout en bout | `GL_APP_DIR=/chemin/gymleague node tests/e2e-compte/tycoon-e2e.mjs` (blog) | 8 réussis |
| Bench de bout en bout | `GL_APP_DIR=/chemin/gymleague node tests/e2e-compte/account-e2e.mjs` (blog) | 15 réussis |
| Charge | `node tests/tycoon/charge.mjs` (blog) | tableau de mesures |
| Blog | `php tests/run.php` et `php build.php --check` | 17 échecs connus : PHP 8.4 requis, sans lien avec les jeux |

---

## 9. Mise en ligne (seulement avec l'accord de Matt)

- Hébergement **PulseHeberg**, via le connecteur MCP PulseHeberg (outils `pulse_*`, cible `web`). Le blog est servi depuis `/gymleague.fr/`, l'app depuis `/gymleague.fr/app/`.
- Lecture libre. Écriture avec `pulse_write` (fichier entier) ou `pulse_edit` (remplacement exact). Pas de suppression possible. Chaque écrasement est sauvegardé (`pulse_backups`, `pulse_restore`).
- **Le site en ligne est en avance sur Git** (articles ajoutés directement en ligne). Donc **jamais de déploiement complet** : envoyer uniquement les fichiers nouveaux ou modifiés, un par un, puis comparer taille et empreinte SHA-256 avec le dépôt.
- Ne jamais écraser `/gymleague.fr/api-commentaires/` (`data.php`, `actions.php`, `admin-secret.php`), ni un fichier de configuration ou de secrets. Ne pas lire `config/db.php` ni aucun secret de production.
- Si la base doit changer : écrire une migration **additive et rejouable** (jamais de `DROP`, jamais rejouer `schema.sql`), et demander à Matt de l'importer lui-même dans phpMyAdmin. Aucun accès SQL direct.

---

## 10. Règles à respecter

- Français partout (jeu, commits, rapports). Phrases courtes.
- Git : branche dédiée, jamais sur `main`, petits commits clairs, push après chaque étape, **jamais de force push**, pas de nouvelle pull request sans demande de Matt.
- Aucun secret dans le dépôt (`config/db.php`, `config/oauth.php`, `config/tycoon.php` restent hors git). Aucun secret dans le navigateur (localStorage compris). Le cookie du blog n'est jamais élargi au domaine parent.
- Le serveur est la source de vérité : le client ne s'octroie jamais d'argent, de stats ni de droits. Aucune validation ne se désactive pour « faire passer ».
- Ne pas casser Bench Clicker. Ne pas toucher au classement, aux commentaires ni aux données des membres.
- Aucune donnée corporelle ou sportive réelle des membres dans l'API des jeux.
- Contenu original : noms, textes, sons et modèles sont à nous. Aucune marque, aucun logo, aucun son protégé, aucune copie d'un jeu existant.
- Aucun argent réel, aucune pub forcée, aucun compte à rebours qui pousse à revenir.
- Vérifier avant d'affirmer : lancer les tests, ouvrir le jeu, regarder les captures. Dire honnêtement ce qui ne marche pas.
