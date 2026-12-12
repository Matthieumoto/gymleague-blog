# Revue SEO et articles sponsorisés (2026-12-12)

## Fait
- Balise `sponsorise: oui`, contrôle des `alt`, maillage dans la charte.
- Skills dans `.claude/skills/` (`/seo-revue`, seo-audit, copywriting, content-strategy, doc-coauthoring).
- Double progression enrichie, en ligne et notifiée (IndexNow 200). Manifeste en ligne à jour.
- Faille XSS via `rel` corrigée.

## À savoir
- Les commits SEO sont sur `feat/jeu-calendrier`, mêlés à ceux du jeu ; `f4a45da` contient des fichiers du jeu.

## Reste
- Linkavista : clé dans le Trousseau puis régénérée, annonce en nofollow, connecteur à configurer avec l'utilisateur.
- Semrush : recibler sur les URL du blog ; vérifier les 2 données structurées invalides ; phase « site » (Site Audit).
- Fusion dans `main` à décider.

## Phase site : audit Semrush du 11/12 (2026-12-12, branche `fix/semrush-audit`, non déployée)
| Point | Verdict |
|---|---|
| Données structurées (2) | Jeu : `WebApplication` devient `Game` (Google exige offre et note). Second élément non identifié : export CSV Semrush à fournir. Non testé dans Rich Results Test. |
| llms.txt | Généré à chaque build. |
| JS/CSS non minifiés (48) | Ignoré : brotli actif. |
| H1 = title (10) | Les 5 articles sur le blog : décision du propriétaire (nouvelle clé front matter `seo_title`). |
| Peu de mots (10) | Accueil et rubriques : ignoré (pas de remplissage). `login.php`, `register.php` : à voir côté app (noindex). |
| Ressources bloquées (24) | Ignoré : `analytics.ahrefs.com` interdit les robots. |
| HSTS (2) | À régler côté hébergeur pour `gymleague.fr` et `www` (avec 301 de `www` vers l'apex). |
| Liens nofollow (40) | Voulu. |
