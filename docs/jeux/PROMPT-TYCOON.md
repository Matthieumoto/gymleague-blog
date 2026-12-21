# Prompt de reprise : Gym Tycoon (à coller dans une nouvelle conversation)

Tu reprends **Gym Tycoon**, un jeu de gestion de salle de sport en 3D dans le navigateur, édité par Gym League. Ton seul travail : le finir, le rendre beau et agréable à jouer, puis le préparer à l'ouverture. Réponds en français, phrases courtes, résultat d'abord. Lis ce document en entier avant d'agir, puis lis le code (il est court : environ 2 500 lignes).

## 1. Où est quoi

| Élément | Emplacement |
|---|---|
| Dépôt du blog et des jeux (front) | https://github.com/Matthieumoto/gymleague-blog, local : `/Users/matthieu/Projets/gymleague-blog` |
| Dépôt de l'application (compte, API, base) | https://github.com/Matthieumoto/gymleague, local : `/Users/matthieu/Projets/gymleague` |
| Branche du chantier jeux | `claude/project-thread-hjd822` (blog : PR n°4 ; app : PR n°3). Cette branche avance en parallèle : récupère-la avant de commencer (`git fetch`) |
| Branche du rendu 3D (ce prompt) | `claude/project-thread-1sccu8` : contient le rendu 3D branché (décor, machines, personnages animés, infobulle). À fusionner avec la branche ci-dessus |
| Code de Gym Tycoon | `static/jeux/gym-tycoon/` (blog). Simulation : `js/sim/`. Données : `js/data/`. Interface et rendu : `js/ui/` |
| Bench Clicker (l'autre jeu, ne pas casser) | `static/jeu/` (blog) |
| État détaillé et décisions | `docs/jeux/ETAT.md` dans le blog (lis-le en premier) |
| Conception de Bench Clicker | `docs/jeu/game-design.md` |
| En ligne aujourd'hui | Bench Clicker : https://gymleague.fr/jeu (avec sauvegarde sur le compte). Page « Mes jeux » : https://app.gymleague.fr/mes-jeux.php. API des parties : `https://app.gymleague.fr/api/games/*` |
| **Pas en ligne** | Gym Tycoon, la page `/jeux/`, le lien « Jeux » du menu, les mentions légales sur les jeux. Tout est prêt dans le dépôt, volontairement non déployé |

Mise en ligne : par le connecteur PulseHeberg (outils `pulse_*`). Lecture libre ; écriture directe dans les dossiers d'écriture seulement ; pas de suppression ; chaque écrasement est sauvegardé (`pulse_backups`, `pulse_restore`). Envoie **uniquement les fichiers nouveaux ou modifiés**, jamais un déploiement complet, et compare les empreintes après envoi. Demande l'accord de Matt avant toute mise en ligne.

La base de données de production a reçu la **migration 35** (4 tables : `game_saves`, `game_save_history`, `game_operations`, `game_public_profiles`). Elle est appliquée. Tu n'as aucun accès SQL : ne lance jamais de SQL.

## 2. Le jeu en une phrase

Le joueur reprend une salle de quartier ruinée, **Les Forges**, dont le loueur a repris les machines. Il l'équipe, l'ouvre, accueille des clients, encaisse des abonnements, et doit comprendre pourquoi les gens partent. Le jeu enseigne à lire ses chiffres : chaque départ a une cause visible (poste manquant, file, panne, vestiaires sales), et la bonne réponse n'est jamais « baisser le prix » par réflexe.

## 3. L'histoire

- **Marc Delmas**, le directeur, a sauvé le bail et 600 euros. Il appelle le joueur au téléphone (appels sous-titrés, deux à quatre phrases, avec réponses au choix). Il veut savoir à 19 h combien il reste.
- **Jo**, l'homme à tout faire, avait mis un banc de côté derrière la porte grise (la réserve).
- **Inès** compte les entrées à la porte : le logiciel disait 38 entrées, elle en avait compté 52. Elle tient des feuilles que le joueur découvre.
- **Yann** : maintenance des machines. **Élodie** : réseau **Axial** (franchise rivale), propose un groupe de 24 salariés. **Suzanne** : celle qui reçoit le dossier final.
- Les quatre premiers clients, scriptés : **Nora** (arrive 18 h 12, banc obligatoire, fidèle), **Malik** (18 h 14, banc, écrit un avis), **Lucie** (18 h 17, course, accepte un vélo), **Sami** (18 h 21, couloir de portage, accepte haltères ou kettlebells).
- Cinq arcs, 40 missions : A1 « Les clés » (Q01 à Q08, jouable) ; A2 « Le prix de la pointe » (J3 à J14) ; A3 « Les premiers départs » (J15 à J32) ; A4 « Le contrat des Forges » (J33 à J60) ; A5 « Ce que vaut la salle » (J61 à J90). Les missions Q09 à Q40 sont **écrites en données** dans `js/data/campaign.js` (statut « écrit »), pas encore branchées.
- Trois fins : **Indépendance** (racheter le club), **Partenariat Axial** (franchise, 1 200 € d'entrée, 8 % de redevance), **Club coopératif** (12 soutiens réels). Le jeu continue ensuite en mode libre.

Ton : sobre, concret, un peu humain. Pas de blagues forcées, pas d'IA dans le jeu (les phrases des clients viennent d'un dictionnaire de variantes : `js/data/texts.js`).

## 4. Comment le jeu fonctionne

- **Boucle** : le joueur achète au PC du bureau (catalogue), place les machines (clic, R pour pivoter), ouvre, sert les clients au comptoir (vente d'abonnement, essai, congédier, promesse de réservation, paiement carte ou espèces avec rendu de monnaie), décide quand un client attend trop (attendre, alterner, reporter), puis clôture la caisse et passe au jour suivant.
- **Temps** : jours ordinaires 17 h à 20 h ; pointe du premier soir 17 h 30 à 19 h. Vitesses ×1 (6 s de jeu par seconde réelle), ×2, « Calme ». Un mois de jeu = 30 jours.
- **Argent** : en centimes. Départ 600 €. Frais fixes 15 €/jour. Abonnement « Libre » 42 €/mois. Coût par visite 0,50 €. Les prix de `js/data/catalog.js` sont **dupliqués côté serveur** (`GL_TYCOON_OFFERS` dans `includes/games.php` du dépôt de l'app) : ils doivent rester identiques, le serveur refuse les écritures de caisse dont le montant ne correspond pas.
- **Satisfaction** : pondération programme 45, attente 20, propreté 15, service 10, prix 10 ; seuil de signature 60. Les clients ont des besoins (banc, tapis, vélo, haltères, portage, poulie…), des alternatives acceptées ou non, une patience et un budget.
- **Déterminisme** : toute la simulation est déterministe (graine fixe), sans DOM ni Three.js. C'est ce qui permet les tests. **Ne mets jamais de règle dans le rendu.**
- **Architecture** : `game.js` est la façade (toutes les commandes passent par `run()`), `ui/app.js` l'interface (feuilles, comptoir, appels, placement), `ui/render.js` + `scenery.js` + `machines.js` + `people.js` le rendu three.js (version 0.187, dans `static/jeu/vendor/three/`, importmap vers `/jeu/vendor/three/three.module.js`).
- **Sauvegarde** : la partie vit **sur le serveur** (compte Gym League). Un seul onglet écrit (bail), toute écriture est rejouable sans double effet (identifiants d'opération). Le navigateur n'a jamais de sauvegarde de référence. Fichiers : `static/jeu/js/sync.js`, `account-api.js`, `enter.js`.
- **Accès** : Gym Tycoon est **fermé par défaut** côté serveur (`403 tycoon_closed`). Accès test : fichier `config/tycoon.php` sur le serveur, hors dépôt, `return ['open' => false, 'testers' => [identifiant, …]];`. À créer au moment de l'ouverture test avec l'identifiant de Matt.
- **Mode local** : `http://localhost:PORT/jeux/gym-tycoon/index.html?local` (serveur statique lancé dans `static/`) donne une partie jetable sans compte, avec `window.__tycoon.game`.

## 5. Les machines et leur modèle 3D

Tous les modèles sont construits **en code** avec des formes simples (`js/ui/machines.js`) : aucun fichier externe, aucune marque, aucun logo. Repère local : l'avant de la machine regarde vers -z de la scène (= vers +z du jeu à la rotation 0), cotes en mètres égales à celles du catalogue. Chaque machine a une **animation de fabrication** (« impression 3D » : elle se construit de bas en haut avec une bande bleue lumineuse) jouée à la livraison, et une **diode d'état** au-dessus (vert libre, orange occupé, rouge panne ou fermé).

| Référence | Nom | Emprise (m) | Modèle 3D | Fournit | Prix (centimes) |
|---|---|---|---|---|---|
| `bench` | Banc bleu | 1,3 × 1,32 | Banc plat rembourré, deux montants, barre avec un disque noir à chaque bout | banc | kit 18 000 (tutoriel), 2e banc 15 000 |
| `dumbbell_rack` | Support d'haltères | 1,2 × 0,5 | Râtelier à deux étages, cinq haltères noirs | haltères | lot 8 000 (tutoriel), 11 000 |
| `kettlebell_rack` | Rack de kettlebells | 1,0 × 0,5 | Deux étagères, quatre kettlebells avec poignée acier | kettlebells | dans le lot Hybride 8 000 |
| `carry_lane` | Couloir de portage | 1,0 × 4,0 | Tapis jaune au sol avec six traits noirs | portage (franchissable) | kit 9 000 |
| `bike_upright` | Vélo droit | 0,6 × 1,1 | Cadre vert, selle, guidon, écran, volant | vélo, cardio | lot Cardio 8 000 |
| `treadmill` | Tapis de course reconditionné | 0,92 × 2,09 | Bande noire, deux montants, mains courantes acier, console avec écran vert | course, cardio | reconditionné 16 000, neuf 29 000 (livré demain), démonstration gratuite 1 jour |
| `lockers` | Module de quatre casiers | 2,0 × 0,5 | Quatre casiers gris avec portes et poignées | 4 casiers | 6 000 |
| `wc` | Cabine WC et lavabo | 1,6 × 1,6 | Cabine blanche à deux parois, cuvette, réservoir, lavabo | WC | remise en service 4 500 |
| `pec_fly` | Pec deck / oiseau à charge guidée | 1,15 × 1,35 | Colonne de plaques derrière, dossier, deux bras articulés qui se referment, poignées | poitrine | 28 000 |
| `lat_pulldown` | Tirage vertical iso-latéral à disques | 1,5 × 1,9 | Cadre en A bleu nuit, deux bras de tirage rouges, assise, appuie-cuisses, disques sur manchons | poulie (dos) | 34 000 |
| `leg_curl` | Leg curl assis à disques | 1,0 × 1,9 | Dossier incliné, rouleau de mollets, bras de levier avec disque, repose-pieds | jambes | 24 000 |

Les trois dernières machines sont dans le catalogue (JS et PHP) et ont leur modèle, mais **leurs offres ne sont pas encore débloquées dans le déroulé** (« Cette offre n'est pas encore disponible ») : c'est à toi de les brancher au bon moment de la campagne.

**Personnages** (`js/ui/people.js`) : silhouette articulée (tête, cheveux, buste, bras, jambes, chaussures), couleur de haut et peau tirées de l'identifiant, animations de marche, de course sur place (tapis), de développé couché (allongé sur le banc), de vélo, de pec deck, de tirage, de leg curl, de curl aux haltères, de swing aux kettlebells, d'attente. Chaque pose est placée sur le siège de la machine, dans le repère de la machine.

**Décor** (`js/ui/scenery.js`) : dalles au sol, murs avec bandeau à la couleur du club (modifiable au PC), deux miroirs, affiche « Gym League », enseigne au nom du club inclinée vers la caméra, comptoir avec lecteur et tablette, bureau avec écran, plantes, tapis d'entrée, zone de réserve jaune. Ombres douces, tonalité ACES.

## 6. État au moment de ce prompt

| Domaine | État |
|---|---|
| Simulation, caisse, comptoir, appels, Q01 à Q08 | fait, 26 tests de simulation verts |
| Sauvegarde sur le compte, bail d'écriture, accès test | fait, 57 tests serveur, 8 tests navigateur de bout en bout |
| Rendu 3D (machines, personnages, décor, ombres, fabrication, infobulle, zone d'usage) | **fait dans la branche `claude/project-thread-1sccu8`**, vérifié visuellement en mode local ; pas encore fusionné ni testé sur un vrai compte |
| Campagne Q09 à Q40 et trois fins | écrites en données seulement, **aucune n'est jouable** |
| Nouvelles machines (pec deck, tirage, leg curl) | catalogue et modèles faits ; offres à débloquer dans le jeu |
| Mise en ligne | **non faite**, volontairement |

Mesures de charge (simulation seule, sans rendu) : 0,007 ms par pas en moyenne ; au pic 13 personnes présentes. Le rendu 3D n'est pas mesuré : mesure-le (images par seconde, ordinateur modeste et téléphone).

## 7. Ce que tu dois faire, dans l'ordre

1. `git fetch`, fusionner `claude/project-thread-1sccu8` dans la branche de travail (ou l'inverse), lancer tous les tests, ouvrir le jeu en mode local, **jouer une soirée complète** et corriger tout ce qui accroche (lisibilité, caméra, clics, textes, rythme, panneaux qui cachent la salle, appels qui interrompent trop).
2. Rendre le jeu **beau et plaisant** : retours visuels et sonores (sons synthétisés, jamais de fichier protégé), animations de pose plus fines (genoux, coudes), personnages plus variés (silhouettes, tenues), lumière et ambiance, mini-carte ou zoom, caméra qui se recentre, sélection au clic d'une machine ou d'un client (infobulle déjà faite), affichage clair des files d'attente, effet de caisse (pièces) à l'encaissement. Garde la charte du site : clair, pilules, lignes fines, accent orange `#ff6a13`.
3. **Brancher la campagne** : Q09 à Q40 une par une, en commençant par l'arc A2 (J3 à J14). Pour chaque mission : conditions de déclenchement dans la simulation, validation jugée sur l'état (pas sur un clic), repli si la solution existe déjà, **un test automatique qui la joue** avant de passer à la suivante. Débloquer les trois nouvelles machines à l'arc qui s'y prête. Implémenter les trois fins.
4. Améliorer les tests : parité automatique des prix entre `catalog.js` et `includes/games.php`, test navigateur de bout en bout pour Q07 et Q08, mesure d'images par seconde.
5. Préparer l'ouverture test : liste des fichiers nouveaux à envoyer (`/jeux/`, `/jeux/gym-tycoon/`, vendor three déjà en ligne), `config/tycoon.php`, mentions légales. **Demande l'accord de Matt avant d'envoyer quoi que ce soit en ligne.**
6. Termine par un rapport court : ce qui marche (preuve : captures et tests), ce qui reste, le lien de la branche.

## 8. Règles à respecter

- Langue : français partout (jeu, commits, rapports). Phrases courtes.
- Git : branche dédiée, jamais sur `main`, petits commits conventionnels (`feat:`, `fix:`, `docs:`…), push après chaque étape, **jamais de force push**. Pas de pull request tant que Matt ne la demande pas.
- Aucun secret dans le dépôt (clés, `config/db.php`, `config/oauth.php`, `config/tycoon.php` restent hors git). Aucun accès SQL : si la base doit changer, écris un fichier de migration additif et rejouable et demande à Matt de l'appliquer.
- Ne casse pas Bench Clicker (`static/jeu/`). N'utilise pas le code de `static/jeu/js/sync.js` autrement que par son interface actuelle.
- Le serveur est la source de vérité : le client ne s'octroie jamais d'argent ni de droits. Toute écriture reste rejouable sans double effet.
- Contenu original : noms, textes, sons et modèles sont à nous. Aucune marque, aucun logo, aucun son protégé.
- Aucun argent réel dans le jeu, aucun compte à rebours qui pousse à jouer.
- Vérifie avant d'affirmer : lance les tests, ouvre le jeu, regarde. Dis honnêtement ce qui ne marche pas.
- Tests : `node --test tests/tycoon/*.test.mjs` (26), `node --test tests/jeu/*.test.mjs` (296), `php scripts/test_games.php --db=GymLeague_test` dans le dépôt de l'app (57, base MariaDB locale `GymLeague_test`), `GL_APP_DIR=… node tests/e2e-compte/tycoon-e2e.mjs` (8). Le blog : `php tests/run.php` (17 échecs connus : PHP 8.4 requis, 8.3 en local, rien à voir avec les jeux).
