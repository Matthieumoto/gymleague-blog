---
name: seo-revue
description: Améliore un article de gymleague.fr à partir d'une liste de mots-clés brute (Semrush SEO Writing Assistant ou autre). Trie les faux positifs, intègre les vrais mots-clés sans remplissage, vérifie les alt et consigne la revue. À utiliser quand l'utilisateur colle des mots-clés, un score SEO ou demande d'optimiser un article existant.
---

# Revue SEO d'un article

Entrées : un article (`content/articles/<rubrique>/<slug>.html`) et des mots-clés bruts. Lis `editorial/charte.md` et l'article en entier avant de modifier quoi que ce soit.

## 1. Trier les mots-clés

Présente le tri dans un tableau (mot-clé, gardé ou écarté, raison) avant d'écrire.

Écarte :
- hors sujet, même si le chiffre colle (« lave linge 12 kg », « classe énergétique », « quantité de linge ») ;
- jargon anglais qui a un équivalent français courant (« add weight », « rep range », « working sets », « rep target », « add reps », « top of the rep »). Un nom de méthode (« dynamic double progression ») se garde s'il est défini ;
- expressions que l'article ne peut pas employer sans mentir ou tordre la phrase (« 18 ans », « prendre en charge » hors contexte).

## 2. Intégrer

- Vérifie d'abord ce qui est déjà présent : une occurrence naturelle suffit.
- Ajoute un mot-clé dans une phrase utile. Aucun paragraphe de remplissage, aucune liste de mots-clés.
- Une notion nouvelle demande une source lue (charte, « ne rien inventer »). Sans source, ne l'ajoute pas et dis pourquoi.
- Chiffres sourcés ou calculés, exemples inventés signalés comme tels, phrases courtes et actives.
- Ne modifie pas un tableau lié à un outil sans lancer `node --test tests/outils/*.test.mjs`.

## Lisibilité (obligatoire)

Tout le monde doit comprendre, même un lecteur peu à l'aise : une idée par phrase, mots courants, termes techniques expliqués, listes pour les énumérations. 15 mots par phrase en moyenne, 22 au plus ; 3 phrases et 55 mots au plus par paragraphe. Ne retire ni chiffre, ni source, ni nuance. Contrôle : `php tools/lisibilite.php <article>` doit annoncer 0 problème.

## 3. Images

- Chaque image a un `alt` qui dit ce qu'elle montre (15 caractères au moins, pas de nom de fichier). Le build le contrôle.
- Couverture : `image_alt` dans le front matter.
- Si le corps n'a aucune image et qu'un schéma aide à comprendre, ajoute un SVG dans `content/images/<slug>/` avec `<title>` et `<desc>`.

## 4. Vérifier et consigner

1. Mets `updated:` à la date du jour.
2. `php build.php --check`, `php tests/run.php`, `php build.php`.
3. Ajoute une section datée dans `editorial/revue-articles.md` : mots-clés ajoutés, écartés, images, lisibilité.
4. Ne déploie que si l'utilisateur l'a demandé, avec les règles de la section 5 de la tâche `gymleague-article` (envoi des seuls fichiers changés, manifeste fusionné, `php tools/indexnow.php --dry-run --site=blog` avant l'envoi réel).

Les pages `/muscles/`, `/exercices/` et `leaderboard.php` redirigent vers `app.gymleague.fr` : les idées Semrush sur ces URL ne concernent pas ce dépôt.
