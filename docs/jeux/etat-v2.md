# Gym Tycoon : contrat de l'état sauvegardé v2

Source unique des règles partagées par la simulation (`static/jeux/gym-tycoon/js/`) et le serveur (`includes/games_tycoon.php`, `includes/games_tycoon_renov.php` et `includes/games_tycoon_names.php` du dépôt de l'app, chargés par `includes/games.php`). Toute règle ajoutée ici est codée **des deux côtés dans le même lot de travail**, avec un test de chaque côté.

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
2. Ajoute les blocs facultatifs avec leur valeur par défaut (§3) s'ils manquent.
3. Supprime `pendingEvents`.
4. Ne modifie **jamais** les écritures existantes du registre (ajout seul) : une revente v1 sans `def` reste telle quelle ; le serveur la tolère parce qu'elle fait partie du registre déjà enregistré (§4).
5. Crée `seq` (§5) puis applique la purge une fois.
6. Pose `v: 2`.

## 2. Champs de premier niveau (liste blanche)

Le serveur refuse tout autre champ en v2.

`v seed rng day t phase clubName cashCents ledger items inventory orders nextUid people contracts visitors visits promises thoughts reviews calls messes queue reservations dayStats closedDays quests flags scenario eventsLog eventSeq paint nextDueDay activeMembers objective ledgerSeq layoutVersion schedule report callbacks purchaseSeq seq renov parcels body hero`

- `seq` (nouveau) : compteurs d'identifiants `{ visit, person, review, promise, call, contract }` (§5).
- `pendingEvents` : interdit en v2 (toléré en v1).

Bornes de taille (serveur) : `people` ≤ 3 000 entrées, `contracts` ≤ 3 000, `visits` ≤ 3 000, `reviews` ≤ 400, `thoughts` ≤ 400, `calls` ≤ 400, `eventsLog` ≤ 400, `ledger` ≤ 20 000, `items` ≤ 200, `inventory` ≤ 200, `orders` ≤ 200, `closedDays` ≤ 100 000. Texte total ≤ 1 Mo (inchangé).

## 3. Blocs facultatifs

| Bloc | Défaut | Jalon qui le remplit | Règle serveur |
|---|---|---|---|
| `renov` | `null` dans une partie d'avant (salle déjà propre) ; objet, toutes les zones à 0, dans une partie neuve | J3a (rénovation), **en service** | règle 18 du §4 |
| `parcels` | `[]` | J3b (cartons du matin) | absent ou tableau vide |
| `body` | `null` | J6 (corps du joueur) | absent ou `null` |
| `hero` | `null`, partie neuve comme partie d'avant | J3b-1 (prénom du héros), **en service** | règle 19 du §4 |

Chaque jalon qui remplit un bloc ajoute sa règle serveur et son test PHP dans le même commit. `parcels` et `body` sont encore inertes.

Forme de `renov` (251 octets) : `{ v: 1, zones: { <identifiant>: <entier de 0 à 100> } }`, 15 zones, liste fermée dans `data/renov.js` (`ZONES`). `createState()` le crée (`freshRenov()`), la migration et les parties d'avant gardent `null`. Règles du jeu : `sim/cleaning.js`.

Forme de `hero` : `null`, ou exactement `{ v: 1, name: "Zoé" }`. Écrit par `Game.nameHero(texte)` ; un champ vidé remet `null`. Règle commune aux trois noms : `sim/names.js`.

## 4. Registre de caisse

Entrée : `{ id, type, ref, period, day, t, cents, note, offer?, def? }`. Montants entiers en centimes. Somme des `cents` = `cashCents`.

| Type | Montant | Identifiant | Compte |
|---|---|---|---|
| `opening_float` | `60000` | `opening_float:fund` | exactement une, en première position |
| `purchase` | `-prix(offer)` (`GL_TYCOON_OFFERS`) | `purchase:<rid>` | une par identifiant ; `treadmill_demo` (0) une fois au plus, seulement si la caisse courante (somme des écritures qui précèdent) est sous 16 000 |
| `subscription` | `4200` | `subscription:<contrat>:<période>` | une par contrat et par période ; `0 ≤ période ≤ floor((day - 1) / 30)` ; la période `p ≥ 1` exige l'écriture de la période `p − 1` du même contrat |
| `fixed_costs` | `-1500` | `fixed_costs:club:d<jour>` | **exactement une par jour de `closedDays`**, aucune pour un jour non clôturé |
| `consumables` | `≤ 0`, multiple de 50, `≥ -50000` | `consumables:visits:d<jour>` | une par jour au plus, jour clôturé |
| `resale` | `= GL_TYCOON_RESALE[def]` | `resale:<ref>` | `def` obligatoire en v2 ; reventes d'un `def` ≤ exemplaires possédés (banc de départ + livraisons des achats) ; le tapis de démonstration ne se revend jamais |

Valeurs de revente (`DEFS[def].resale`, miroir serveur `GL_TYCOON_RESALE`) : `bench` 6000, `dumbbell_rack` 3500, `kettlebell_rack` 3000, `carry_lane` 2500, `bike_upright` 3500, `treadmill` 9000, `lockers` 3000, `wc` 2500, `pec_fly` 14000, `lat_pulldown` 18000, `leg_curl` 12000. Le test de parité compare ces valeurs aux deux endroits.

Règles d'écriture (serveur, `gl_games_assert_tycoon_delta($old, $new, $elapsedMs, $sinceStartMs)`) :
0. **Seules les nouvelles écritures** (au-delà du registre déjà enregistré) passent par toutes les règles du tableau ci-dessus. Les écritures déjà enregistrées ont été validées à leur arrivée (une revente v1 sans `def` y est donc tolérée). Les comptes (une par période, frais fixes par jour clôturé, exemplaires possédés) se calculent sur le registre entier.
1. **Ajout seul** : le registre reçu commence par le registre déjà enregistré, entrée par entrée, **tous les champs identiques** (`id`, `type`, `ref`, `period`, `day`, `t`, `cents`, `note`, `offer`, `def`).
2. **Jours bornés par le temps réel, en cumul** : `new.day ≤ 1 + floor((maintenant − début de partie) / 120000)`, le début de partie étant `created_ms` de la ligne, remis à l'heure courante quand le joueur recommence. Côté jeu, chaque soirée dure au moins **150 s réelles**, tout le monde refusé et toutes vitesses comprises : le rideau ne se baisse pas avant 18 h 30 (`CFG.open.dayCurtain`), et « Calme » avance de 18 s de jeu par seconde réelle au plus (`CFG.speeds.calm`). Le premier soir commence à 18 h : le rideau attend 18 h 40 (`CFG.open.preopenCurtain`), et la préparation (Q01 à Q03) s'ajoute. Garanti par `tests/tycoon/soirees.test.mjs` ; changer l'un de ces réglages impose de refaire ce calcul, jamais de baisser la borne du serveur. (Une borne par synchronisation ne suffit pas : avec 150 requêtes par minute, elle laissait avancer de 150 jours par minute.)
3. **Débit des nouvelles écritures** : au plus `80 × (jours avancés + 1)` nouvelles écritures par synchronisation.
4. La journée ne recule jamais (règle existante). `closedDays` contient **chaque jour de 1 à day − 1** (on ne passe au jour suivant qu'après la clôture), éventuellement `day`, rien d'autre, sans doublon. Les frais fixes de ces jours sont donc tous exigés.
5. Retour de v2 à v1 refusé : **422** `downgrade`.
6. Passage de v1 à v2 : l'ancien état est archivé dans `game_save_history` avec la raison `before_migrate`, puis `schema_version` vaut 2.
7. **Écritures v2 uniquement.** Une écriture en v1 est refusée (**422** `migrate_required`) : le client v2 migre toujours au chargement. Une ligne encore en v1 passe en v2 à sa première écriture (archive `before_migrate`). Le client v2 et le serveur v2 se déploient ensemble.
9. **Création** : une nouvelle partie est forcément une partie neuve : jour 1, registre réduit à `opening_float`, `contracts` vide, `items` réduit au banc de départ rangé (`i1`, `bench`, `stored: true`), `inventory` et `orders` vides, salle à nettoyer (règle 18).
10. **Contrats** : chaque entrée de `contracts` a la forme `{ id, personId, formula: 'libre', priceCents: 4200, startDay, paidPeriods, status, cancelAt, payment }`, clé = `id`, `1 ≤ startDay ≤ day`, `paidPeriods` liste croissante d'entiers, `status` ∈ `active`, `ask`, `cancelling`, `ended`, `payment` ∈ `card`, `cash`. Une nouvelle écriture `subscription` de période `p` exige un contrat existant dont `paidPeriods[p]` existe, vaut `startDay + 30 × p` et ne dépasse pas le jour de l'écriture ; la période 0 est écrite le jour même de `startDay`.
11. **Inscriptions par jour** : au plus **20** écritures `subscription` de période 0 par jour, et au plus 20 contrats de même `startDay` (la simulation fait arriver au plus 9 nouveaux visiteurs par jour, plus les retours d'essai ; mesuré : 6 au plus sur 365 jours).
12. **Équipement possédé** : pour chaque `def`, les exemplaires présents dans `items`, `inventory` et `orders` (hors tapis de démonstration) ne dépassent pas les livraisons des achats du registre (`GL_TYCOON_OFFER_DELIVERS`, miroir de `OFFERS[].delivers`, vérifié par le test de parité) plus le banc de départ, moins les reventes. Un seul tapis de démonstration au plus, et seulement si l'achat `treadmill_demo` existe. Forme d'un objet : `id` texte, `def` connu, `x` dans [0, 12], `z` dans [0, 10], `rot` entier de 0 à 3, `stored` booléen, `status` ∈ `ok`, `broken`.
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

Limites connues : les offres à usage unique (lots subventionnés, offres du tutoriel, ouverture du catalogue) ne sont contrôlées que par le client ; un client modifié peut racheter un lot à son prix, sans gain d'argent (la revente est inférieure au prix). L'omission des consommables (au plus 0,50 € par visite) n'est pas détectable par le serveur. Sans simulation côté serveur, un client modifié peut encore inventer des inscriptions dans les bornes ci-dessus (20 par jour, jours bornés par le temps réel) : le gain reste du même ordre qu'une partie très réussie et n'ouvre aucun classement.

## 5. Purge et identifiants

Appelée à chaque passage au jour suivant et par la migration. Elle ne touche jamais au registre.

| Donnée | On garde |
|---|---|
| `visits` | jour courant et veille ; toute visite citée par un avis (`reviews[].visitId`), un rappel (`callbacks[].retryOf`), une autre visite (`retryOf`) ou une promesse |
| `people` | lié à un contrat, un rappel, un avis, une promesse, ou une visite de moins de 30 jours |
| `reviews` | les 60 plus récents et tous ceux qu'une quête active ou un rappel cite |
| `thoughts` | les 200 plus récentes |
| `report` | les 14 derniers jours |
| `pendingEvents` | rien (jamais sauvegardé) |

Les identifiants ne sont plus calculés depuis une longueur de tableau (une purge créerait des doublons). Ils viennent de `seq` ; à la migration, chaque compteur part du plus grand numéro existant + 1.

Cibles testées (non-régression, mesurées après la mise en œuvre) : `devSkipTo(91)` < **500 Ko** (440 Ko mesurés) et `devSkipTo(365)` < **900 Ko** (798 Ko mesurés), caisse = registre, identifiants uniques ; Q08 (« Comparer ») fonctionne après une purge. La cible initiale de 300 Ko à J91 était incompatible avec les règles de conservation (registre jamais purgé, contrats en cours, 200 pensées, 400 évènements).

**À faire avant l'ouverture (J9)** : le registre (≈ 700 o par jour) et les contrats terminés grossissent sans fin ; vers J470 l'état dépasserait 1 Mo. Prévoir une **clôture mensuelle du registre** : les écritures d'un mois clos sont remplacées par une écriture de report dont le serveur vérifie le montant sur le registre qu'il détient déjà, et les contrats terminés depuis plus de 30 jours sont résumés.

## 6. Ce qui reste hors sauvegarde

Masque détaillé de la poussière (recréé du pourcentage, d'un seul tenant depuis un bord), pièces finies d'une machine en cours d'essuyage (seule sa saleté `items[].dirt` est gardée), photo avant / après. Le ménage n'émet aucun évènement : `eventSeq` et `eventsLog` ne bougent pas. Page quittée en plein geste : le pourcentage atteint est enregistré avant l'envoi de départ. L'histoire (J3b-1) : intro vue, première nuit (elle se déduit : jour 1, `renov` présent, Q01 pas finie), bonnet du lendemain ramassé, pages du carnet lues, fenêtre de Marc. Position du joueur, objet porté, caméra, réglages graphiques et sonores (ces derniers en `localStorage`, jamais de secret), aide à l'essuyage déjà dite (`wipeSeen`, même endroit). Le joueur réapparaît à l'entrée ; un objet porté retourne au stock.
