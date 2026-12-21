# État des jeux Gym League

Dernière mise à jour : 21/12/2026. Branche `claude/project-thread-hjd822` dans `gymleague-blog` (PR n°4) et `gymleague` (PR n°3).

## Ce qui est en production
| Élément | Où | État |
|---|---|---|
| Migration 35 (4 tables) | base `GymLeague` | appliquée par Matt dans phpMyAdmin |
| API des parties `/api/games/*` | app.gymleague.fr | en ligne, vérifiée par requêtes (CORS exact, 401 JSON, 403 origine inconnue) |
| Retour au bon jeu après connexion | app.gymleague.fr | en ligne |
| Page « Mes jeux » (nouveau style) | app.gymleague.fr/mes-jeux.php | en ligne |
| Bench Clicker avec compte | gymleague.fr/jeu | en ligne, 8 fichiers JS identiques au dépôt (sha256) |
| Écran de connexion du jeu (nouveau style) | gymleague.fr/jeu | en ligne |

## Rendu 3D de Gym Tycoon (dans le dépôt, pas en ligne)
- Machines 3D génériques pour tout le catalogue (`js/ui/machines.js`), animation de fabrication bleue du bas vers le haut à chaque pose.
- Personnages articulés assis et animés sur chaque machine (`js/ui/people.js`), bulles de pensée, fiche client au clic, infobulle et diode d'état des machines.
- Décor (caoutchouc, parquet, miroir, enseigne au nom du club, rideau, néons, drap sur le châssis), ombres et reflets, lumière du soir.
- Vue orientable (Q/E), zoom (molette), murs coupés côté caméra, grille (G) et aimant 50/25 cm à la pose.
- Vérifié en captures en mode local ; images par seconde non mesurées.
- Prompt complet de reprise : `docs/jeux/PROMPT-TYCOON.md`. Conception (histoire, entraînement, endgame) : `docs/jeux/gym-tycoon-design.md`.

## Ce qui n'est PAS en ligne
- Gym Tycoon (jeu, page `/jeux/`, lien « Jeux » du menu, capture) : prêt dans le dépôt, volontairement non déployé.
- Texte des mentions légales sur les jeux.
- Lien « Mes jeux » dans le menu de l'espace membre (le menu en ligne a été modifié par ailleurs : on n'y touche pas à l'aveugle).
- Fichier `config/tycoon.php` (accès test) : à créer sur le serveur au moment de l'ouverture test.

## Tests (commandes)
| Quoi | Commande | Résultat |
|---|---|---|
| Serveur des jeux | `php scripts/test_games.php --db=GymLeague_test` (dépôt gymleague) | 57 réussis |
| Bench, navigateur, A→B | `GL_APP_DIR=… node tests/e2e-compte/account-e2e.mjs` | 15 réussis |
| Tycoon, navigateur, A→B, accès test | `GL_APP_DIR=… node tests/e2e-compte/tycoon-e2e.mjs` | 8 réussis |
| Simulation Tycoon | `node --test tests/tycoon/*.test.mjs` | 26 réussis |
| Bench, unitaires | `node --test tests/jeu/*.test.mjs` | 296 réussis |
| Blog | `php tests/run.php` | 348 OK, 17 en échec : tous liés à `Dom\HTMLDocument` (PHP 8.4 requis, 8.3 en local) |

Préparer la base de test : MariaDB locale, base `GymLeague_test`, fichiers `config/db.php` et `config/oauth.php` factices (ignorés par git).

## Décisions
- La partie vit sur le serveur ; le navigateur n'a jamais de sauvegarde de référence. Un seul onglet écrit (bail), toute écriture est rejouable sans double effet.
- Gym Tycoon est fermé par défaut côté serveur (`403 tycoon_closed`). Accès test : `config/tycoon.php` hors dépôt, `return ['open' => false, 'testers' => [id, …]];`.
- Le registre de caisse de Tycoon est validé par le serveur : types connus, montants égaux aux prix du jeu. Un client modifié ne peut pas s'offrir de l'argent. Les prix sont dupliqués entre `catalog.js` et `includes/games.php` (`GL_TYCOON_OFFERS`) : à garder synchronisés.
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
- Gym Tycoon : Q01 à Q06 se jouent dans l'interface ; Q07 et Q08 passent en test de simulation mais pas encore en test navigateur de bout en bout.
- Pas de personnage en vue subjective, de téléphone sonore ni de sous-titres animés : vue de dessus, panneaux et appels en texte.
- Pas de test de parité automatique entre les prix JS et PHP.
- Aucun test HTTPS inter-origines réel avant déploiement (CORS testé par en-têtes).
- L'inscription demande toujours un poids (formulaire du site).

## Prochaine action
Ouvrir Gym Tycoon en accès test : déployer `/jeux/` et `/jeux/gym-tycoon/` (nouveaux fichiers uniquement), créer `config/tycoon.php` avec l'identifiant de Matt, jouer un soir complet sur deux navigateurs.
