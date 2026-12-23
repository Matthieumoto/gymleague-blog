# Plan : Gym Tycoon en première personne réaliste

Version 2, 21/12/2026. Relue par trois critiques (faisabilité, expérience de jeu, conformité) ; leurs 36 constats sont intégrés. Validé par Matt le 21/12/2026 (« Tout valider ») : J0 lancé, installations de MariaDB et Playwright faites, téléchargements CC0 et MIT de la §7 autorisés. Contrat de l'état sauvegardé : `docs/jeux/etat-v2.md`. Suivi : `docs/jeux/ETAT.md`.

## 1. Cadrage retenu (réponses de Matt)

| Sujet | Choix |
|---|---|
| Vue | Tout en première personne, comme Supermarket Simulator. On commande au PC du bureau dans le jeu, on porte et on pose en main. Une vue plan facultative (Tab) sert à poser au centimètre. La vue de dessus actuelle disparaît. |
| Direction artistique | Réaliste, libérée de la charte du site. Interface du jeu sobre et propre au jeu : réticule, invites, écrans posés dans le décor. |
| Modèles 3D | Machines et coque de la salle modélisées par script Python dans Blender 5.3 (installé), export `.glb` compressé meshopt, textures libres CC0 (Poly Haven, ambientCG), lumière précalculée. |
| Appareils | Ordinateur d'abord (clavier, souris capturée). Tactile plus tard ; sur téléphone, écran « clavier et souris requis ». |
| Premier jalon visible | Socle première personne + rénovation d'intro (Q01 à Q03 refaites), sans casser Q04 à Q08 ni la caisse. |

Ces choix remplacent les §7.2 (charte du site) et §7.6 (première personne en dernier) de `docs/jeux/PROMPT-TYCOON.md`. Ce sera noté en tête du fichier en J0.

## 2. Ce que l'analyse a montré

| État | Élément | Constat |
|---|---|---|
| OK | Tests | 26/26 simulation Tycoon, 296/296 Bench, mesure de charge OK |
| OK | Simulation | Déterministe, sans DOM : elle reste la source de vérité |
| ERREUR | Sauvegarde | `pendingEvents`, `visits` et `people` jamais purgés : 708 Ko à J31, 2,27 Mo à J91, refus du serveur (limite 1 Mo) vers J45 |
| ERREUR | Serveur | Registre de caisse facultatif, réécrivable, jamais compté : un client modifié peut s'offrir de l'argent. `sync` n'écrit pas `schema_version`. |
| ERREUR | Bugs | Identifiants calculés sur la longueur des tableaux ; `broken` jamais posé ; machine occupée rangeable (`using` au lieu de `use`) ; vendre le banc i1 retire un autre objet et crédite 60 € |
| BLOQUANT | Plan du local | Bureau de 0,9 m de profondeur : impossible de passer derrière le comptoir ou de s'asseoir au PC ; point d'apparition dans le bureau ; réserve en bloc plein |
| BLOQUANT | Décisions | Une décision en attente fige toute la simulation ; les feuilles s'ouvrent seules où que soit le joueur |
| BLOQUANT | Génération du blog | Les `.glb` sont refusés par `src/static_files.php` ; plafond 5 Mo par fichier, 30 Mo pour `static/` (3,5 Mo aujourd'hui) |
| À REFAIRE | Clients | Sautent de 1,4 m par pas ; à ×6 ils marcheraient à 8,4 m/s |
| À REFAIRE | Interactions | `interact()` ignore la position ; points d'action dans l'interface ; E tourne la caméra ; touches lues par `e.key` (QWERTY cassé) |
| À REFAIRE | Rendu | Aucun addon Three.js ; pas de plafond ; pas de PBR texturé ; ~600 appels de dessin ; champ de vision 34° |
| BLOQUÉ | Tests serveur et e2e | Ni MariaDB ni Playwright sur le Mac |
| RISQUE | Concurrence | « Gym Simulator » (Steam) vise la même vue subjective, accès anticipé prévu en février 2027 : montrer tôt l'histoire et les pensées des clients |

## 3. Architecture cible

Principe : **la simulation reste la seule source de vérité.** La première personne n'est qu'une façon de jouer. Aucune règle dans le rendu.

| Couche | Fichiers | Rôle |
|---|---|---|
| Simulation pure (tests Node) | `js/sim/*` + `player.js` (déplacement, collisions cercle contre boîtes, sous-pas), `reach.js` (cible visée, portée 2 m), `renov.js`, `parcels.js`, `migrate.js`, plus tard `body.js` | Règles et état |
| Données | `js/data/*` + `hotspots.js` (sortis de l'interface), `renov.js` (zones de la salle abandonnée) | Contenu |
| Façade | `js/game.js` : `interactAt`, `clean`, `removeSheet`, `repair`, `openParcel`, `carry`, `drop`, `decide` ; toujours `{ ok, message }` | Seule porte d'entrée |
| Première personne | `js/fp/input.js` (automate jeu / curseur, capture de la souris), `controls.js`, `interact.js`, `hands.js` (objet tenu et mains du héros, calque séparé), `screens.js` (PC, comptoir, téléphone), `hud.js` (réticule, heure, caisse, invites, indicateurs hors champ), `audio.js` | Contrôle et interface |
| Rendu | `js/ui/render.js` refondu : `room.js` (coque glb + lumière précalculée), `assets.js` (glb, cache), `post.js` (préréglages Bas, Moyen, Haut), `machines.js` et `people.js` branchés sur les glb | Affichage |
| Outils | `tools/blender/` (bibliothèque commune + un script par machine), `tools/assets-check.mjs` | Fabrication et contrôle des modèles |

Décisions :
1. **Position du joueur et objet porté hors sauvegarde.** Il réapparaît à l'entrée ; l'objet porté retourne au stock. Rien à vérifier côté serveur, pas de duplication, pas d'écriture à chaque image.
2. **Une commande par geste terminé**, jamais par image, pour rester sous 150 écritures par minute.
3. **Saleté en pourcentage par zone**, jamais en image. Masque 128² par objet côté processeur, envoyé en texture à chaque trait. Au rechargement, il se recrée par un bruit fixe seuillé au pourcentage (bruit hors de `state.rng`).
4. **Marche des clients à vitesse constante** en mètres par seconde de jeu (environ 0,23, soit 1,4 m/s réels à ×1), jamais tirée du bouton de vitesse, pour garder le déterminisme. Interpolation dans le rendu seulement. ×2 n'est proposé que salle vide (le mode « Calme » existe déjà).
5. **Les soldes 386 / 344 / 218 € restent des oracles figés.** Si un changement les fait bouger : arrêt, écart expliqué, validation de Matt avant de toucher au test. Les invariants (caisse = registre, double clôture sans effet, rejeu sans double paiement) ne changent jamais.
6. **Plus aucune feuille ne s'ouvre seule.** Un signal (clochette, sonnerie, main levée, indicateur à l'écran) appelle le joueur, qui se déplace.
7. **État v2 défini une seule fois en J0** : étapes de quête par identifiant, blocs facultatifs `renov`, `parcels`, `body`, `hero` avec valeurs par défaut, `migrate()` pure et idempotente.
8. **Le serveur suit chaque nouvelle donnée dans le même commit** : chaque jalon qui ajoute une donnée sauvegardée ou un flux d'argent ajoute sa règle dans `gl_games_validate_tycoon` et son test PHP. J9 ne fait plus que vérifier.

## 4. Jalons

Chaque étape numérotée finit par des tests verts, un commit et `git push -u`. Chaque jalon finit par un rapport court avec captures. Estimations en jours de travail effectif, reprises de l'analyse.

### J0. Fondations (4 à 5 j)
1. **Copies de travail.** Blog : `/Users/matthieu/Projets/gymleague-blog-jeux` (déjà sur `claude/project-thread-hjd822`), puis `git switch -c feat/tycoon-premiere-personne`. App : `git worktree add /Users/matthieu/Projets/gymleague-jeux -b feat/tycoon-premiere-personne origin/claude/project-thread-hjd822`. Jamais de force push, aucune PR sans demande ; PR n°4 et n°3 intactes.
2. **Installations** (après accord) : MariaDB et base `GymLeague_test`, Playwright. Relancer les 7 commandes du §8 du cahier des charges pour avoir la référence.
3. Jouer la soirée actuelle Q01 à Q08 en mode local ; noter les accrocs de règles.
4. **Donnée de test `etatApresQ03()`** construite par l'API de la simulation, sans passer par l'intro. Les tests de Q04 à Q08 et de la caisse s'y branchent : la nouvelle intro ne pourra plus les casser.
5. **Purge avec règles de conservation** : garder les visites du jour et de la veille et celles citées (avis, rappel, retour, promesse) ; garder les personnes liées à un contrat, un rappel, un avis, une promesse ou une visite de moins de 30 jours. Identifiants repris au plus grand numéro + 1. Tests : Q08 (« Comparer ») après purge, `devSkipTo(91)` avec caisse juste, identifiants uniques et état < 300 Ko.
6. Corriger les bugs : `broken`, renouvellement compté comme départ, WC fermés ignorés, `using` / `use`, revente du banc i1.
7. **Test de parité** : lit `$GL_APP_DIR/includes/games.php`, échoue si la variable ou le fichier manque. Compare les offres, le fonds de 600 €, l'abonnement, les frais fixes, le pas des consommables et le plafond de revente.
8. **État v2 et serveur** : `migrate()` testée (v1 vers v2, v2 inchangée) ; serveur qui accepte v1 et v2, refuse 422 un retour à v1, archive `before_migrate`, écrit `schema_version` ; registre obligatoire, en ajout seul, compté (`gl_games_assert_tycoon_delta($old, $new, $elapsedMs)`, jours bornés par le temps réel) ; liste blanche des champs. Aucun changement SQL. Tests serveur (57 + nouveaux) et e2e Bench verts. Relecture sécurité.
9. **Génération du blog** : ajouter `glb` aux extensions admises avec un test ; licences nommées en `.txt` ; plafond de `static/` relevé avec un test si le budget l'exige. `php build.php --check` et `php tests/run.php` dans chaque validation.
10. **Garde-fou de respect** : test qui parcourt `texts.js`, `calls.js`, `campaign.js` et échoue sur une liste de mots liés au corps, hors textes de l'intro. Pas de « regard moqueur » en Q04 à Q08 : les clients ne réagissent qu'à la salle et au service.
11. Mettre à jour `ETAT.md` et l'en-tête de `PROMPT-TYCOON.md` ; créer `tasks/gym-tycoon-premiere-personne.md`.

### J1a. Socle : marcher et viser (8 à 9 j)
1. **Nouveau plan du local** dans la simulation : bureau d'au moins 2 m, passage d'au moins 0,9 m derrière le comptoir, réserve en pièce avec une porte, nouveau point d'apparition. **Grille du joueur** (obstacles élargis de 0,3 m). `validatePlacement` refuse aussi une pose qui recouvre le joueur ou coupe l'accès au PC, au comptoir, au disjoncteur, à l'eau, à la réserve ou au rideau.
2. Addons Three.js r187 dans `/jeu/vendor/three/addons/` (ajout seul, empreinte du paquet npm vérifiée, `LICENSE.txt`) ; importmap `three/addons/`. Relancer les 296 tests et l'e2e de Bench. Relecture sécurité.
   **Reporté hors de J1a (21/12/2026)** : aucun code de J1a n'importe `three/addons/` et la session de J1a n'avait pas le droit de télécharger. À livrer au premier besoin réel (au plus tard en J2, chargement des `.glb`), avec la même vérification d'empreinte, `LICENSE.txt`, les 296 tests et l'e2e de Bench.
3. `sim/player.js` et `sim/reach.js`, test écrit d'abord : glisser le long d'un mur, passer la porte, ne jamais traverser une machine même avec un grand pas, rejeu identique.
4. **Automate jeu / curseur** : Échap libère la souris et ouvre la pause (via `pointerlockchange`) ; à la sortie d'un écran, « Clique pour reprendre » ; reprise de capture seulement dans un clic ; erreurs de capture gérées. Touches par `e.code` (position physique), réaffectables.
5. Salle fermée : plafond, façade vitrée pleine hauteur, luminaires, rideau vu de l'intérieur. Champ de vision réglable de 60 à 100°.
6. **Sons de base dès maintenant** (WebAudio + sons CC0) : pas sur caoutchouc et parquet, clic d'interaction, clochette du comptoir, sonnerie positionnelle, caisse.
7. Réglages et accessibilité : sensibilité, inversion, balancement de tête coupable, taille du réticule, « maintenir ou basculer » pour E et le clic, équivalent visuel de chaque son. Préférences en local, lues avec garde (bornes, JSON protégé).
8. Clients interpolés et orientés, vitesse de marche constante (décision 4), vraie file au comptoir.
9. Anciens points d'action Q01 à Q03 visables avec E (adaptation légère, remplacée en J3).

### J1b. Socle : jouer la soirée (7 à 8 j)
1. PC, comptoir et téléphone comme lieux : on s'assoit au PC (la caméra cadre l'écran, les onglets actuels s'y affichent) ; au comptoir, le client sonne la clochette ; le téléphone sonne, T pour décrocher.
2. **Décisions sans gel** : le client qui attend lève la main, une icône au-dessus de la tête ; on le vise, E ouvre un choix en cercle (alterner, attendre, reporter) sans libérer la souris. Tant qu'une décision attend, vitesse forcée à ×1 et délai porté à 120 s de jeu. Changement isolé, oracles vérifiés.
3. **Lisibilité des clients** : indicateurs en bord d'écran pour ceux qui attendent ou sont mécontents hors champ (prénom, poste, minutes) ; liste « En attente » dans le HUD ; viser un client + E ouvre sa fiche (trois dernières pensées) ; bulles 3D masquées derrière les murs, ramenées dans le champ sous 2 m.
4. Pose en main : la machine suit le réticule sur la grille (aimant 50 / 25 cm), fantôme vert ou rouge avec hachures et message, zone d'usage au sol ; vue plan avec Tab.
5. **Joueur robot** qui se déplace par `player.step` sur la grille du joueur et joue Q04 à Q08 depuis `etatApresQ03()`, en vérifiant 4 ventes et 386 €, et que chaque pensée apparaît à l'écran. **E2e Playwright** : capture de la souris, déplacement, interaction, Q07 et Q08.
6. **Tranche verticale (2 à 3 j), montrée à Matt avant J2** : le banc sous un drap dans la salle actuelle ; on retire le drap en maintenant E, on l'essuie au chiffon (masque de saleté, son, pourcentage, signal à 100 %).
7. Crochets de test (`window.__tycoon`, téléportation, entrées simulées) réservés au mode local. Relecture sécurité.
- Sortie : Q04 à Q08 jouables en première personne, prouvé par le robot et par Playwright.

### J1c. Retours de Matt (ajouté le 21/12/2026, après essai de J1a)
1. **Affichage à l'écran refait** : carte d'objectif belle et lisible (étape, progression), heure et caisse soignées, invites cohérentes. Moins de petits textes : un effet visuel et un son suffisent quand l'action se voit (les néons qui s'allument) ; un texte seulement s'il apprend quelque chose.
2. **PC façon bureau d'ordinateur** : écran plein, barre de menus, icônes et Dock, fenêtres qu'on ouvre, déplace et ferme (Aujourd'hui, Catalogue, Stock et salle, Avis, Finances, Club, Réglages). Contenu actuel des onglets repris dans les fenêtres. Interface originale, sans logo ni icône d'un système existant.
3. **Nouveau plan de l'aile du personnel** : comptoir tourné de 90° vers la droite, face à la salle ; bureau et réserve regroupés derrière ; plus de place dans la salle. Esquisse validée par Matt avant de coder. Soldes 386 / 344 / 218 / 235 € revérifiés, objets des anciennes parties rangés par `sim/relayout.js`.
4. **Commandes déplacées** : interrupteur général dans le bureau, vanne d'eau dans la réserve.
5. **Flèches au sol** vers l'objectif pendant le tutoriel (chemin de `sim/playerpath.js`), désactivables.
6. **Borne de badge** à l'entrée : les abonnés badgent seuls. Pas de portique au début. Portique achetable plus tard (gestion, J8), avec des entrées sans abonnement à empêcher.
7. **Textures et modèles réels** (avance sur J2) : branche `feat/tycoon-textures`, à fusionner puis brancher dans `room.js`, `props.js` et `machines.js`. Cuir, métal, caoutchouc, murs, bois, vrai miroir, haltères tout en métal.
- Sortie : Q01 à Q08 jouables dans le nouveau plan, robots et e2e verts, captures montrées à Matt.

### J2. Rendu réaliste de la salle (10 à 14 j)
1. **Bibliothèque Blender** : biseaux, normales pondérées, matériaux PBR, feuille de textures 1K partagée, **UV1 unique par objet à rénover** (occlusion cuite et saleté), export glb meshopt. Scripts versionnés, glb régénérables.
2. `tools/assets-check.mjs` : ≤ 300 Ko par machine, ≤ 5 Mo par fichier, triangles, pièces mobiles nommées, UV1 présente.
3. **Coque dans Blender**, sur le nouveau plan du local. Lumière cuite en trois états : sombre (intro), jour sans courant, courant rétabli. Le soir par des lumières dynamiques posées dessus. Lampe torche créée dès le départ à intensité 0, sans ombre (pas de recompilation des matériaux).
4. Textures CC0 en 1K, sources et licences dans `static/jeux/gym-tycoon/assets/LICENCES.txt`. KTX2 seulement si la mémoire vidéo dépasse le budget (le transcodeur et sa licence Apache-2.0 seraient alors demandés).
5. Environnement d'intérieur, une seule lumière à ombre limitée aux clients et machines (ou disques au sol en préréglage Bas), tonalité Neutral ou AgX, FXAA ; occlusion d'écran en Haut seulement.
6. Banc, support d'haltères et tapis en glb ; disques et haltères instanciés ; **silhouettes des clients fusionnées** en un seul maillage animé.
7. **Budget mesuré à 0, 13 et 60 clients** : < 150 appels de dessin sans ombre, < 250 avec ; < 300 k triangles ; textures < 100 Mo en mémoire vidéo ; < 15 Mo au premier chargement ; p95 ≤ 16,7 ms en préréglage Moyen, 1080p, pixelRatio 1, sur portable à puce graphique intégrée. Un passage `?bench=1` sur téléphone pour chiffrer l'écart.

### J3a. Rénovation : simulation et gestes (8 à 10 j)
1. `sim/renov.js`, test écrit d'abord : zones en liste fermée, pourcentages, draps, toiles, réparations. Règle serveur et test PHP dans le même commit.
2. Gestes, chacun avec son, changement visible et pourcentage : retirer un drap ; balayer et aspirer le sol ; essuyer une machine au chiffon ; enlever les toiles au balai ; réparer (ouvrir le carter, changer la pièce, tester) ; disjoncteur (néons limités à 2 éclats par seconde, option « réduire les clignotements ») ; vanne d'eau.
3. Zone à 100 % : son court, contour lumineux, « Banc : 100 % ». Carte « Avant / Après » à la fin de Q03 (captures en mémoire, jamais sauvegardées).
4. **Mains et avant-bras du héros** (silhouette large, grand sweat) dans `hands.js`, et son ombre portée.

### J3b. Intro, cartons, matin et Q01 à Q03 (8 à 10 j)
**Découpé par le contrat `J3B-HISTOIRE.md`.** J3b-1, l'histoire : fait le 22/12/2026 (points 1, 2, 3, 5, 6 et 7). J3b-2, les cartons et le matin (point 4) : à faire. J3b-3, le camion : ensuite.
1. **Intro en vue subjective** : rue le soir, pas, souffle à partir de la bousculade, deux garçons dont on ne voit jamais le visage, sous-titres, fuite jusqu'à la salle. Moquerie limitée à ce flash-back, sans insulte sur le corps.
2. Prénom du héros et nom de l'enseigne : 28 points de code des deux côtés, normalisation NFC, caractères de contrôle et d'inversion refusés, affichage échappé partout (enseigne, PC, `mes-jeux.php`). Tests JS et PHP (emoji en limite, bidi, balises).
3. Réécrire l'appel `marc_intro` et ses variantes (les machines sont sous des draps) ; retirer les prénoms des harceleurs des prénoms tirés au hasard.
4. **Phase du matin** : portes fermées, horloge arrêtée. Tout achat est livré en carton sur un emplacement fixe hors du passage. On porte, on ouvre, la machine se monte sur place avec l'animation de fabrication bleue (demande de Matt). La saleté du quotidien se nettoie avec le même geste. On ouvre en levant le rideau. Règle serveur « objets posés + stock + cartons ≤ livraisons − reventes » dans le même commit.
5. Le carnet de l'ancienne gérante sur le bureau, consultable avec E ; pages débloquées d'après `quests.done` (rien de plus à sauvegarder).
6. Q01 à Q03 réécrites en étapes nommées ; achats du tutoriel = offres existantes ; soldes figés.
7. Mettre `tycoon-e2e.mjs` aux nouvelles étapes ; e2e Playwright de l'intro à la fin de Q08. Relecture sécurité.
- Sortie : **premier jalon visible** ; une partie neuve va de l'intro à la fin de Q08 sans accroc.

### J3c. Comptoir physique (3 à 4 j)
Le client pose sa carte ou un billet ; on compose la monnaie en cliquant les billets et pièces du tiroir ; on tend le badge. Aucune règle nouvelle (`serve` reçoit déjà somme donnée et monnaie). Sons de caisse et de pièces.

### J4. Toutes les machines et des personnages crédibles (18 à 30 j)
1. Les 8 autres machines en glb, pièces mobiles animées (bras, poignées, volant, bande du tapis).
2. Personnages : base CC0 Quaternius (marche, repos, assis), 8 à 10 poses d'exercice faites dans Blender sur leur squelette, tenues et silhouettes variées par texture, niveau de détail au-delà de 6 m. Semi-réaliste, pas de visage photoréaliste. Repli : silhouettes actuelles fusionnées.

### J5. Polissage sonore et ambiance (3 j)
Ambiance de rue, variantes, disques qui claquent, étincelles en fin de montage, réglages de volume par famille.

### J6. Corps du joueur et série à rythme (10 à 12 j)
Stats Force, Endurance, Charisme, Mobilité, Réputation du coach ; sélecteur de charge avec recommandation ; anneau de rythme ; fatigue ; trois silhouettes du héros visibles dans le miroir (addon `Reflector`, demi-résolution, calculé seulement à l'écran, compté dans le budget) et en ombre ; verrou coach ; entraînement auto après 200 séries (60 %, sans charisme). Serveur : écarts bornés par série et par temps réel, stats jamais en baisse, charisme seulement par le coaching.

### J7. Campagne Q09 à Q40 puis les trois fins (long)
Arc A2 d'abord, une mission à la fois : déclenchement dans la simulation, validation sur l'état, repli si la solution existe déjà, test qui la joue (robot) avant la suivante. Chaque nouveau flux d'argent (heures creuses, intervenant, tarifs, Axial, prêts) : un type d'écriture, un montant borné en PHP, la parité testée. La page « personne ne compte tes répétitions » du carnet arrive avec A2 ; les anciens harceleurs (sans vengeance) en A3.

### J8. Gestion en main et fin de partie (long)
Peinture au rouleau, dalles, déco, personnel, distributeurs, fontaines, prêts, agrandissement Q26 (nouvelle cuisson de lumière), tournois. Même règle serveur que J7.

### J9. Ouverture test (2 à 3 j, accord de Matt avant chaque envoi)
1. Liste fichier par fichier, nouveaux fichiers seulement ; rien d'écrasé dans `/jeu/` sans accord.
2. Lire d'abord la version en ligne de chaque fichier existant (le site est en avance sur Git).
3. Serveur d'abord (`games.php`, `games_ops.php`, `mes-jeux.php` avec un lien testeur), client ensuite ; tests Bench verts avant d'envoyer `games.php` (il sert aussi Bench).
4. Binaires par `pulse_upload`, puis contrôle taille et SHA-256.
5. `config/tycoon.php` créé en ligne seulement, avec l'identifiant de Matt.
6. Mentions légales reprenant `LICENCES.txt` (MIT, CC0). Test HTTPS réel entre les deux origines.

## 5. Validation de chaque jalon

| Commande | Attendu |
|---|---|
| `node --test --experimental-test-coverage --test-coverage-include='static/jeux/gym-tycoon/js/**' --test-coverage-lines=80 tests/tycoon/*.test.mjs` | vert, nouveau code ≥ 80 % |
| `node --test tests/jeu/*.test.mjs` | 296 réussis (Bench intact) |
| `php scripts/test_games.php --db=GymLeague_test` (app) | 57 + nouveaux réussis |
| `GL_APP_DIR=… node tests/e2e-compte/tycoon-e2e.mjs` et `account-e2e.mjs` | 8 et 15 réussis (puis les nouveaux) |
| e2e Playwright première personne | vert (J1b, J3b) |
| `node tests/tycoon/charge.mjs` et `?bench=1` | sous le budget du J2 |
| `node tools/assets-check.mjs` | vert (J2, J4) |
| `php build.php --check` et `php tests/run.php` | sans nouvel échec |

Méthode : test écrit d'abord pour chaque module (logique de `fp/` sortie en fonctions pures, HUD testé avec `fake-dom`). Relecture sécurité avant le push des étapes qui touchent vendor, préférences, saisie du nom, serveur.

## 6. Risques

| Risque | Probabilité | Parade |
|---|---|---|
| Trop lent sur portable modeste | élevée | budget chiffré au J2, fusion, instanciation, préréglages, mesure à chaque jalon |
| Mal des transports | moyenne | champ de vision réglable, balancement coupable, pas de flou |
| Un changement fait bouger la caisse | moyenne | oracles figés, arrêt et accord de Matt |
| Modéliser 11 machines et des personnages | élevée | bibliothèque Blender commune, 3 machines d'abord, repli sur silhouettes |
| Sauvegarde refusée (> 1 Mo) | certaine sans J0 | purge et test de taille en J0 |
| Triche par client modifié | certaine sans J0 | registre obligatoire et écarts bornés dès J0, puis à chaque nouvelle donnée |
| Blog qui ne se génère plus | certaine sans J0 | extension `glb` et plafond testés en J0 |
| Ampleur du projet | élevée | tranche verticale à la fin de J1b, chaque jalon jouable seul |

Durée jusqu'au premier jalon visible (fin de J3b) : environ 45 à 55 jours de travail effectif. Premier aperçu jouable de la rénovation : tranche verticale, fin de J1b (environ 20 jours).

## 7. À valider par Matt avant de commencer

1. Ce plan et l'ordre des jalons.
2. **Téléchargements** (sources officielles, licences vérifiées) : addons Three.js r187 du paquet npm officiel (~1 Mo, MIT) ; sons Kenney (~2 Mo, CC0, dès J1a) ; textures Poly Haven et ambientCG en 1K (~10 à 15 Mo, CC0, J2) ; personnages Quaternius (~5 Mo, CC0, J4).
3. **Installations sur le Mac** : MariaDB via Homebrew (base de test locale, J0) et Playwright avec son navigateur de test (~150 Mo, J0).
4. **Histoire : tranchée le 22/12/2026.** Marc est l'ancien gérant, il appelle sur le fixe de la salle quand le courant revient ; le carnet de Louise ; les deux garçons s'appellent Dylan et Enzo.
5. **Changements de règles** : une décision ne fige plus la salle (×1 et 120 s) ; ×2 seulement salle vide ; tout achat livré en carton le matin.
