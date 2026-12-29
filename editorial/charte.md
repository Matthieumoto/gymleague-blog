# Charte éditoriale Gym League

À lire en entier avant chaque article. Objectif : chaque article apprend quelque chose de précis au lecteur et ne ressemble pas aux précédents.

## 1. La mémoire éditoriale

| Fichier | Rôle |
|---|---|
| `editorial/registre.json` | Un objet par article publié. Liste JSON (tableau à la racine). |
| `editorial/sujets.md` | Backlog d'idées (M01…, F01…, N01…), avec statut. |
| `editorial/questions.md` | Questions réelles des lecteurs (Google), rattachées aux idées du backlog. |
| `editorial/revue-articles.md` | Revue des articles existants : améliorations à traiter par des tâches de mise à jour. |
| `tests/editorial_tests.php` | Vérifie le registre et le backlog (`php tests/run.php`). |

Champs d'une entrée du registre (tous obligatoires, `outil` vaut `null` sans outil) :

| Champ | Contenu |
|---|---|
| `slug`, `rubrique`, `titre`, `date` | Identiques au fichier de l'article (dossier, titre et `date` du front matter). |
| `intention` | La question du lecteur, en une phrase. Unique dans le registre. |
| `angle` | Ce qui rend l'article différent des autres. |
| `audience` | À qui il s'adresse (débutant, femmes, plus de 40 ans, petit budget, maison…). |
| `mots_cles` | 5 à 8 expressions de recherche. **La première est le mot-clé principal.** |
| `ce_que_le_lecteur_apprend` | 3 à 5 faits ou chiffres concrets, présents dans l'article et vérifiables. |
| `format` | `guide chiffré`, `comparatif`, `mythe vs preuve`, `technique`, `programme`, `méthode pas à pas`, `checklist`, `FAQ sourcée` ou `calculateur`. |
| `outil` | Identifiant de `config.php` (clé `outils`) ou `null`. Doit correspondre au marqueur `data-outil` de l'article. |
| `sources` | Domaines des liens de la liste `<ol class="sources">`, sans `www.`. |

## 2. Avant de choisir un sujet

1. Lire `registre.json` et `sujets.md` (et `revue-articles.md` : une amélioration prioritaire passe avant un nouvel article si le propriétaire l'a demandé).
2. Choisir de préférence une idée `à faire` du backlog. Hors backlog, écrire dans `work/<slug>/plan.md` pourquoi, et appliquer les mêmes règles.
3. **Refuser le sujet** (ou changer d'angle) si l'une de ces conditions est vraie par rapport à un article du registre :
   - même question : même sujet principal **et** même décision ou même population ;
   - 3 mots-clés normalisés (minuscules, sans accents ni ponctuation) en commun, ou le mot-clé principal de l'un est un mot-clé de l'autre ;
   - plus d'un apprentissage reformule un apprentissage existant.
   Un chiffre déjà expliqué dans un article se cite par un lien interne `/rubrique/slug/`, il ne s'explique pas deux fois.
4. **Construire la musculation d'abord** (règle en vigueur depuis le 2026-12-29, elle remplace l'équilibre strict entre rubriques) : sur trois articles consécutifs du registre, deux sont en musculation et un en fitness ou en nutrition (alterner ces deux-là). Si les deux derniers articles sont en musculation, écrire dans la moins fournie des deux autres.
   **File prioritaire en musculation**, dans cet ordre, en sautant les idées déjà faites : M11, M02, M10, M03, M12, M04, M09. Ensuite, les idées sur la force et la progression.
   **Pas de concurrence avec les pages `/muscles/`** : aucun article ne vise « muscler ses <muscle> », « exercices <muscle> » ou « séance <muscle> ». Ces recherches appartiennent aux pages `/muscles/<muscle>/`. De même, aucun article ne vise le nom seul d'un exercice (« squat », « tirage vertical ») ni son exécution ou ses erreurs : c'est le rôle des fiches `/exercices/<exercice>/`. Une question précise (profondeur, charge par niveau, comparaison) reste un bon sujet d'article.
4 bis. **Faire tourner** : ne pas reprendre le format ou l'audience de l'article publié juste avant ; viser un format et une audience absents des trois derniers articles du registre.
5. Si le sujet dépend d'un outil à créer ou d'un domaine hors liste (voir `sujets.md`), publier sans l'outil ou choisir une autre idée.

## 3. Valeur pour le lecteur : liste bloquante

Un article qui échoue à un seul point ne se publie pas. Cocher chaque point dans `work/<slug>/plan.md`.

| # | Point |
|---|---|
| 1 | Le premier paragraphe répond à la question, avec le chiffre ou la réponse. |
| 2 | 3 à 5 apprentissages concrets sont écrits dans `plan.md` **avant** la rédaction, puis recopiés dans le registre à la publication. Chacun se retrouve dans l'article. |
| 3 | Au moins un élément pratique : tableau chiffré, méthode pas à pas, exemple calculé, ou outil existant. |
| 4 | Chaque chiffre porte sa source dans le texte ou la liste des sources. Un chiffre lu seulement sur un site relais n'est pas publié comme chiffre de la source primaire (voir point 8). |
| 5 | Une section dit ce que les preuves ne montrent pas (échantillon, durée, population, sources déclaratives). |
| 6 | Aucun remplissage : pas de paragraphe qui reformule le précédent, pas de conseil générique du type « écoute ton corps » sans chiffre ni source. |
| 7 | Une section « Que faire concrètement » : actions, quantités, ordre, pour au moins un profil nommé. |
| 8 | `sources.md` indique pour chaque chiffre s'il a été lu dans la source primaire ou relayé. Un chiffre relayé et non recoupé est retiré ou signalé dans l'article. |
| 9 | 3 liens internes vers des articles existants, dans le corps du texte (voir « Maillage interne » ci-dessous). |
| 10 | Au moins 2 titres `<h2>` ou `<h3>` sont des questions réelles de lecteurs (`editorial/questions.md`, ou, à défaut, les sous-questions relevées dans `seo.md`, formulées comme un lecteur les tape). La première phrase sous chacun répond directement. |
| 11 | Une section FAQ en fin d'article, juste avant « Sources » : voir « FAQ de fin d'article » ci-dessous. Le build la refuse si elle manque ou si elle est mal formée. |

### Maillage interne (point 9)

- Avant de rédiger, lire tout `editorial/registre.json` (titres, intentions, rubriques, mots-clés, apprentissages).
- Choisir les **3 articles existants les plus proches** du sujet : même groupe thématique, prérequis, suite logique ou outil complémentaire.
- En plus de ces 3 liens, placer 1 lien vers la page `/muscles/<muscle>/` la plus utile au lecteur (ou `/muscles/`). Si l'article cite un exercice qui a sa fiche, lier `/exercices/<exercice>/` à la première mention. En nutrition, seulement si elle aide vraiment.
- Placer les 3 liens dans des phrases du corps (jamais un bloc de liens en bas de page), au format `/rubrique/slug/`, avec des ancres descriptives différentes.
- Noter dans `work/<slug>/plan.md`, avant la rédaction, les 3 URL et la raison de chacune.

### FAQ de fin d'article (point 11)

Chaque article de la rédaction se termine, avant `<h2>Sources</h2>`, par :

```
<h2 id="faq">Questions fréquentes</h2>
<h3>Question formulée comme un lecteur la tape ?</h3>
<p>Réponse directe, 15 à 120 mots.</p>
```

- 3 à 6 questions, chacune en `<h3>` terminé par « ? » (120 caractères au plus), sans doublon.
- Chaque réponse tient dans un seul `<p>` (ou une courte liste) et ne contient que des faits déjà présents dans l'article, avec leurs chiffres et leurs sources. Aucun fait nouveau, aucun remplissage : reprendre les vraies questions de `questions.md`, sans recopier un intertitre existant mot pour mot.
- Le build en tire le JSON-LD `FAQPage`. Les articles sponsorisés peuvent l'omettre.
- Chaque article reçoit aussi automatiquement un espace de commentaires : rien à écrire dans le corps.

## 4. Circuit de rédaction

Le dépôt montre ce circuit dans `work/<slug>/` : ne pas le changer sans demande.

1. **Recherche** : `sources.md` (sources lues, chiffres, calculs, incertitudes).
2. **Plan** : `plan.md` (réponse courte, structure, tableaux, schémas, apprentissages, 3 liens internes et leur raison, liste de contrôle de la section 3).
3. **Rédaction en anglais** : `en.md`.
4. **Passage `/unslop`** : `en-clean.md` et le rapport `scan.json`.
5. **Traduction en français** (FAQ de fin d'article comprise) : `content/articles/<rubrique>/<slug>.html`, images dans `content/images/<slug>/`.
6. **Contrôle des tics d'IA en français** : aucun script ni rapport de cette étape n'existe dans le dépôt. Tant qu'elle n'est pas définie par le propriétaire, noter dans `plan.md` ce qui a été relu et comment.
7. **Vérifications** : `php build.php --check`, puis `php tests/run.php` (tous verts) et `node --test tests/outils/` si un tableau lié à un outil a changé.

Contraintes du générateur (détail dans `README.md`) :

- Liens externes uniquement vers `trusted_source_domains` de `config.php` ; un autre domaine bloque le build. Ne pas modifier `config.php`, `src/`, `assets/`, `templates/`, `content/pages/`, `tests/jeu`, `tests/outils`. Si `php build.php --check` échoue uniquement à cause de `content/pages/` (mentions légales, À propos), ne pas y toucher : ne rien publier et le signaler au propriétaire, qui doit fournir les informations légales.
- Outil : seulement `<div data-outil="ID"></div>` avec un `ID` de `config.php`, entre deux blocs. Aucun script ni style dans l'article.
- Liens internes en chemin absolu du site (`/musculation/mon-slug/`), jamais d'URL complète vers gymleague.fr.
- Titre de 60 caractères au plus ; description unique de 120 à 155 caractères ; au moins 2 sources avec lien ; `date` au plus égale à demain.

## 5. Garde-fous de contenu

- Aucun conseil médical individuel. Pour une pathologie, un médicament, une grossesse ou un dosage sanguin, dire de demander l'avis d'un professionnel.
- Ne rien inventer : pas de chiffre, de nom d'étude ou de citation qui ne soit pas lu dans une source ouverte pendant la recherche. Une idée de `sujets.md` n'est pas une source.
- Preuves minces : l'écrire dans l'article, ou abandonner le sujet (règles d'arrêt dans `sujets.md`). Ne pas combler le vide avec des conseils génériques.
- Un seul article par exécution.
- Chaque image a un `alt` qui décrit ce qu'elle montre (15 caractères au moins, jamais un nom de fichier). Le build refuse le reste.
- Les articles commandés par un annonceur (`sponsorise: oui`) suivent la section 7, pas le circuit ci-dessus. Une tâche automatique n'en crée jamais.

## 6. Après la publication

1. Ajouter l'entrée à la fin de `editorial/registre.json` (JSON valide, tous les champs).
2. Dans `sujets.md`, passer l'idée traitée à `- **Statut** : fait (slug, AAAA-MM-JJ)`.
3. Ajouter **une** nouvelle idée au backlog (mêmes champs, identifiant suivant de sa rubrique, `à faire`), vérifiée contre la règle de chevauchement, pour garder au moins 30 idées `à faire`.
4. Relancer `php tests/run.php` : un article sans entrée, une entrée incohérente ou un backlog sous 30 idées fait échouer les tests.

## 7. Articles sponsorisés (commandes Linkavista)

Un article payé par un annonceur se reconnaît à la ligne `sponsorise: oui` dans son front matter. Jamais de `sponsorise` sur un article de la rédaction, jamais d'article payé sans elle.

| Règle | Article sponsorisé |
|---|---|
| Mention « Article sponsorisé » visible sur la page | ajoutée par le build |
| Liens externes | ajoutés en `rel="sponsored nofollow noopener noreferrer"` ; domaines libres, sauf hôtes illisibles ou non ASCII |
| Sources (2 minimum) | non exigées |
| `registre.json`, `sujets.md`, rotation des rubriques, maillage 3 liens | non concernés |
| Titre, description, couverture, `alt`, HTML autorisé | comme tout article |

Le propriétaire relit le texte et ouvre chaque lien avant de publier.
