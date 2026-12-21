# Gym Tycoon en première personne (branche feat/tycoon-premiere-personne, dépôts gymleague-blog et gymleague)

## Objectif
Passer Gym Tycoon en vue première personne, réaliste, machines modélisées par script dans Blender, ordinateur d'abord.

## État (2026-12-21)
- J0 (fondations) terminé.
- J1a « Marcher » terminé. Poussé sur `feat/tycoon-premiere-personne`.
- Commits J1a : `17f844f` (sim : plan du local, joueur, visée, file), `bcaac83` (modules js/fp/), `f0f4166` (intégration ui/, vue 1re personne par défaut, vue plan sur Tab), `98e3a36` (docs addons reportés).
- Commit 148ec57 : marche réaliste des clients par défaut (`CFG.fpWalk = true`, 0,23 m par seconde de jeu). App inchangée en J1a.
- Tests J1a : Tycoon 285/285, Bench 296/296, robot Q01 à Q08 exit 0, e2e Tycoon 8/8, e2e Bench 15/15, serveur 329/329, blog 365/367 (2 échecs connus), build `--check` OK.
- FPS première personne : 60 sur GPU (Apple M6), 17 sur SwiftShader.
- Oracles de caisse inchangés : 386 €, 344 €, 218 €, 235 €.
- Worktrees : blog `/Users/matthieu/Projets/gymleague-blog-jeux`, app `/Users/matthieu/Projets/gymleague-jeux`.
- J1b « Jouer la soirée » terminé : lieux à pied, décisions sans gel, pose en main, aperçu du drap. Tycoon 427/427, robot et `fp-e2e` verts.
- Rien n'est en ligne.

## Plan (détail : `docs/jeux/PLAN-PREMIERE-PERSONNE.md`)

| Jalon | Contenu | État |
|---|---|---|
| J0 | Fondations : purge, registre serveur, migration v2, tests | Fait |
| J1a | Socle : marcher et viser, sons, réglages d'accessibilité | Fait |
| J1b | Socle : jouer la soirée (PC, comptoir, téléphone), robot Q04 à Q08 | Fait |
| J1c | Retours de Matt : affichage, PC façon bureau d'ordinateur, comptoir tourné, flèches au sol, borne, textures réelles | Prochain |
| J2 | Rendu réaliste de la salle, budget de performance | À faire |
| J3a / J3b / J3c | Rénovation, intro et Q01 à Q03 (premier jalon visible), comptoir physique | À faire |
| J4 à J9 | Machines et personnages, son, corps du joueur, campagne, gestion, ouverture test | À faire |

## Décisions de Matt
- Tout en première personne, PC dans le jeu. (21/12/2026)
- Modèles Blender par script : `.glb` et textures CC0. (21/12/2026)
- Ordinateur d'abord ; tactile plus tard. (21/12/2026)
- Premier jalon visible : socle première personne + rénovation (Q01 à Q03 refaites). (21/12/2026)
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
| Purge Bench Clicker | Archives en production, au-delà de 5 par raison |
| Choix d'histoire avant J3b | Rôle et téléphone de Marc ; nom « carnet de Louise » ; prénoms des deux harceleurs |
| Borne de débit | Par compte en base (migration additive), avant l'ouverture publique |

## Points ouverts (J1a)
- Sons synthétisés non écoutés par Matt. Sous-titres coupés par défaut.
- Au-delà de 6 clients, la file longe la façade devant la porte.
- Battant de porte intérieure non bloquant.
- `window.__tycoon` exposé sur localhost/127.0.0.1 seulement. Les crochets fp exigent `?local=1`.
- `accessPoint` utilise `def.w` pour la demi-profondeur quand `rot` est impair (signalé, rien ne casse).

## Limites connues
- Compte des refus par session.
- Offres à usage unique contrôlées côté client seulement.
- Consommables omis indétectables.
- Clôture mensuelle du registre à faire avant J9.
- `includes/games_tycoon.php` fait 797 lignes : le découper au prochain ajout.

## Prochaines étapes
1. J1c « Retours de Matt » : affichage refait, PC façon bureau d'ordinateur, flèches au sol, moins de petits textes.
2. Nouveau plan (comptoir face à la salle, bureau et réserve derrière, interrupteur au bureau, vanne en réserve, borne à droite de la porte) : attend l'accord de Matt sur l'esquisse.
3. Fusionner `feat/tycoon-textures` (copie `/Users/matthieu/Projets/gymleague-blog-textures`) et brancher les matières réelles.
4. Puis J2 (réalisme), J3 (rénovation).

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
