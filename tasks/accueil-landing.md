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

## Photos proposées (2026-12-15, en attente d'accord, rien téléchargé)
Source : `https://images.unsplash.com/photo-<id>` (licence Unsplash).

| Emplacement | Auteur | id | Poids source (w=1920 jpg) |
|---|---|---|---|
| hero | Jelmer Assink | 1558611848-73f7eb4001a1 | 316 Ko |
| appli | Towfiqu barbhuiya | 1625834317364-b32c140fd360 | 304 Ko |
| pourquoi | Kelly Sikkema | 1616593772450-6220bc809944 | 361 Ko |
| musculation | Rick Barrett | 1706029831385-1c89922848eb | 458 Ko |
| fitness | Greg Rosenke | 1580058572462-98e2c0e0e2f0 | 631 Ko |
| nutrition | Ella Olsson | 1543352632-5a4b24e4d2a6 | 707 Ko |
| article test (F03) | Vitaly Gariev | 1758599878908-596c2042f563 | 62 Ko (1200x675 webp) |

## Mise en ligne en attente (2026-12-15)
- Photos codées (`src/photos.php`) et article `sentrainer-chez-soi-sans-materiel` commités. Déploiement approuvé par Matthieu, pas encore fait.
- 35 fichiers dans `envoi-pulse/` (hors git), à déposer par Matthieu dans `/home/mmi25a08/transfert` (arborescence conservée). Ensuite : `pulse_upload` (photos, puis CSS, pages, `sitemap.xml` en dernier), vérifier les tailles, fusionner `deploy/manifest-en-ligne.json`, IndexNow.
- Si le site a été reconstruit entre-temps, refaire le dossier. Point mineur connu : orientation EXIF ignorée dans `src/photos.php`.
