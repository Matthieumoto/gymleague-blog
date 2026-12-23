# J3a : rénovation de la salle, contrat technique

Rédigé le 22/12/2026, sur la base 275b60c. Ce document dit **qui code quoi, avec quelles signatures**. Deux personnes travaillent en parallèle : **A** (données, simulation, missions, serveur) et **B** (gestes, rendu, outils, sons, photo). Une dernière étape, l'**intégration**, branche le tout. Les règles de jeu D1 à D9 viennent de la session principale et ne se rediscutent pas ici.

Repères : plan = `sim/plan.js` (x vers la droite, z s'éloigne de la façade, y vertical, mètres). Rendu = (x, y, −z). Modèle `.glb` = avant vers −z.

## 0. Ce qui a été essayé avant d'écrire

Copie jetable du jeu : `/private/tmp/claude-501/s/220769054276/scratchpad/renovation/contrat/` (`copie/`, différences dans `prototype.diff`, scripts et images à côté). À lire, pas à recopier tel quel.

| Essai | Résultat | Script |
|---|---|---|
| Logique de A (zones, étapes, visée, machines) | 879 tests sur 879 une fois les 22 tests du §4.4 adaptés ; 386, 344, 218 et 235 € inchangés | `echecs.sh` |
| Zones atteignables, chemin, portée | 15 sur 15 ; 99,8 à 100 % de chaque surface atteignable, points d'appui exacts | `atteinte.mjs`, `guide.mjs` |
| Durée totale (marche comprise) | rapide 145 s, normal 173 s, lent 217 s | `duree.mjs` |
| Boîtes des pièces sur les vrais `.glb` | aucune boîte vide, aucun chevauchement, toutes à portée | `verif-pieces.mjs` |
| Poussière du sol et des machines dans les matières | 0 appel de dessin en plus ; +0,2 à +0,4 ms en médiane (salle entière sale, 14 machines) ; rien de mesurable en Basse logicielle | `poussiere.mjs`, `machines.mjs`, `cout.mjs` |
| Drap du miroir pendu et décloué | beau, 3 600 points, 150 ms de pose, 2,5 ms par image pendant le geste | `draps.mjs`, `tissu.mjs` |
| Miroir masqué sous son drap | 4,6 → 1,9 ms par image devant lui | `draps.mjs` |
| Bras du héros tenant un outil | propre, 1 021 triangles par bras, aucun fichier | `main.mjs`, `main2.mjs` |
| Photo avant / après hors écran | 153 ms, JPEG de 340 Ko | `photo3.mjs`, `photo-essai.jpg` |

## 1. Les zones (liste fermée, `data/renov.js`)

15 zones. `rect` : ce que le joueur frotte et ce que le pourcentage compte. `areas` : ce qui est montré sale, jusqu'aux murs ; le reste se dissout quand la zone se termine. `stand` : point d'appui des flèches, robots et tests. `sec` : durée du mode assisté.

| Identifiant | Genre, outil | Nom affiché | Géométrie | Aire montrée | Appui (x, z) | s |
|---|---|---|---|---|---|---|
| `sheet_counter` | drap | le comptoir | boîte x 3,22–3,98, z 1,12–3,28, y 0–1,50 | | 4,75 ; 2,20 | 1,6 |
| `sheet_mirror` | drap | le miroir | boîte x 4,30–10,90, z 9,86–10, y 0,20–2,45 | | 7,60 ; 8,85 | 1,6 |
| `sheet_kiosk` | drap | la borne | boîte x 7,27–7,73, z 0,67–1,13, y 0–1,30 | | 7,50 ; 1,90 | 1,6 |
| `web_1` | toile, balai | le coin du fond, à gauche | point 0,30 ; 3,50 ; 9,70 (x, y, z) | rayon 0,45 | 1,35 ; 8,65 | 0,8 |
| `web_2` | toile, balai | le coin du fond, à droite | 11,70 ; 3,50 ; 9,70 | 0,45 | 10,65 ; 8,65 | 0,8 |
| `web_3` | toile, balai | le coin près de la réserve | 0,30 ; 3,50 ; 4,60 | 0,45 | 1,35 ; 5,65 | 0,8 |
| `web_4` | toile, balai | le coin de la vitrine | 11,70 ; 3,50 ; 0,30 | 0,45 | 10,65 ; 1,35 | 0,8 |
| `web_5` | toile, balai | le luminaire du milieu | 4,62 ; 3,60 ; 5,00 | 0,45 | 4,60 ; 6,40 | 0,8 |
| `web_6` | toile, balai | le luminaire de droite | 10,38 ; 3,60 ; 5,00 | 0,45 | 9,10 ; 5,60 | 0,8 |
| `glass_left` | vitre, chiffon | la vitrine de gauche | plan z = 0 : x 3,45–4,95, y 0,45–2,25 (2,7 m²) | x 2,20–5, y 0,10–3,80 | 4,30 ; 0,85 | 9 |
| `glass_right` | vitre, chiffon | la vitrine de droite | x 9,40–11,95, y 0,45–2,25 (4,6 m²) | x 7–8,65 et 9,35–12, y 0,10–3,80 | 10,65 ; 0,85 | 14 |
| `floor_desk` | sol, balai | le sol de l'accueil | x 3,95–5, z 0,30–4,30 (4,2 m²) | x 3,30–5, z 0–4,30 | 4,60 ; 2,30 | 6 |
| `floor_entry` | sol, balai | le sol de l'entrée | x 5–11,70, z 0,30–4,30 (26,8 m²) | x 5–12, z 0–4,30 | 8,20 ; 2,60 | 20 |
| `floor_left` | sol, balai | le sol, à gauche | x 0,30–6, z 4,60–9,70 (29,1 m²) | x 0–6, z 4,30–10 | 3,10 ; 7,10 | 20 |
| `floor_right` | sol, balai | le sol, à droite | x 6–11,70, z 4,30–9,70 (30,8 m²) | x 6–12, z 4,30–10 | 8,90 ; 7,00 | 20 |

Forme figée d'une zone : `{ id, kind: 'sheet' | 'web' | 'glass' | 'floor', tool: 'broom' | 'cloth' | null, name, sec, stand: { x, z } }`, plus `box` (drap), `point: { x, y, z }` et `r` (toile), ou `rect` et `areas: [rectangles]` (sol : x, z ; vitre : x, y).

- Le passage du personnel, le bureau et la réserve ne sont pas sales : la poussière s'arrête au comptoir et au portillon.
- Aucune zone ne recouvre le comptoir (x ≤ 3,90) ni une machine : la salle est vide tant que Q01 n'est pas finie. Le pied de la borne est dans `floor_entry` ; il cache 0,2 % du sol, sans effet au seuil de 97 %.
- **Portée** de l'œil au point touché : balai 3,3 m (2,7 au départ, trop court : il fallait baisser la tête de 38°), chiffon et drap 2 m. Balai déjà en mouvement, regard jusqu'à 1,4 fois plus loin : il va au bout de sa portée. **Rayon du trait** : balai 0,55 m, chiffon 0,22 m ; plein sur 80 % du rayon, bord doux ensuite.
- **Seuil** : 97 %, puis la zone passe seule à 100. Drap et toile : 0 ou 100 seulement.

Autres exports du fichier : `ZONE_IDS`, `ZONE_BY_ID`, `ZONE_DONE = 97`, `isBinary(zone)`, `REACH_OF`, `STROKE_R = { broom: 0.55, cloth: 0.22 }`, `DIRT_CLEAN = 0.15`, `RENOV_TEXT` (messages du §3.3), et `MARKS`, pour le rendu seulement : traces plus claires dans la poussière là où étaient les machines, comme le dit Marc à l'appel. `MARKS` (x, z, largeur, profondeur) : 3,2 ; 6,6 ; 1,3 ; 1,3 · 8,9 ; 6,9 ; 0,9 ; 2,1 · 10,4 ; 6,9 ; 0,9 ; 2,1 · 8,6 ; 2,7 ; 0,6 ; 1,1.

## 2. Les pièces des machines (`data/pieces.js`)

Boîtes en mètres, repère du modèle : x vers la gauche de qui lui fait face, y vertical, avant = −z. « ± » : la même boîte des deux côtés. L'ordre du tableau est l'ordre conseillé. Part d'une pièce = ses secondes ÷ total de la machine. Outil : chiffon, sauf le couloir de portage (balai).

| Machine | Pièce | Nom affiché | s | x | y | z |
|---|---|---|---|---|---|---|
| `bench` | `seat` | l'assise | 2,5 | −0,17 à 0,17 | 0,37 à 0,50 | −0,61 à 0,65 |
| | `bar` | la barre | 2 | −0,54 à 0,54 | 0,92 à 1,04 | −0,44 à −0,31 |
| | `plates` | les disques | 2 | ± 0,65 à 0,96 | 0,73 à 1,22 | −0,62 à −0,13 |
| | `posts` | les montants | 2 | ± 0,545 à 0,645 | 0 à 1,10 | −0,66 à −0,03 |
| `dumbbell_rack` | `top` | les haltères du haut | 2,5 | −0,56 à 0,56 | 0,60 à 0,87 | −0,10 à 0,26 |
| | `low` | les haltères du bas | 2,5 | −0,56 à 0,56 | 0,22 à 0,50 | −0,24 à 0,14 |
| | `frame` | les montants | 1,5 | ± 0,56 à 0,61 | 0 à 0,87 | −0,26 à 0,26 |
| `kettlebell_rack` | `top` | les kettlebells du haut | 2,5 | −0,43 à 0,43 | 0,54 à 0,86 | −0,22 à 0,23 |
| | `low` | les kettlebells du bas | 2,5 | −0,43 à 0,43 | 0,12 à 0,52 | −0,23 à 0,20 |
| | `frame` | les montants | 1,5 | ± 0,435 à 0,51 | 0 à 0,73 | −0,26 à 0,26 |
| `carry_lane` | `start` | le début du couloir | 2 | −0,50 à 0,50 | 0 à 0,03 | −2 à −0,67 |
| | `middle` | le milieu du couloir | 2 | −0,50 à 0,50 | 0 à 0,03 | −0,67 à 0,67 |
| | `end` | le fond du couloir | 2 | −0,50 à 0,50 | 0 à 0,03 | 0,67 à 2 |
| `treadmill` | `console` | la console | 2 | −0,47 à 0,47 | 1,13 à 1,50 | −0,78 à −0,44 |
| | `rails` | les mains courantes | 1,5 | ± 0,32 à 0,47 | 0,88 à 1,12 | −0,44 à 0,06 |
| | `belt` | la bande | 3 | −0,41 à 0,41 | 0,15 à 0,31 | −0,72 à 1,06 |
| | `hood` | le capot | 1,5 | −0,45 à 0,45 | 0 à 0,45 | −1,06 à −0,73 |
| `bike_upright` | `saddle` | la selle | 2 | −0,13 à 0,13 | 0,86 à 1 | 0,16 à 0,51 |
| | `bars` | le guidon | 1,5 | −0,28 à 0,28 | 1,04 à 1,20 | −0,43 à −0,04 |
| | `console` | la console | 1,5 | −0,14 à 0,14 | 1,20 à 1,37 | −0,50 à −0,32 |
| | `frame` | le cadre et les pédales | 2,5 | −0,30 à 0,30 | 0 à 0,84 | −0,56 à 0,56 |
| `pec_fly` | `seat` | l'assise et le dossier | 2,5 | −0,20 à 0,20 | 0,40 à 1,38 | −0,48 à 0,07 |
| | `arms` | les bras | 2,5 | ± 0,21 à 0,57 | 0,93 à 1,84 | −0,36 à −0,03 |
| | `stack` | la pile de poids | 2 | −0,36 à 0,36 | 0,10 à 1,95 | 0,38 à 0,68 |
| | `base` | le pied | 1,5 | −0,36 à 0,36 | 0 à 0,38 | −0,68 à 0,36 |
| `lat_pulldown` | `seat` | l'assise | 2 | −0,20 à 0,20 | 0,40 à 0,52 | −0,36 à 0,10 |
| | `pads` | les boudins | 1,5 | −0,32 à 0,32 | 0,64 à 0,80 | −0,52 à −0,35 |
| | `handles` | les poignées | 2 | ± 0,29 à 0,76 | 1,24 à 1,93 | −0,43 à 0,33 |
| | `plates` | les disques | 2 | ± 0,55 à 0,78 | 1,07 à 1,53 | 0,34 à 0,78 |
| `leg_curl` | `seat` | l'assise | 2 | −0,22 à 0,22 | 0,48 à 0,63 | 0,08 à 0,39 |
| | `back` | le dossier | 2 | −0,21 à 0,21 | 0,65 à 1,29 | 0,40 à 0,66 |
| | `pads` | les boudins (deux boîtes) | 1,5 | −0,24 à 0,25 ; −0,24 à 0,24 | 0,47 à 0,64 ; 0,74 à 0,96 | −0,62 à −0,45 ; −0,10 à 0,07 |
| | `arm` | le bras et le disque | 2 | 0,26 à 0,50 | 0,13 à 0,72 | −0,57 à 0,18 |
| `lockers` | `door_1` à `door_4` | la porte 1 à 4 | 1,5 | porte n : 1 − 0,5 n + 0,01 à 1 − 0,5 n + 0,49 | 0,10 à 1,90 | −0,27 à −0,20 |
| `wc` | `door` | la porte | 2,5 | −0,71 à 0,01 | 0,13 à 2 | −0,82 à −0,70 |
| | `sink` | le lavabo | 2 | 0,18 à 0,74 | 0,50 à 1 | 0,32 à 0,77 |
| | `mirror` | le miroir | 1,5 | 0,21 à 0,71 | 1,10 à 1,82 | 0,71 à 0,79 |
| | `tiles` | le carrelage | 2 | 0,02 à 0,80 | 0 à 0,06 | −0,80 à 0,80 |

Forme : `PIECES[def] = { tool: 'cloth' | 'broom', pieces: [{ id, name, sec, boxes: [{ x0, x1, y0, y1, z0, z1 }] }] }`. Une machine demande 6 à 8,5 s. Ce qu'aucune boîte ne couvre (longerons, dos) devient propre avec la dernière pièce.

Plan → modèle, `rot` de 0 à 3 : avec `[fx, fz] = rotVec(rot)`, `dx = x − it.x`, `dz = z − it.z`, on a `mx = dx·fz − dz·fx`, `my = y`, `mz = −(dx·fx + dz·fz)`.

## 3. État, façade et règles (A)

### 3.1 Sauvegarde

`renov: { v: 1, zones: { <15 identifiants>: entier 0 à 100 } }` (251 octets). `createState()` le crée avec toutes les zones à 0 (`freshRenov()` dans `sim/state.js`). `OPTIONAL_BLOCKS.renov` reste `null` : la migration v1 → v2 et les parties d'avant gardent `null`, donc une salle propre. Rien d'autre n'est sauvegardé : ni masque, ni avancement d'une machine, ni photo.

### 3.2 Commandes de la façade (`game.js`)

| Appel | Retour | Notes |
|---|---|---|
| `renov()` | `{ active, clean, left, zones: [{ id, kind, tool, name, percent }] }` | lecture. `active` faux si `renov` est null ; alors tout est à 100 |
| `cleanZone(id, percent)` | `{ ok, percent, done, left }` ou refus | une fois par **geste terminé**, jamais par image |
| `wipe(itemId, { going })` | `{ ok, code, message, dirt, shown, tool, pieces: [{ id, name, sec, part, done }], next }` | lecture. `shown` : saleté à montrer sur les pièces non finies. `going: true` : geste commencé |
| `wipePiece(itemId, pieceId)` | `{ ok, dirt, done, left }` ou refus | une fois par pièce finie. Pièce déjà finie : `noop: true` |
| `photoReady()` | booléen | `renov` non null et tout à 100 |
| `devCleanAll()` | `{ ok }` | développement seulement, **sans aucun évènement** |
| `interactAt(id, pos)` | `{ ok, open: 'renov', id }`, `{ ok, open: 'wipe', id }` | nouveaux écrans possibles ; machine propre : `open: 'item'` comme avant ; sale mais prise : `{ ok: false, code, message }` |

- Aucun évènement : chaque commande rend `done` et `left`, et cela suffit à l'affichage. (`ZoneCleaned`, `RoomCleaned` et `ItemWiped`, prévus ici, n'avaient aucun lecteur : retirés.)
- `canInteract(id)` : lecture ; l'action existe et serait acceptée maintenant. Sert aux gestes tenus de la cabine WC (`HELD_ACTIONS` : `clean_wc`, `clean_sink`, `leak_clean`).
- `run(fn, kind = 'cmd')` : un pourcentage partiel et une pièce qui n'est pas la dernière notifient `'soft'` (envoi groupé), une fin notifie `'cmd'` (envoi immédiat). `app.js` n'a rien à changer pour cela.
- Fichier de règles : `sim/cleaning.js`, fonctions pures sur l'état : `zonePercent`, `zonesLeft(state, kind)`, `roomIsClean`, `cleanZone`, `wipeView`, `wipePiece`, `cleanEverything` (muet).
- Visée (`sim/reach.js`) : chaque zone qui reste est une cible `{ id, kind: 'renov', label, shape, reach }`. `aimAt` et `interactAt` lisent `t.reach ?? REACH`. Le drap (boîte un peu plus grande que l'objet) passe devant le comptoir et la borne.

### 3.3 Règles exactes

| Cas | Code | Message |
|---|---|---|
| Zone, pièce ou machine inconnue, pourcentage non fini | `unknown` | Rien à nettoyer ici. |
| `renov` null | `none` | La salle est déjà propre. |
| Zone à 100, ou machine sous 0,15 sans travail commencé | `clean` | C'est déjà propre. |
| Machine utilisée (`occ`), ou casiers avec quelqu'un devant | `busy` | Quelqu'un s'en sert. Attends qu'il ait fini. |
| File (`queue`) ou réservation en cours, avant de commencer | `reserved` | Quelqu'un l'attend. Reviens juste après. |
| Cabine fermée ou qui fuit | `closed` | La cabine est fermée. |
| Cabine avant l'étape « Nettoie les WC » de Q03 | `first_water` | Nettoie d'abord la cuvette et le lavabo. |

1. `cleanZone` arrondit vers le bas, ne baisse jamais, passe à 100 dès 97. Drap et toile : toute valeur sous 100 compte pour 0. Une valeur inférieure à l'actuelle est acceptée sans effet.
2. Le nettoyage marche avant comme après le courant, avant l'ouverture, pendant la soirée et rideau baissé. L'horloge n'est pas touchée.
3. Machine : au premier geste, la saleté de départ est retenue (`base`). Une pièce finie retire `base × part`, arrondi à 4 décimales ; la dernière met `it.dirt` à 0.
4. Le travail commencé est gardé en mémoire par la façade (`game.wipes`), tant que `it.dirt` n'a pas bougé. Une machine utilisée depuis repart avec toutes ses pièces à faire et sa saleté du moment.
5. Sous 0,15, rien à faire, **sauf** si un travail est commencé : la dernière pièce doit rester faisable.
6. Geste commencé : seul un client qui s'installe (`occ`) l'arrête. Un client en route ne l'arrête pas.
7. Casiers : « pris » seulement si un visiteur de ce module est en `to_locker`, `dressing` ou `to_locker_back`.
8. Aucun tirage (`state.rng`), aucun argent, aucune statistique. La propreté des **zones** n'entre dans aucun calcul ; seule `it.dirt`, déjà comptée, agit sur les clients.

### 3.4 Serveur (`includes/games_tycoon_renov.php`, nouveau)

| Règle | Refus |
|---|---|
| `renov` : absent, null, ou exactement `{ v: 1, zones }` avec les 15 clés, ni plus ni moins, valeurs entières de 0 à 100 | 400 `renov` |
| Drap ou toile : 0 ou 100 | 400 `renov` |
| Création : objet obligatoire, toutes les zones à 0 | 400 `new_game` |
| Écriture : null (ou absent) reste null, objet reste objet | 422 `renov_switch` |
| Écriture : aucune zone ne baisse | 422 `renov_regression` |

- Constante `GL_TYCOON_RENOV_ZONES` : identifiant → true si 0 ou 100 seulement. Fonctions : `gl_games_tycoon_renov(mixed $r): ?array` (valide, renvoie les zones), `gl_games_tycoon_renov_fresh(array $s): void`, `gl_games_tycoon_renov_delta(array $old, array $new): void`.
- Branchements : `'renov'` sort de `GL_TYCOON_V2_INERT` ; appels dans `gl_games_validate_tycoon_v2`, `gl_games_tycoon_assert_fresh` et `gl_games_assert_tycoon_delta` ; `require_once` à côté de celui de `games_tycoon.php`. Ce dernier fait 799 lignes : y déplacer une petite fonction vers le nouveau fichier pour qu'il ne dépasse pas 800.
- `docs/jeux/etat-v2.md` : ligne `renov` du §3, règle 18 au §4. Aucune autre validation ne change.

### 3.5 Parties d'avant

| Partie | Ce qui se passe |
|---|---|
| v1 ou v2 avec `renov` null | salle propre, aucun drap, aucune toile ; étapes `sheets` et `room` reconnues d'office ; machines nettoyables ; pas de photo |
| En cours de Q01 avec `renov` null | après l'appel, passe directement à Q02 |
| Neuve | sale ; rechargée en cours de ménage : le masque se recrée du pourcentage |

## 4. Missions (A)

### 4.1 Deux étapes à la fin de Q01

| Identifiant | Titre | Détail | Condition | Cible |
|---|---|---|---|---|
| `sheets` | Retire les draps | Le comptoir, le miroir et la borne. | `['zonesClean', 'sheet']` | `{ zones: 'sheet' }` |
| `room` | Rends la salle propre | Le sol, la vitrine et les toiles d'araignée. | `['zonesClean']` | `{ zones: 'any' }` |

`CONDITIONS.zonesClean = (s, kind) => zonesLeft(s, kind ?? null).length === 0`. Textes de `sim/quests.js` : « Retire les draps : le comptoir, le miroir et la borne. » et « Rends la salle propre : le sol, la vitrine et les toiles d'araignée. » Q01 passe de 3 à 5 étapes. Q02 à Q08 ne changent pas.

### 4.2 Flèches (`fp/guide.js`, `ui/guidectl.js`)

- Cible : `{ id, kind: 'renov', label, icon, point, stand, area }`. Étiquettes (`BEACONS`) : `sheet` « Drap » (icône `cloth`), `web` « Toile d'araignée » (`spray`), `glass` « Vitre » (`cloth`), `floor` « Sol » (`spray`).
- La plus proche du joueur, à vol d'oiseau. `stepTarget`, `guideNow` reçoivent `pos` (défaut : point d'apparition) et `keep` (cible montrée) : on garde la même tant qu'elle reste à faire et n'est pas plus loin que la meilleure de plus de 2 m.
- `floor_*` : joueur dans `rect` → arrivé, plus de flèche ni de balise.
- `isGoal(aimed)` : à l'étape `sheets`, tout drap ; à l'étape `room`, toute zone.

### 4.3 À adapter ailleurs

| Où | Quoi |
|---|---|
| `devFastForward` (`game.js`) | `cleanEverything(state)` au début. **Sans évènement** : `comptoir-telephone.test.mjs:115` fige `eventSeq`. N'essuie jamais une machine : les mesures à J31 bougeraient |
| `fp/start.js` (`startPose`) | rien : il suit `guideNow` (vérifié pour les deux étapes) |
| `tests/tycoon/helpers.mjs` | `salleNettoyee(state)` ; appelée par `etatApresQ03`. `helpers/bureau.mjs` : `g.devCleanAll()` après l'appel |
| `mesure-soirees.mjs` (`ouvrir`) | `g.devCleanAll()` après l'appel ; option `essuie` pour mesurer l'effet du chiffon |
| `robot-joueur.mjs` | part après Q03 : rien |
| `fp-e2e.mjs` (≈ l. 182), `fp-mesure.mjs` (≈ l. 39) | mettre les zones à 100 dans l'état préparé |
| `soiree-navigateur.mjs` | nouvelle branche pour `sheets` et `room` : trois draps à la touche E tenue, une toile, `floor_desk` au balai, `glass_left` en mode assisté, le reste par `devCleanAll()` ; puis la carte photo : téléchargement vérifié, carte fermée |
| `tycoon-e2e.mjs` | après l'appel : `for (const z of g.renov().zones) g.cleanZone(z.id, 100)` ; vérifier `renov` en base |

### 4.4 Tests existants à changer (liste mesurée, rien de plus)

| Test | Changement |
|---|---|
| `etat-v2` l. 37 | `renov` null → `freshRenov()` : règle voulue (D3) |
| `guidage` l. 13 | deux étapes de plus à parcourir ; la liste « toutes les étapes » suit `QUESTS` |
| `guidage` l. 118, `hud-j1c` l. 64 | Q01 compte 5 étapes : `3` → `5`, `6` disques → `10` |
| `guidage` l. 82, 233 ; `hud-relecture` l. 89 ; `bureau-boutique` l. 61 ; `jeu` l. 40, 48, 54 ; `facade-fp` l. 11 | une ligne de ménage après l'appel, attentes identiques |
| `bureau-pc` l. 21, 64, 79 ; `bureau-relecture` l. 63, 75, 94 | par `helpers/bureau.mjs`, attentes identiques |
| `visee` l. 59, 81 ; `plan-aile` l. 65 ; `apercu-drap` l. 129 | la partie d'essai part propre (`renov: null` ou `devCleanAll`), attentes identiques |

## 5. Frontière entre A et B

### 5.1 Qui touche quoi

| | Fichiers nouveaux | Fichiers modifiés |
|---|---|---|
| **A** | `data/renov.js`, `data/pieces.js`, `sim/cleaning.js`, `includes/games_tycoon_renov.php`, `tests/tycoon/renov-zones`, `renov-machines`, `renov-missions`, `renov-duree` (`.test.mjs`) | `sim/state.js`, `sim/quests.js`, `sim/reach.js`, `data/steps.js`, `game.js`, `fp/guide.js`, `ui/guidectl.js`, `games_tycoon.php`, `games.php`, `scripts/test_games.php`, `etat-v2.md`, tests du §4.4, `helpers*`, `mesure-soirees.mjs`, `respect`, `parite`, `regles-serveur` |
| **B** | `fp/dustmask.js`, `fp/rub.js`, `fp/photo-layout.js`, `fp/sounds-clean.js`, `ui/cleanctl.js`, `ui/dirtview.js`, `ui/dirt-floor.js`, `ui/dirt-glass.js`, `ui/dirt-webs.js`, `ui/dirt-items.js`, `ui/room-drapes.js`, `ui/cloth/hanging.js`, `ui/sparks.js`, `ui/tool.js`, `ui/darkroom.js`, `ui/photo.js`, `ui/photocard.js`, leurs tests, `helpers/faux-menage.mjs` | `ui/room-surfaces.js`, `ui/batch.js`, `ui/batch-cut.js`, `ui/items.js`, `ui/cloth/cloth.js`, `drape.js`, `dust.js`, `fabric.js`, `ui/portraits.js`, `ui/pc/apps/style.js`, `fp/audio.js`, `fp/sounds.js`, `fp/settings.js`, `fp/pause-menu.js`, `fp/hud-slots.js`, `fp/icons.js`, `hud.css`, `pc.css` |
| **Intégration** | | `ui/app.js`, `ui/render.js`, `ui/room.js`, `ui/fpview.js`, `ui/fphooks.js`, `index.html`, `soiree-navigateur.mjs`, `fp-e2e.mjs`, `fp-mesure.mjs`, `tycoon-e2e.mjs` |

Dans ce document, les apostrophes des textes sont droites ; dans le jeu, elles sont courbes (’).

Personne ne touche `sim/renov.js`, `sim/preview.js`, `ui/previewctl.js`, `ui/drapebench.js`, `ui/storedsheet.js` ni `ui/mirror.js`. **A crée d'abord `data/renov.js` et `data/pieces.js`** (tableaux des §1 et 2) : B ne dépend que d'eux et de la façade.

### 5.2 Ce que B peut faire sans attendre

`helpers/faux-menage.mjs` : `fauxJeu({ zones = {}, items = [], wipes = {} })` renvoie `{ state, renov, cleanZone, wipe, wipePiece, photoReady }` avec les retours du §3.2, sans règle fine. Pour voir : page du jeu en `?local=1`, modules chargés à la main comme dans les scripts du §0.

### 5.3 Signatures de B

```js
// fp/dustmask.js : pur. Masque 128 × 128 par zone de sol ou de vitre (a = x ; b = z au sol, y sur la vitre).
createZoneMask(zone, percent = 0)            // { id, data, percent } ; graine tirée de l'identifiant, sim/renov.js maskAtPercent
strokeZone(mask, zone, points, radius)       // nouveau masque ; points [{ a, b }] en mètres, une seule copie par image
strokePoints(from, to, step = 0.12)          // points d'un trait rapide
assistStep(mask, zone, at, dt)               // { points, at } : mode assisté, la zone entière en zone.sec secondes

// fp/rub.js : pur.
toModel(item, p); toPlan(item, p)
pieceAt(item, wipeView, eye, dir)            // { id, point, touched } : boîte visée (gonflée de 4 cm), sinon la pièce non finie la plus proche du
                                             // regard (25° au plus), sinon wipeView.next
rubStep(progress, { dt, speed, sec, assist }) // 0 à 1 ; assist : 1 ; sinon 0,3 immobile à 1 dès 0,35 m/s

// ui/cleanctl.js : gestes. Seul appelant de cleanZone et wipePiece.
createCleanControl({ game, hud, audio, view, tool, getSettings, say, still, onRoomClean })
  // begin(open, id) → bool ; end() ; tick(dt, { playing, target, eye, dir }) ; prompt(target) → { text, hold } | { text, info } | null ;
  // holding, tool ; dispose()

// ui/dirtview.js : tout ce qui se voit. Construit AVANT stage.compile.
createDirtView(world, plan, { stage, camera, dust, coverMirror, still, onChange })
  // async prepare(state) ; sync(state, dt, { hour }) ; paint(zoneId, mask) ; finish(zoneId) ; sheet(zoneId) → { grab, pull, drop, finish,
  // holding, bare, clothSpeed } ; wipeAt(item, view, { eye, dir }, r) ; wipeDone(item, pieceId) ; itemDirt(item) → 0 à 1 ;
  // burst(point, { strong }) ; pose('before' | 'after') → restore() ; setView(v) ; dispose()
createFloorDust(plan)                        // ui/dirt-floor.js : { uniforms, paint, finish, dispose }, créé avant la salle

// ui/tool.js : outil et bras, couche SIGNS_LAYER (vus du joueur, pas du miroir).
createTool(world, { stage, layer, still })   // async prepare() ; set('broom' | 'cloth' | null) ; update(dt, { camera, contact, active }) ; dispose()

// ui/photo.js, ui/photocard.js
createPhoto({ renderer, dirt })              // take({ club, day }) → Promise<{ canvas, file }> ; dispose()
createPhotoCard({ root, photo, still, onClose }) // open({ club, day }) ; close() ; isOpen ; el
```

`ui/batch.js` gagne `soil(root, k)` (0 à 1). `ui/items.js` reçoit `dirtOf(item)` (défaut : `item.dirt`) et offre `hideAll() → restore()` (machines et leurs ombres de contact). `fp/settings.js` gagne `assist: false`. `audio.play(nom, { at, note })` : `note` = rang dans la gamme.

### 5.4 Branchements de l'intégration

1. `render.js` : `const dust = createFloorDust(plan)` puis `buildRoom(…, { dust })` ; `createDirtView` et `createTool` dans `furnish()`, `await prepare()` avant `stage.compile` ; `dirt.sync` et `tool.update` dans `advance()` ; `renderer.dirt`, `renderer.tool` exposés.
2. `room.js` : passe `dust` à `createSurfaces` ; offre `coverMirror(on)` : masque glace, profilé et plaque.
3. `fpview.js` : `clean.prompt(cible)` avant l'invite ordinaire ; `sight()` → `{ eye, dir }`.
4. `app.js` : `OPEN.renov` et `OPEN.wipe` → `clean.begin(open, id)` ; `clean.end()` au relâchement, à la pause et à la perte de la souris ; `clean.holding` dans `gesturing()` ; `goal.update(…, { hold })` pendant 2,5 s après le drap du miroir ; `photo` parmi les écrans qui libèrent la souris.
5. Photo : quand `cleanZone` rend `left: 0`, une fois la vague et la fête de mission passées et sans geste en cours. La carte ne s'ouvre seule qu'une fois ; à la cinquième machine posée, une ligne rappelle, une fois, qu'elle se refait au PC.

## 6. Rendu (B)

### 6.1 Techniques retenues

| Élément | Technique | Coût |
|---|---|---|
| Sol | Une planche R8 de 240 × 200 (5 cm par point) pour toute la salle, lue dans la matière des sols (`dressed()` de `room-surfaces.js`, clé `gl-salle-sol`). Mélange vers un gris chaud (0,205 ; 0,192 ; 0,172), couverture 0,35 à 0,9 selon trois échelles de bruit, rugosité vers 1. `uSaleOn = 0` : rien n'est calculé | 0 appel ; 48 Ko envoyés par image de geste |
| Machines | Quatrième canal de la couleur du lot : `1 − 0,9 × saleté` (≤ 1) ; la coupe de fabrication garde 10 et plus. Poussière dans `cuttable()` de `batch-cut.js`, plus forte sur le dessus | 0 appel, 0 programme de plus |
| Pièce essuyée, trace du chiffon | Quatre volumes de 32³ (RG8) empilés dans une seule texture 3D, un par machine entamée : rouge = propre, vert = reflet. Un trait efface le long du **rayon du regard**, donc sans décalage. Pièce finie : ses boîtes d'un coup | 256 Ko ; la machine entamée la plus ancienne rend sa place |
| Murs et plafond | Auréoles, coulures, voile gris et affiches décrochées, calculés dans la matière des pans (`dirt-walls.js`). Rien à nettoyer : tout pâlit avec les zones et disparaît avec la dernière. Bureau et réserve intacts | 0 appel, 0 image ; `uCrasse = 0` : rien n'est calculé |
| Courrier et feuilles mortes | Dans la planche des traces (`dirt-traces.js`) : le balai les emporte | 0 appel |
| Vitre | Deux panneaux transparents réunis, 1 cm devant la vitre, masque 256 × 128 ; clarté suivant le jour | 1 appel |
| Toiles | Image dessinée dans un canevas, six cartes réunies, visibilité par attribut ; elles tremblent, s'enroulent et tombent en 0,5 s | 1 appel |
| Draps | `ui/cloth/`, voir 6.2 | 3 appels, plus leurs ombres |
| Bras et outils | Corps du héros déjà chargé : triangles des os `R*` et `L*` (bras, avant-bras, main, doigts), figés une fois dans la pose de l'animation `portage`, posés par `prises` de `mouvements.json`. Matière `bodyMaterial`. Balai et chiffon faits en code | 3 appels |
| Poussière volante, éclats | Un seul nuage (`dust.js`, plus `puff(point, vitesse, n)`) et un seul lot d'étincelles pour tout | 2 appels, seulement pendant l'effet |

Total attendu : **10 à 20 appels de plus** selon la vue, ombres et reflet compris (30 permis) ; dans une salle propre, l'outil seulement, quand il est en main. À mesurer par B. Fichiers téléchargés : 0 octet.

### 6.2 Draps

| | Comptoir | Borne | Miroir |
|---|---|---|---|
| Taille (m) | 2,5 × 3,9 | 2,1 × 2,1 | 6,95 × 2,5 |
| Maille, épaisseur (m) | 0,060 ; 0,043 | 0,055 ; 0,040 | 0,070 ; 0,050 |
| Points | 2 838 | 1 521 | 3 700 |
| Tenue | posé, sur le comptoir, la caisse, le terminal et la plante | posé | **pendu** par 14 clous à y = 2,52 |

- Épaisseur : toujours plus que la demi-diagonale d'une maille (0,71 × maille), sinon un point passe à travers.
- `createDrape` gagne `top` (hauteur de pose : 1,46 m pour la caisse) distinct de `size.h` (1,05 m), sinon la caisse perce le tissu ou le drap est cru tombé trop tôt.
- Miroir : `cloth.js` gagne `shape(fn)`, `pin(ids)`, `free(ids)`. Les clous lâchent du plus proche de la main au plus loin, entre 30 et 75 % du geste.
- Étoffe partagée par les trois (une seule paire d'images 1024 × 1024, répétée en miroir tous les 2,6 m : les raccords passent pour des lés cousus). Trois étoffes coûteraient 50 Mo de mémoire vidéo.
- Un seul drap bouge à la fois : en prendre un fige le précédent. Seuls les draps dont la zone est à 0 sont créés, l'un après l'autre pendant le chargement (0,5 s au total sur M6).
- Le tas disparaît quand ni lui ni son reflet dans le miroir ne sont dans le champ depuis 1 s. Animations réduites : le drap s'efface par points, dans le même programme ; une matière rendue transparente se recompilerait en pleine partie.
- Règle du geste : celle de `sim/renov.js` (1,6 s, acquis à 52 %).

**Le miroir.** Glace masquée tant que le drap est là (gain de 2,7 ms). Elle revient à la prise du tissu. Quand le drap tombe : silence d'une demi-seconde, puis deux notes douces ; aucune invite ni carte pendant 2,5 s ; le héros respire et son regard trouve celui du joueur ; poussière dans la lumière. Aucun texte.

### 6.3 Gestes et plaisir

| Quand | Image | Son |
|---|---|---|
| Frottement | trace nette derrière l'outil, volutes, pourcentage par `hud.setClean` | boucle `broom`, `glass` ou `rub`, réglée sur la vitesse |
| Pièce finie | un reflet la traverse en 0,55 s sans changer sa couleur, étincelles | note suivante : do, ré, mi, sol, la |
| Dernière pièce | la machine entière s'éclaircit en 0,6 s | accord |
| Zone finie | le reste se dissout en 0,6 s vers les murs | note de rang « zones finies », de do4 (261,6 Hz) à la6 |
| 15e zone | vague claire sur le sol | accord de do |

- Invites (`clean.prompt`), geste à maintenir : « Retirer le drap », « Enlever la toile d'araignée », « Nettoyer la vitrine », « Balayer le sol », « Essuyer l'assise » (nom de la pièce ; « Balayer … » pour le couloir). Sans touche : « Banc bleu, propre », « Banc bleu, occupé : à essuyer après », « Banc bleu, réservé : à essuyer après ».
- Appuyé trop tôt : la touche reste tenue, le geste part dès que la poussière passe sous le réticule.
- Premier sol : debout dessus, regard trop haut, l'invite dit « Vise le sol pour balayer », jusqu'au premier coup de balai ; jamais quand le regard tombe sur la glace découverte (J3b, H42).
- Fond sonore très bas (`fp/sounds-ambient.js`) : rue étouffée, néons après le courant. Les pas s'effacent sous l'outil.
- Outil : la main reste entre 0,55 et 0,75 m de l'œil, sur la droite qui va au point visé, et jamais plus loin que lui. Dans le miroir, le héros tient le même outil (`mirror-tool.js`). Le balai (manche de 1,35 m) touche vraiment le sol. Hors geste, l'outil reste en main 3 s puis descend.
- Zones de sol et de vitre : on peut passer de l'une à l'autre sans relâcher. Relâcher enregistre le pourcentage.
- Nettoyage assisté : tenir la touche suffit, la zone se nettoie en vague depuis le point visé, la pièce en `sec` secondes. Souris ou clavier seul (flèches pour regarder).
- Animations réduites : pas de volutes ni de balancement, dissolution en 0,2 s, draps en fondu comme aujourd'hui.
- Client qui s'installe : geste arrêté, « Quelqu'un s'en sert. » une fois, pièces finies gardées.

### 6.4 Pièges

1. **Tout avant `stage.compile`** : vitre, toiles, draps, bras, outils, étincelles existent dès le chargement, même salle propre, sauf les draps. Aucune lampe ajoutée.
2. `objets-3d.test.mjs` appelle `onBeforeCompile` avec un faux programme sans `uniforms` : tester son existence. Ce test ne change pas.
3. 16 images au plus par matière : un lot en lit déjà une douzaine. Une seule de plus par matière.
4. La poussière ne projette rien et ne change pas les ombres. Après une zone finie : `room.renewReflection()`.
5. Vue plan : bras, toiles et voile de la vitre masqués ; sol, machines et draps gardés.
6. Qualité Basse : mêmes techniques, sans volutes d'ambiance. Le drap coûte du processeur, pas de la carte graphique.
7. Sans carte graphique, le miroir est une plaque claire : `coverMirror` la cache aussi.
8. `it.dirt` sous 0,15 : aucune poussière visible.
9. Budget : au plus 1 ms de plus par image hors geste de drap ; pendant un geste, 4 ms en médiane et aucune image au-dessus de 16,7 ms sur M6.

## 7. Photo avant / après (B)

| | Choix |
|---|---|
| Point de vue | x 11,50, z 0,50, y 2,50 (au-dessus des machines) ; vise x 4,76, z 4,55, y 0,55 ; ouverture verticale 78° : enseigne et comptoir entiers à gauche, miroir à droite |
| Format | 1 200 × 1 500, JPEG à 0,92 ; nom `avant-apres-jour-<n>.jpg` |
| Moitié gauche | poussière, toiles et voile à plein, draps dans leur pose de départ, machines et leurs ombres masquées |
| Moitié droite | la salle telle qu'elle est aujourd'hui |
| Jamais dedans | clients (`people3d.hide()`), héros, bras, outils, flèches |
| Lumière | courant allumé, néons à plein, puis rétablis |
| Dessin | deux rendus de 600 × 1 500 (`camera.setViewOffset`), cible demi-flottante à 4 échantillons, développés comme les portraits. Deux cibles : une cible partagée perdrait la première moitié |
| Habillage (canevas 2D) | filet blanc au milieu, « Avant » et « Après », bandeau bas de 150 px : nom de la salle, « Jour n ». Aucune adresse |

- `ui/darkroom.js` : développement (tonalité, sRGB, lecture) sorti de `portraits.js`, partagé par les deux.
- Partie rechargée une fois propre : les draps sont recréés à la demande derrière la carte (« Développement de la photo… », moins d'une seconde), puis `stage.compile`.
- Carte : image, « Enregistrer l'image », « Partager » si `navigator.canShare({ files })` l'accepte, « Fermer ». Échap ferme. Texte de remplacement : « La salle <nom> avant et après le ménage. »
- Application Style : bouton « Photo avant / après » si `game.photoReady()`. Zones non finies : « Disponible quand la salle est propre. » `renov` null : rien.
- Rien n'est stocké, rien n'est envoyé.

## 8. Tests à écrire

| Fichier | Vérifie |
|---|---|
| `renov-zones.test.mjs` (A) | liste fermée ; chaque zone hors du comptoir, des murs et des pièces du personnel ; chemin et portée depuis l'appui ; 96 % ne termine pas, 97 % termine ; jamais en baisse ; drap et toile 0 ou 100 ; `renov` null ; évènements une seule fois ; `rng` inchangé ; état relu identique |
| `renov-duree.test.mjs` (A) | trois joueurs simulés (`duree.mjs`) : tous entre 140 et 240 s, le normal entre 150 et 220 s |
| `renov-machines.test.mjs` (A) | chaque référence du catalogue a 2 à 4 pièces de 1,5 à 3 s ; boîtes non vides sur les vrais `.glb`, sans chevauchement ; parts qui somment à 1 ; dernière pièce → 0 ; tous les refus du §3.3 ; client qui arrive : pièces gardées ; reprise après usage ; dernière pièce faisable sous 0,15 |
| `renov-missions.test.mjs` (A) | Q01 en 5 étapes ; ménage fait avant l'appel : étapes reconnues ; `renov` null ; cible la plus proche, maintien à 2 m, sol atteint |
| `etat-v2`, `regles-serveur`, `parite`, `respect` (A) | sauvegarde et migration ; règles serveur en miroir ; mêmes zones en JS et en PHP ; `renov.js` et `pieces.js` parmi les textes relus |
| `scripts/test_games.php` (A) | création : null, zone à 1, clé en trop ou manquante refusées ; valeurs −1, 101, 50.5, « 50 », vrai refusées ; drap à 50 refusé ; baisse, null → objet, objet → null refusés ; hausse acceptée ; partie d'avant acceptée. `tycoon_fresh()` : zones à 0 ; `tycoon_v2()` : zones à 100 ; la partie v1 garde null |
| `menage-masque.test.mjs`, `menage-gestes.test.mjs` (B) | masque recréé à ±1 % ; trait elliptique juste en mètres ; mode assisté : durée tenue ; `pieceAt` sur les 4 rotations ; une seule commande par geste ; relâché : pourcentage enregistré ; client qui s'installe : arrêt |
| `menage-rendu.test.mjs` (B) | planche du sol nulle hors des aires ; `soil` et coupe sans conflit ; clous lâchés dans l'ordre ; un seul drap éveillé ; tas gardé tant que son reflet se voit |
| `menage-sons.test.mjs`, `photo.test.mjs` (B) | notes montantes, accord final, sous-titres ; composition, nom de fichier, aucune adresse, état rétabli après la photo ; partage absent |
| Réglages, HUD (B) | `assist` borné et enregistré ; outil « Balai en main » |
| Navigateur (intégration) | robot (§4.3) ; compte A → B avec `renov` ; programmes compilés : aucun de plus entre le chargement et la fin du ménage (`prog.mjs`) ; images par seconde ; captures regardées : entrée sale, drap du miroir en trois temps, trace au sol, machine à moitié essuyée, photo |

Soldes à revérifier à chaque étape : **386, 344, 218 et 235 €**.

## 9. Ce que l'intégration a changé au contrat

| Point | Décision |
|---|---|
| Branchement | `ui/renovation.js` réunit gestes et photo ; `app.js` ne connaît que lui |
| Machine posée avant la fin du ménage (possible, contrairement au §1) | Le balai passe dessous : la zone n'est jamais bloquée |
| Drap lâché trop tôt mais tombé tout entier | La règle suit ce qu'on voit : la zone est finie |
| Miroir découvert | Tout l'affichage s'efface 2,5 s, pas seulement l'invite et la carte |
| Carte de mission | Une fois l'étape entamée, elle dit ce qui reste (« Reste : 3 sols, 1 vitre et 4 toiles d'araignée. ») |
| Dernière zone | Pas de coche de propreté : la fête de mission prend la place |
| Photo | Le temps s'arrête derrière la carte ; ouverte depuis le PC, elle le laisse ouvert en se fermant |
| Aperçu | `?apercu=salle` remplace le banc d'essai ; `sim/preview.js` mène une partie neuve par ses vraies commandes. `ui/previewctl.js` et `ui/drapebench.js` supprimés |
| `sim/renov.js` | Réduit à ce que le jeu lit : masque recréé d'un pourcentage, durée et seuil du drap. Ses tests visent maintenant le code du jeu (`fp/dustmask.js`, `fp/hold.js`) |

## 10. Ce que la relecture finale a changé

| Point | Décision |
|---|---|
| Plusieurs machines entamées | Leurs pièces finies restent propres à l'écran, jusqu'à quatre machines à la fois |
| Flèches et balise | La zone en cours reste la cible. Arrivé, la balise reste tant que rien d'utile n'est visé |
| Machine à essuyer | Dite une fois par navigateur dans « En attente » (réglage `wipeSeen`, hors sauvegarde). Traces de mains et cernes de sueur visibles dès 0,15 |
| Cuvette, lavabo, fuite | Gestes tenus, chiffon ou balai en main ; mêmes identifiants, mêmes conditions |
| Page quittée en plein geste | Le geste finit d'abord, puis la partie part (`ui/leave.js`) |
| Partie reprise | La part propre d'un sol ou d'une vitre est d'un seul tenant, depuis un bord |
| Gestes | `ui/cleanctl.js` choisit et mène ; `clean-hold.js`, `clean-surface.js`, `clean-machine.js` font. Textes dans `data/renov-text.js`, relus par le garde-fou de respect |
| Seuil de 0,15 (D5) | Passé à **0,05** avec J3b-1 (`DIRT_CLEAN`, `isDirty`) : jusqu'à 0,05 compris, rien à faire ; une machine neuve et des WC nettoyés sont à 0,05. Les « 0,15 » de ce document datent d'avant |
