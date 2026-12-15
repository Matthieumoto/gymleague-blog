# Accueil (landing) et blog (2026-12-15, branche `feat/accueil-landing`)

## Fait
- Accueil réécrit (`templates/home.php`, `assets/accueil.css` chargé seulement sur l'accueil et le blog) : accroche, chiffres, article à la une + cartes, outils gratuits, application, jeu (si `static/jeu`), rubriques, « Pourquoi Gym League » signé Matthieu.
- Page `/blog/` paginée (`/blog/page/N/`, `blog_page_size` dans `config.php`), lien « Blog » dans l'en-tête et le pied de page, sitemap, `llms.txt`, chemins connus, slug `blog` réservé.
- Les outils de l'accueil viennent de `config.php` (`outils`) et de l'article le plus récent qui porte le marqueur (`src/accueil.php`). Un outil sans article est ignoré et signalé par un avertissement au build.
- Tâche planifiée `gymleague-article` mise à jour (envoi de l'accueil et de `blog/` en entier si les CSS sont à jour en ligne).
- Modèles étudiés : docteur-fitness.com, espace-musculation.com.

## Reste
- **Photos** (choix : banque libre de droits, validées par l'utilisateur avant téléchargement) : le gabarit sait les afficher (`$env['photos']`, emplacements hero, appli, pourquoi, musculation, fitness, nutrition) mais le module de traitement (`src/photos.php`, registre `photos/photos.php`, recadrage GD en WebP 2 largeurs, crédits Unsplash/Pexels) n'est pas écrit. Détail dans le plan : sources dans `photos/`, hors de `assets/` (le dossier `assets/` ne contrôle pas les rasters).
- Relire le texte « Pourquoi Gym League » (écrit d'après `a-propos.html`, à valider par Matthieu).
- Déploiement : tout le HTML change (lien Blog dans le menu) ; envoyer les CSS avant les pages, `sitemap.xml` en dernier, puis fusionner `deploy/manifest-en-ligne.json` et notifier IndexNow. Non poussé.

## Fichiers clés
`src/accueil.php`, `src/render.php` (`render_home`, `render_blog_pages`), `templates/{home,blog,layout}.php`, `assets/accueil.css`, `tests/accueil_tests.php`.

## Blocage déploiement des images (2026-12-15)
- Le MCP Pulse ne sait pas envoyer d'images (PNG, photos) ; correction en cours côté utilisateur, il préviendra. Ensuite : nouvelle conversation (MCP à jour), puis renvoyer les images (photos WebP de l'accueil, `og:image` PNG des articles) avant le HTML.
