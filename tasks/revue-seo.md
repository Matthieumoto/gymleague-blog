# Revue SEO et articles sponsorisés (2026-12-12)

## Fait
- Balise `sponsorise: oui`, contrôle des `alt`, maillage dans la charte.
- Skills dans `.claude/skills/` (`/seo-revue`, seo-audit, copywriting, content-strategy, doc-coauthoring).
- Double progression enrichie, en ligne et notifiée (IndexNow 200). Manifeste en ligne à jour.
- Faille XSS via `rel` corrigée.

## À savoir
- Les commits SEO sont sur `feat/jeu-calendrier`, mêlés à ceux du jeu ; `f4a45da` contient des fichiers du jeu.

## Reste
- Linkavista : connecteur `linkavista-editeur` ajouté (local, clé au Trousseau, bac à sable). Reste : annonce en nofollow, essayer `get_ping` puis `get_orders` dans une nouvelle session.
- Semrush : recibler sur les URL du blog ; vérifier les 2 données structurées invalides ; phase « site » (Site Audit).
- Fusion dans `main` à décider.

## Phase site : audit Semrush du 11/12 (2026-12-12, branche `fix/semrush-audit`)
`www.gymleague.fr` répond 200 sans redirection : le crawl compte sans doute chaque page deux fois (2 = `/jeu/` x2, 10 = 5 articles x2, 24 = 12 URL x2). Déduit des totaux, à confirmer par l'export CSV.

| Point | Verdict |
|---|---|
| Données structurées (2) | Corrigé : jeu en `Game` au lieu de `WebApplication` (Google exige offre et note). Non testé dans Rich Results Test. |
| llms.txt | Corrigé : généré à chaque build. |
| JS/CSS non minifiés (48) | Ignoré : brotli actif. |
| H1 = title (10) | Décision du propriétaire (nouvelle clé front matter `seo_title`), sinon ignoré. |
| Peu de mots (10) | Ignoré : accueil et rubriques sont des pages de liens, pas de remplissage. |
| Ressources bloquées (24) | Ignoré : `analytics.ahrefs.com` interdit les robots. |
| HSTS (2) | Hébergeur : 301 de `www` vers l'apex, puis HSTS. |
| Liens nofollow (40) | Voulu. |

**Déployé le 2026-12-12** : `llms.txt` et `jeu/index.html`. Reste côté hébergeur : 301 de `www` et HSTS.
