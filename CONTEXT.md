# Contexte : gymleague-blog

> Mis à jour le 2026-12-09. Branche active : `feat/growth-outreach`.

## Projet

Blog français https://gymleague.fr, site statique généré en PHP pur (8.4+, sans dépendance), servi par nginx, envoi FTP. 100 % HTML/CSS ; seule requête tierce : mesure d'audience Ahrefs (sans cookie).
Le contenu est écrit par une tâche automatisée, donc traité comme **non fiable** : le générateur (`build.php`) est le seul garde-fou, toute erreur est bloquante.

## Objectif en cours : croissance SEO

- DR Ahrefs : 0. Santé technique : 100/100 au dernier audit.
- Phase 2 (outils de progression) : déployée le 2026-12-09.
- Phase actuelle : système de prospection/backlinks dans `growth/` (branche `feat/growth-outreach`).

## Structure

| Chemin | Rôle |
|---|---|
| `content/articles/<rubrique>/<slug>.html` | Articles (front matter + HTML) |
| `content/images/<slug>/` | Images des articles |
| `config.php`, `build.php`, `src/`, `templates/` | Générateur de site |
| `dist/` | Sortie du build |
| `deploy/` | `manifest-en-ligne.json`, `indexnow-state.json` |
| `tools/` | `indexnow.php`, `simulate-jeu.mjs` |
| `tests/` | Tests du générateur |
| `docs/` | `contexte-seo-chatgpt.md`, `jeu/` |
| `tasks/` | Suivi de tâches (`seo-phase-2-outils-progression.md`) |
| `growth/` | Prospection (voir ci-dessous) |

## Module `growth/`

Programme de suivi de prospection. **Aucun envoi automatique** : il prépare, l'humain valide et envoie.

- `growth/growth.php` : CLI (`import-cdf`, `add`, `enrich`, `list`, `draft`, `queue`, `approve`, `sent`, `followup`, `reply`, `optout`, `backlinks`, `kpi`, `dashboard`).
- `growth/src/lib.php`, `growth/src/crawl.php` : logique et exploration (robots.txt respecté, ~1 requête/s).
- `growth/tests/growth_test.php` : tests.
- `growth/resources.json` : ressources à proposer aux prospects (double-progression, suivi-developpe, standards-force, proteines, seances).
- `growth/data/` : données de contact (RGPD), **ignoré par git** (`.gitignore`).
- `growth/assets/visuels/` : visuels.

Garde-fous : brouillon refusé si opposition, sans contact pro ou sans observation ; envoi enregistré seulement après validation ; une seule relance, 10 jours minimum.

## État git

- Dernier commit : `bc7ac0d docs: suivi de tâche SEO phase 2`.
- Non commité : `.gitignore` (ajout `growth/data/`) et `growth/` entier (non suivi).
- Phase 2 SEO : commits locaux, non poussés.

## À faire

1. Tester et relire `growth/` (tests, revue sécurité : données personnelles, requêtes externes), puis commiter.
2. Téléverser à la main les 2 couvertures PNG (og:image en 404 sinon) : `musculation/double-progression-musculation/couverture.png` et `musculation/tableau-progression-developpe-couche/couverture.png` (sources : `content/images/<slug>/couverture.png`).
3. Créer dans Ahrefs les 5 événements : `outil_double_progression_utilise`, `outil_double_progression_enregistre`, `outil_suivi_developpe_couche_serie_ajoutee`, `outil_suivi_developpe_couche_export_csv`, `outil_suivi_developpe_couche_export_pdf`.
4. Pages partagées en ligne restées anciennes (accueil, fitness, nutrition, a-propos, mentions) : à déployer avec le jeu, plus tard.

## FAQ et commentaires (2026-12-18)

- FAQ obligatoire en fin d'article (voir README). Commentaires sans compte, modération : `editorial/commentaires.md`.
- En ligne : API `/api-commentaires/`, assets, 9 articles (dont « S'entraîner à jeun », absent de ce dépôt : son source reste à ajouter avec une FAQ, sinon le prochain build le refusera) et mentions légales. Envoi par fichiers modifiés seulement.

## Décisions

- Sources ACSM 2009/2026 : résumés seulement, signalé dans les articles.
- 1RM : Brzycki limité à 1-10 répétitions (Reynolds 2006).
- Données Strength Level présentées comme celles de leur communauté.
- Jeu non touché pour l'instant.

## Règles de travail

- Branche dédiée, jamais sur main ; commits conventionnels (`feat`, `fix`, `docs`, `chore`...).
- Aucun fichier d'environnement ou secret modifié ; aucune donnée de contact versionnée.
- Réponses en français, courtes.
