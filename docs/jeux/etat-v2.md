# Gym Tycoon : contrat de l'état sauvegardé v2

Source unique des règles partagées par la simulation (`static/jeux/gym-tycoon/js/`) et le serveur (`includes/games_tycoon.php`, `includes/games_tycoon_renov.php`, `includes/games_tycoon_names.php` et `includes/games_tycoon_longue.php` du dépôt de l'app, chargés par `includes/games.php`). Toute règle ajoutée ici est codée **des deux côtés dans le même lot de travail**, avec un test de chaque côté.

Mesure qui motive la v2 (graine 5, politique de `devSkipTo`) : l'état v1 pèse 25 Ko à J2, 1,55 Mo à J31, **9,5 Mo à J91**. Le serveur refuse au-delà de 1 Mo. Les deux postes lourds : `visits` (4,5 Mo) et `pendingEvents` (3,5 Mo, jamais vidé par l'interface).

## 1. Version et migration

| Règle | Détail |
|---|---|
| Version | `v: 2` (`SAVE_VERSION = 2` dans `sim/state.js`). |
| Migration | `migrate(json)` dans `sim/migrate.js` : pure, idempotente, sans effet sur l'objet reçu (renvoie une copie). v1 → v2. v2 → identique. `v` absente, non entière ou supérieure à 2 → erreur explicite (client trop ancien). |
| Chargement | `Game.restore(json)` passe toujours par `migrate()` puis `loadState()`. |
| Sauvegarde | `Game.serialize()` n'écrit jamais `pendingEvents` (file transitoire). |

Ce que fait la migration v1 → v2 :
1. `quests.step[id]` passe d'un indice numérique à l'**identifiant d'étape** (`'curtain'`, `'kit'`…), pris dans `QUESTS`. Un indice au-delà de la dernière étape donne `null` (quête terminée, elle est déjà dans `done`).

   `quests.sansFin` (facultatif, dès la fin de Q08) : `{ v: 1, faits, tirage, actifs: [{ m, n, d, k, x? }] × 3, fini }`. Mesure, cible, compteur au départ, rang du texte, machine. Aucun effet sur la caisse ; le serveur ne juge pas `quests`. Règles : `sim/goals.js`.

2. Ajoute les blocs facultatifs avec leur valeur par défaut (§3) s'ils manquent.
3. Supprime `pendingEvents`.
4. Ne modifie **jamais** les écritures existantes du registre (ajout seul) : une revente v1 sans `def` reste telle quelle ; le serveur la tolère parce qu'elle fait partie du registre déjà enregistré (§4).
5. Crée `seq` (§5) puis applique la purge une fois.
6. Pose `v: 2`.

## 2. Champs de premier niveau (liste blanche)

Le serveur refuse tout autre champ en v2.

`v seed rng day t phase clubName cashCents ledger items inventory orders nextUid people contracts visitors visits promises thoughts reviews calls messes queue reservations dayStats closedDays quests flags scenario eventsLog eventSeq paint nextDueDay activeMembers objective ledgerSeq layoutVersion schedule report callbacks purchaseSeq seq renov parcels body hero longue books`

- `seq` (nouveau) : compteurs d'identifiants `{ visit, person, review, promise, call, contract }` (§5).
- `pendingEvents` : interdit en v2 (toléré en v1).

Bornes de taille (serveur) : `people` ≤ 3 000 entrées, `contracts` ≤ 3 000, `visits` ≤ 3 000, `reviews` ≤ 400, `thoughts` ≤ 400, `calls` ≤ 400, `eventsLog` ≤ 400, `ledger` ≤ 20 000, `items` ≤ 200, `inventory` ≤ 200, `orders` ≤ 200, `closedDays` ≤ 100 000. Texte total ≤ 1 Mo (inchangé).

## 3. Blocs facultatifs

| Bloc | Défaut | Jalon qui le remplit | Règle serveur |
|---|---|---|---|
| `renov` | `null` dans une partie d'avant (salle déjà propre) ; objet, toutes les zones à 0, dans une partie neuve | J3a (rénovation), **en service** | règle 18 du §4 |
| `parcels` | `[]` | J3b (cartons du matin) | absent ou tableau vide |
| `body` | `null` dans une partie d'avant, posé au départ par la façade au chargement | corps du héros, **en service** | règle 20 du §4 |
| `hero` | `null`, partie neuve comme partie d'avant | J3b-1 (prénom du héros), **en service** | règle 19 du §4 |
| `longue` | absent dans une partie d'avant, posé par la façade au chargement | réputation de la salle, **en service** | règle 21 du §4 |
| `books` | absent (jamais `null`) | sauvegarde allégée, **écrite, éteinte** (`BOOKS.on`, `sim/books.js`) | règle 22 du §4 |
| `decor` | absent | couleurs et décorations du joueur, **écrite, pas en ligne** | règle 25 du §4 |

Chaque jalon qui remplit un bloc ajoute sa règle serveur et son test PHP dans le même commit. `parcels` est encore inerte.

Forme de `renov` (251 octets) : `{ v: 1, zones: { <identifiant>: <entier de 0 à 100> } }`, 15 zones, liste fermée dans `data/renov.js` (`ZONES`). `createState()` le crée (`freshRenov()`), la migration et les parties d'avant gardent `null`. Règles du jeu : `sim/cleaning.js`.

Forme de `hero` : `null`, ou exactement `{ v: 1, name: "Zoé" }`. Écrit par `Game.nameHero(texte)` ; un champ vidé remet `null`. Règle commune aux trois noms : `sim/names.js`.

Forme de `body` (environ 160 octets) : `{ v: 1, depuis, force, endurance, mobilite, jour, reps, series, charges, tenue, coupe }`.

| Champ | Forme | Sens |
|---|---|---|
| `depuis` | entier | Jour où le corps est entré dans la partie. Ne change plus |
| `force`, `endurance`, `mobilite` | entiers de 500 à 10000 | Les trois forces, au centième (500 : 5). Ne baissent jamais |
| `jour`, `reps` | entiers | Dernier jour d'entraînement, et répétitions faites ce jour-là (fatigue) |
| `series` | entier | Séries faites en tout |
| `charges` | `{ machine: nombre }` | Plus lourde charge d'une série juste, par exercice |
| `tenue`, `coupe` | identifiants | Choix du joueur, ouverts par les paliers. `auto` : la tenue suit les paliers |

Forme de `longue` (environ 330 octets, 700 avec quarante niveaux) : `{ v: 1, salle, perso }`. `salle` reste avec la salle, `perso` suit le joueur.

| Partie | Champ | Forme | Sens |
|---|---|---|---|
| `salle` | `depuis` | entier | Jour où la réputation est entrée dans la partie. Ne change plus |
| | `finies` | entier | Séances finies par les clients : aucun exercice manqué, remplacements compris |
| | `avis`, `propre`, `heros` | entiers | Points des bons avis, de la salle tenue propre, des séries et des paliers du héros |
| | `frise` | entier de 0 à 40 | Niveau dont les cadeaux sont donnés. En retard sur les points le premier jour d'une partie reprise |
| | `mur` | liste d'entiers | Rangs des prénoms peints dans `WALL_NAMES` (`data/reputation.js`), dans l'ordre. Aucun texte |
| | `soir` | `{ jour, finies, avis, propre, heros, devant }` | Les quatre totaux au matin (la feuille du soir en montre la différence), et les séries justes faites devant des clients aujourd'hui |
| `perso` | `vus` | identifiants | Choses déjà montrées une fois, liste fermée (`SEEN_IDS`) |

Points : `finies + avis + propre + heros`. Le niveau est le nombre de seuils atteints : 1, 3, 5, 9, 18, 29, 43, 60, 80, 110, 140, 180, 220, 270, 330, 390, 460, 530, 610, 700, 800, 900, 1000, 1150, 1250, 1400, 1550, 1700, 1900, 2050, 2250, 2450, 2650, 2850, 3100, 3350, 3600, 3850, 4100, 4400. Paliers du corps, sur la somme des trois forces au centième : 2100, 2800, 3600, 5700, 9000, 13500, 19500.

**Parties commencées avant.** À l'ouverture par la façade, `body` et `longue` sont posés une fois : corps au départ, `finies` = visites déjà payées × 0,6, arrondi en dessous. Les cadeaux des niveaux gagnés arrivent au passage au jour suivant, en une seule annonce (`ReputationCatchUp`). Une partie menée sans la façade (tests de la simulation) n'a pas ces blocs : aucune règle ne s'applique.

Forme de `books` : `{ v: 1, through, count, cents, byType, owned, gifts, once, visits }`, le bilan des mois clos.

| Champ | Sens |
|---|---|
| `through` | Dernier jour clos, multiple de 30. Aucune écriture du registre n'est de ce jour ou d'avant |
| `count`, `cents`, `byType` | Nombre et somme des écritures closes, somme par type. Caisse = `cents` + somme du registre |
| `owned`, `gifts` | Exemplaires livrés moins revendus (banc de départ compris), et cadeaux, par machine |
| `once` | Achats et cadeaux uniques déjà faits |
| `visits` | Visites payées avant, puis depuis `longue.salle.depuis` |

**Fiches courtes** (`sim/cards.js`) : une personne qui a un type n'écrit que ce qui la distingue d'un modèle figé, avec `m: 1`. En mémoire, la fiche est toujours complète. Cette forme se lit encore mais ne s'écrit plus : la sauvegarde serrée (§4 règle 26) la remplace. Un `m` ou un `books.v` inconnu ouvre l'écran « recharge la page », avant tout bail.

**Tirages.** Rien de tout cela ne touche `rng` ni `eventSeq`. Les curieux que la réputation amène ont un identifiant à eux (`e<jour>_<rang>`) et un dé à part (`sim/rng.js`, `sideDice`) : à niveau égal, les autres arrivées de la soirée sont les mêmes au caractère près.

## 4. Registre de caisse

Entrée : `{ id, type, ref, period, day, t, cents, note, offer?, def? }`. Montants entiers en centimes. Somme des `cents` = `cashCents`.

| Type | Montant | Identifiant | Compte |
|---|---|---|---|
| `opening_float` | `60000` | `opening_float:fund` | exactement une, en première position |
| `purchase` | `-prix(offer)` (`GL_TYCOON_OFFERS`) | `purchase:<rid>` | une par identifiant ; `treadmill_demo` (0) une fois au plus, seulement si la caisse courante (somme des écritures qui précèdent) est sous 16 000 |
| `subscription` | `4200` | `subscription:<contrat>:<période>` | une par contrat et par période ; `0 ≤ période ≤ floor((day - 1) / 30)` ; la période `p ≥ 1` exige l'écriture de la période `p − 1` du même contrat |
| `fixed_costs` | `-1500` | `fixed_costs:club:d<jour>` | **exactement une par jour de `closedDays`**, aucune pour un jour non clôturé |
| `consumables` | `≤ 0`, multiple de 50, `≥ -50000` | `consumables:visits:d<jour>` | une par jour au plus, jour clôturé |
| `gift` | `0` | `gift:<ref>` | une par cadeau ; `def` obligatoire ; compte comme une livraison (règle 21) |
| `resale` | `= GL_TYCOON_RESALE[def]` | `resale:<ref>` | `def` obligatoire en v2 ; reventes d'un `def` ≤ exemplaires possédés (banc de départ + livraisons des achats) ; le tapis de démonstration ne se revend jamais |

Valeurs de revente (`DEFS[def].resale`, miroir serveur `GL_TYCOON_RESALE`) : `bench` 6000, `dumbbell_rack` 3500, `kettlebell_rack` 3000, `carry_lane` 2500, `bike_upright` 3500, `treadmill` 9000, `lockers` 3000, `wc` 2500, `pec_fly` 14000, `lat_pulldown` 18000, `leg_curl` 12000, `water_fountain` 2700, `wait_bench` 2000, `bin` 1100, `wall_mirror` 2500, `plant` 900, `vending` 4000, `shower` 3800, `cable_station` 13000, `rower` 9000, `pullup_bar` 5400, `incline_bench` 7600. Le test de parité compare ces valeurs aux deux endroits.

Règles d'écriture (serveur, `gl_games_assert_tycoon_delta($old, $new, $elapsedMs, $sinceStartMs)`) :
0. **Seules les nouvelles écritures** (au-delà du registre déjà enregistré) passent par toutes les règles du tableau ci-dessus. Les écritures déjà enregistrées ont été validées à leur arrivée (une revente v1 sans `def` y est donc tolérée). Les comptes (une par période, frais fixes par jour clôturé, exemplaires possédés) se calculent sur le registre entier.
1. **Ajout seul** : le registre reçu commence par le registre déjà enregistré, entrée par entrée, **tous les champs identiques** (`id`, `type`, `ref`, `period`, `day`, `t`, `cents`, `note`, `offer`, `def`).
2. **Jours bornés par le temps réel, en cumul** : `new.day ≤ 1 + floor((maintenant − début de partie) / 120000)`, le début de partie étant `created_ms` de la ligne, remis à l'heure courante quand le joueur recommence. Côté jeu, on compte **150 s réelles par journée**, tout le monde refusé et toutes vitesses comprises. Le temps passé en plus (ménage, série, PC, caisse, carnet, absence) compte : celui du ménage pour le premier soir, le reste pour les journées suivantes, qui peuvent alors être plus courtes ; en cumul, le compte de 150 s par journée tient toujours, et cette avance ne sert que si le serveur a déjà reçu la journée en cours (`sim/rush.js`, `tests/tycoon/temps-file.test.mjs`). Sans avance : le rideau ne se baisse pas avant 18 h 30 (`CFG.open.dayCurtain`), et « Calme » avance de 18 s de jeu par seconde réelle au plus (`CFG.speeds.calm`). Le premier soir commence à 18 h : le rideau attend 18 h 40 (`CFG.open.preopenCurtain`), et la préparation (Q01 à Q03) s'ajoute. Garanti par `tests/tycoon/soirees.test.mjs` ; changer l'un de ces réglages impose de refaire ce calcul, jamais de baisser la borne du serveur. (Une borne par synchronisation ne suffit pas : avec 150 requêtes par minute, elle laissait avancer de 150 jours par minute.)
3. **Débit des nouvelles écritures** : au plus `80 × (jours avancés + 1)` nouvelles écritures par synchronisation.
4. La journée ne recule jamais (règle existante). `closedDays` contient **chaque jour de 1 à day − 1** (on ne passe au jour suivant qu'après la clôture), éventuellement `day`, rien d'autre, sans doublon. Les frais fixes de ces jours sont donc tous exigés.
5. Retour de v2 à v1 refusé : **422** `downgrade`.
6. Passage de v1 à v2 : l'ancien état est archivé dans `game_save_history` avec la raison `before_migrate`, puis `schema_version` vaut 2.
7. **Écritures v2 uniquement.** Une écriture en v1 est refusée (**422** `migrate_required`) : le client v2 migre toujours au chargement. Une ligne encore en v1 passe en v2 à sa première écriture (archive `before_migrate`). Le client v2 et le serveur v2 se déploient ensemble.
9. **Création** : une nouvelle partie est forcément une partie neuve : jour 1, registre réduit à `opening_float`, `contracts` vide, `items` réduit au banc de départ rangé (`i1`, `bench`, `stored: true`), `inventory` et `orders` vides, salle à nettoyer (règle 18).
10. **Contrats** : chaque entrée de `contracts` a la forme `{ id, personId, formula: 'libre', priceCents: 4200, startDay, paidPeriods, status, cancelAt, payment }`, clé = `id`, `1 ≤ startDay ≤ day`, `paidPeriods` liste croissante d'entiers, `status` ∈ `active`, `ask`, `cancelling`, `ended`, `payment` ∈ `card`, `cash`. Une nouvelle écriture `subscription` de période `p` exige un contrat existant dont `paidPeriods[p]` existe, vaut `startDay + 30 × p` et ne dépasse pas le jour de l'écriture ; la période 0 est écrite le jour même de `startDay`.
11. **Inscriptions par jour** : au plus **20** écritures `subscription` de période 0 par jour, et au plus 20 contrats de même `startDay` (la simulation fait arriver au plus 9 nouveaux visiteurs par jour, plus les retours d'essai ; mesuré : 6 au plus sur 365 jours).
12. **Équipement possédé** : pour chaque `def`, les exemplaires présents dans `items`, `inventory` et `orders` (hors tapis de démonstration) ne dépassent pas les livraisons des achats du registre (`GL_TYCOON_OFFER_DELIVERS`, miroir de `OFFERS[].delivers`, vérifié par le test de parité) plus les machines offertes (écritures `gift`) et le banc de départ, moins les reventes. Un seul tapis de démonstration au plus, et seulement si l'achat `treadmill_demo` existe. Forme d'un objet : `id` texte, `def` connu, `x` dans [0, 12], `z` dans [0, 10], `rot` entier de 0 à 3, `stored` booléen, `status` ∈ `ok`, `broken`.
8. Statuts de contrat connus : `active`, `ask` (renouvellement à demander, ni débit ni accès, réponse du joueur au PC), `cancelling` (résiliation demandée, fin à l'échéance), `ended`.

13. **Pas d'antidatage** : toute nouvelle écriture a `day ≥ ancien day` (le jour de l'état déjà enregistré) ; tout nouveau contrat a `startDay ≥ ancien day`.
14. **Contrats durables** : tout contrat de l'état déjà enregistré subsiste, avec `id`, `personId`, `formula`, `priceCents`, `startDay` et `payment` identiques ; `paidPeriods` ne fait que s'allonger (l'ancienne liste en est le préfixe exact). Un contrat `ended` reste identique en entier (statut terminal). Transitions : `ended` est terminal ; les autres statuts peuvent devenir n'importe quel statut, car le client enchaîne parfois plusieurs transitions entre deux synchronisations (`ask` → renouvelé → résiliation demandée). Le statut ne rapporte rien : l'argent passe par `paidPeriods` et le registre, bornés à part. Chaque période de `paidPeriods` a son écriture `subscription` dans le registre, et inversement.
15. **Tapis de démonstration** : un objet marqué `demo` (ou d'offre `treadmill_demo`) n'est admis que le jour de l'achat `treadmill_demo` (`day` de l'écriture = `day` de l'état).
16. **Refus comptés** : la limite de 150 opérations par minute compte aussi les requêtes refusées, et elle est vérifiée avant le décodage et la validation de l'état (`gl_games_rate_gate`, tous les jeux). Le compte des refus est tenu **par session** (sans changement de schéma) ; les opérations acceptées restent comptées par compte, toutes sessions confondues. Limite : un client qui ouvre N sessions obtient N × 150 refus par minute ; une borne par compte en base (migration additive) est à prévoir avant l'ouverture publique.
17. **Archives bornées** : pour Gym Tycoon, `game_save_history` garde au plus 5 archives par compte et par raison (`before_reset`, `before_migrate`, `before_import`), les plus récentes ; la purge a lieu à chaque insertion. « Recommencer » exige le bail d'écriture (`playSession`). **Bench Clicker n'est pas encore borné** : ses archives sont en production, la purge attend la décision de Matt.
18. **Salle à nettoyer** (`renov`) : absent, `null`, ou exactement `{ v: 1, zones }` avec les 15 zones, ni plus ni moins (**400** `renov` sinon). Valeur de chaque zone :
    - 0 ou 100 seulement : `sheet_counter`, `sheet_mirror`, `sheet_kiosk`, `web_1`, `web_2`, `web_3`, `web_4`, `web_5`, `web_6` ;
    - entier de 0 à 100 : `glass_left`, `glass_right`, `floor_desk`, `floor_entry`, `floor_left`, `floor_right`.

    À la création, l'objet est obligatoire et toutes les zones valent 0 (**400** `new_game`). Ensuite `null` (ou absent) reste `null` et un objet reste un objet (**422** `renov_switch`), et aucune zone ne baisse (**422** `renov_regression`). Une partie v1 passe en v2 avec `null`. Miroir serveur : `GL_TYCOON_RENOV_ZONES`, comparé par le test de parité. Le nettoyage ne donne ni argent ni statistique. Le client et le serveur de J3a se déploient ensemble : un client d'avant crée une partie sans ce bloc, que le serveur refuse.
19. **Noms** (`clubName`, `paint.name`, `hero.name`) : 1 à 28 points de code, en forme NFC ; une seule sorte d'espace (U+0020), jamais deux de suite, jamais au bord ; au moins un signe visible autre qu'un accent seul ; jamais trois accents de suite ; jamais de liant d'emoji au bord ; aucun contrôle, signe invisible ou d'inversion du sens, usage privé ni demi-code (liste de plages écrite à la main). **400** `name` sinon :
    - `clubName` : la règle, toujours ;
    - `paint.name` : vide, ou la règle ; `paint` absent admis ;
    - `hero` : absent, `null`, ou exactement `v` = 1 et `name`.

    À la création, `hero` est absent ou `null` (**400** `new_game`). Ensuite, le prénom se pose, change et s'enlève librement. L'état déjà enregistré n'est jamais rejugé. Le jeu nettoie ce qu'on tape (`cleanName`) et répare les trois noms ensemble au chargement, avant tout envoi (`repairNames`) ; le serveur ne nettoie rien : il admet exactement ce que `cleanName` rend inchangé. Un nom admis reste du texte brut (« <b> » compris) : l'affichage échappe. Le prénom n'entre jamais dans le résumé (`gl_games_summary`), et le message de refus ne répète pas le nom reçu. Miroir serveur : `includes/games_tycoon_names.php`, jugé par PHP lui-même dans `tests/tycoon/parite-noms.test.mjs`. Sans l'extension PHP `intl`, seule la forme NFC n'est pas vérifiée. Le client et le serveur de J3b-1 se déploient ensemble : le serveur d'avant refuse un prénom (`state_block`).

20. **Corps du héros** (`body`) : absent, `null`, ou exactement les onze champs du §3 (**400** `body` sinon), entiers stricts, `charges` et styles en listes fermées, un style seulement à partir de son palier. Plafond absolu : un jour de jeu donne au plus 5,1 séries parfaites à la charge du dessus (trois à plein effet, trois à moitié, six au dixième ; poids de la charge dans le gain : 0,85, 1 ou 1,15) ; la somme, sur les trois forces, de `ln((120 − stat) / 115) / ln(1 − 0,95 × 1,15 / 120)` ne dépasse ni 5,1 × (`day` − `depuis` + 1), ni `series`. Chaque charge retenue est au plus un pas au-dessus du conseil pour les forces atteintes ; `reps` ≤ 8 × `series`. À l'écriture : les forces, `series`, `jour` et chaque charge ne baissent pas, `depuis` ne change pas, un corps qui apparaît a `depuis` ≥ ancien jour, un corps présent ne disparaît plus (**422** `body_regression`) ; cette même somme × 10 s ne dépasse pas le temps réel depuis le début de partie, plus une série, et `series` est borné par le même temps (**422** `body_rate`) : une série entière dure donc au moins 10 s réelles côté jeu. À la création : absent, ou au départ.
21. **Réputation** (`longue`) : absent, `null`, ou exactement les champs du §3 (**400** `longue` sinon). Plafonds absolus : `finies` ≤ visites payées depuis `depuis` (consommables ÷ 0,50 €), plus 60 % de celles d'avant, plus les séances finies de la journée ouverte, lues dans `visits` et bornées ; `avis` ≤ 3 par matin et `propre` ≤ 2 par clôture depuis `depuis` ; `heros` ≤ 3 par jour, dans la limite de `series`, plus 6 par palier du corps ; `frise` ≤ niveau des points, et 0 le jour où la réputation entre dans une partie déjà commencée ; prénoms ≤ un au niveau 1, puis un par niveau après le douzième. À l'écriture, rien ne baisse ni ne disparaît (**422** `longue_regression`). Machines offertes, écriture `gift` à 0 €, une fois chacune, niveau atteint : `n4` (`kettlebell_rack`), `n9` (`carry_lane`), `n12` (`bike_upright`). Elles se rangent, mais ne se revendent pas (`sellItem`, et le registre côté serveur). À la création : absent, ou à zéro. Les deux blocs restent facultatifs : un ancien jeu encore ouvert dans un onglet envoie une partie sans eux, ou les renvoie tels qu'il les a reçus. Miroir serveur : `includes/games_tycoon_longue.php`, jugé par PHP lui-même dans `tests/tycoon/serveur-longue.test.mjs`. **Le serveur se met en ligne avant le jeu** : celui d'avant refuse ces blocs.
22. **Mois clos** (`books`) : `through` est une fin de mois (multiple de 30), à 15 jours au moins du jour reçu, et le compte possède déjà un jour plus tardif. Le serveur refait le bilan sur les écritures qu'il détient et exige le même. Un bilan ne recule jamais et ne disparaît jamais ; il est interdit à la création. L'ajout seul (règle 1) vaut pour les écritures restantes. Un contrat `ended` dont la dernière période payée finit avant `through` peut quitter la sauvegarde (exception à la règle 14). Le client ne le retire que si le compte le sait déjà fini. Un mois encaissé puis clos ne se rejoue pas.
23. **Lot 1** (`data/lot1.js`, éteint tant que le serveur n'a pas ces règles) : une écriture `vending:bar:d<jour>` par soir clos, 40 centimes par visite payée ce soir-là, 30 visites au plus par distributeur possédé, écrite après `consumables`. **Employés** (`data/staff.js`, `sim/staff.js`) : `equipe` est absent, ou `{ v: 1, gens: [{ id, metier, cand, depuis, soirs, niveau, bonus, conge, tache }] }`, dix personnes au plus ; prénom, salaire et vitesse se déduisent de la graine, du métier, du jour d'embauche et du candidat, et ne sont pas écrits. Embaucher est un achat (`hire_cleaner` 120 €, `hire_cashier` 150 €, `hire_coach` 180 €, `hire_technician` 160 €, rien n'est livré). Métiers : `cleaner`, `cashier`, `coach`, `technician` ; bonus : `vite`, `soigneux`, `patient`, `precis`. Plusieurs personnes par métier ; le jeu limite l'équipe à quatre places, plus une par parcelle. Une seule écriture `salary:equipe:d<jour>` par soir clos, négative ; pas d'écriture si personne n'est payé. Une version `equipe.v` inconnue du jeu est refusée au chargement. Réservé, pas encore écrit : `goal:<rang>:d<jour>`. Un bloc `equipe` abîmé (champ absent, métier inconnu, valeur hors bornes) est refusé au chargement, sauvegarde intacte : mêmes règles que le serveur (`sim/duty.js`, `soundCrew`).
24. **Terrain** (`data/terrain.js`, `sim/parcels.js`, `sim/terrain.js`, allumé sur la branche : ne pas publier le jeu avant ces règles) : `terrain` est absent, ou `{ v: 1, lots, murs }`. `lots` : parcelles dans l'ordre d'achat, chacune voisine de ce qui était déjà possédé ; autant que d'achats `parcel_1` à `parcel_6`, sans trou (le prix suit le rang : 350, 700, 1100, 1600, 2200, 2900 €). Six parcelles de 12 × 10 m : `d1` [12, 24] × [0, 10], `d2` [24, 36] × [0, 10], `a1` et `a2` derrière elles (z de 10 à 20), `b1` et `b2` au fond (z de 20 à 30). Une parcelle ne disparaît pas. `murs` : segments `[axe, x, z, type]` d'un mètre, en entiers (axe 0 le long de x, 1 le long de z ; type 0 mur, 1 porte), 400 au plus, sans doublon, entre deux mètres carrés de la salle. À la clôture d'un mois, `books.once` garde `terrain:parcel_n`. Règle 12 : x et z d'un objet sont dans la salle d'origine ou une parcelle possédée. Un bloc abîmé est refusé au chargement, sauvegarde intacte. Une pièce posée d'un geste (`sim/enclose.js`) n'écrit que des segments : rien de plus à valider. Vestiaire, douche et fontaine (`sim/breaks.js`) : états de visite `to_water`, `drinking`, `to_shower`, `showering`, sans champ nouveau (`stationId` et `timeline` existants) ; achat `shower_buy` 85 €, revente 38 €.
25. **Déco** (`data/decor.js`, `sim/decor.js`) : `decor` est absent, `null`, ou exactement `{ v: 1, objets, salle, caches }` (**400** `decor` sinon). `objets` : au plus 200 lignes `[id, structure, détails]`, identifiant d'un objet (`id`) ou d'un carton de la réserve (`uid`), au moins une des deux couleurs, sans doublon ; au-delà de 200, le jeu laisse partir d'abord les couleurs de la réserve. `salle` : lignes `[zone, couleur]`, zones `murs`, `sol`, `accueil`, `comptoir`, `bureau`. `caches` : décorations de la liste fermée `HIDEABLE`. Couleurs `#rrggbb` en minuscules. Aucun effet sur l'argent. Le bloc n'existe qu'après un premier choix et disparaît quand tout est d'origine. Refusé dans une partie neuve. Serveur : `includes/games_tycoon_decor.php`, à publier **avant** le jeu.
26. **Sauvegarde serrée** (`sim/pack.js`, interrupteur `CARDS.on` ; serveur : `includes/games_tycoon_serre.php`, à publier **avant** le jeu) : la même partie, écrite sans répéter les noms des champs. Rien ne change en mémoire. Une ligne (liste) remplace l'objet ; ce qui n'a pas exactement la forme attendue reste un objet entier, et les deux formes se mélangent.
    - `people.m` : fiche repère `{ m: 2, mots }`. `mots` est le lexique : phrases, prénoms, étapes, écrits une fois et cités par leur rang (rang 0 : `null`). Sans elle, aucune ligne n'est admise. Un jeu d'avant la refuse et n'ouvre rien.
    - `people` : `[type, prénom, statut, contrat, mémoire, causes, motif, fréquence, dernier jour, intention, bits, visites, pensées, champs en plus]` ; le type redonne le reste (modèles figés de `sim/cards.js`). Bits : 1 fidèle, 2 écrit des avis.
    - `thoughts` : `[numéro, jour, heure, visite, phrase]`, plus la personne dans la liste de la salle ; phrase : `[cause, texte, besoin]`.
    - `visits`, finies et client parti : `[personne, jour, heure, étapes, attente, propretés, service, bits, casier, note, champs en plus]`, sans leur déroulé (trajet, chronologie), que rien ne relit ; étape : `[programme, statut, attente, cause, choix, remplacement, reportée]`.
    - `visitors` : `0` quand la visite est déjà dans `visits`.
    - `contracts` : `[personne, premier jour, nombre de périodes, statut, fin demandée, paiement]`, les trois derniers facultatifs (`active`, `null`, `card`) ; les périodes se suivent de 30 en 30 jours.
    - `ledger`, abonnements : `[contrat, période, jour, heure, motif]`.

    Le serveur vérifie chaque ligne (**400** `serre` sinon), redonne leur forme entière aux contrats, aux abonnements et aux visites du jour, puis applique toutes les règles ci-dessus. L'état stocké reste le texte reçu. Les formes d'avant (entière, fiches `m: 1`) se relisent. Une forme nouvelle ou un modèle changé demande un autre numéro `m`. Une valeur trop longue pour le lexique fait écrire toute la partie en entier.

Limites connues : les offres à usage unique (lots subventionnés, offres du tutoriel, ouverture du catalogue) ne sont contrôlées que par le client ; un client modifié peut racheter un lot à son prix, sans gain d'argent (la revente est inférieure au prix). L'omission des consommables (au plus 0,50 € par visite) n'est pas détectable par le serveur. Sans simulation côté serveur, un client modifié peut encore inventer des inscriptions dans les bornes ci-dessus (20 par jour, jours bornés par le temps réel) : le gain reste du même ordre qu'une partie très réussie et n'ouvre aucun classement.

## 5. Purge et identifiants

Appelée à chaque passage au jour suivant et par la migration. Elle ne touche jamais au registre.

| Donnée | On garde |
|---|---|
| `visits` | jour courant et veille ; toute visite citée par un avis (`reviews[].visitId`), un rappel (`callbacks[].retryOf`), une autre visite (`retryOf`) ou une promesse |
| `people` | lié à un contrat, un rappel, un avis, une promesse, ou une visite de moins de 30 jours |
| `reviews` | les 60 plus récents et tous ceux qu'une quête active ou un rappel cite |
| `thoughts` | les 200 plus récentes |
| `report`, `dayStats` | les 14 derniers jours |
| `pendingEvents` | rien (jamais sauvegardé) |

Les identifiants ne sont plus calculés depuis une longueur de tableau (une purge créerait des doublons). Ils viennent de `seq` ; à la migration, chaque compteur part du plus grand numéro existant + 1.

Cibles testées (non-régression, mesurées après la mise en œuvre) : `devSkipTo(91)` < **500 Ko** (440 Ko mesurés) et `devSkipTo(365)` < **900 Ko** (798 Ko mesurés), caisse = registre, identifiants uniques ; Q08 (« Comparer ») fonctionne après une purge. La cible initiale de 300 Ko à J91 était incompatible avec les règles de conservation (registre jamais purgé, contrats en cours, 200 pensées, 400 évènements).

**Une partie d'un an** (`un-an.test.mjs`, machines achetées au fil des jours, clôture et fiches courtes allumées) : 457 Ko à J365, plus gros envoi de la soirée 728 Ko, limite 1 172. Le poids ne monte presque plus après J180. Avec la sauvegarde serrée (règle 26) : 185 Ko à J365, plus gros envoi 263 Ko. Ordre de mise en service : le serveur, puis le jeu.

## 6. Ce qui reste hors sauvegarde

La série en cours (`Game.set`) : quittée en route, elle est perdue, comme un geste de ménage pas fini. Masque détaillé de la poussière (recréé du pourcentage, d'un seul tenant depuis un bord), pièces finies d'une machine en cours d'essuyage (seule sa saleté `items[].dirt` est gardée), photo avant / après. Le ménage n'émet aucun évènement : `eventSeq` et `eventsLog` ne bougent pas. Page quittée en plein geste : le pourcentage atteint est enregistré avant l'envoi de départ. L'histoire (J3b-1) : intro vue, première nuit (elle se déduit : jour 1, `renov` présent, Q01 pas finie), bonnet du lendemain ramassé, pages du carnet lues, fenêtre de Marc. Position du joueur, objet porté, caméra, réglages graphiques et sonores (ces derniers en `localStorage`, jamais de secret), aide à l'essuyage déjà dite (`wipeSeen`, même endroit). Le joueur réapparaît à l'entrée ; un objet porté retourne au stock.
