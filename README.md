# Gym League : générateur de site statique

![Page d'accueil de gymleague.fr](docs/img/accueil.jpg)

Blog français servi sur https://gymleague.fr (nginx, envoi FTP, sans `.htaccess`).
PHP pur (8.4 minimum, testé en 8.5), aucune dépendance. Le site produit est 100 % HTML/CSS ; seule requête vers un tiers : la mesure d'audience Ahrefs (script `analytics.ahrefs.com`, sans cookie).

Le contenu est écrit par une tâche automatisée : il est traité comme **non fiable**. Le générateur est le seul garde-fou avant publication : tout écart est une erreur bloquante, rien n'est écrit tant qu'il en reste une.

## Ajouter un article

1. Créer `content/articles/<rubrique>/<slug>.html` (rubriques : voir `config.php` ; slug : `^[a-z0-9]+(?:-[a-z0-9]+)*$`).
2. Déposer ses images dans `content/images/<slug>/` (svg, webp, jpg, png ; à plat ; slug unique sur tout le site).
3. Écrire le front matter puis le corps HTML :

```
---
title: Titre de l'article
description: Entre 120 et 160 caractères pour la meta description.
date: 2026-12-08
updated: 2026-12-09
image: couverture.svg
image_alt: Description de l'image de couverture
---
<h2>Intertitre</h2>
<p>Corps en HTML…</p>
<ol class="sources"><li><a href="https://pubmed.ncbi.nlm.nih.gov/1/">Source</a></li>…</ol>
```

### Front matter

- Obligatoires : `title`, `description`, `date`, `image`, `image_alt`. Facultatif : `updated` (défaut : `date`). Toute autre clé est refusée.
- `title` : 70 caractères au plus. `description` : 120 à 160 caractères, **unique** entre articles.
- Guillemets : retirés seulement si une même paire entoure toute la valeur et que l'intérieur ne contient pas ce guillemet (`"Squat" vs "Deadlift"` reste intact).
- Texte brut : les entités `&…;` sont refusées (écrire le caractère). Un `&` isolé est admis.
- Dates : `date` et `updated` au plus égales à demain (horloge Europe/Paris), `updated` ≥ `date`.

### Règles propres aux articles

| Règle | Seuil (constante) |
|---|---|
| Mots hors balises | 300 minimum (`MIN_ARTICLE_WORDS`) |
| `<h2>` | 1 minimum (`MIN_ARTICLE_H2`) |
| `<ol class="sources">` : `<li>` contenant un lien http(s) | 2 minimum (`MIN_SOURCES`) |
| Liens externes | 20 maximum (`MAX_EXTERNAL_LINKS`), domaines soumis à la liste blanche (voir « Domaines externes ») |
| Fichier HTML | 2 Mo maximum, 20 000 balises maximum |

Textes provisoires bloquants, dans les articles **et** les pages : `[à compléter`, `todo` (aussi `t o d o`), `lorem`, `[source`, `xxx` (trois `x` ou plus, mot entier). Le texte est d'abord normalisé : balises et entités retirées, caractères invisibles supprimés (même politique que « Caractères cachés » ci-dessous), espaces réduits, casse ignorée (`TO<b></b>DO`, `T&#79;DO` et `TO<U+E0041>DO` sont donc détectés). Le drapeau `--allow-placeholders` les transforme en avertissements (aperçu local seulement).

### Corps HTML

- Balises admises : `p h2 h3 ul ol li strong em mark a figure img figcaption table thead tbody tr th td blockquote br`.
- Attributs admis : `a` (href, rel, title), `img` (src, alt non vide, width, height, loading, decoding), `th`/`td` (colspan, rowspan, scope), `ol` (`class="sources"`, start), `h2`/`h3` (id). Aucun `class` hors `<ol class="sources">`, aucun `on*`, aucun `javascript:`. `start`, `colspan`, `rowspan`, `width`, `height` : entiers (`^\d+$`).
- Parents imposés : `li` dans `ul`/`ol` ; `tr` dans `table`/`thead`/`tbody` ; `th`/`td` dans `tr` ; `figcaption` dans `figure`. Interdits : un bloc (`p h2 h3 ul ol figure table blockquote`) dans `p`, `a`, `strong`, `em`, `mark`, `h2`, `h3` ; `a` dans `a`.
- `id` : `^[a-z0-9-]+$`, unique dans le corps, jamais préfixé `gl-` (réservé aux gabarits : `gl-contenu`, `gl-meme-rubrique`…). Chaque `href="#x"` vise un `id` du corps.
- `<img src>` : nom de fichier seul, présent dans `content/images/<slug>/` (les images sont copiées à côté de `index.html`).
- `<a href>` : `https://…`, `mailto:`, `#ancre` ou chemin absolu du site (`/musculation/mon-slug/`, vérifié). Antislash et identifiants dans l'URL refusés.
- **Liens absolus vers gymleague.fr / www.gymleague.fr (http ou https) : refusés** (« utiliser le chemin /rubrique/slug/ »).
- Ajoutés automatiquement : `rel="nofollow noopener noreferrer"` sur **tous** les liens externes (jetons déjà présents conservés), conteneur défilant autour des tables.
- **Caractères cachés** : une seule politique (`HIDDEN_CHARACTER_PATTERN`, `src/util.php`), appliquée au corps, à toutes les métadonnées, au texte des liens et à la détection des textes provisoires. Sont refusés : les contrôles C0 et C1 (sauf tabulation, saut de ligne et retour chariot, dont `U+0085`), toute la catégorie Unicode « format » (`Cf` : largeur nulle et bidi `U+200B–U+200F`, `U+202A–U+202E`, `U+2060–U+2064`, `U+2066–U+2069`, `U+FEFF`, `U+00AD`, `U+061C`, `U+180E`, `U+FFF9–U+FFFB`, caractères d'étiquette `U+E0000–U+E007F`), l'usage privé et les points de code non attribués, les sélecteurs de variante (`U+FE00–U+FE0F`, `U+E0100–U+E01EF`), `U+2028`, `U+2029`, `U+034F`, `U+115F`, `U+1160`, `U+3164`, `U+FFA0` et `U+2800`. Les espaces insécables `U+00A0` et `U+202F` (avant `: ; ! ?` et dans « ») restent admis.
- **Balises fermantes** : toute balise fermante hors de la liste admise (`</div>`, `</span>`…) est refusée (« balise fermante </x> interdite »). Seul le `</div>` collé à un marqueur d'outil valide est consommé avec lui ; un `</div>` en trop, `</div >` compris, est une erreur.
- **Liens trompeurs** : un `<a>` dont le texte visible ressemble à une URL ou à un nom de domaine (`who.int`, `https://doi.org/…`) est refusé si ce domaine diffère de celui du `href` (le domaine du texte peut être le même, avec ou sans `www.`, ou un parent/sous-domaine).

### Outils interactifs

Un article peut afficher un outil « où en suis-je » (formulaire calculé dans le navigateur). Le contenu de l'article ne contient **que** un marqueur, jamais de script ni de style :

```
<div data-outil="proteines-par-jour"></div>
```

- Marqueur exact : `<div data-outil="ID"></div>`, vide, un seul attribut, guillemets doubles, placé entre deux blocs (pas dans un `<p>`, `<li>`, etc.). Tout autre `<div>`, attribut ou contenu est une erreur bloquante avec la ligne.
- `ID` doit figurer dans la liste blanche `outils` de `config.php` (identifiant => libellé). Un outil par identifiant au plus et 3 outils par article au plus. Les pages (`content/pages/`) n'en acceptent aucun.
- Chaque outil déclaré exige trois fichiers du projet (vérifiés avant toute écriture) : `templates/outils/ID.php` (formulaire, zone `aria-live`, `<noscript>`), `assets/outils/ID.js` (câblage DOM) et `assets/outils/lib/ID-calc.js` (calcul pur, testé par `node --test tests/outils/`). `assets/outils/outils.css`, `assets/outils/lib/commun.js` et `lib/dom.js` sont communs.
- Au rendu, le marqueur validé est remplacé par le gabarit (libellé échappé). La page charge alors `/assets/outils/outils.css` et `<script type="module" src="/assets/outils/ID.js">` ; une page sans outil ne charge ni l'un ni l'autre. Gabarit, script et style viennent uniquement de fichiers du projet. Le texte d'un marqueur placé dans un attribut ou un commentaire n'est jamais un outil.
- **Exception : outils à journal local** (`double-progression`, `suivi-developpe-couche`, liste `TOOL_IDS_JOURNAL` de `tests/outils_tests.php`). Ils gardent le journal de l'utilisateur dans `localStorage` (clé `gl-outil-<id>-v1`, relu et revalidé à chaque lecture, 500 entrées au plus), fabriquent leurs exports CSV et PDF dans le navigateur (`lib/export.js`, `lib/telechargement.js`, objet Blob local) et envoient seulement des événements d'usage anonymes à Ahrefs Analytics (`lib/mesure.js`, `AhrefsAnalytics.sendEvent(nom)`, jamais de valeur saisie). Leur gabarit remplace la mention ci-dessous par « Ton journal reste dans ce navigateur… Rien n'est envoyé… sans aucune valeur saisie ». Événements à créer dans le tableau de bord Ahrefs (Tracked events > Custom event) : `outil_double_progression_utilise`, `outil_double_progression_enregistre`, `outil_suivi_developpe_couche_serie_ajoutee`, `outil_suivi_developpe_couche_export_csv`, `outil_suivi_developpe_couche_export_pdf`.
- Les scripts n'appellent aucun réseau, n'utilisent ni stockage, ni `eval`, ni `innerHTML` (valeurs saisies insérées avec `textContent`). Chaque outil affiche « Calcul fait dans ton navigateur : rien n'est envoyé ni enregistré. » et ses sources.
- `assets/` est maintenant copié récursivement (sous-dossiers compris) dans `dist/` et listé dans `manifest.json`. Seules les extensions `css`, `js`, `svg`, `png`, `webp`, `ico` et `woff2` (minuscules, sensible à la casse) sont publiées : tout autre fichier est une erreur bloquante qui le nomme (`ALLOWED_ASSET_EXTENSIONS`). Si un en-tête `Content-Security-Policy` est ajouté plus tard sur les pages, prévoir `script-src 'self'`.
- Les tests Node comparent les constantes des outils aux tableaux des articles : modifier un tableau sans modifier l'outil fait échouer `node --test tests/outils/`.

### FAQ de fin d'article

Tout article non sponsorisé se termine, avant les sources, par `<h2 id="faq">Questions fréquentes</h2>` suivi de 3 à 6 paires `<h3>` (question terminée par « ? », 120 caractères au plus, sans doublon) et réponse (15 à 120 mots). Le build refuse l'article sinon (`src/faq.php`) et publie le JSON-LD `FAQPage`. Un article sponsorisé peut l'omettre ; s'il la contient, elle est validée.

### Commentaires

Chaque article affiche un espace de commentaires (`templates/article.php`, `assets/commentaires.js` et `.css`). Le serveur est dans `server/api-commentaires/` (PHP pur, stockage dans `data.php` gardé par `exit`, jamais versionné ni écrasé) : liens refusés, anti-robots, commentaires suspects mis en attente, page de modération `admin.php` (mot de passe dans `admin-secret.php`, jamais versionné), file d'actions `actions.php`. Procédure complète : `editorial/commentaires.md`. À l'envoi FTP : ne jamais écraser `data.php`, `actions.php`, `admin-secret.php` en ligne.

### Domaines externes

Tout lien externe (corps **et** `<ol class="sources">`, articles **et** pages) vers un domaine absent de `trusted_source_domains` **et** de `reviewed_domains` (`config.php`) est une **erreur bloquante** (code 1).

- Comparaison exacte ou en sous-domaine (`fr.who.int` pour `who.int`), insensible à la casse, point final ignoré. `who.int.evil.example` ou `notwho.int` ne passent pas.
- `reviewed_domains` : liste (vide par défaut) des domaines qu'un humain a relus et approuvés. C'est la seule façon d'autoriser une nouvelle source en production.
- Hôtes non ASCII (IDN, homographes comme un « о » cyrillique) : toujours refusés. Un nom de domaine international s'écrit en punycode (`xn--…`) dans le lien **et** dans `reviewed_domains`.
- Hôtes illisibles ou invalides (`https:///x`, `%`, `_`) : toujours des erreurs.
- Règle de chemin par domaine (`DOMAIN_PATH_RULES`, `src/domain_policy.php`) : `doi.org` (sous-domaines compris) n'accepte que `/10.XXXX/identifiant` (`^/10\.\d{4,9}/\S+$`, sans segment `.` ni `..`). Tout autre chemin (`/`, `/api/…`, `/help`) est une erreur pour chaque lien, jamais rétrogradée par `--allow-untrusted-domains`. `data.gouv.fr` n'est plus un domaine de confiance (à relire puis ajouter à `reviewed_domains` si un article le cite).
- `--allow-untrusted-domains` rétrograde seulement les domaines non listés en un avertissement par fichier (aperçu local) ; les hôtes non ASCII, illisibles ou invalides restent des erreurs.

### Images

- Dossier à plat, aucun lien symbolique.
- **SVG** (500 Ko max, UTF-8 sans BOM) : analysé par DOM (`LIBXML_NONET`, sans `LIBXML_NOENT`), DOCTYPE/ENTITY refusés. Liste blanche d'éléments (nom local **et** espace de noms SVG) : `svg g path rect circle ellipse line polyline polygon text tspan defs linearGradient stop clipPath title desc style`. Liste blanche d'attributs (géométrie, `viewBox`, `fill`, `stroke*`, `font-*`, `aria-*`, `class` = `[a-z0-9 _-]+`, `id`, `clip-path`, `transform`…) ; `href`/`xlink:href` seulement `#fragment` ; `url()` seulement `url(#id)` ; ni `&`, ni antislash, ni `javascript:` dans les valeurs. Un seul `<style>` au plus, caractères `[\sa-zA-Z0-9#.,:;{}()%>*_-]`, `@media (prefers-color-scheme: dark)` seul `@` admis, ni `url`, `import`, `expression`.
- **png / jpg / webp** (2 Mo max, 4000 px max par côté, 4000×4000 pixels au plus) : octets magiques cohérents avec l'extension et en-tête lisible par `getimagesizefromstring`, puis nettoyage selon le chemin actif :
  - **GD disponible** (`function_exists('imagecreatefromstring')`) : l'image est décodée puis **réencodée** (PNG, JPEG qualité 90, WebP qualité 90). Le fichier publié est un fichier neuf de mêmes dimensions, sans métadonnées, commentaires ni octets en trop (un WebP animé ne garde que sa première image). Un fichier que GD ne décode pas est refusé.
  - **GD absent** : contrôle strict de la structure, fichier publié tel quel. PNG : chunks et CRC valides, `IDAT` présent, fin exacte à `IEND`, et seuls les chunks `IHDR`, `PLTE`, `tRNS`, `IDAT`, `IEND`, `gAMA`, `sRGB` et `pHYs` sont admis (`tEXt`, `iTXt`, `zTXt`, `eXIf`, `iCCP` et tout autre chunk sont refusés). JPEG : segments valides, `SOS` présent, fin exacte à `EOI` (`FFD9`), aucun octet après. WebP : taille RIFF + 8 égale à la taille du fichier, chunks cohérents. Tout fichier contenant `<html`, `<script`, `<!doctype` ou `<svg` (casse ignorée) est refusé, ainsi qu'un JPEG ou WebP de taille implausible pour ses dimensions.
  - Seules les images **référencées** par l'article sont copiées dans `dist/` : couverture (`image`), `<img src>` du corps et équivalent `og:image`. Les autres fichiers du dossier d'images sont ignorés avec un avertissement (ils restent contrôlés comme les autres).
- **Couverture** (`image`) : ratio 16/9 à 1 % près (`viewBox` d'un SVG, dimensions réelles d'un raster).
- `og:image` et l'`image` du JSON-LD n'utilisent jamais un SVG : si la couverture est un SVG, un raster de même nom de base (`couverture.png`, `.jpg` ou `.webp`) est utilisé s'il existe ; sinon les deux champs sont omis, avec un avertissement.

Les pages (`content/pages/*.html`) n'ont que `title` (≤ 70 caractères) et `description` (120 à 160 caractères, comme les articles). Seules les pages dont le slug figure dans `footer_pages` (`config.php`) sont admises : `a-propos` et `mentions-legales` sont obligatoires (liées dans le pied de page), toute autre page est une erreur. Mêmes plafonds de liens externes (20) et même politique de domaines que les articles ; **aucun lien externe** sur `mentions-legales` (`LEGAL_PAGE_SLUGS`).

`assets/style.css` et `assets/favicon.svg` sont obligatoires, et `assets/` ne peut contenir que les extensions `css`, `js`, `svg`, `png`, `webp`, `ico` et `woff2` ; les chemins `/assets/…` que les liens peuvent viser viennent des fichiers réellement présents (sous-dossiers compris).

## Dossier static/

`static/` contient des fichiers faits main, publiés **tels quels** : chaque fichier est copié octet pour octet au même chemin relatif dans `dist/` (`static/jeu/index.html` devient `dist/jeu/index.html`) et listé dans `manifest.json`. Aujourd'hui : le jeu « Bench Clicker » (`static/jeu/`, servi sur `/jeu/`, avec three.js en local dans `static/jeu/vendor/three/`).

**Confiance.** Le HTML, le CSS et le JS de `static/` sont du code de confiance, écrit dans ce projet : ils ne sont **pas** soumis aux règles de validation des articles (balises et attributs admis, liens externes, textes provisoires, caractères cachés, etc.). Seul le dossier est verrouillé, par les garde-fous ci-dessous. Ne jamais y déposer du contenu produit par la tâche automatisée.

Garde-fous (chacun est une erreur bloquante qui nomme le fichier ; rien n'est écrit tant qu'il en reste une) :

| Règle | Détail |
|---|---|
| Liens symboliques | refusés, fichiers et dossiers, à toute profondeur (racine `static/` comprise) |
| Entrées cachées | tout nom qui commence par `.` est refusé (`.DS_Store`, `.git`, `.env`) : les supprimer avant de construire |
| Extensions | liste blanche en minuscules, `ALLOWED_STATIC_EXTENSIONS` (`src/static_files.php`) : `html`, `css`, `js`, `mjs`, `json`, `svg`, `png`, `webp`, `jpg`, `mp3`, `ogg`, `wav`, `txt`, `woff2`, `glb`. Tout autre fichier, sans extension ou en majuscules compris, est refusé |
| Tailles | 5 Mo par fichier (`MAX_STATIC_FILE_BYTES`) et 30 Mo au total (`MAX_STATIC_TOTAL_BYTES`) |
| Chemins | mêmes contrôles que la sortie (`assert_safe_relative_path`) : relatif, sans `..`, sans segment vide, sans caractère de contrôle |
| Collisions | un chemin de `static/` ne peut pas avoir comme premier segment un nom produit par le générateur : accueil (`index.html`), rubriques, pages, `assets/`, `sitemap.xml`, `robots.txt`, `llms.txt`, `manifest.json`, `404` |

`static/` absent ou vide : rien n'est copié, ce n'est pas une erreur.

- **llms.txt** : généré à chaque build (résumé du site, articles, rubriques, pages, dossiers de `static/`) ; ne pas l'écrire à la main.
- **Sitemap** : une entrée par dossier de premier niveau de `static/` qui contient un `index.html` (ici `/jeu/`), après les pages. Les fichiers isolés et les sous-dossiers plus profonds n'y figurent pas.
- **En-tête** : un lien « Jouer » (`/jeu/`) termine la navigation, en haut à droite de toutes les pages, uniquement si la sortie contient `jeu/index.html` (le gabarit `templates/layout.php` reçoit `$hasGame`). Le site ne renvoie donc jamais vers une page absente.
- Les pages du jeu portent leur propre `<head>` : elles n'utilisent pas le gabarit du site.

## Construire

```
php build.php                         # régénère dist/ de façon atomique
php build.php --check                 # valide le contenu sans rien écrire
php build.php --check --allow-placeholders
```

Code de sortie 0 (succès), 1 (contenu invalide : `fichier | champ | raison` pour chaque erreur, rien n'est écrit), 2 (erreur d'exécution ou d'usage). Les avertissements vont sur la sortie d'erreur sans bloquer.

Options :

| Option | Effet |
|---|---|
| `--check` | valide sans écrire |
| `--allow-placeholders` | tolère les textes provisoires (avertissements) |
| `--allow-untrusted-domains` | rétrograde en avertissements les liens vers un domaine hors `trusted_source_domains` et `reviewed_domains` (aperçu local) |
| `--content=DIR` | dossier de contenu (défaut : `content/`) ; un lien symbolique est refusé |
| `--out=DIR` | par défaut `<projet>/dist`. Sinon uniquement sous `<projet>/tests/.tmp/` ou sous le dossier temporaire système ; tout autre dossier est refusé, ainsi qu'un lien symbolique |

### Sûreté de l'écriture

1. Le site est écrit dans le dossier frère `<out>.new`, puis vérifié contre `manifest.json` (fichiers, tailles, sha1).
2. Échange par `rename` : ancien site → `<out>.old`, nouveau → `<out>`, puis `<out>.old` est supprimé. Si quoi que ce soit échoue avant l'échange, l'ancien site reste intact et `<out>.new` est retiré. (Il subsiste une fenêtre de quelques microsecondes entre les deux `rename`, PHP n'offrant pas d'échange atomique.)
3. Un dossier de sortie non vide n'est remplacé que s'il contient le marqueur `.gymleague-build`, écrit à chaque build. Premier build sur un `dist/` existant sans marqueur : le supprimer à la main, ou y créer un fichier `.gymleague-build`.
4. Liens symboliques refusés partout dans `content/`, `assets/` et `static/` ; le `realpath` de chaque fichier lu doit rester sous le dossier de contenu.

`dist/manifest.json` liste chaque fichier à déployer (chemin relatif, `sha1`, `size`) pour les envois FTP incrémentaux ; il ne se liste pas lui-même et ignore le marqueur `.gymleague-build` (à ne pas envoyer). Déployer le contenu de `dist/` à la racine du site.

## Déploiement (FTP) et nginx

**À exclure de l'envoi FTP** : `.gymleague-build` (marqueur de sécurité du dossier de sortie) et `manifest.json` (liste des fichiers pour les envois incrémentaux : utile en local, inutile en ligne). Rien d'autre ne doit être exposé (ni `content/`, ni `src/`, ni `tests/`) : n'envoyer que le contenu de `dist/`.

**En-têtes nginx recommandés** (le site n'a pas de `.htaccess`) :

```nginx
add_header X-Content-Type-Options "nosniff" always;   # X-Content-Type-Options: nosniff

# Les SVG sont servis comme des images : jamais de script ni de navigation depuis un SVG ouvert directement.
location ~* \.svg$ {
    add_header X-Content-Type-Options "nosniff" always;
    add_header Content-Security-Policy "default-src 'none'; style-src 'unsafe-inline'; sandbox" always;
}
```

Attention : dans nginx, un `add_header` dans un bloc `location` remplace ceux du niveau supérieur, d'où la répétition de `X-Content-Type-Options` dans le bloc `*.svg`. Valeur de la CSP pour les SVG : `default-src 'none'; style-src 'unsafe-inline'; sandbox`.

## Tester

```
php tests/run.php              # code 0 si tout passe
node --test tests/outils/      # calculs des outils et cohérence avec les tableaux des articles
```

Tests unitaires et d'intégration (build des fixtures de `tests/fixtures/` dans `tests/.tmp/`), de sécurité (SVG, liens symboliques, images, dossier de sortie) et de qualité (dates, structure, couverture, liens). Les essais de fichiers malveillants se font dans `tests/.tmp/` ou le dossier temporaire système et sont nettoyés. Pas de mesure de couverture sans xdebug ou pcov.

## Accueil et blog

- L'accueil (`templates/home.php`) et `/blog/` (`templates/blog.php`, paginé par `blog_page_size`) sont générés par le build ; leur CSS est `assets/accueil.css`.
- La liste d'outils de l'accueil vient de `config.php` (`outils`) : un outil apparaît dès qu'un article porte son marqueur ; sans article, le build avertit.
- Ajouter un outil : déclarer l'identifiant dans `config.php`, créer son gabarit, son script et son module de calcul, puis le placer dans un article.
