# Contexte SEO : Gym League (gymleague.fr)

Document à donner à ChatGPT pour travailler le SEO du site. État au 9 décembre 2026.

## 1. Ce qu'est le site

| Élément | Valeur |
|---|---|
| URL | https://gymleague.fr |
| Nom | Gym League |
| Langue | Français (fr_FR) |
| Thème | Musculation, fitness et nutrition |
| Promesse | Articles clairs, chaque article cite ses sources (PubMed, ANSES, OMS, ACSM, ISSN…) |
| Transparence | Contenu rédigé avec l'aide d'outils d'IA, puis relu (écrit dans la meta description du site) |
| Technique | Site statique généré en PHP pur, HTML/CSS sans framework, nginx, envoi par FTP |
| Tiers | Aucune requête vers un tiers (pas d'analytics, pas de police ni de script externe) |
| Cible | Adultes en bonne santé qui veulent s'entraîner et manger mieux, en français |

Trois rubriques : `/musculation/`, `/fitness/`, `/nutrition/`.
Un jeu navigateur : **Bench Clicker** sur `/jeu/` (développé couché, jeu de type clicker).
Pages : `/a-propos/`, `/mentions-legales/`.
Un espace membre / une app est en cours de développement. Hors périmètre SEO pour l'instant.

## 2. Contenu publié (3 articles)

| Rubrique | URL | Sujet | Format |
|---|---|---|---|
| Nutrition | /nutrition/proteines-par-jour-prise-de-muscle/ | Combien de protéines par jour pour prendre du muscle | Guide chiffré + outil calculateur |
| Musculation | /musculation/developpe-couche-poids-selon-niveau/ | Développé couché : charge selon le niveau et le poids | Comparatif + outil |
| Fitness | /fitness/combien-de-seances-par-semaine/ | Combien de séances par semaine | Guide + outil |

Chaque article contient : tableaux de chiffres, schéma SVG, liste de sources numérotée, outil interactif calculé dans le navigateur (3 outils au total).
Le site est très jeune : peu de pages, aucune ancienneté, aucun backlink connu.

## 3. SEO technique déjà en place

| Élément | État |
|---|---|
| `<title>` | `Titre — Gym League`, titre de 70 caractères max |
| Meta description | 120 à 160 caractères, unique par article (vérifié par le générateur) |
| Canonical | Oui, sur toutes les pages (y compris `/jeu/`) |
| Open Graph | title, description, url, type, locale, site_name, image (PNG, jamais SVG) |
| Twitter Cards | Non présentes (à ajouter) |
| JSON-LD | Organization, WebSite, Article, BreadcrumbList |
| sitemap.xml | Oui : accueil, 3 rubriques, 3 articles, pages, `/jeu/` ; `lastmod` renseigné |
| robots.txt | `Allow: /` + ligne Sitemap |
| Liens externes | `rel="nofollow noopener noreferrer"` ajouté automatiquement sur tous (sources comprises) |
| Images | alt obligatoire, width/height, couverture en SVG + PNG pour Open Graph |
| Structure | Au moins un `<h2>` par article, 300 mots minimum |
| Maillage interne | Bloc « même rubrique » (3 articles liés) et articles récents sur l'accueil |
| Hreflang | Non (site monolingue) |
| Données structurées FAQ, HowTo, SoftwareApplication | Non |
| Search Console / mesure d'audience | Inconnu : à confirmer par le propriétaire |

Contrainte : le corps d'article n'accepte qu'une liste fixe de balises HTML, sans script ni style. Toute modification SEO globale se fait dans les gabarits (`templates/layout.php`, `src/seo.php`), pas dans les articles.

## 4. Stratégie éditoriale

- `editorial/sujets.md` contient **30 idées d'articles** (10 par rubrique) avec intention de recherche, angle, mots-clés (le premier est le principal), format, audience, pistes de sources.
- Anti-cannibalisation : deux articles ne partagent ni la même question, ni 3 mots-clés, ni le même mot-clé principal.
- Rubriques équilibrées (écart max de 1 article) ; format et audience alternent.
- Un registre garde pour chaque article : intention, angle, audience, 5 à 8 mots-clés, ce que le lecteur apprend, sources.
- Seuls des domaines de sources fiables peuvent être liés (liste blanche).

Idées du backlog (titres de travail) :

| Rubrique | Idées |
|---|---|
| Musculation | Squat : jusqu'où descendre · Échec musculaire · Charges lourdes ou légères · Première séance en salle · Double progression · Musculation et femmes · Perdre moins de muscle avec l'âge · Cardio et muscu · Courbatures · Plateau |
| Fitness | 10 000 pas · Intensité modérée ou soutenue · Entraînement sans matériel · Étirements · Reprise après 50 ans · Débuter la course · Matériel petit budget · Sédentarité · Cycle menstruel · 20 min : intervalles ou continu |
| Nutrition | Déficit calorique · Estimer ses besoins · Boire pendant l'entraînement · Créatine · Entraînement à jeun · Protéines en poudre vs aliments · Fer · Végétarien et sportif · Alcool · Lire « riche en protéines » |

## 5. Ce que j'attends de ChatGPT

1. **Audit SEO** du site à partir de l'URL et de ce document : points forts, manques, priorités.
2. **Mots-clés** en français pour chacune des 30 idées : volume estimé, difficulté, intention, mot-clé principal conseillé.
3. **Ordre de publication** : quels articles en premier pour gagner vite de la visibilité (longue traîne, faible concurrence).
4. **Améliorations techniques** faisables dans le gabarit : Twitter Cards, schémas supplémentaires (FAQPage, HowTo, SoftwareApplication pour les outils et le jeu), maillage interne, performance (Core Web Vitals).
5. **Titres et meta descriptions** : propositions de 70 caractères max pour le titre, 120 à 160 pour la description.
6. **Plan de visibilité** réaliste pour un site neuf : Google Search Console, Bing Webmaster, partenariats, réseaux sociaux, liens entrants.
7. **Stratégie pour le jeu Bench Clicker** : comment l'utiliser pour faire monter le blog (liens croisés, page d'atterrissage, requêtes « jeu de musculation en ligne »).

## 6. Règles à respecter dans les propositions

- Français uniquement, ton clair et simple.
- Aucun chiffre de santé inventé : tout chiffre vient d'une source fiable citée.
- Pas de promesse médicale ni de conseil individuel.
- Aucune pratique risquée (achat de liens, texte caché, contenu dupliqué).
- Les changements techniques seront appliqués par Claude Code dans le dépôt : donne-les sous forme précise (fichier, balise, valeur attendue).

## 7. Questions possibles pour le propriétaire

- Search Console et un outil de mesure sont-ils installés ?
- Objectif chiffré (visiteurs par mois, articles par semaine) ?
- Budget éventuel (outils SEO, rédaction, liens) ?
- Comptes de réseaux sociaux existants (Instagram, TikTok) ?
