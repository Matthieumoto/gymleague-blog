# growth : suivi de prospection Gym League

Un script PHP sans dépendance (`growth.php`), des fonctions testées (`src/lib.php`, `tests/growth_test.php`) et des données locales **non versionnées** (`growth/data/`, contacts inclus). Rien n'est envoyé par le programme : il prépare, un humain valide et envoie.

## Cycle d'un prospect

`candidat` → `qualifie` (site vivant, thématique, contact pro) → `brouillon` → `valide` (humain) → `envoye` (saisi à la main) → `relance` (une seule, 10 jours minimum) → `repondu` / `refus` / `opposition` / `sans_reponse` / `lien_obtenu`.

## Commandes

```
php growth/growth.php import-cdf | add <url> <nom> <type> | enrich | purge | curate <fichier.json>
php growth/growth.php list [statut] | draft <domaine> | queue | approve <domaine> | sent <domaine>
php growth/growth.php followup <domaine> | reply <domaine> <statut> [note] | optout <domaine|email>
php growth/growth.php backlinks | kpi <cle> <valeur> | export | dashboard
php growth/tests/growth_test.php
```

## Règles de conformité codées et testées

- Déduplication par domaine canonique.
- Liste d'opposition vérifiée avant tout brouillon ; une réponse « opposition » y inscrit le domaine.
- Contacts : adresse générique du domaine propre ou formulaire de contact. Jamais de messagerie grand public ni d'adresse nominative.
- Aucun brouillon sans observation précise lue sur la page du prospect.
- Une relance maximum, 10 jours après l'envoi, jamais après une réponse.
- Exploration : robots.txt respecté, une requête par seconde, agent générique.
- Chaque message dit qui écrit, pourquoi, et comment ne plus être contacté.

## Limites assumées

DR et trafic restent « non disponible » tant qu'Ahrefs n'est pas connecté : jamais estimés. La qualification automatique est un premier filtre ; les meilleurs prospects sont relus à la main (`curate`). Plan de diffusion : `docs/plan-diffusion.md`.
