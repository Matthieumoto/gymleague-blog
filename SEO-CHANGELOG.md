# SEO-CHANGELOG : lisibilité machine, maillage et données structurées

Branche : `feat/seo-machine-readability` (partie de `feat/jeu-caisses-menu`). Rien n'est commité ni déployé.
Tests : 285 sur 285 OK (`php tests/run.php`), build OK (`php build.php`).

## Périmètre réel

Les pages `/simulateur.php`, `/muscles/*.php` et `/exercices/*.php` ne sont pas dans ce dépôt : `gymleague.fr` les redirige en 301 vers `app.gymleague.fr` (voir `redirects.php`). Leur JSON-LD (`WebApplication` `HealthApplication` du simulateur, `Article` des fiches) et leur header se corrigent dans le dépôt de l'application. Ce dépôt ne fait que les lier.

## Fichiers modifiés

| Fichier | Changement |
|---|---|
| `src/seo.php` | `Organization` avec `@id` `https://gymleague.fr/#organization`, `url`, `logo` (`/assets/logo.png`). `Article` devient `BlogPosting`. `datePublished` et `dateModified` en ISO 8601 à 9 h, décalage réel de Paris. `publisher` et `author` pointent sur l'organisation. `og:image` par défaut. Titre limité à 60 caractères (suffixe « — Gym League » omis s'il dépasse). |
| `src/render.php` | Bloc `Organization` ajouté sur l'accueil, avant `WebSite`. |
| `src/transform.php` | Un lien vers un sous-domaine du site (`app.gymleague.fr`) est interne : plus de `nofollow`. |
| `src/validate_meta.php` | Plafonds resserrés : titre 60, description 155 (minimum 120 inchangé). |
| `config.php` | `app_links` (Classement, Simulateur, Muscles, Exercices) ; `app.gymleague.fr` ajouté à `reviewed_domains`. |
| `templates/layout.php` | En-tête : Jouer, 4 outils, Espace membre. Pied de page : rubriques, Jouer, 4 outils, À propos, Mentions légales. |
| `static/jeu/index.html` | JSON-LD `WebApplication` (`GameApplication`, gratuit), `og:image` et `twitter:*`, section statique de 315 mots (H2, 4 H3, liens vers le simulateur et 3 guides), pied de page de liens. |
| `static/jeu/jeu-ui.css` | Style de cette section et du pied de page. |
| `assets/logo.png` (nouveau) | Logo 512 px tiré de `favicon.svg`, pour `Organization.logo`. |
| `assets/og-default.png` (nouveau) | Image 1200×630 pour les pages sans couverture (accueil, rubriques, pages fixes). |
| `content/articles/*` (5) | Paragraphe de liens vers fiches exercices, fiches muscles, simulateur et guides, avant « En résumé ». |
| `content/articles/musculation/*` (3) | Titres raccourcis à 60 caractères ou moins (aussi le H1). Descriptions de `double-progression` et `tableau-progression` raccourcies. |
| `content/pages/mentions-legales.html` | Description ramenée à 155 caractères ou moins. |
| `editorial/registre.json` | Titres synchronisés avec les articles. |
| `tests/*` | Nouveau `tests/seo_tests.php` (8 tests) ; attentes mises à jour dans les tests existants. |

## À faire à la main

1. Téléverser `assets/logo.png` et `assets/og-default.png` (le déploiement est manuel pour les PNG).
2. `dateModified` n'a pas changé : le champ `updated` des 5 articles est resté tel quel malgré les liens ajoutés. Le passer à la date de mise en ligne si tu veux le signaler.
3. Côté application (`app.gymleague.fr`) : JSON-LD `WebApplication` / `HealthApplication` sur `/simulateur.php`, header aligné sur celui du blog.

## Vérifications Search Console

1. Inspection d'URL sur `/`, `/jeu/` et un article, puis « Tester l'URL en direct ».
2. Améliorations : le rapport « Fil d'Ariane » reste valide ; vérifier l'absence de nouvelle erreur sur `BlogPosting`.
3. Test des résultats enrichis (search.google.com/test/rich-results) : `Organization` (accueil), `BlogPosting` (article), `WebApplication` (`/jeu/`).
4. Demander l'indexation de `/jeu/` et des 5 articles, puis relancer `tools/indexnow.php`.
5. Sitemap : aucune URL ajoutée ni retirée, rien à soumettre.

## Vérifications Ahrefs

1. Relancer le Site Audit : les 12 pages doivent avoir un titre de 60 caractères ou moins et une description de 50 à 155.
2. Rubrique « Machine readability » : le score doit monter ; attendre le prochain crawl.
3. Explorateur de pages : `/jeu/` doit montrer environ 300 mots de contenu HTML.
4. Liens internes : les nouveaux liens vers `app.gymleague.fr` sont comptés comme sortants vers un sous-domaine ; vérifier qu'aucun ne retourne un 3XX (les 8 URL liées répondent 200 au 2026-12-10).
5. Brand Radar : suivre les citations de « Gym League » une fois l'`Organization` indexée.

## Finition (2026-12-10)

| Fichier | Changement |
|---|---|
| `templates/layout.php` | Twitter Card sur toutes les pages : `twitter:card` (`summary_large_image`), `title`, `description`, `image` (couverture ou `/assets/og-default.png`). |
| `content/articles/*` (5) | `updated: 2026-12-10`, donc `dateModified` reflète l'ajout du maillage. |
| `static/jeu/index.html` | `offers` retiré du JSON-LD (prix à 0 : signal « page produit » possible pour Ahrefs) ; type `WebApplication` conservé ; `logo` corrigé vers `/assets/logo.png`. |
| `tests/seo_tests.php` | Contrôle Twitter Card sur chaque page, logo et absence d'`offers` sur `/jeu/`. |

Liens vers des redirections : aucun lien interne ne pointe vers `gymleague.fr/simulateur.php`, `/muscles/`, `/exercices/` ni une autre route de `redirects.php`. Tous les liens vers ces pages utilisent déjà `https://app.gymleague.fr/...` (HTTP 200).

Alerte Ahrefs « Product page missing Product schema » : non vérifiable (l'API Site Audit exige un plan supérieur). Seule page avec un signal de prix : `/jeu/` ; corrigé ci-dessus. Si l'alerte persiste après le prochain crawl, relever l'URL citée.
