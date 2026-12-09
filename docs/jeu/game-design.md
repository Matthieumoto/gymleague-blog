# Bench Clicker : conception du jeu

Document de référence du rythme et des règles. Le simulateur `tools/simulate-jeu.mjs` rejoue ces règles avec les vrais modules du jeu : les tableaux de la section « Rythme prouvé » en sortent tels quels.

## Principes

| Principe | Règle |
|---|---|
| Durée | environ 26 h (joueur typique, simulateur) pour arriver au Panthéon (chapitre 10), puis une suite sans fin (« Records du monde ») |
| Aucune perte | les kg ne se perdent jamais, ni en absence, ni onglet masqué ; le lieu, les records et les rivaux ne reculent jamais |
| Identité visuelle | même direction artistique que le blog : clair, pilules, lignes fines, un accent orange, mouvements discrets |
| Garde-fous | aucun argent réel dans le jeu, aucune minuterie truquée, aucun compte à rebours poussant à jouer, rappel « Pause ? » après 2 h continues |
| Contenu | tout est original (noms, textes, sons synthétisés) ; le genre « simulateur » n'est repris que dans ses mécaniques |

## Économie

- Une rep rapporte `poids de la barre × multiplicateur`. Le multiplicateur est le produit des améliorations de gains, des muscles, du bonus de trophées, du bonus de succès et d'un éventuel droit « Boost ×2 ».
- Le coût du niveau n est `arrondi(coût de base × croissance^n)`.
- Production de base : 1 rep toutes les 5 s sans coach (0,2 rep/s), plus les reps du coach et de l'académie, multipliées par « Récupération ».
- Chaque amélioration multiplicative est plafonnée (45 niveaux), ce qui limite le potentiel d'une saison ; la croissance à long terme vient des trophées (Rebirth) et de « Entraînement continu » (sans limite, très faible gain par niveau, aucun mur).
- Barre : 20 kg + 5 kg par niveau de disques, 520 kg au maximum (100 niveaux). Au-delà, la scène change la matière des disques (paliers) au lieu d'en ajouter.
- Physique : 27 niveaux de muscles, 3 niveaux par stade, stades 0 à 9 (`scene.setBuild`). Équipement : 5 niveaux, un accessoire visible chacun dans l'ordre chaussures, magnésie, bandes, ceinture, bandeau (`scene.setGear`).
- Chaque amélioration se débloque à un chapitre précis (carte grisée avec « Se débloque au chapitre N » avant).

### Améliorations

| Amélioration | Chapitre | Effet par niveau | Coût de base | Croissance | Niveaux max | Rebirth |
|---|---|---|---|---|---|---|
| Disques | 1 | +5 kg sur la barre | 40 | ×1.35 | 100 | remise à 0 |
| Coach | 1 | +0.5 rep/s auto | 120 | ×1.35 | 100 | remise à 0 |
| Pré-workout | 1 | gains ×1.04 | 600 | ×1.4 | 45 | remise à 0 |
| Muscles | 2 | +8 % de gains | 6,00 k | ×1.4 | 27 | conservée |
| Nutrition | 2 | gains ×1.04 | 1,50 M | ×1.4 | 45 | remise à 0 |
| Récupération | 3 | +5 % de reps auto | 50,0 M | ×1.4 | 45 | remise à 0 |
| Équipement | 3 | gains ×1.3, +1 % de critique | 250 k | ×4 | 5 | conservée |
| Kiné | 4 | gains ×1.04 | 250 M | ×1.4 | 45 | conservée |
| Sponsor | 5 | gains ×1.05 | 6,00 Md | ×1.4 | 45 | conservée |
| Salle ouverte la nuit | 3 | +1 h de plafond d'absence | 200 k | ×2.4 | 6 | conservée |
| Entraînement continu | 4 | gains ×1.002 | 100 M | ×1.012 | illimité | remise à 0 |
| Académie | 6 | +5 rep/s auto | 100 Md | ×1.4 | 40 | remise à 0 |
| Analyse vidéo | 7 | gains ×1.05 | 3,00 Bn | ×1.4 | 45 | conservée |

### Chapitres

| # | Lieu | kg à vie requis |
|---|---|---|
| 1 | Garage | 0 |
| 2 | Salle de quartier | 1,70 M |
| 3 | Club municipal | 76,0 M |
| 4 | Salle premium | 9,00 Md |
| 5 | Centre de performance | 280 Md |
| 6 | Compétition régionale | 1,90 Bn |
| 7 | Championnat national | 32,0 Bn |
| 8 | Championnat d'Europe | 3,00 Bd |
| 9 | Championnat du monde | 4,50 Tn |
| 10 | Panthéon | 70,0 Tn |

### Rangs

| Rang | Seuil (kg à vie) |
|---|---|
| Untrained | 0 |
| Novice | 250 |
| Bronze | 2,00 k |
| Argent | 16,0 k |
| Or | 128 k |
| Platine | 1,02 M |
| Diamant | 8,19 M |
| Légende | 65,5 M |
| Mythe | 2,10 Md |
| Titan | 67,1 Md |
| Colosse | 2,15 Bn |
| Olympien | 68,7 Bn |
| Immortel | 2,20 Bd |
| Demi-dieu | 70,4 Bd |
| Divinité | 2,25 Tn |
| Éternel | 72,1 Tn |

### Succès

45 succès, chacun donne +1 / +2 / +3 % de gains permanents (conservés par le Rebirth) et +0,1 % de chance de critique. Bonus total maximal : +66 % de gains.

| Succès | Condition | Bonus |
|---|---|---|
| Première rep | Faire 1 rep au total | +1 % |
| Série marathon | Faire 1000 reps au total | +1 % |
| Habitué | Faire 10,0 k reps au total | +1 % |
| Machine | Faire 100 k reps au total | +2 % |
| Infatigable | Faire 1,00 M reps au total | +2 % |
| Main leste | Pousser 500 fois toi-même | +1 % |
| Poignet d'acier | Pousser 5000 fois toi-même | +1 % |
| Doigts de fer | Pousser 50,0 k fois toi-même | +2 % |
| Cent kilos | Charger la barre à 100 kg | +1 % |
| Costaud | Charger la barre à 300 kg | +1 % |
| Barre pleine | Charger la barre à 520 kg | +2 % |
| Une tonne | Soulever 1000 kg au total | +1 % |
| Poids de la tour Eiffel | Soulever 10,0 M kg au total | +1 % |
| Poids de la Grande Pyramide | Soulever 6,00 Md kg au total | +1 % |
| Un milliard de tonnes | Soulever 1,00 Bn kg au total | +2 % |
| Montagne de fonte | Soulever 1,00 Tn kg au total | +2 % |
| Premier coach | Atteindre le niveau 1 en Coach | +1 % |
| Plein d'énergie | Atteindre le niveau 20 en Pré-workout | +1 % |
| Colosse | Atteindre le niveau 27 en Muscles | +2 % |
| De pied en cap | Atteindre le niveau 5 en Équipement | +2 % |
| Directeur d'académie | Atteindre le niveau 10 en Académie | +1 % |
| Salle premium | Atteindre le chapitre 4 | +1 % |
| Favori national | Atteindre le chapitre 7 | +1 % |
| Entré au Panthéon | Atteindre le chapitre 10 | +3 % |
| Record du monde | Battre 1 record du monde | +2 % |
| Habitué des records | Battre 25 records du monde | +2 % |
| Renaissance | Faire 1 Rebirth | +1 % |
| Phénix | Faire 15 Rebirths | +2 % |
| Éternel recommencement | Faire 50 Rebirths | +3 % |
| Coup de foudre | Réussir 1 critiques | +1 % |
| Pluie de critiques | Réussir 1000 critiques | +2 % |
| Plaque dorée | Attraper 1 plaque dorée | +1 % |
| Chasseur d'or | Attraper 25 plaques dorées | +2 % |
| Chasseur de quêtes | Terminer 10 quêtes | +1 % |
| Une heure de fonte | Jouer 60 minutes | +1 % |
| Dix heures de fonte | Jouer 600 minutes | +1 % |
| Résident du Panthéon | Jouer 3000 minutes | +3 % |
| Dans la course | Dépasser 5 rivaux | +1 % |
| Mi-parcours | Dépasser 10 rivaux | +1 % |
| Numéro 1 | Dépasser 20 rivaux | +2 % |
| Premier physique | Atteindre le niveau 9 en Muscles | +1 % |
| Bien reposé | Atteindre le niveau 20 en Récupération | +1 % |
| Toujours plus | Atteindre le niveau 100 en Entraînement continu | +1 % |
| Salle ouverte la nuit | Atteindre le niveau 6 en Salle ouverte la nuit | +1 % |
| Un million de tonnes de fonte | Soulever 1,00 Bd kg au total | +2 % |

### Rivaux (PNJ)

Gaston Gainage (1,30 k), Mamie Fonte (78,5 k), Bob Biceps (5,32 M), Léa Levier (24,3 M), Capitaine Disque (318 M), Tonton Tractopelle (2,15 Md), Docteur Magnésie (25,2 Md), Sergent Sueur (99,8 Md), Ninja Haltère (497 Md), Baron Barre (1,07 Bn), Zoé Zénith (4,43 Bn), Titan Tupperware (13,7 Bn), Lady Lingot (125 Bn), Maître Marteau (768 Bn), Pépé Pompes (26,9 Bd), Roméo Raclette (502 Bd), Colonel Chrome (10,3 Tn), Impératrice Fonte (30,7 Tn), Vulcain Vitesse (905 Tn), Le Grand Sigma (27,5 Td).

## Histoire, records et rivaux

- Chapitre = lieu de la scène (10 lieux, contrat dans `docs/jeu/contrat-scene.md`). Il se déduit des kg à vie ; la valeur retenue est un maximum, donc elle ne recule jamais, même après un Rebirth.
- Chaque chapitre a un récit de 2 à 3 phrases, affiché en toast à l'arrivée, avec une bannière et `celebrate('chapter')`. Le bouton « Journal » rouvre tous les récits des lieux atteints, puis les derniers records.
- Après le Panthéon : « Records du monde » n° 1, 2, 3… sans limite. Le record n demande `2e20 × n^2,2` kg à vie. La phrase d'histoire de chaque record est générée de façon déterministe (le même numéro donne toujours la même phrase).
- 20 rivaux fictifs « Rivaux (PNJ) » à scores fixes, répartis sur tout le parcours. La bannière « TU AS DÉPASSÉ <nom> ! » apparaît à chaque dépassement (une seule bannière si plusieurs d'un coup). Le classement est dans le bouton « Rivaux ». Ce ne sont jamais de vrais joueurs.

## Rebirth

| Élément | Règle |
|---|---|
| Trophées | `plancher(racine cubique(kg à vie / 1e10))` au total ; un Rebirth donne la différence avec les trophées déjà possédés |
| Bonus | +25 % de gains par trophée, permanent |
| Proposé si | au moins 1 trophée à gagner et un bonus qui augmente d'au moins 25 % |
| Remis à zéro | kg, et les améliorations non conservées (disques, coach, pré-workout, nutrition, récupération, entraînement continu, académie) |
| Conservé | lieux, records, rivaux, succès, quêtes, physique, équipement, kiné, sponsor, analyse vidéo, salle ouverte la nuit, trophées, achats |
| Interface | bouton lumineux avec aperçu « +N trophées → production ×M », boîte de confirmation qui liste ce qui est gardé et perdu, `celebrate('rebirth')`, flash blanc, compteur de trophées qui défile, grand toast, compteur et bonus dans l'en-tête |

Premier Rebirth tentant vers 1 h 30 à 2 h ; ensuite un Rebirth toutes les 1 à 3 h pendant la partie principale.

## Jus : critiques, combo, plaque dorée

| Mécanique | Règle |
|---|---|
| Critique | 5 % de base (+1 % par niveau d'équipement, +0,1 % par succès, 25 % au maximum), gain ×5, mot « CRITIQUE ! », son plus aigu, `celebrate('crit')` |
| Combo | jauge +0,1 par poussée manuelle, retombe de façon exponentielle (1,2 par seconde) ; paliers à 0,1 / 0,25 / 0,45 / 0,7 / 0,9 donnant ×1,1 / ×1,25 / ×1,5 / ×1,75 / ×2 ; les mots grossissent et se réchauffent (blanc, jaune, orange) ; `celebrate('combo', puissance)` à la montée d'un palier |
| Plaque dorée | apparaît toutes les 2 à 4 min de jeu, reste 8 s ; au clic : 40 % production ×7 pendant 30 s, 30 % cadeau de 5 min de production, 30 % frénésie de critiques 12 s ; `celebrate('golden')` |
| Nombres flottants | « +1 234 kg » au-dessus de la bouche, taille et teinte selon le gain |
| Sons | synthétisés (pièce, arpège, whoosh + accord, étincelle), 3 voix au maximum, mode muet respecté |
| Reps automatiques | jamais de critique ni de combo ; poussée visible au plus toutes les 1,5 s, « HUSS » du coach au plus toutes les 4 s (volume 0,22), encouragement au plus toutes les 6 s, rien pendant ou juste après une poussée manuelle |

Tout mouvement se réduit avec `prefers-reduced-motion`.

## Quêtes, roue, cadeau du jour

- 3 quêtes actives, remplacées dès qu'elles sont finies. Les objectifs s'adaptent à la vitesse mesurée du joueur (reps par minute, poussées par minute, critiques, achats sur les 6 dernières minutes) pour durer 3 à 8 min à tout stade ; tant que la mesure est trop courte, des valeurs par défaut plausibles servent. Récompense : 40 à 120 s de production ou 10 s de frénésie (volontairement plus petite que la durée de la quête, sinon trois quêtes en parallèle multiplieraient le revenu). Les quêtes sont dans la sauvegarde.
- Roue gratuite toutes les 4 h de temps réellement joué (jamais de minuterie truquée) : 7 segments (1, 2, 5 ou 10 min de production, production ×7 pendant 30 s, frénésie).
- Cadeau du jour : première visite de la journée, 2 min de production par jour de série (7 jours au plus). Une série brisée repart à 1, sans aucune punition.

## Absence

| Règle | Valeur |
|---|---|
| Production | la production de base plus le coach continuent, à 100 % d'efficacité (aucune décote cachée) |
| Plafond | 8 h au départ, +1 h par niveau de « Salle ouverte la nuit » (6 niveaux), +2 h / +3 h / +3 h / +2 h aux Rebirths 1 / 5 / 15 / 40, 24 h au maximum |
| Onglet masqué ou page restaurée | le temps écoulé est appliqué d'un coup au retour (`visibilitychange`, `pageshow`) ; une image gelée de plus de 3 s est traitée de la même façon |
| Retour | boîte « Pendant ton absence, il a poussé X reps : +Y kg » (compteurs qui défilent, durée, plafond), bouton « Ramasser » avec `celebrate('golden')` |
| Sécurité | les gains sont appliqués dès le chargement : fermer la boîte sans cliquer ne fait rien perdre ; une horloge qui recule ne donne rien |

Le temps d'absence ne compte pas dans le temps de jeu (roue de 4 h, succès de durée).

## Sauvegarde v2

Clé `gl-clicker-v2`. La version 1 (`gl-clicker-v1`) est lue à défaut, jamais réécrite, pour qu'un ancien code en cache ne puisse pas écraser la v2. Migration v0 → v1 → v2 : les kg sont conservés, le lieu se déduit des kg à vie. Chaque champ est validé (types, bornes, identifiants connus, quêtes, échantillons) ; une sauvegarde illisible donne une partie neuve, sans exception, et une version future est refusée proprement.

## Monétisation (côté navigateur seulement, désactivée par défaut)

`js/monetization.js` : `{ ads: { enabled: false, client: '' }, shop: { enabled: false, endpoint: '' } }`.

| Élément | Règle |
|---|---|
| Publicités récompensées | API « H5 Games Ad Placement » de Google (`adBreak` / `adConfig`, type `reward`). Le script n'est chargé que si `ads.enabled` et un identifiant `ca-pub-…` valide sont fournis ; sinon aucune requête tierce |
| Emplacements | « Doubler les gains d'absence » (via `offerAwayBonus`), « Production ×2 pendant 10 min », « Un tour de roue gratuit » |
| Récompense | accordée seulement quand l'API signale que la pub a été vue (`adViewed`) ; offre masquée si les pubs sont désactivées, non chargées ou en échec (nouvel essai possible au bout de 90 s) |
| Boutique | boîte « Boutique », bouton masqué tant que `shop.enabled` est faux ou que l'adresse n'est pas en https. Objets fixes : Pack de départ (2,99 €, 30 min de production, une seule fois), Boost ×2 permanent (4,99 €), +4 h de plafond hors ligne (1,99 €). Jamais de lot aléatoire contre de l'argent |
| `startPurchase(itemId)` | valide l'objet, construit l'adresse de paiement `endpoint?item=…&player=…` et l'ouvre ; aucun code de paiement |
| `applyEntitlements(liste)` | n'accepte que des identifiants connus, idempotent (le Pack de départ ne rapporte qu'une fois) |
| Ton | aucun « achète maintenant », aucun compte à rebours, rien visant les enfants |

### Ce que le serveur devra fournir plus tard

1. Un **lien de paiement par objet** (page hébergée par le prestataire) accessible à `shop.endpoint`, qui accepte `item` et `player` (identifiant anonyme aléatoire de 32 caractères hexadécimaux créé dans le navigateur, sans donnée personnelle).
2. Un **webhook du prestataire de paiement**, vérifié par signature, qui enregistre côté serveur « ce joueur possède cet objet » : le navigateur n'est jamais cru sur parole.
3. Une **route de droits** : `GET shop.endpoint?player=<id>` répond `{ "entitlements": ["boost2x", ...] }` ; le jeu la lit au démarrage et au retour d'un onglet masqué et applique les droits par `applyEntitlements`.
4. Les mentions légales, conditions de vente, rétractation numérique et TVA relèvent du site marchand ; côté pubs, l'inscription de l'éditeur et le consentement requis par la régie.

## Interface

Light uniquement, mêmes jetons que `assets/style.css` (fond #ffffff, surface #f5f5f7, texte #1d1d1f, accent #ff6a13, rayon 18 px, polices système). Quantité d'achat ×1 / ×10 / ×100 en contrôle segmenté (toast « Disques : +10 niveaux »). Les mots HUSS et les nombres restent blancs avec un contour sombre, uniquement par-dessus la scène 3D (`--sc-word`, `--sc-word-stroke`).


## Rythme prouvé (simulateur)

Joueur typique : jeu ouvert, 3 poussées par seconde, achats au meilleur retour sur investissement, plaques dorées attrapées, Rebirth dès que le bonus de trophées est multiplié par au moins 1,25. Joueur passif : aucune poussée, le coach seul. Commande : `node tools/simulate-jeu.mjs` (graine fixe, résultats reproductibles).

Politique : {"rebirthRatio":1.25,"clicksPerSecond":3,"roiClicks":4.5}

## Joueur typique (3 poussées/s, plaques dorées attrapées), 450 h max
| Chapitre | Lieu | Atteint à | kg à vie |
|---|---|---|---|
| 1 | Garage | 0 min | 0.0e+0 |
| 2 | Salle de quartier | 3 min | 1.7e+6 |
| 3 | Club municipal | 21 min | 7.6e+7 |
| 4 | Salle premium | 1 h 32 | 9.0e+9 |
| 5 | Centre de performance | 6 h 00 | 2.8e+11 |
| 6 | Compétition régionale | 11 h 36 | 1.9e+12 |
| 7 | Championnat national | 19 h 52 | 3.2e+13 |
| 8 | Championnat d'Europe | 29 h 02 | 3.0e+15 |
| 9 | Championnat du monde | 38 h 28 | 4.5e+18 |
| 10 | Panthéon | 47 h 33 | 7.0e+19 |

- Premier Rebirth : 1 h 36 ; Rebirths : 37 ; intervalle moyen : 10 h 05 (min 36 min, max 92 h 35).
- Records du monde : 19 ; #1 à 54 h 11, #2 à 72 h 26, #5 à 131 h 45, #10 à 240 h 33 ; intervalle 18 h 15 (début) → 22 h 38 (fin).
- Plus longue attente sans achat ni déblocage : 1 h 01 (à partir de 363 h 55).
- Fin de simulation : 450 h 00, 42 succès, 7718 quêtes.

## Joueur passif (0 poussée, le coach seul), 600 h max
| Chapitre | Lieu | Atteint à | kg à vie |
|---|---|---|---|
| 1 | Garage | 0 min | 0.0e+0 |
| 2 | Salle de quartier | 10 min | 1.7e+6 |
| 3 | Club municipal | 56 min | 7.6e+7 |
| 4 | Salle premium | 4 h 01 | 9.0e+9 |
| 5 | Centre de performance | 16 h 04 | 2.8e+11 |
| 6 | Compétition régionale | 30 h 02 | 1.9e+12 |
| 7 | Championnat national | 49 h 38 | 3.2e+13 |
| 8 | Championnat d'Europe | 72 h 24 | 3.0e+15 |
| 9 | Championnat du monde | 94 h 18 | 4.5e+18 |
| 10 | Panthéon | 116 h 55 | 7.0e+19 |

- Premier Rebirth : 4 h 11 ; Rebirths : 35 ; intervalle moyen : 13 h 58 (min 1 h 38, max 109 h 09).
- Records du monde : 10 ; #1 à 132 h 38, #2 à 175 h 47, #5 à 315 h 06, #10 à 563 h 03 ; intervalle 43 h 08 (début) → 48 h 35 (fin).
- Plus longue attente sans achat ni déblocage : 1 h 11 (à partir de 119 h 16).
- Fin de simulation : 600 h 00, 34 succès, 8 quêtes.

### Lecture

| Objectif | Résultat typique |
|---|---|
| Chapitre 2 entre 2 et 5 min | 3 min |
| Chapitre 3 entre 15 et 30 min | 21 min |
| Panthéon entre 45 et 55 h | 47 h 33 |
| Premier Rebirth entre 1 h 30 et 3 h | 1 h 36 |
| Pas de zone morte de plus de 45 min avant le Panthéon | 31 min au plus |
| Records sans fin, intervalle qui grandit lentement | 18 h puis 23 h entre deux records à 450 h |
| Joueur passif | environ 2,5 fois plus lent : viable, jamais bloqué |

### Écarts assumés

- La récompense d'une quête vaut 40 à 120 s de production, pas 5 à 15 min : trois quêtes en parallèle auraient sinon doublé le revenu.
- Passé le Panthéon, les Rebirths s'espacent (plusieurs dizaines d'heures vers 400 h) : la croissance des trophées est polynomiale. Les records, eux, restent un but régulier.
- La plus longue attente sans achat, avant le Panthéon, est de 31 min ; au-delà de 300 h elle atteint environ 1 h.
- Le simulateur n'actionne ni la roue, ni le cadeau du jour, ni les pubs (effet inférieur à 1 %) ; les quêtes y tournent avec leurs récompenses.

## Changements récents

- Clic : vaut au moins 8 % de la production par seconde ; combo jusqu'à ×5 (paliers ×1,5 / ×2 / ×2,5 / ×3,5 / ×5).
- Coach : ×1,25 aux niveaux 10, 25 et 40.
- Roue : premier tour offert, puis un tour toutes les 30 min de jeu ; 8 segments dont un jackpot de 2 h de production.
