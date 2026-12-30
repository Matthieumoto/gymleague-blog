# Gym Tycoon en première personne (branche feat/tycoon-premiere-personne, dépôts gymleague-blog et gymleague)

## Objectif
Passer Gym Tycoon en vue première personne, réaliste, machines modélisées par script dans Blender, ordinateur d'abord.

## État (2026-12-22)
- J0, J1a, J1b, J1c, J3a, J3b-1 terminés. Rendu réaliste (J2 et l'essentiel de J4) branché dans le vrai jeu.
- J3a, rénovation : salle abandonnée, draps, toiles, sol, vitrine, machines essuyées pièce par pièce, photo avant / après. Client et serveur partent ensemble (bloc `renov`, règle 18).
- J3b-1, intro et histoire : livrée (`docs/jeux/J3B-HISTOIRE.md`). Ensuite : sauvegarde longue durée, frise et fil des gestes, livraisons, corps du héros.
- Règles de soirée de Matt (« Les deux règles », 22/12) : soirées de 13 à 16 min, essai avant signature dès le jour 2.
- Oracles de caisse inchangés : 386 €, 344 €, 218 €, 235 €. Dépôt de l'app : règle 18 ajoutée en J3a.
- Copies de travail : `/Users/matthieu/Projets/gymleague-blog-jeux` (`feat/tycoon-premiere-personne`), `/Users/matthieu/Projets/gymleague-blog-textures` (`feat/tycoon-textures`), app `/Users/matthieu/Projets/gymleague-jeux`.
- **En ligne en bêta depuis le 23/12/2026, 1 h 38**, ouverte aux membres : https://gymleague.fr/jeux/gym-tycoon/ (accord de Matt du 22/12). Version : commit `f2ec139`, manifeste `tools/publication/gym-tycoon.json`. Détails et retour arrière : dépôt privé, `docs/jeux/MISE-EN-LIGNE.md`.

## Reprise (arrêt demandé par Matt le 23/12/2026, 15 h 20)
- En ligne : version `gt-8be5c25d` (blog `a1331e5`), premiers retours de Matt compris. Rien d'autre n'est parti.
- **En cours, pas en ligne** : séries sur les machines, corps du héros qui change, réputation de la salle. Les trois parties sont écrites (règles et serveur, écran, corps) ; tests de leurs auteurs verts. Il manque la relecture, les corrections, puis mes tests. Fichiers non commités dans les deux copies de travail, sauvegardés sur GitHub : branche `sauvegarde/tycoon-corps-20261223` des deux dépôts.
- Pour reprendre dans la même session : workflow `wf_ba54ccd6-3d7`, script `scratchpad/scripts-workflow/corps.js`, argument `base: a1331e5` (les trois premières parties sont gardées). Sinon : repartir des branches de sauvegarde et faire relire.
- À la publication : le serveur d'abord, puis le jeu (méthode dans le dépôt privé, `docs/jeux/MISE-EN-LIGNE.md`). Matt autorise chaque mise à jour testée de Gym Tycoon.
- Ensuite : sauvegarde longue durée, puis la suite de la progression longue (dépôt privé).
- Matt doit encore dire : partie reprise avec son compte en ligne, sons, confort de la caméra de l'intro.

## Plan (détail : `docs/jeux/PLAN-PREMIERE-PERSONNE.md`)

| Jalon | Contenu | État |
|---|---|---|
| J0 | Fondations : purge, registre serveur, migration v2, tests | Fait |
| J1a | Socle : marcher et viser, sons, réglages d'accessibilité | Fait |
| J1b | Socle : jouer la soirée (PC, comptoir, téléphone), robot Q04 à Q08 | Fait |
| J1c | Retours de Matt : affichage, PC façon bureau d'ordinateur, comptoir tourné, flèches au sol, borne, textures réelles | Fait |
| J2 | Rendu réaliste de la salle, budget de performance | Fait |
| J3a | Rénovation | Fait |
| J3b | Intro, histoire, puis livraisons | J3b-1 fait et en ligne ; livraisons à faire |
| J3c | Comptoir physique, monnaie à rendre | À faire |
| Contenu long | Progression sur 30 à 40 h, puis mode sans fin (cible, pas vérifiée) | Étude en cours |
| J4 à J9 | Machines et personnages (en grande partie faits), son, corps du joueur, campagne, gestion, ouverture test | À faire |

## Décisions de Matt
- Tout en première personne, PC dans le jeu. (21/12/2026)
- Modèles Blender par script : `.glb` et textures CC0. (21/12/2026)
- Ordinateur d'abord ; tactile plus tard. (21/12/2026)
- Premier jalon visible : socle première personne + rénovation (Q01 à Q03 refaites). (21/12/2026)
- Soirées de 13 à 16 minutes et essai avant signature. (22/12/2026)
- Marc est l'ancien gérant ; Dylan, Enzo et le carnet de Louise sont gardés. (22/12/2026)
- « Me pose pas de question, fais comme il te semble bon » : la session décide du jeu et l'annonce. Beaucoup d'heures de jeu. Accord toujours requis pour la mise en ligne, la base de production et les dépenses. (22/12/2026)
- Idées gardées : portique contre la fraude, livraison en camion, musique de la salle, photo avant / après. (21/12/2026)
- Rue 3D à la place de la photo, personnages beaucoup plus réalistes. (22/12/2026)
- Téléchargements autorisés : addons Three.js r187 (MIT), sons Kenney (CC0), textures Poly Haven et ambientCG (CC0), personnages Quaternius (CC0, en J4).

## Décisions techniques
- 21/12/2026 : durée simulée du test « (a) pannes désactivées » passée de 2300 à 2600 s. Raison : la séance du 2e client finit vers 2314 s.
- 21/12/2026 : vitesses joueur 1,5 et 2,6 m/s (`CFG.player`) à confirmer par Matt.

## Règles à ne pas oublier
- Oracles de caisse figés : 386 € avec 4 ventes, 344 €, 218 € avec 0 vente, 235 € après Q01 à Q03. Ils ne bougent pas sans accord de Matt.
- Toute nouvelle donnée sauvegardée est bornée par le serveur, dans le même commit (contrat `docs/jeux/etat-v2.md`).
- Prix dupliqués entre `catalog.js` (simulation) et `includes/games_tycoon.php` (app) : vérifiés par `tests/tycoon/parite.test.mjs`.
- Aucune mise en ligne sans accord de Matt.

## Décisions en attente de Matt
| Sujet | Détail |
|---|---|
| Limites du serveur | Voir le dépôt privé de l’application, `docs/jeux/LIMITES-SERVEUR.md` |

## Points ouverts (J1a)
- Sons synthétisés non écoutés par Matt. Sous-titres coupés par défaut.
- Au-delà de 6 clients, la file longe la façade devant la porte.
- Battant de porte intérieure non bloquant.
- `window.__tycoon` exposé sur localhost/127.0.0.1 seulement. Les crochets fp exigent `?local=1`.
- `accessPoint` utilise `def.w` pour la demi-profondeur quand `rot` est impair (signalé, rien ne casse).

## Limites connues
- Offres à usage unique contrôlées côté client seulement.
- Consommables omis indétectables.
- Clôture mensuelle du registre à faire avant J9.
- `includes/games_tycoon.php` fait 797 lignes : le découper au prochain ajout.

## Prochaines étapes
1. J3a : rénovation (draps, poussière, toiles, machine pièce par pièce, photo) ; le nettoyage remplit aussi les creux de la soirée.
2. J3b : intro et histoire, après la réponse de Matt sur Marc.
3. J3c : comptoir physique (monnaie à rendre), livraison en camion.

## Tests
Tableau complet dans `docs/jeux/ETAT.md`. Commandes principales :

```
GL_APP_DIR=/Users/matthieu/Projets/gymleague-jeux node --test tests/tycoon/*.test.mjs
node --test tests/jeu/*.test.mjs
cd /Users/matthieu/Projets/gymleague-jeux && GL_TEST_PORT=8791 php -d error_reporting='E_ALL & ~E_DEPRECATED' scripts/test_games.php --db=GymLeague_test
GL_APP_DIR=/Users/matthieu/Projets/gymleague-jeux GL_DB_USER=$(whoami) node tests/e2e-compte/tycoon-e2e.mjs
node tests/tycoon/soiree-navigateur.mjs
```

Le port 8765 est pris par une autre appli : garder 8791 pour les tests serveur.

## Fichiers clés
- `docs/jeux/PLAN-PREMIERE-PERSONNE.md` : plan et jalons.
- `docs/jeux/ETAT.md` : suivi général.
- `docs/jeux/etat-v2.md` : contrat de l'état sauvegardé.
- `tests/tycoon/parite.test.mjs` : parité des prix.
- `includes/games_tycoon.php` (dépôt app) : règles serveur.
- `static/jeux/gym-tycoon/js/sim/player.js`, `sim/reach.js`, `sim/relayout.js`, `data/hotspots.js` : simulation J1a.
- `static/jeux/gym-tycoon/js/fp/` : réglages, clavier, saisie, contrôles, HUD, menu pause, audio, sons, repères, cadre, disposition, invites, vue, `hud.css`.
- `static/jeux/gym-tycoon/js/ui/` : `fpshell.js`, `fpview.js`, `fphooks.js`, `room.js`, `props.js`, `materials.js`, `overlay.js`, `sheets.js`.
- `tests/tycoon/plan`, `joueur`, `visee`, `facade-fp`, `file-comptoir`, `ancien-plan`, `fp-*.test.mjs`, `helpers/fake-dom.mjs`, `helpers/fake-audio.mjs` : tests J1a.

## Retours de Matt, 23/12/2026, vers 17 h
- Balai : « quand tu regardes vers le haut, il s'étend » : à corriger.
- Voix faites avec ElevenLabs, pour ne plus avoir à lire (« pour la Gen Z ») : intro, appels de Marc avec un son de téléphone, puis le reste. Revoir le son de l'intro.
- « Jouer » sur gymleague.fr mène à Mes jeux : fait et en ligne, sauf trois pages à finir.
- Vitesse de marche et de course plus élevées, et pouvoir sauter (« c’est horrible de pas pouvoir sauter »).
- Achats : Matt s'attend à les récupérer dans la réserve, ou à voir un camion livrer. Les cartons en réserve sont en ligne depuis 13 h 29 ; à rendre évident, et ajouter la camionnette de livraison.
- Attente : « il faut que le temps se passe beaucoup, beaucoup plus rapidement, c'est vraiment long quand tu attends ». Accélération automatique, bien plus forte que la touche F actuelle (×3).
- Clochette du comptoir : pouvoir la faire sonner, et entendre un vrai son quand elle sonne.
- Caisse enregistreuse : modèle à refaire entièrement, trop laid par rapport au reste.
- Collisions : le couloir de portage se glisse sous les WC ; plus aucun objet ne doit en recouvrir un autre.

## Salle de rêve, 29/12/2026 (branche `feat/tycoon-salle-de-reve`)
- Fait : équilibrage de l'équipe et des parcelles, application Déco, couleurs qui suivent un objet rangé puis reposé, fiche de stats (touche C), plusieurs employés par métier, coach, technicien, agrandissement allumé.
- Fait le 30/12 : six parcelles de 120 m² (840 m² en tout), pièce d'un geste, douche et vestiaire, clients qui boivent, sauvegarde serrée (`sim/pack.js`, règle 26).
- Tests : 2032 côté jeu, 648 côté serveur.
- En ligne depuis le 30/12/2026, version `gt-19cddd16`, avec l'accord de Matt. Enregistrement et reprise vérifiés avec un vrai compte. Prochaine étape : enregistrement à la fermeture de l'onglet.
- Pas fait : limite de 200 objets posés et de 200 cartons, coach peu rentable, essai avec un vrai compte.
