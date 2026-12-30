# État des jeux Gym League

Dernière mise à jour : 29/12/2026. Branche de travail `feat/tycoon-premiere-personne` dans `gymleague-blog` et `gymleague` (partie de `claude/project-thread-hjd822`, PR n°4 et n°3 inchangées).

**Cap (choix de Matt, 21/12/2026)** : Gym Tycoon passe entièrement en première personne, réaliste, machines modélisées par script dans Blender, ordinateur d'abord. Plan suivi : `docs/jeux/PLAN-PREMIERE-PERSONNE.md`. Contrat de l'état sauvegardé : `docs/jeux/etat-v2.md`.


## Salle de rêve (branche `feat/tycoon-salle-de-reve`, en ligne depuis le 30/12/2026, `gt-19cddd16`)
- Équilibre : équipe moins chère (8, 11, 14 € par soir) et accueil meilleur avec un caissier ; chaque parcelle attire deux curieux, chaque pièce reconnue un de plus ; six parcelles de 120 m² à 350, 700, 1 100, 1 600, 2 200 et 2 900 €.
- Déco (application du PC) : chaque machine ou objet en deux couleurs, murs, sol, parquet, comptoir, bureau, onze décorations à enlever ou remettre (`sim/decor.js`, `ui/tints.js`, `ui/pc/apps/deco.js`).
- Équipe : plusieurs personnes par métier (3 agents, 2 caissiers, 3 coachs, 2 techniciens au plus), quatre places plus une par parcelle, dix au plus. Coach (180 €) : fait patienter, fait rattraper un exercice manqué faute de place. Technicien (160 €) : règle les machines, séance 25 % plus courte dessus (`sim/staff.js`, `sim/duty.js`, `data/staff.js`, `equipe-metiers.test.mjs`).
- Agrandissement et murs allumés sur cette branche (`TERRAIN.on`, `TERRAIN.walls`).
- Mesuré le 29/12, bon joueur, 4 parties de 75 jours, membres en fin de partie : caissier et agent 242, avec coach 259 ; salle agrandie 368, avec coach 375, avec technicien 392. Le technicien rapporte nettement, le coach un peu plus que son salaire. Le joueur simulé n'achète qu'une parcelle.
- Fluidité : 60 images par seconde avec huit employés, treize clients et quatre parcelles (Mac de Matt, qualité moyenne, 1280 × 720).
- Grande salle (30/12) : 840 m² avec six parcelles. Vue plan, bouton « Construire » : une pièce entière d'un geste (rectangle, murs et porte), ou mur par mur. Douche (85 €) : dans une pièce fermée avec casiers, les clients se changent et se douchent. Fontaine : un verre par visite. Mesuré, bon joueur, 75 jours, gain net par soir en fin de partie : 243 € sans parcelle, 417 € avec une, 716 € avec trois, 1 034 € avec six.
- Fiche de stats : touche C, réglable (`ui/statscard.js`).
- Mise en ligne : le serveur d’abord, `games_tycoon.php` en dernier de ses fichiers car il exige les autres, le jeu ensuite.
- Tests serveur : `GL_TYCOON_JS` doit viser ce dossier, sinon la parité lit une autre copie du jeu.

## Agrandir la salle (branche `feat/tycoon-terrain`, éteint là-bas, allumé sur `feat/tycoon-salle-de-reve`)
- Codé et essayé dans le navigateur : quatre parcelles (350, 700, 1 100, 1 600 €) dans l'application Agrandir, mur de droite ouvert, décor 3D (`ui/annex.js`), murs et portes posés en vue du dessus (`ui/buildctl.js`, `ui/walls.js`), pièces nommées (`sim/rooms.js`).
- Interrupteurs `TERRAIN.on` et `TERRAIN.walls` (`data/terrain.js`), à allumer seulement une fois le serveur prêt.
- Reste : machines des vagues 2 et 3.

## Jalon J0 (fondations) : terminé le 21/12/2026
- État sauvegardé v2 : migration au chargement, étapes de quête par identifiant, compteurs d'identifiants, purge au jour suivant. Taille mesurée : 466 Ko à J91, 809 Ko à J365 (9,5 Mo à J91 avant).
- Serveur : registre de caisse obligatoire, compté et en ajout seul ; jours bornés par le temps réel ; création = partie neuve ; contrats vérifiés, durables et chaînés ; au plus 20 inscriptions par jour ; équipement recoupé avec les achats ; démonstration du jour seulement ; écritures v1 refusées ; refus comptés dans la limite de débit ; archives Tycoon bornées. Règles Tycoon dans `includes/games_tycoon.php`.
- Trois relectures (sécurité, PHP, JavaScript) avec vérification contradictoire : une faille critique (abonnements inventés) et plusieurs hautes corrigées.
- Simulation : 5 bugs corrigés (identifiants, pannes, rangement d'une machine occupée, revente du banc, essai gratuit), pannes désactivées tant qu'il n'y a pas de réparation, renouvellements « à demander » au PC, écran de version de sauvegarde.
- Outils : MariaDB locale, Playwright, robot qui joue Q01 à Q08 dans un navigateur, test de parité des prix et livraisons avec le serveur, garde-fou de respect des textes, fichiers `.glb` admis par la génération du blog.

## Jalon J1a (marcher) : terminé le 21/12/2026
- Vue première personne par défaut : caméra à 1,65 m, ZQSD par position physique (réaffectable), regard à la souris capturée, course, champ de vision 60 à 100°. La vue plan reste sur Tab (pose, pastilles, clic client).
- Nouveau plan du local : aile du personnel à l'avant gauche (bureau de 2,1 m avec PC, passage derrière le comptoir, réserve fermée avec porte). Collisions du joueur (`sim/player.js`), visée à 2 m avec occlusion (`sim/reach.js`), `Game.interactAt` juge la portée.
- E (ou clic) sur le PC, le comptoir, une machine, un client, un point d'action ; toute feuille libère la souris, « Clique pour reprendre » à la fermeture. Échap : menu pause qui arrête le temps, réglages enregistrés (bornés, liste blanche).
- Salle fermée : plafond, façade vitrée pleine hauteur, luminaires, rideau vu de l'intérieur. Clients interpolés et orientés, vraie file au comptoir, marche réaliste des clients (0,23 m par seconde de jeu, soit 1,4 m/s réels à ×1).
- Six sons synthétisés en WebAudio (pas sur caoutchouc et parquet, clic, clochette, sonnerie positionnelle, caisse), sous-titres optionnels.
- Pose refusée si elle couvre le joueur, coupe un accès, la file du comptoir ou une zone du personnel ; objets d'un ancien plan rangés dans le stock au chargement (`sim/relayout.js`).
- Relecture JavaScript et sécurité avec vérification contradictoire : 13 constats corrigés (dont « Reprendre » sans effet et temps qui tournait sous le voile).
- Images par seconde en première personne : 60 avec le GPU (Apple M6, plafond de l'écran), 17 en rendu logiciel.

## Jalon J1b (jouer la soirée) : terminé le 21/12/2026
- Plus aucune feuille ne s'ouvre seule : clochette au comptoir, sonnerie du téléphone, main levée du client, flèches en bord d'écran et liste « En attente ».
- Lieux : on s'assoit au PC (E), on décroche au bureau (E ou T), on sert depuis l'arrière du comptoir. Ces trois écrans arrêtent le temps.
- Décisions sans gel : le temps continue à ×1, délai de 120 s de jeu (20 s réelles), choix en cercle sans libérer la souris (`fp/radial.js`).
- Pose en main au réticule (aimant 50 / 25 cm, R, clic, clic droit pour annuler), refusée à travers un mur ; vue plan sur Tab.
- Aperçu `?local=1&apercu=drap` : drap retiré en maintenant E, banc essuyé au chiffon jusqu'à 100 %. Remplacé en J3a par `?apercu=salle` (voir plus bas).
- Robot Node qui joue Q04 à Q08 en marchant (`robot-joueur.test.mjs`) et e2e première personne avec vraie capture de la souris (`fp-e2e.mjs`, session du Mac déverrouillée).
- Relecture JavaScript, sécurité et jouabilité avec vérification contradictoire : 9 constats, tous corrigés ; aucun constat de sécurité.
- Aucune donnée sauvegardée nouvelle, aucun changement côté serveur.

## Jalon J1c, première partie (plan du local et drap) : terminée le 22/12/2026
- Nouveau plan (`sim/plan.js`, seule source des coordonnées) : comptoir face à la salle, passage du personnel derrière, bureau dans l'angle avant gauche, réserve derrière le bureau, muret de 1,05 m au fond du passage. Mur gauche libre : 5,7 m au lieu de 2,8.
- Interrupteur général au bureau, vanne d'eau et chariot dans la réserve. Borne de badge à droite de la porte : l'abonné s'arrête 1 s réelle (`CFG.badgeStop`).
- Anciennes parties : objets gênants rangés au stock, chemins refaits au chargement (`sim/relayout.js`).
- Drap : vraie simulation de tissu (`ui/cloth/`, Verlet, pure et testée). Maintien de 1,6 s ; dès 52 % le drap est retiré même si on lâche. Même tissu sur le banc de la réserve.
- Soldes 386, 344, 218 et 235 € inchangés. Test « devSkipTo(31) » : graine 5 devenue 1812, assertions identiques (avec la graine 5, aucun abonné du premier jour ne reste à J31 dans le nouveau plan).
- Relecture : 13 constats, tous corrigés. Capture réelle de la souris à revérifier Mac déverrouillé (`GL_REQUIRE_LOCK=1`).

## Jalon J1c, deuxième partie (affichage en jeu et guidage) : terminée le 22/12/2026, relue
- Charte commune dans `theme.css` (jetons, touches, boutons, segments, barre chargée), reprise par le PC. Icônes SVG construites en code (`js/fp/icons.js`).
- Carte d'objectif : étape en grand, barre qui se charge, fin d'étape et fin de mission animées (`objective-card.js`). Textes et cibles des étapes : `js/data/steps.js`.
- Actions silencieuses : liste et règle dans `js/fp/feedback.js` (effet bref et son à la place d'une phrase). Refus et informations nouvelles s'affichent toujours. Montant près de la caisse (`status.js`).
- Flèches au sol et balise (`fp/guide.js`, `ui/guidectl.js`, `ui/guideview.js`) : cible testée pour chaque étape de Q01 à Q08, distance à pied, chevrons jamais dans un mur. Réglage « Flèches de guidage ». Coût non mesurable à 1280 × 720.
- Même style pour appel, comptoir, cercle, pose, liste, repères, pause, voile et vue plan. `prefers-reduced-motion` respecté.

## Jalon J1c, troisième partie (PC en bureau d'ordinateur) : terminée le 22/12/2026, relue
- « Fonte », système inventé pour le jeu (`js/ui/pc/`) : page entière, fond d'écran dessiné à la couleur du club, barre de menus, icônes, Dock, sept applications (Aujourd'hui, Catalogue, Stock et salle, Avis, Finances, Style, Réglages). Club est fusionné dans Style.
- Fenêtres : `windows.js`, fonctions pures en rem (ouvrir, premier plan, déplacer, réduire, agrandir, bornes). Sous 900 × 560, fenêtres agrandies et fixes. Places gardées le temps de la page, jamais sauvegardées.
- Catalogue en boutique (`shop.js`) : image rendue par `ui/thumbs.js`, apport, emprise au sol, « Il manque 64,00 € ». Un test compare l'état affiché de chaque offre à la vraie règle d'achat.
- Guidage : `data/steps.js` donne l'application de chaque étape (`app`) ; pastille et nom orange, bouton « Ouvrir … » sur la carte de mission, rappel dans la barre de menus.
- `sheets.js` garde le comptoir, l'appel et la décision, et ouvre ou ferme le PC. La caméra ne se lève qu'une fois l'écran refermé. La salle n'est pas dessinée sous le PC.
- Robot de soirée et `fp-e2e.mjs` jouent tout le PC par les icônes et les fenêtres, et posent les machines en main.

## Jalon J1c, relecture (code et jouabilité) : 26 constats traités le 22/12/2026
- Départ : pendant le tutoriel, le joueur arrive face aux flèches de l'étape en cours (`fp/start.js`). Le point d'apparition (`PLAYER_SPAWN`) ne change pas.
- Clavier seul : vue plan parcourue à Tab, flèches du clavier pour tourner la tête (`heldTurn`, `turnBy`), Échap ne vole plus le focus d'un appel (`staysOpen`).
- Fin d'étape et de mission : gardée tant qu'un écran ou le voile la cache (`hold`), fêtée par le PC quand il est ouvert (`skip`). « Raccrocher » et « Encaisser » reprennent la souris.
- Pose : flèches et distance à pied jusqu'à la salle. Invite d'information (signe au lieu de la touche) quand rien n'est possible ; l'état d'une machine s'y lit.
- PC : double clic sans effet de bord, « Caisse clôturée » affiché 0,9 s avant « Passer au jour suivant », avis visé en tête, étape cochée dans la barre de menus, fête de mission à côté du Dock, écran de la salle dessiné comme le bureau (`ui/pc/miniature.js`), éteint sans courant.
- Mémoire : lumières des vignettes libérées, 72 visages gardés (plus que les 60 avis de la sauvegarde) ; mesuré : 6 textures, stable, sur une partie de 60 jours.
- Textes : pensées, avis et écritures accordés par équipement (`needWords`, `phrase` dans `data/texts.js`). Mêmes tirages, mêmes soldes. Les avis déjà sauvegardés gardent leur ancien texte.
- Réglage de plus dans le navigateur, hors sauvegarde : `bobChosen` (le joueur a choisi lui-même le balancement de la tête).

## Jalon J1c, deuxième partie (affichage et PC) : terminée le 22/12/2026
- Affichage refait dans la charte du site : carte d'objectif avec barre qui se charge, heure et caisse, « En attente », choix en cercle, comptoir, appel, pause, pose. Jetons communs dans `theme.css`.
- Flèches au sol et balise vers la cible de chaque étape (Q01 à Q08), réglage « Flèches de guidage ».
- Moins de phrases : `fp/feedback.js` liste les actions sans texte (son, coche, montant).
- PC en pleine page, bureau « Fonte » inventé pour le jeu (`ui/pc/`) : icônes, Dock, fenêtres, sept applications, catalogue avec images 3D.
- Relecture : 26 constats, tous corrigés. Pas de relecture indépendante de ces corrections. Soldes inchangés, rien de nouveau dans la sauvegarde.
- Étude des jeux du genre : `docs/jeux/BOUCLES-DE-JEU.md` (21 idées classées, 5 décisions ; les deux premières prises le 22/12/2026).

## Les deux règles : codées, relues et corrigées le 22/12/2026
1. **Soirées de 13 à 16 minutes.** Dès le jour 2 : ouverture de 17 h 30 à 19 h 30, arrivées autour de 18 h 12. Salle vide et plus personne attendu : le joueur baisse le rideau (E maintenu). Sinon les portes ferment seules à l'heure.
2. **Le client essaie avant de signer.** Dès le jour 2, il demande à essayer. Après une bonne séance (60 sur 100), il revient signer et dit pourquoi. Sinon il s'en va avec la vraie cause, lue dans sa visite. Le jour 1 garde la vente directe.

| Mesure (`tests/tycoon/mesure-soirees.mjs`, 8 graines, ×1, 12 s par client) | Résultat |
|---|---|
| Durée médiane, jours 2 à 7 | 13,5 min (13,0 sans aucun achat) |
| Durée médiane, jours 8 à 90 | 13,4 à 15,7 min selon le joueur |
| Soirs entre 13 et 16 min, jours 2 à 90 | bon joueur 77 %, moyen 81 %, trois machines 92 %, sans achat 69 % |
| Soirée la plus courte (tout refusé, vitesses au maximum) | 151 s réelles le jour 1, 208 s ensuite ; le serveur exige 120 s |
| Caisse à J60 | équipée 9 220 €, trois machines 4 219 €, sans achat 1 528 € |
| Plus long moment sans appel, par soir | 4 min 20 à 4 min 35 en moyenne |
| Sauvegarde à J150 | 911 Ko au plus (limite 1 024) |
| Soldes du premier soir | 386, 344, 218 et 235 €, inchangés |

- Réglages changés après mesure : derniers clients entre 18 h 23 et 18 h 27 (`CFG.arrivalCurve`), « Calme » à 18 s de jeu par seconde réelle (`CFG.speeds.calm`).
- Fichiers : `sim/evening.js` (heures, rideau), `sim/reasons.js` (raisons), `fp/closing.js` et `fp/stepnow.js` (fin de soirée, étape du moment), `ui/talk.js`, `ui/curtainctl.js`, `ui/leavenotes.js`.
- Aucun champ nouveau dans la sauvegarde, aucun changement serveur. 7 514 états successifs admis par les vraies règles PHP.

Ce qui reste :
- Creux de plus de 3 min presque chaque soir : la touche F (J3b-1) les ramène à une minute environ.
- **Casiers** : les clients s'en plaignent, le joueur ne peut pas acheter un deuxième module.
- Pec deck et leg curl : aucun client ne les demande. Ne rien acheter laisse Q07 ouverte (la fin de soirée reste guidée).
- Jour 2 court : 12 à 13 min en médiane, 11 min avec la graine du jeu. Peu de monde ce soir-là. Panneau du comptoir compté (8 s par client), les soirées passent 16 min après J15.
- Vraie capture de la souris à revérifier Mac déverrouillé (`GL_REQUIRE_LOCK=1`).

## Rendu réaliste dans le vrai jeu : terminé le 22/12/2026
Branche `feat/tycoon-textures`, réunie avec l'affichage, le PC et les règles de soirée.

| Élément | Ce qui est branché |
|---|---|
| Salle | Sols, murs, plafond, façade, portes et rideau à lames tirés du plan ; 18 matières photo CC0 ; vrai miroir avec le héros |
| Rue | Rue française en 3D, lumière de 17 h à 20 h ; la nuit tombe quand le rideau se baisse (`fp/evening.js`) |
| Machines et mobilier | 32 modèles faits par script dans Blender (`tools/blender/`), pièces mobiles au rythme du client |
| Clients | 10 corps de la bibliothèque Microsoft Rocketbox (MIT), 30 animations ; les 200 prénoms sont accordés à un corps (`ui/people-look.js`) |
| Écran du PC | Montre le bureau « Fonte » avant même qu'on s'assoie |
| Fin de soirée | Rideau à lames, néons de la salle à 55 %, bureau à pleine lumière |

- Moteur : `ui/stage.js` ; chargement avec barre réelle : `ui/stage-load.js`, `ui/loading.js`. Un fichier absent ou muet ne bloque jamais la partie (formes simples, un seul message).
- Qualité Basse, Moyenne ou Haute dans les réglages. Sans carte graphique, Basse est imposée.
- Mesures avant la réunion (Mac M6, 1280 × 720, Moyenne) : 5,9 ms par image avec 13 clients, 8 ms avec 30, 60 images par seconde.
- Poids : 14,31 Mo sans action du joueur, 14,54 Mo club complet, limite 15 (testée).
- Licences et sources : `assets/LICENCES.txt`.
- Limites : 10 corps, donc des clients se ressemblent ; la finesse des clients ne change qu'au rechargement ; testé dans Chromium sur ce Mac seulement ; 4,3 % de pixels très sombres vers la vitrine sans courant (cible 3 %).

## Jalon J3a, rénovation : terminé et relu le 22/12/2026
Contrat : `docs/jeux/J3A-RENOVATION.md` (§9 et 10 : ce que l'intégration et la relecture ont changé). Règles D1 à D9 de la session principale.

| Élément | Ce qui est branché |
|---|---|
| Salle abandonnée | Une partie neuve commence sale : poussière, courrier près de la porte, vitrine terne, six toiles, trois draps, plafond taché, murs coulés. Murs et plafond pâlissent avec le ménage |
| Miroir | Le drap tombe, l'affichage s'efface, le héros se voit pour la première fois. Il tient ensuite le même outil que le joueur |
| Corps du héros | Silhouette continue, calculée dans le jeu (`ui/people-shape.js`) : miroir, bras, ombre au sol. Sweat, tee-shirt, débardeur, deux coupes (`assets/people/heros-tenues/`, chargés à la demande). Photo « avant / aujourd'hui » devant la glace à chaque palier, choix au PC dans Style |
| Gestes | Balai (sol, toiles, fuite), chiffon (vitres, machines, cuvette, lavabo), main (draps). Tenir E ou le clic, même appuyé trop tôt. Réglage « Nettoyage assisté » |
| Missions | Deux étapes à la fin de Q01. La carte dit ce qui reste, la balise reste jusqu'à ce que le joueur trouve |
| Machines | Essuyées pièce par pièce, plusieurs à la fois ; un client qui s'installe passe avant. Dit une fois dans « En attente » |
| Photo avant / après | Proposée une fois la salle propre, puis au PC, dans Style. Un rappel à la cinquième machine. Rien n'est stocké ni envoyé |
| Sauvegarde et serveur | Bloc `renov`, règle 18 (`includes/games_tycoon_renov.php`). Page quittée en plein geste : le pourcentage est gardé |

- Aperçu : `?local=1&apercu=salle`, partie neuve prête à nettoyer. Parties d'avant (`renov` null) : salle propre, étapes passées, pas de photo.
- Relecture : 24 constats, 22 corrigés, 2 écartés (les deux premiers points de « Ce qui reste »). 26 règles cassées une à une : les tests les voient toutes.

| Mesure (Mac M6, 1280 × 720, Moyenne) | Résultat |
|---|---|
| Image, 14 machines et 13 clients | 3,2 à 5,8 ms, soit +0,3 à +0,7 ms ; 8 appels de dessin de plus au pire |
| Image, salle vide et propre | 1,9 à 3,8 ms, soit +0 à +0,9 ms |
| Programmes compilés pendant le ménage | aucun, animations réduites comprises |
| Poids au départ | 14,31 Mo contre 14,09 pour la même mesure avant J3a : +0,22 Mo (limite +0,4 ; 15 en tout) |
| Durée du ménage, robot à vitesse humaine | 230 s, draps et marche compris (cible 150 à 240), une seule partie |
| Balai contre pas | −36 dB contre −45 dB pendant le geste (−38 dB sinon) |

Ce qui reste :
- **Creux du soir : réglé dans J3b-1, seuil à 0,05 et touche F.** Mesures d'avant : au seuil de 0,15 (D5), le chiffon n'occupe que 11 à 62 s par soir. Mesuré sur 20 parties, jours 2 à 8, bon joueur : plus long creux médian de 195 à 240 s ; avec un seuil de 0,05, 166 à 213 s ; avec 0,02, 122 à 185 s. Le seuil seul ne suffit pas : il faut un second petit geste (idée 16).
- Q08 sans fin et porte de la cabine : réglés dans J3b-1. Un néon éteint n'a pas été fait.
- Sons mesurés, jamais écoutés. Vraie capture de la souris à revérifier (`GL_REQUIRE_LOCK=1`).
- Le client et le serveur de J3a partent ensemble (`400 new_game` sinon).

## Jalon J3b-1, l'histoire : codé le 22/12/2026
Contrat : `docs/jeux/J3B-HISTOIRE.md` (H1 à H66). Six lots : textes et règles, serveur, scène, écrans, intégration, temps morts.

| Élément | Ce qui est branché |
|---|---|
| Intro | 80 s dans la rue, trajet guidé, tête libre, trois gestes. Partie vierge seulement. « Passer » à tout moment, « Revoir l'intro » dans le menu pause (en noir à partir de 51 s une fois la partie commencée) |
| Première nuit | Q01 se joue de nuit : rue vide, horloge à 18 h 12, PC noir sans courant, téléphone à 0 h 00, treuil à manivelle, fenêtre de Marc, vitrines blanchies qui se nettoient, plantes sèches |
| Appels | Un inconnu appelle, puis Marc dit son nom. Le prénom du joueur se demande au téléphone |
| Le lendemain | Fête, photo, noir, « Le lendemain. ». Le bonnet est sur le paillasson, avec les clés et un mot |
| Carnet de Louise | Dix pages, ouvertes par les missions finies. Écriture simple au choix |
| Touche F | Le temps passe trois fois plus vite tant que personne n'attend ; premier soir : jusqu'à 18 h 11, puis de nouveau quand les quatre clients ont eu leur réponse et que la fuite est réglée. Un joueur qui a déjà pris F garde ses touches |
| Devant la vitre | De 18 h 02 à 18 h 12, une femme attend dehors : c'est Nora |
| Sauvegarde et serveur | Une seule donnée : `hero`. Règle 19, `includes/games_tycoon_names.php`. Client et serveur partent ensemble |

- Un seul module relie tout au jeu : `ui/story.js` (règles pures : `fp/nightend.js`, `fp/intro.js`, `fp/moment.js`, `fp/notebook.js`, `fp/lingering.js`). `ui/gate.js` porte les cartes d'arrêt, sorties de `ui/app.js`.
- Relecture finale du 23/12 : vingt et un constats vérifiés, tous corrigés. Le détail est au § 21 du contrat.
- `?intro=non` coupe l'intro, sur l'hôte de développement seulement : robots.
- Suites de J3a réglées : chiffon dès 0,05 de saleté, visible dès ce seuil ; la porte de la cabine s'ouvre pendant qu'on nettoie la cuvette ; **Q08 finit toujours**.
- Q08 : la carte fait inviter la personne pour qui la salle peut faire mieux, et un essai raté est suivi d'un essai à l'ouverture, salle vide (`sim/retry.js`). Mesuré sur 4 000 parties : jour 3 ou 4, deux fois jour 5, jamais plus. Aucun tirage ajouté.

| Mesure (Mac M6, Moyenne, 22/12/2026) | Résultat |
|---|---|
| Intro en 1080p, dans le vrai jeu | 80 s, 60 images par seconde, 16,8 ms au pire |
| Image en jeu, 14 machines et 13 clients, contre le jeu d'avant | +0 à +0,6 ms, 7 appels de dessin de plus au pire |
| Poids au départ | 14,71 Mo (limite du chantier 14,85) ; club complet 14,95 |
| Attente avant la première cliente, touche F tenue | moins de 50 s au lieu de 120 |
| Fin du premier soir, plus personne à servir, touche F tenue | 68 s au lieu de 203 |
| Journée la plus courte, touche F tenue | 200 s (le serveur exige 120) |
| Soldes figés | 235, 386, 344 et 218 €, inchangés |

Ce qui reste :
- **Aucun son écouté** : notes sifflées, souffle, rideau, rue, trousseau. À faire en premier par Matt.
- Personne d'autre que les auteurs n'a joué l'intro : « tu vois qui ? » devant les deux garçons, mal des transports, longueur.
- Relecture sécurité indépendante des noms (H59) avant toute mise en ligne.
- Safari, Firefox, téléphone, ordinateur modeste : pas essayés. Capture réelle de la souris à revérifier (`GL_REQUIRE_LOCK=1`).
- Q07 reste ouverte si le joueur n'achète rien.

## Retours de la bêta : codés, relus et corrigés le 23/12/2026 (pas encore en ligne)
Demandes de Matt après sa première partie en ligne. Aucune donnée sauvegardée nouvelle, soldes figés inchangés.

| Élément | Ce qui est branché |
|---|---|
| Sens des machines | `data/facing.js` : banc et tapis tournés de 180° ; on arrive au banc par les pieds, sur le tapis par l'arrière. La zone d'usage est du bon côté |
| Comptoir | « Compteur » compris comme le comptoir : façade jointive, plus de pointillés (`counter.glb`) |
| Arbres | Platanes refaits en code (`ui/street-tree*.js`) : écorce, branches, feuilles. Si la rue est recalculée dans Blender, relancer `tools/rue-sans-arbres.mjs` après `tools/rue-glb.mjs` |
| Coller | L'emprise d'une machine est sa vraie largeur (banc : 1,90 m, disques compris ; `frame` : châssis de 1,30 m). Rien n'est réservé sur les côtés, la profondeur devant reste gardée dans les deux sens |
| Aimant | `sim/magnet.js` : à moins de 20 cm d'un mur ou d'une voisine, bord contre bord, façades alignées, hors grille. Viser le mur colle ; la machine lui tourne le dos d'elle-même tant qu'on n'a pas appuyé sur R |
| Déplacer | Touche B (réglable) en visant une machine libre, ou clic sur elle en vue plan. Annuler la remet au caractère près. Occupée, attendue ou réservée : refusée, avec la raison (`moveBlock`, aussi depuis le PC) |
| Réserve | `sim/storage.js`, `ui/parcels.js` : un carton étiqueté par article en stock, 6 sur l'étagère puis 12 en deux piles. Aucune donnée sauvegardée |
| Avant le premier client | `sim/lull.js`, `ui/lullctl.js` : tout prêt, l'horloge avance seule jusqu'à quelques secondes avant lui (réglages : deuxième lot, plus bas). 3 s après l'arrêt, 9 s s'il reste à faire (machine sale comprise) ou en vue plan |

- Partie en cours : les 35 527 places d'une machine seule acceptées par l'ancienne règle (pas de 25 cm) et 600 dispositions denses, aucune rangée au chargement. Un banc déjà posé est jugé sur son châssis (murs, porte, comptoir) ; si ses disques coupent un poste, un accès ou la file, le châssis seul compte (`narrowed`). Une nouvelle pose compte toujours en entier.
- Relecture, corrigé : annuler un déplacement debout à la place de la machine pousse le joueur à côté, jamais derrière le mur (`sim/standing.js`) ; pas de pose sur un client, et un client dont le chemin est coupé contourne la machine (`clearPaths`) ; une machine reprise se repose toujours à sa place exacte ; dans la réserve, le repère montre le carton ; F et ×2 disent pourquoi ils attendent ; la barre de pose ne couvre plus « En attente » ; l'ombre suit la machine en main.
- Laissé tel quel : le terminal de paiement scintille un peu de biais (une cinquantaine de pixels, comme avant) ; trois vélos collés, les coudes se frôlent.
- Point d'accès d'une machine tournée d'un quart de tour : il tombait dans la machine ou trop loin (largeur lue au lieu de la profondeur). Corrigé, soldes inchangés.
- Rideau, dès le jour 2 : au plus tôt 13 min après le premier client, s'il vient après 18 h 17. La journée la plus courte reste à 150 s réelles, le serveur en exige 120.
- Dans le vrai jeu, sans touche F : 32,6 s au jour 1 (120 avant), 39 s au plus ensuite quand une étape reste à faire.

## S'entraîner, et la réputation de la salle : codés le 23/12/2026 (pas encore en ligne)
| Élément | Ce qui est branché |
|---|---|
| Lancer une série | Machine propre et libre : E (ou clic) ; machine à essuyer : R (réglable). « Encore une série ? » sur la feuille du soir mène droit à la machine |
| La série | Maintenir pour descendre, relâcher dans la zone orange pour pousser (`fp/rhythm.js`). Seul ce moment se juge. Charge aux flèches, fatigue dite avant de commencer. Un client qui veut la machine passe avant. Pause en plein geste : rien n'est perdu |
| Ce qu'on voit | Le vrai corps du héros sur la machine, le même que dans le miroir, vu par ses yeux (`fp/herolift.js`, `ui/liftbody.js`). Neuf mouvements |
| Ce qu'on entend | Une note de plus par répétition juste, et quatre instruments qui entrent l'un après l'autre (`fp/sounds-train.js`, aucun fichier) |
| Aides | Réglage « Série sans rythme » (Souris et gestes), « Basculer », clavier seul, animations réduites |
| Réputation | Pilule sous la caisse, fête de niveau, application Réputation au PC, bilan sur la feuille du soir (`ui/reputectl.js`, `ui/pc/apps/repute.js`) |
| Cadeaux | Deux lampes, une applique, deux plantes, photo, fanions, tapis, prénoms peints au mur (`ui/gifts.js`). Au sol, une machine posée là les pousse au coin suivant. 4 à 12 appels de dessin, aucune lampe de plus. Une machine offerte se range, elle ne se revend pas |
| Curieux | Un de plus par soir aux niveaux 6, 10, 14… (`sim/curious.js`), tirés à part. Ils viennent quand il y a de la place, avant la pointe le plus souvent ; salle débordée (plus de 6,5 personnes par machine dans la soirée) : aucun, et l'application dit qu'il manque une machine |

Relecture du 23/12/2026 : 11 constats, tous corrigés, et un défaut trouvé par le robot du mode compte.

| Sujet | Maintenant |
|---|---|
| Curieux promis | Autant de venus que de promis dans une salle de 4 à 9 machines (jours 8 à 29, cinq graines). L'écran lit les venues réelles |
| Charge | Poids dans le gain : 0,85, 1 ou 1,15 (`LOADS[].gain`). Ce que chaque charge rapporte est écrit dessous |
| Regard pendant l'effort | Les mains restent à l'image au moment de relâcher : banc, pec deck, haltères (`fp/herolift.js`, regard en haut et en bas) |
| Tapis | Vitesse choisie, temps compté en secondes réelles (`fp/gauges.js`), chiffres qui ne se chevauchent plus |
| Bilan d'une série | Barre du prochain palier, qui avance d'environ un septième au début |
| Première série | « Entraîne-toi : vise le banc, touche E » dès que le banc est posé. L'heure ne saute pas tant que « S'entraîner » est affiché |
| Salle propre | Dit avant de clôturer, jamais après |
| Machine à moitié essuyée | La touche qui essuie ne lance plus de série en visant une pièce déjà propre ; R le fait toujours |
| Serveur | Bornes du corps et de la réputation resserrées, règles 20 et 21 de `etat-v2.md` |

**Mise en ligne : le serveur avant le jeu**, sinon les nouvelles parties sont refusées. Le manifeste (`tools/publication/gym-tycoon.json`) se refait après le commit.

## Ce qui est en production
| Élément | Où | État |
|---|---|---|
| Migration 35 (4 tables) | base `GymLeague` | appliquée par Matt dans phpMyAdmin |
| API des parties `/api/games/*` | app.gymleague.fr | en ligne, vérifiée par requêtes (CORS exact, 401 JSON, 403 origine inconnue) |
| Retour au bon jeu après connexion | app.gymleague.fr | en ligne |
| Page « Mes jeux » (nouveau style) | app.gymleague.fr/mes-jeux.php | en ligne |
| Bench Clicker avec compte | gymleague.fr/jeu | en ligne, 8 fichiers JS identiques au dépôt (sha256) |
| Écran de connexion du jeu (nouveau style) | gymleague.fr/jeu | en ligne |

## Documents de Gym Tycoon
- Prompt complet de reprise : `docs/jeux/PROMPT-TYCOON.md`. Conception (histoire, entraînement, endgame) : `docs/jeux/gym-tycoon-design.md`.
- Formes simples d'origine (`ui/machines.js`, `ui/people.js`) : gardées comme secours quand un fichier 3D manque.

## Ce qui n'est PAS en ligne
- Gym Tycoon (jeu, page `/jeux/`, lien « Jeux » du menu, capture) : prêt dans le dépôt, volontairement non déployé.
- Texte des mentions légales sur les jeux.
- Lien « Mes jeux » dans le menu de l'espace membre (le menu en ligne a été modifié par ailleurs : on n'y touche pas à l'aveugle).
- Fichier `config/tycoon.php` (accès test) : à créer sur le serveur au moment de l'ouverture test.

## Tests (commandes)
| Quoi | Commande | Résultat (22/12/2026 ; 21/12 sinon) |
|---|---|---|
| Simulation et première personne Tycoon | `GL_APP_DIR=… node --test tests/tycoon/*.test.mjs` | 1 468 réussis (24/12) |
| Serveur des jeux | `GL_TEST_PORT=8791 php -d error_reporting='E_ALL & ~E_DEPRECATED' scripts/test_games.php --db=GymLeague_test` (dépôt gymleague) | 501 réussis (23/12) |
| Tycoon, navigateur, A→B, accès test | `GL_APP_DIR=… GL_DB_USER=$(whoami) node tests/e2e-compte/tycoon-e2e.mjs` | 27 réussis (23/12), ménage à la souris et au clavier, page quittée en plein geste, lendemain ; intro rechargée au milieu, après le rideau, dans le noir du lendemain, et ouverte dans deux onglets |
| Bench, navigateur, A→B | `GL_APP_DIR=… GL_DB_USER=$(whoami) node tests/e2e-compte/account-e2e.mjs` | 15 réussis |
| Intro et première nuit | `GL_PORT=8164 node tests/tycoon/intro-navigateur.mjs` | Intro entière, nuit, prénom, photo, lendemain, bonnet ; passer ; revoir avant et après le rideau : vert (22/12, environ 4 min, carte graphique) |
| Robot de la première soirée | `node tests/tycoon/soiree-navigateur.mjs` (Playwright) | Ménage, photo enregistrée, lendemain et bonnet, machine essuyée un soir, Q01 à Q08 validées en passant par les icônes et fenêtres du PC, machines posées en main, 4 ventes, caisse juste, renouvellements, partie première personne (visée, mur, PC, pause) vérifiés (22/12) |
| Première personne, vraie souris | `node tests/tycoon/fp-e2e.mjs` (Chromium avec écran) | marche, regard, PC (fenêtre déplacée, clavier, Échap), Q07 et Q08, salle abandonnée, photo, machine : vert (22/12, 97 s). Session du Mac verrouillée ce jour-là : capture de la souris simulée, à repasser avec `GL_REQUIRE_LOCK=1` |
| Labo du rendu | `LABO_PORT=8163 node tests/tycoon/labo-navigateur.mjs` | 12 contrôles réussis (22/12) |
| Bench, unitaires | `node --test tests/jeu/*.test.mjs` | 296 réussis |
| Blog | `php tests/run.php` puis `php build.php --check` | 365 sur 367 (2 échecs connus, déjà corrigés sur `main`) ; génération OK |

Préparer la base de test : MariaDB locale (Homebrew, socket `/tmp/mysql.sock`, utilisateur du système), base `GymLeague_test`, fichiers `config/db.php` et `config/oauth.php` factices (ignorés par git). Playwright : `npm ci` puis `npx playwright install chromium` dans le dépôt du blog.

## Retours de la bêta, deuxième lot : en ligne le 23/12/2026 (`gt-ffd1c533`)
Aucune donnée sauvegardée nouvelle, serveur inchangé, soldes figés 235, 386, 344 et 218 €.

| Sujet | Ce qui change |
|---|---|
| Balai | Manche de 1,5 m, jamais étiré ; regard trop haut ou trop loin : le geste s'arrête, l'outil revient devant soi (`fp/broom.js`) |
| Marche, course | 2,3 et 4,2 m/s, départ et arrêt progressifs ; on contourne les gens au lieu de les traverser |
| Saut | Espace, réglable (« Sauter ») : 0,45 m, 0,55 s (`fp/leap.js`). Dans une porte, l'œil reste 15 cm sous le linteau |
| Temps | Rien n'attend le joueur : ×8 après une seconde (`sim/rush.js`). Longue attente : l'heure défile d'un coup après 3 s immobile, 8 s de promenade sans rien viser, ou la touche F tenue une demi-seconde. Jamais pendant qu'un livreur passe, ni pendant la fuite. Réglage « Accélérer quand rien ne se passe », activé |
| Premier soir | L'heure va jusqu'à 18 h 11 ; une fois la première cliente arrivée, le temps file aussi |
| Attente jusqu'à la prochaine chose à faire | Immobile : 12,5 s en médiane, 15 s au pire. En marchant : 15 et 19 s. Premier soir : 20 s au pire (`tests/tycoon/attente.test.mjs`). Sans temps d'avance (partie rechargée en pleine soirée), jusqu'à 100 s |
| Collisions | Aucun objet n'en recouvre un autre, couloir de portage compris ; bord à bord permis. Partie d'avant avec deux objets superposés : gardés, signalés avec la touche ; on ne peut plus reposer l'un sur l'autre, annuler le remet. Le couloir se prend à 2,4 m |
| Livraison | Un achat arrive par camionnette ; un livreur porte les cartons dans la réserve, des flèches y mènent (`fp/delivery.js`, `ui/courier.js`, `ui/street-van.js`). L'article est acquis dès l'achat : page fermée, rien ne se perd. Il passe au large du comptoir et contourne joueur et clients |
| Série à rythme | À chaque répétition, la zone où l'on relâche change de place et de taille, et le rond entier bouge à l'écran ; cinq paliers selon les séries faites (0, 1, 5, 14, 35), la toute première reste fixe. L'enchaînement se compte au milieu (×2 à ×8), une zone étroite réussie fête double. Rien ne bouge en « série sans rythme » ni en animations réduites. Aucune donnée de plus (`sim/aims.js`) |
| Main levée | Elle passe avant quelqu'un qui se tient devant elle dans la visée (`sim/reach.js`) |
| Après Q08 | La journée libre dit « Histoire à suivre » |
| Caisse | Modèle refait (`till.glb`) : tiroir, billets, pièces, ticket, écran « Payé », afficheur client. La lampe offerte est au bout du comptoir, côté porte |
| Clochette | On la sonne en la visant, des deux côtés ; elle sonne aussi à chaque arrivée |
| Sons et voix | Bruitages et voix ElevenLabs : intro, appels, carnet (`fp/samples.js`, `fp/speech.js`, `data/voices.js`, `tools/voix/LISEZMOI.md`). Chargés après l'ouverture ; fichier absent : son synthétisé ou texte seul |
| Poids au départ | 14,67 Mo ; club complet 14,90 (limite 15). En-tête d'`animations.glb` resserré, mêmes animations |

Ce qui reste :
- Les clients au comptoir n'ont pas de voix : leur texte s'affiche seulement.
- À écouter par Matt : niveaux de l'intro et des bruits, mesurés mais pas jugés à l'oreille.
- Un « Tapis neuf » livré s'annonce « Tapis de course reconditionné » : même article au catalogue, à revoir avec le serveur.
- `ui/app.js` et `game.js` sont à 399 lignes sur 400 : le prochain ajout demandera d'en sortir un morceau.

## Décisions
- La partie vit sur le serveur ; le navigateur n'a jamais de sauvegarde de référence. Un seul onglet écrit (bail), toute écriture est rejouable sans double effet.
- Gym Tycoon est fermé par défaut côté serveur (`403 tycoon_closed`). Accès test : `config/tycoon.php` hors dépôt, `return ['open' => false, 'testers' => [id, …]];`.
- Le registre de caisse de Tycoon est validé par le serveur selon `docs/jeux/etat-v2.md` (§4, règles 0 à 19). Les prix et livraisons sont dupliqués entre `catalog.js` et `includes/games_tycoon.php` : le test de parité les compare.
- Les oracles de caisse de la première soirée (386 €, 344 €, 218 €, 235 €) ne changent pas sans l'accord de Matt. Ils tiennent avec la marche réaliste des clients comme avec l'ancienne.
- Position et regard du joueur ne sont jamais sauvegardés. Une commande par geste terminé.
- Instantanés Bench « déclarés » : le serveur ne peut pas les vérifier, il les borne seulement. Les droits (achats) ne s'importent jamais.
- Q09 à Q40 et les trois issues sont écrites en données (`js/data/campaign.js`), statut « écrit » : aucune n'est branchée ni testée.

## Prototype : mesures de charge (sans rendu, `node tests/tycoon/charge.mjs`)
| Personnes prévues | Présents au maximum | Moyenne par pas | Pire pas | Une heure de jeu |
|---|---|---|---|---|
| 4 | 4 | 0,006 ms | 5,5 ms | 22 ms |
| 20 | 11 | 0,007 ms | 3,8 ms | 25 ms |
| 60 | 13 | 0,008 ms | 1,3 ms | 28 ms |
Limite : avec cette salle et ces patiences, les gens repartent avant d'être 60 ensemble (13 présents au pic). La mesure rend compte du calcul, pas d'une salle pleine à craquer. Le rendu 3D n'est pas mesuré ici.

## Limites connues
- Échap sort toujours de la capture de la souris (règle du navigateur) : il mène au voile « Clique pour reprendre ». Clic droit ou Retour arrière annulent sans la libérer.
- Robot de la soirée fragile quand la machine est très chargée (clics sur des pastilles mobiles en vue plan). E2e Bench : 1 échec sur 4 passages le 21/12, machine très chargée, code de Bench non modifié ; cas en échec non relevé.
- Sons synthétisés non écoutés par Matt ; sous-titres coupés par défaut.
- Au-delà de 6 clients, la file du comptoir longe la façade devant la porte.
- Limites connues du serveur : notées dans le dépôt privé de l’application (`docs/jeux/LIMITES-SERVEUR.md`).
- Offres à usage unique (lots, tutoriel) contrôlées côté client seulement ; consommables omis indétectables par le serveur.
- Six parcelles remplies : 365 jours s'enregistrent, 736 Ko au plus en soirée (`etat-v2.md`, règle 26). Le serveur doit connaître la sauvegarde serrée avant que ce jeu soit publié.
- Aucun test HTTPS inter-origines réel avant déploiement (CORS testé par en-têtes). Images par seconde mesurées sur Mac seulement (ni ordinateur modeste ni téléphone).

## Jeu sans fin, lot 0 : codé le 24/12/2026
| Élément | Résultat | En ligne |
|---|---|---|
| Casiers, cabines WC, vélo, kettlebells | Se rachètent sans limite, prix et places inchangés | oui |
| Temps accéléré | Seulement touche F tenue ; une phrase à lire le retient | oui |
| Tapis prêté | Étiquette « PRÊTÉ », à garder ou à rendre, départ annoncé | oui |
| Avis | Triés, filtrés, résumé « ce qui manque » avec un bouton vers l'offre ou le stock | oui |
| Sauvegarde allégée (`sim/books.js`, `sim/cards.js`) | Une partie de 365 jours s'enregistre : 728 Ko au plus en soirée, limite 1 172 | remplacée le 30/12 par la sauvegarde serrée (règle 26), en ligne |

Mise en service, avec l'accord de Matt : le serveur d'abord, puis le jeu (`BOOKS.on` et `CARDS.on` sont allumés sur la branche). Contrat : `etat-v2.md`, règles 22 et 26. Tests : `un-an`, `sauvegarde-allegee`, `avis-tries`, `casiers`.

## Prochaine action
Mettre en ligne le serveur avec les quatre machines et les deux embauches, puis le jeu de la branche `feat/tycoon-machines`. Ensuite, lot 2 : parcelles, murs, portes.

## Lot 1, étape A (objectifs sans fin) : terminée le 24/12/2026
- Après Q08 : trois objectifs à la fois (maintenant, ce soir, grand projet) et le prochain achat, dans la salle et au PC. « Changer » est gratuit. Un titre tous les cinq objectifs.
- Règles : `sim/goals.js`, textes : `data/goals.js`, affichage : `fp/goal-card.js`. État : `quests.sansFin` (`etat-v2.md`). Aucun effet sur la caisse ni sur la partie des clients, aucun changement du serveur.
- Relecture : 7 constats, tous corrigés (`tests/tycoon/objectifs.test.mjs`).
- En ligne : `gt-5c17e2b0`.

## Lot 1, étape C (objets de confort) : codée le 24/12/2026, éteinte
- Fontaine à eau, banc d'attente, poubelle, miroir sur pied, plante, distributeur : `sim/comfort.js`, rayon « Confort » du catalogue, tests `confort.test.mjs`. Interrupteur `LOT1.on` (`data/lot1.js`), à allumer après la mise en ligne du serveur.

## Lot 1, étape B (machines) : fait, branche `feat/tycoon-machines`
| Machine | Besoin | Prix / revente | Geste |
|---|---|---|---|
| Poulie réglable (`cable_station`) | poulie | 260 / 130 € | `poulie` |
| Rameur (`rower`) | rameur | 200 / 90 € | `rameur` |
| Barre de traction (`pullup_bar`) | traction (besoin nouveau) | 120 / 54 € | `traction` |
| Banc incliné (`incline_bench`) | banc | 170 / 76 € | `incline` |
- Gestes des nouvelles machines dans `animations-lot1.glb` et `mouvements-lot1.json` (`tools/blender/gens_machines.py`), demandés dès l'achat et jamais au départ (`LATE_MOVES`). Modèles chargés après l'ouverture.
- Câbles et piles suivent la barre tout seuls : `tieParts` (`ui/people-machines.js`). Tests : `machines-lot1.test.mjs`.
- Après Q08, une part des nouveaux clients veut le rameur (60 % des hybrides, 40 % des coureurs) ou la barre (50 % des porteurs) : `sim/wishes.js`, par hachage, sans tirage ; jamais obligatoire.

## Lot 1, étape D (employés) : codée le 24/12/2026, branche `feat/tycoon-machines`
- Après Q08, application « Équipe » du PC : trois candidats par poste, 12, 15 ou 18 € par soir. Agent d'entretien (120 €) et caissier (150 €), niveaux 2 à 5 après 5, 12, 25 et 45 soirs. Caisse trop basse : congé annoncé, jamais de dette.
- Règles : `sim/staff.js`, `sim/duty.js` ; réglages : `data/staff.js` ; corps en salle : `ui/staff.js` ; contrat : `etat-v2.md`, règle 23. Tests : `equipe.test.mjs`, `equipe-ecran.test.mjs`.
- Mesure (8 graines, 25 soirs, par soir) : joueur seul 110 €, avec l'agent 113 €, avec les deux 98 € ; joueur absent avec les deux 97 €, contre une perte de 4 € sans eux.
- À ne publier qu'après le serveur qui connaît `hire_cleaner` et `hire_cashier`.
