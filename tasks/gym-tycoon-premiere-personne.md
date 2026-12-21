# Gym Tycoon en première personne (branche feat/tycoon-premiere-personne, dépôts gymleague-blog et gymleague)

## Objectif
Passer Gym Tycoon en vue première personne, réaliste, machines modélisées par script dans Blender, ordinateur d'abord.

## État (2026-12-21)
- J0 (fondations) terminé.
- Tests verts : Tycoon 108/108, serveur 329/329, Bench 296/296, bout en bout Tycoon 8/8, robot Q01 à Q08 vert.
- Worktrees : blog `/Users/matthieu/Projets/gymleague-blog-jeux`, app `/Users/matthieu/Projets/gymleague-jeux`.
- Rien n'est en ligne.

## Plan (détail : `docs/jeux/PLAN-PREMIERE-PERSONNE.md`)

| Jalon | Contenu | État |
|---|---|---|
| J0 | Fondations : purge, registre serveur, migration v2, tests | Fait |
| J1a | Socle : marcher et viser, sons, réglages d'accessibilité | Prochain |
| J1b | Socle : jouer la soirée (PC, comptoir, téléphone), robot Q04 à Q08 | À faire |
| J2 | Rendu réaliste de la salle, budget de performance | À faire |
| J3a / J3b / J3c | Rénovation, intro et Q01 à Q03 (premier jalon visible), comptoir physique | À faire |
| J4 à J9 | Machines et personnages, son, corps du joueur, campagne, gestion, ouverture test | À faire |

## Décisions de Matt
- Tout en première personne, PC dans le jeu. (21/12/2026)
- Modèles Blender par script : `.glb` et textures CC0. (21/12/2026)
- Ordinateur d'abord ; tactile plus tard. (21/12/2026)
- Premier jalon visible : socle première personne + rénovation (Q01 à Q03 refaites). (21/12/2026)
- Téléchargements autorisés : addons Three.js r187 (MIT), sons Kenney (CC0), textures Poly Haven et ambientCG (CC0), personnages Quaternius (CC0, en J4).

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

## Limites connues
- Compte des refus par session.
- Offres à usage unique contrôlées côté client seulement.
- Consommables omis indétectables.
- Clôture mensuelle du registre à faire avant J9.
- `includes/games_tycoon.php` fait 797 lignes : le découper au prochain ajout.

## Prochaines étapes
1. J1a « Marcher » : nouveau plan du local (bureau praticable, passage derrière le comptoir, réserve avec porte).
2. ZQSD et visée à la souris, capture du pointeur, interaction en visant.
3. Sons de base (pas, clic, clochette, caisse) et réglages d'accessibilité.
4. Tests écrits d'abord pour `sim/player.js` et `sim/reach.js`.

## Tests
Tableau complet dans `docs/jeux/ETAT.md`. Commandes principales :

```
GL_APP_DIR=/Users/matthieu/Projets/gymleague-jeux node --test tests/tycoon/*.test.mjs
node --test tests/jeu/*.test.mjs
cd /Users/matthieu/Projets/gymleague-jeux && GL_TEST_PORT=8791 php -d error_reporting='E_ALL & ~E_DEPRECATED' scripts/test_games.php --db=GymLeague_test
GL_APP_DIR=/Users/matthieu/Projets/gymleague-jeux GL_DB_USER=$(whoami) node tests/e2e-compte/tycoon-e2e.mjs
node tests/tycoon/soiree-navigateur.mjs
```

## Fichiers clés
- `docs/jeux/PLAN-PREMIERE-PERSONNE.md` : plan et jalons.
- `docs/jeux/ETAT.md` : suivi général.
- `docs/jeux/etat-v2.md` : contrat de l'état sauvegardé.
- `tests/tycoon/parite.test.mjs` : parité des prix.
- `includes/games_tycoon.php` (dépôt app) : règles serveur.
