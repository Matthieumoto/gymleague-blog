# J3b : l'histoire. Contrat

Écrit le 22/12/2026, sur la copie figée du jeu (rénovation J3a comprise). Ce document dit **quoi écrire, où, dans quel ordre, et quand c'est fini**. Les règles s'appellent H1, H2… Quand un texte du jeu est cité, il est exact : on le recopie, on ne le retouche pas.

Repères : plan = `sim/plan.js` (x vers la droite, z s'éloigne de la façade, rue à z négatif, y vertical, mètres). Cap 0 = +z. Chemins depuis `static/jeux/gym-tycoon/js/`, sauf mention. Le texte de ce document a des apostrophes droites ; dans le jeu et dans les blocs de code, elles sont courbes.

Essais faits pour ce contrat, dans `/private/tmp/claude-501/s/220769054276/scratchpad/histoire/` : textes et règles pures dans `finition/jeu`, règle serveur des noms dans `finition/serveur`, intro rejouée dans `contrat-travail/scene`, silhouettes et variante debout dans `finition/scene`, touche d'attente et mains levées dans `finition/jeu-soir`. À lire, pas à recopier : tout est à réécrire proprement, tests d'abord.

> **Décisions prises le 22/12/2026** (Matt : « me pose pas de question, fais comme il te semble bon »).
> - Section 20 : les trois recommandations sont retenues. Noms confirmés par Matt (Dylan, Enzo, carnet de Louise, Marc ancien gérant). Bonnet gardé. Touche F en ×3.
> - « `main` après la fusion de J3a » se lit : la branche `feat/tycoon-premiere-personne`, une fois J3a commité. Rien ne va sur `main`.
> - **H14 est remplacée.** L'aplat bleu nuit de la maquette ressemble à du carton découpé, alors que Matt demande des personnages réalistes. À la place : de vrais corps habillés, avec leurs matières, éclairés par la rue. Le héros baisse les yeux : le cadre s'arrête sous le menton dès qu'ils sont proches, et le regard vers le haut est borné pendant ces plans. De loin, la tête est dans l'ombre d'une capuche ou d'une casquette. Mains dans les poches, sauf la poussée. Reste vrai : aucun visage visible, aucune couleur de peau à lire, poids total de J3b-1 à 14,85 Mo au plus. À contrôler sur captures, plans 3, 4 et 5.
> - Les contrôles « auprès de trois personnes » et « écouté par une personne » ne bloquent pas le code. Ils restent à faire et sont signalés à Matt à la livraison.

---

## 0. En bref

| Livraison | Contenu | Condition |
|---|---|---|
| **J3b-1, l'histoire** (à coder maintenant) | intro dans la rue, première nuit, appels de Marc, prénom, le lendemain et son bonnet, carnet, « laisser passer le temps » | aucune |
| **J3b-2, les cartons** | livraison en carton avant l'ouverture, rideau levé par le joueur chaque jour, mains levées tous les soirs | après J3b-1 |
| **J3b-3, le camion** | fourgon, trottoir praticable, diable | après J3b-2 ; se sert de la rue de l'intro |

**L'histoire en six lignes.** Un soir d'octobre, on barre le trottoir à un garçon. On le pousse, on marche sur son bonnet. Il court, passe sous un rideau de fer resté à moitié, le baisse, pleure. Quand il remet le courant, le téléphone sonne : l'ancien gérant habite en face, et un camion doit vider la salle demain. Le garçon répond : « Ne le faites pas venir. » L'autre lui laisse la nuit. Le lendemain, le bonnet est sur le paillasson, avec les clés et un mot.

**Ce que le joueur comprendra plus tard.** Marc a tout vu de sa fenêtre et n'a pas bougé. Louise avait entendu, elle aussi, et n'avait pas bougé. L'un des deux garçons non plus. L'histoire parle d'une porte, et de ceux qui ont vu sans bouger. Le jeu ne le dit jamais.

---

## 1. La version choisie

Notes sur 5. Les trois versions sont dans `histoire/versions/`.

| Critère | Marc | Carnet | Corps |
|---|---|---|---|
| Crédibilité | 4 | 4 | 4 |
| Émotion sans pathos | 4 | 5 | 5 |
| Respect | 4 | 4 | 3 : ramper à plat ventre, sifflé « comme un chien » |
| Clarté du jeu | 4 | 3 : deux sauts dans le temps, une porte d'Axial | 4 |
| Justesse des dialogues | 5 | 4 | 3 : premier appel trop chargé |
| Accord avec la suite | 4 | 5 | 4 |
| Faisabilité | 5 : c'est le trajet déjà joué dans la maquette | 2 : façade d'Axial, reflet, verre dépoli à bâtir | 2 : 36 m de façades, étape de plus |
| **Total** | **30** | 27 | 25 |

**Base : la version « Marc ».** Elle a la voix la plus juste, elle donne une raison à la décision déjà prise (c'est lui qui appelle), et son émotion se paie dans la première heure, pas vingt jours plus tard.

| Greffe | Vient de | Pourquoi |
|---|---|---|
| Les trois notes sifflées, à la place de la bague | carnet | Le carnet peut les nommer : à quatorze ans, le même garçon les sifflait déjà. |
| « Tu t'es trompé de trottoir », puis « de porte », puis « Non. C'est la bonne. » | carnet | Une phrase qui revient et se retourne. |
| La question de Louise : « Tu commences par quoi ? » | carnet | Elle ferme l'histoire et sert à tous les clients. |
| « Avant l'ouverture » à la place de l'heure | carnet | On n'ouvre pas une salle en une demi-heure. |
| Le camion qui doit tout vider, et « Ne le faites pas venir » | corps | Explique les 600 € et donne au héros sa première décision. |
| Essuyer ses yeux : le premier coup de chiffon | corps | Un geste, pas un commentaire. |
| L'appel du soir devient une vraie question : « Alors, il reste combien ? » | ce contrat | Marc l'a écrit le matin, avec les clés. Le joueur répond, puis Marc conseille. |

---

## 2. La logique de l'histoire

**H1. Les gens.** Louise et Marc n'ont pas de nom de famille à l'écran.

| Qui | Âge | Rôle |
|---|---|---|
| Le héros | une vingtaine d'années | Habite le quartier. Son prénom est au joueur. |
| **Louise** | 72 ans | A ouvert la salle il y a 32 ans, l'a tenue 28 ans. **Vivante**, partie vivre chez sa sœur. |
| **Marc** | 49 ans | Son fils. **Ancien gérant**, trois ans. Habite au premier étage, juste en face. |
| **Suzanne** | | Propriétaire des murs. |
| **Jo** | | Femme à tout faire, là depuis le premier jour. |
| **Inès** | | Comptait à la porte ceux qui repartaient. |
| **Dylan, Enzo** | 21 ans | Jamais nommés dans J3b : « L'un », « L'autre ». À 14 ans, Dylan venait ici le mercredi. |

Le lien entre Louise et Marc ne se dit pas d'un coup : « mon fils » à la quatrième page du carnet, « maman » à la neuvième.

**H2. Les dates.** Aucune année n'est écrite dans le jeu. Le carnet compte depuis l'ouverture (« première année », « vingt-cinquième année ») : c'est ce qui permet de situer D.

| Quand | Quoi | Où ça se voit |
|---|---|---|
| Il y a 32 ans, 11 mars | Louise ouvre. Marc a 17 ans. | page 2, « premier jour » |
| Il y a 7 ans | D. vient le mercredi. Son copain reste dehors. | page 8, « vingt-cinquième année » |
| 28 ans après l'ouverture, 30 juin | Elle donne les clés à Marc. | page 9, « dernier jour » |
| L'an dernier, juin | Le chantier : façade en verre, borne, logiciel. Payé avec les abonnements de septembre. | A5 |
| L'an dernier, septembre | 312 abonnés. À 18 h 12, 52 personnes à la porte, 38 dans le logiciel. | A3, Q24 |
| L'an dernier, 14 novembre | Marc ferme, met les draps, coupe le courant. Jo cache le banc. | page 10 |
| Fin septembre | Marc donne son préavis à Suzanne. Le loyer est payé jusqu'à fin décembre. | appel |
| Octobre, la veille | Le loueur reprend ses machines et laisse le rideau à moitié. | traces au sol, appel |
| **Octobre, ce soir** | **L'intro, puis Q01.** | |
| **Le lendemain** | **Jour 1 du jeu**, Q02 à Q06. | |
| Début janvier | Jour 90. Le loyer payé par Marc s'arrête, choix de Suzanne. | Q40 |

Octobre, parce que les arbres de la rue ont leurs feuilles et qu'un loyer payé d'avance au 1er octobre court jusqu'à fin décembre.

**H3. Les questions du joueur ont toutes une réponse.**

| Question | Réponse |
|---|---|
| Pourquoi c'est ouvert ? | Le loueur est passé hier et n'a pas baissé le rideau. Marc dit qu'il est passé ; le rideau à moitié dit le reste. |
| Pourquoi du courant ? | Marc a coupé au tableau, pas au compteur. |
| Pourquoi un téléphone ? | La ligne est restée au nom de Marc. Sans courant, il ne sonne pas. |
| Comment sait-il ? | Il habite en face. Une fenêtre s'allume (H25). |
| Pourquoi 600 € ? | C'est le prix du camion qui devait vider la salle. Il attendra. |
| Pourquoi le loyer est payé ? | C'est son préavis : il devait rendre la salle vide. |
| Pourquoi laisser faire un inconnu ? | Le soir, il ne laisse qu'une nuit. Les clés viennent le lendemain, quand il a vu la lumière rester allumée. Il n'y a rien à voler. Et il a tout vu de sa fenêtre. |
| Où le héros a-t-il dormi ? | Dans le bureau. L'écran du lendemain le dit. |
| Pourquoi Marc ne vient-il pas ? | « Moi, la porte, je n'arrive plus à la passer. » |
| Rouvrir coûte moins que le camion ? | Oui : 180 + 80 + 60 + 45 = 365 €. Un test le garde vrai. |
| Pourquoi 1 800 € à la fin « Indépendance » ? | Les trois loyers avancés par Marc. |
| Les 15 € par jour ? | Courant, eau, ligne, assurance. Pas le loyer. |
| Pourquoi le banc est resté ? | Il est à la salle, pas au loueur (page 3). Jo l'a caché (page 10). La barre et les disques sont partis : d'où le kit. |
| « Les Forges » si le joueur change le nom ? | C'est le quartier. « Le contrat des Forges » (A4) reste juste. |

**H4. Le loyer payé jusqu'à fin décembre n'est jamais un compte à rebours** : ni jauge, ni rappel, ni pénalité. C'est une phrase dans un appel.

**H5. Ton.** Phrases courtes, mots concrets. Personne ne commente l'émotion. Aucun texte **et aucun son** ne parle du corps du héros. Marc avoue parfois une erreur, jamais à chaque appel. Il parle d'expérience, jamais en chef, et deux appels ne se ressemblent pas. Une page du carnet peut finir sur une course à faire : Louise note, elle ne conclut pas.

---

## 3. L'intro

**H6. Durée : 80 s** si le joueur répond tout de suite, 89,4 s s'il ne touche à rien (mesuré). Trajet guidé, tête libre (±34° de côté, ±20° de haut en bas), retour seul. Aucun échec possible.

**H7. Quand elle joue.** Partie vierge seulement : jour 1, 17 h 30, `renov` présent et toutes les zones à 0, aucune mission finie, `quests.flags` vide (`state.flags` contient déjà `guided` dans toute partie neuve). Fonction pure `wantsIntro(state)`. Rien n'est sauvegardé. Rechargée au milieu : elle recommence. Partie d'avant (`renov` null) : jamais.

**H8. L'écran d'avant.** Fond noir, après le chargement.

> L'histoire commence par une bousculade et des mots blessants, dans la rue.
> **[ Commencer ]** **[ Passer l'intro ]**

Deux boutons de même taille. « Commencer » a le focus : Entrée suffit. Ce geste débloque le son et demande la capture de la souris. Capture refusée : l'intro joue quand même.

**H9. Passer.** « Passer » reste en bas à droite tout le temps, avec sa touche : **Entrée**. Un seul appui, sans confirmation. À la souris ou au doigt : sur le bouton seulement. Souris capturée, il n'y a pas de curseur : Entrée, ou Échap puis « Passer l'intro » (H17). Espace et un clic ailleurs ne passent jamais : ils font le geste demandé, comme E. Un appui répété (`e.repeat`) et les 0,8 premières secondes ne comptent pas, sinon l'Entrée de « Commencer » passerait tout.

Résultat : noir de 0,4 s, puis une phrase sur ce noir, 6,5 s, qu'un nouvel appui abrège :

> Un soir d'octobre, deux garçons t'ont barré le trottoir. Ton bonnet est resté sous une voiture. Tu t'es caché ici.

Ensuite, exactement le même état qu'à la fin. La même phrase s'affiche si l'intro est sautée parce que la rue ou les corps ne sont pas arrivés. Sans elle, celui qui passe ne comprend ni le noir, ni le bonnet du lendemain.

**H10. Plan par plan.** Les heures sont celles de l'horloge de l'intro. Elle s'arrête pendant l'attente d'un geste.

| Plan | Secondes | On voit | On entend | Le joueur |
|---|---|---|---|---|
| **1. Noir** | 0 à 4,6 | Rien, puis la rue de nuit. | Ses pas. La rue au loin. Aucun souffle. | rien |
| **2. La rue** | 4,6 à 20 | Le trottoir. Une salle éteinte, « Les Forges », un rideau de fer à moitié levé : le regard s'y arrête une seconde et repart. | Ses pas. À 17 s, trois notes sifflées, devant. | regarde |
| **3. Les deux** | 20 à 31 | Deux silhouettes sous un lampadaire barrent le trottoir, les mains dans les poches. | Les voix sont des sous-titres. | regarde |
| **4. Poussé** | 31 à 33 | L'un tend les bras. Recul de 0,8 m, le regard tombe au sol. | Un choc sourd. Son souffle, pour la première fois. | regarde |
| **5. Le bonnet** | 33 à 43 | Un bonnet gris par terre. L'invite. **S'il appuie**, la vue se baisse et une chaussure se pose dessus. **S'il n'appuie pas, il reste debout** : il regarde, la chaussure se pose quand même. Le bonnet file sous une voiture. | La semelle, le tissu. | **E : « Ramasser ton bonnet »**. Facultatif : l'invite s'efface après 2,5 s. |
| **6. Courir** | 43 à 51 | Demi-tour dans le noir. Le trottoir en sens inverse, la vue brouillée. | Pas de course, souffle haché. | regarde |
| **7. Le rideau** | 51 à 58,4 | Il se baisse, passe dessous, se retourne. Il le tire jusqu'au sol. | La rue s'étouffe. Le rideau. | **E tenu : « Baisser le rideau »** (seul après 4 s) |
| **8. Derrière la vitre** | 58,4 à 71 | Il recule. Deux silhouettes passent dehors. Une ombre s'arrête sur le mur, puis s'en va. | Des pas. Trois notes. Puis deux, et plus rien. | regarde |
| **9. Plus rien** | 71 à 80 | La vue est encore brouillée. Elle devient nette. Des draps, de la poussière, des traces au sol. | Le souffle ralentit, puis s'arrête. | **E tenu : « Essuyer tes yeux »** (seul après 3 s) |

Fin : la vue est, au millimètre, la pose de départ du jeu (x 5,536 ; z 2,65 ; cap 2,0944 ; regard −0,2). Aucune coupe. La carte « Regarde s'ils sont partis » arrive une seconde après.

**H11. Sous-titres.** Texte exact et heures : annexe C, `data/intro.js`. Toujours affichés, quel que soit le réglage. Celui qui parle est écrit devant, plus clair : « L'un », « L'autre », « Toi ». C'est nécessaire : « Laisse. Viens. », dit deux fois par L'autre, est la seule façon de reconnaître Enzo plus tard.

**H12. Caméra et courbes.** Annexe D. Entre 34 et 44 s, deux jeux de hauteur et de regard : celui qui se baisse, celui qui reste debout. Même durée, mêmes textes. Contrôlé par calcul dans les deux cas : 87° par seconde au plus, cap et regard réunis, 3 m/s au plus, demi-tour caché par un noir. Champ de vision du joueur, jamais changé.

**H13. Le bonnet.** Un seul maillage fait en code (600 triangles au plus) : maille grise, un revers. La même pièce sert le lendemain. Dans la rue il prend la lumière du lampadaire et reste hors de l'ombre des jambes : z entre −1,6 et −1,9 ; la chaussure suit.

**H14. Les silhouettes.** Un seul corps, `homme-survetement`, sans ses images, deux carrures (1,09 × 1,03 et 0,94 × 0,96). Les mêmes dans la rue et derrière la vitre.
- **Aplat bleu nuit, jamais brun ni noir chaud** : de près, une matière sombre et chaude se lit comme une peau. Couleur de l'essai : 0x161b26.
- Tête, cheveux et mains : une seule couleur, sans relief ni liseré. Ni yeux, ni nez, ni doigts lisibles, à aucune distance. Les os donnent la limite (tête, cou, mains, doigts).
- Vêtements : un voile de relief très faible, assez pour lire les bras pendant la poussée. Ombre longue au sol.
- Mains dans les poches, sauf pendant la poussée. Page 8 du carnet, D. attend « les mains dans les poches ».
- **Contrôle avant de continuer le lot** : montrer les plans 3, 4 et 5 à trois personnes sans rien expliquer et demander « tu vois qui ? ». Si une seule parle d'une couleur de peau, on refait.

**H15. Les larmes.** La passe après l'image de la maquette : bords flous, centre lisible, coulées lentes. Sa force suit l'annexe D ; le geste du plan 9 l'efface. Rendre la mémoire vidéo à la fin.

**H16. Les sons.** Tous en WebAudio, dans `fp/sounds-intro.js`.

| Nom | Recette de départ | Où |
|---|---|---|
| `pave` | choc grave de 80 à 46 Hz et bruit bref à 900 Hz (maquette). Même recette et même niveau pour les trois personnes | pas dehors |
| `breath` | deux bouffées de bruit filtré, inspiration plus aiguë (maquette). Une toutes les 1,2 s pendant la fuite, puis de plus en plus lent, jusqu'au silence | **plans 4 à 9, jamais avant** : on entend la peur, pas la marche. Une fois, long et calme, devant le miroir (H42) |
| `whistle` | do dièse, fa dièse, fa : 1 109, 1 480, 1 397 Hz ; 0,16, 0,16 et 0,34 s ; sinus, léger vibrato, un peu de souffle à 1,6 kHz. Option : nombre de notes (3 ou 2) ; à deux notes, il reste suspendu en haut | plans 2 et 8, page 8 du carnet |
| `sole`, `cloth` | bruit très court à 500 Hz ; glissement à 1,2 kHz | plan 5 |
| `keys` | six chocs au-dessus de 5 kHz, résonances à 3,1 et 4,7 kHz | le lendemain |
| rue étouffée | filtre passe-bas sur toute la scène, de 8 000 à 500 Hz | plan 7 |

Les trois notes sont hors de la gamme du ménage (do, ré, mi, sol, la) : on ne peut pas les prendre pour une récompense. **Jamais la suite sol, mi, la, à aucune hauteur** : c'est l'air de la moquerie des enfants. Avant tout autre code du lot 3, faire écouter les trois notes à trois personnes. Si l'une chante « nananère » ou nomme un air, changer. **Aucun rire.** Aucune voix.

**H17. Pause.** Échap ou souris perdue : tout s'arrête, son compris. Voile noir léger, « Reprendre » et « Passer l'intro ». Le menu pause ordinaire ne s'ouvre pas.

**H18. Revoir.** « Revoir l'intro », dans le menu pause.
- Tant que `wantsIntro(state)` est vrai, elle rejoue en entier. Celui qui l'a passée par erreur ne perd rien.
- Ensuite, l'image s'arrête à 51 s, dans un noir, juste avant le passage sous le rideau : la suite montrerait la salle d'aujourd'hui, avec ses machines et ses clients. Le son et les sous-titres continuent sur ce noir jusqu'à 71,3 s, sans geste à faire. Puis retour au jeu.
- L'état de la partie est identique avant et après, au caractère près. Les fichiers manquants se chargent derrière un noir.

**H19. Animations réduites.** Treize plans fixes séparés par un fondu de 0,45 s. Ni larmes, ni balancement. Mêmes textes, mêmes gestes.

---

## 4. La première nuit et le lendemain

**H20. La première nuit** va du début à la fin de Q01. Fonction pure `firstNight(state)` dans `sim/evening.js` : `day === 1`, `renov` présent, `quests.done.Q01` absent. Elle se déduit, rien n'est sauvegardé. La simulation ne change pas : jour 1, 17 h 30, horloge arrêtée.

| Affichage | Pendant la nuit | Après Q01, avant l'ouverture | Ensuite |
|---|---|---|---|
| Dehors | nuit (heure de rue 20) | jour, 17 h 30 | l'heure du jeu |
| Pilule en haut à droite | rien ; **600,00 €** dès que l'appel a sa réponse | « J1 · Avant l'ouverture · 600,00 € » | comme aujourd'hui |
| Menu pause | « Les Forges, un soir d'octobre » | « Les Forges, jour 1, avant l'ouverture » | comme aujourd'hui |
| Barre du PC | « Un soir d'octobre » | « Jour 1, avant l'ouverture » | comme aujourd'hui |

Une fonction pure les donne toutes : `fp/moment.js`, `momentOf(state)` → `{ clock, day, cash, phrase }` (`phrase` : « un soir d'octobre », « jour 1, avant l'ouverture », « jour 1, 18 h 23 », pour le menu pause et le PC).

**H21. La salle de nuit.** Courant coupé : la lampe « jour » devient le lampadaire du trottoir (même lampe, même ombre, 3,3 m de haut, teinte 0xffb87c). Aucune lampe de plus. La crasse des vitres reçoit l'heure de nuit, sinon elle devient blanche. Vrais passants et silhouettes du fond : **cachés jusqu'au lendemain**. Quand il relève le rideau, la rue est vide, et Marc le lui dira.

**H22. Cinq détails qui rendent le lieu vrai.**
1. Les deux vantaux vitrés restent écartés tant que le courant est coupé. C'est par là qu'il est passé.
2. La commande du rideau devient un **treuil à manivelle**, même endroit, même point visé (x 9 ; y 1,3). Aujourd'hui c'est un boîtier à boutons, utilisé avant le retour du courant.
3. L'horloge du mur est arrêtée à **18 h 12**. Elle repart avec l'horloge du jeu (`quests.flags.clockRunning`), pas avant. Aucun texte ne le dit. L'écran du téléphone affiche « 0 h 00 » jusque-là, comme après une coupure.
4. Sans courant, le PC répond : « L'écran reste noir : il n'y a pas de courant. » Fonction pure `pcAccess(state)` dans `sim/places.js` : `{ ok, open }`, ou `{ ok: false, code: 'no_power', message }`. La touche E **et** le bouton « PC du bureau » de la vue plan la lisent. Aujourd'hui, les deux ouvrent le PC dans le noir.
5. Le trottoir n'est pas praticable avant J3b-3 : le joueur s'arrête à z 0,3, même rideau à moitié levé. Pendant la première nuit, s'il pousse vers la rue plus d'une seconde, une ligne discrète, une seule fois : **« Pas tout de suite. »**

**H23. L'enseigne** montre « LES FORGES » dès l'intro, éteinte. C'est l'ancienne enseigne, et le nom par défaut de la partie. Elle s'allume avec le courant, comme aujourd'hui.

**H24. Le lendemain.** Une seule fois. L'écran du lendemain part sur l'évènement `QuestDone` de Q01, jour 1, `clockRunning` faux. Jamais en comparant deux états : les robots remplacent l'état en cours de route. Dès que la fête de mission commence, E, T et le clic n'ouvrent plus rien jusqu'au retour de la lumière. Le noir attend qu'aucun écran, siège, cercle, pose ni geste ne soit en cours.
1. Fête de mission, puis photo avant / après, comme aujourd'hui. Le rendu **garde la nuit** pendant ce temps, même si `firstNight` est déjà faux.
2. Photo fermée (ou 2 s après la fête si elle ne s'ouvre pas) : noir en 0,6 s. 2,4 s : **« Le lendemain. Tu as dormi dans le bureau. »** E, Entrée ou clic abrège.
3. Sous le noir : la nuit est relâchée, les tas de draps disparaissent, le joueur est placé en x 6 ; z 2,4, face à la porte (cap π, regard −0,45).
4. La lumière revient en 0,8 s. Le rideau est à moitié. Le regard descend jusqu'à −0,66 et s'arrête sur **son bonnet**, au bord du paillasson (x 6 ; z 0,35). C'est à bout de bras depuis le seuil : Marc n'est pas entré.
5. E : **« Ramasser ton bonnet »**. Un appui. Personne ne pose le pied dessus. Un trousseau tinte. Sous-titre toujours affiché, 7 s : **« (Dedans, des clés et un mot : « Ouvre ce soir si tu veux, Samir. Tu me diras combien il reste. Marc. ») »** Sans prénom : « Ouvre ce soir si tu veux. » Texte dans `COPY.keys`, prénom placé par `callText` (H31).
6. La carte « Sors le banc bleu » arrive.

Le bonnet a sa propre portée, 2,6 m, comme le balai a la sienne : il se vise sans bouger, avec 9° de marge en hauteur et 12° en largeur (calculé). `aimTargets(state, { persons, cap })` ; `Game.aim` et `Game.interactAt` passent `cap: !this.capTaken` : ramassé, il ne se vise plus.

Il ne bloque rien et n'est jamais demandé. Il se voit quand Q01 est finie, jour 1, `renov` présent, horloge pas lancée. Le ramassage vit en mémoire (`game.capTaken`) : aucune donnée sauvegardée, aucun évènement numéroté (sinon les tournures des avis bougent). Après un rechargement il peut reparaître. Il disparaît à l'ouverture. Partie rechargée avant la photo : pas d'écran du lendemain, on arrive de jour, le bonnet est là.

**H25. La fenêtre de Marc.** En face, au premier étage, derrière le grand balcon, une seule fenêtre est éteinte. Elle s'allume **une seconde après le retour du courant**. Le joueur est dans le bureau, derrière une vitre dépolie : il la voit en ressortant. Ensuite, elle est allumée chaque soir et s'éteint quand la caisse est clôturée. Aucun texte n'en parle.
- Un rectangle lumineux, teinte des fenêtres voisines : x de 3,70 à 4,60 ; y de 4,25 à 6,35 ; z = −11,93. Position relevée par le calcul sur `f-rue.png`, à caler à l'œil.
- `windowLit(state)` dans `fp/moment.js` : première nuit → courant remis ; sinon soirée commencée et jour pas encore clôturé.
- Visible depuis l'arrière du comptoir et depuis le trottoir (captures `contrat-travail/scene/captures/f-comptoir.png`, `f-rue.png`).

---

## 5. Les noms

**H26. Le prénom se demande au téléphone**, à la fin du premier appel. Marc est le premier à le lui demander.
- Sous la dernière réplique de Marc : étiquette **« Je m'appelle »**, un champ, puis le bouton « Raccrocher ». Le champ a le focus. Entrée = Raccrocher, **après un relâchement** : un appui répété (`e.repeat`) est ignoré, sinon l'Entrée qui a choisi la réponse raccrocherait avant qu'on ait écrit.
- Champ vide : on raccroche, `hero` reste `null`. Aucun texte ne manque.
- Nom refusé : la raison s'écrit sous le champ, l'appel reste ouvert.
- Les touches tapées dans le champ ne vont pas au jeu (comme `ui/pc/apps/style.js`).
- Modifiable plus tard au PC, dans Style : « Ton prénom ». Vider le champ rend `null`.
- Il sert dès le lendemain matin, sur le mot de Marc, puis à l'appel du soir, et à la dernière ligne du carnet, à la toute fin.

**H27. Le nom de la salle** se choisit à Q03, étape `paint`, comme aujourd'hui. Le champ contient déjà « Les Forges ». Sous le champ : **« Les Forges, c'est le nom du quartier. Garde-le ou change-le. »** La page 4 du carnet, ouverte juste avant, dit : « Le prochain la changera s'il veut. »

**H28. Règle commune, des deux côtés** (`sim/names.js`, `includes/games_tycoon_names.php`).
- 1 à 28 **points de code**, forme NFC. Une seule sorte d'espace (U+0020), jamais deux de suite, jamais au bord. Au moins un signe visible, autre qu'un accent seul. Trois accents de suite : refusé. Un liant d'emoji au bord : refusé.
- Refusés aussi : contrôles, inversion du sens, caractères invisibles (braille vide U+2800 compris), usage privé, demi-codes. Liste de plages écrite à la main, la même des deux côtés, comparée par le test de parité.
- Le jeu nettoie ce qu'on tape (espaces réunies, NFC). Le serveur ne nettoie rien : il admet exactement ce que `cleanName` rend inchangé. Essayé sur 16 154 textes au hasard : même verdict des deux côtés, sans exception.
- Trop long : refusé avec un message, jamais coupé en silence. Le compteur de l'écran compte des points de code ; `maxlength` compte autrement et s'enlève.
- Ancienne partie : `repairNames(state)` répare au chargement, avant tout envoi, **les trois ensemble** : `clubName`, `paint.name` s'il n'est pas vide, `hero.name`. Le serveur juge les trois ; en réparer un seul bloquerait chaque envoi. Un prénom irréparable devient `null`.
- Affichage : texte pur, canevas ou nœud SVG, jamais de HTML. Dans un appel, le prénom est placé par une **fonction** de remplacement : `replace('{toi}', nom)` interpréterait un prénom contenant « $& ».
- L'enseigne montre 18 lettres (`room-facade.js`, `miniature.js`) : au-delà, réduire la taille des lettres jusqu'à 28.

---

## 6. Les appels de Marc

**H29. Texte exact : annexe A**, `data/calls.js` entier. Mêmes identifiants d'appels et de réponses, mêmes `set`. Aucun appel de plus : un appel décale les numéros d'évènements.

**H30. Ce qui est vrai quand ça sonne.**

| Appel | Vrai parce que |
|---|---|
| `marc_intro` | Il ne part que rideau à moitié **et** courant remis, dans les deux ordres. La rue est vraiment vide (H21). Marc ne voit pas l'intérieur : ses phrases restent justes si le banc est déjà sorti ou la salle déjà propre. Plus besoin de variante. |
| `marc_close_*` | Quatre personnes entrent toujours le premier soir. Marc pose la question, le joueur donne le chiffre et le résultat, Marc conseille. |
| `marc_close_none` | « Demain, je viens à l'accueil » disparaît : il ne venait jamais. |
| `marc_axial` | Dit qui est Axial : « la grande salle du centre ». « En face », dans tout le jeu, c'est chez Marc et nulle part ailleurs. |

Le premier appel ne donne presque rien : une nuit, une caisse, un loyer déjà payé. Les clés viennent après le ménage. Le banc n'y est pas : la carte de Q02 dit où il est.

**H31. Deux mots du moment**, posés par `callText(state, call, texte)` dans `sim/quests.js`, pour les répliques, les réponses et le mot du lendemain (`call` vaut alors `null`).
- `{caisse}` : la caisse **à la clôture du jour de l'appel** (`state.report?.[call.day]?.closing`), sinon celle du moment, avec espace insécable. L'appel du soir peut se décrocher le lendemain, après un achat : la réplique garde le bon chiffre.
- `{toi}` : « , Samir », ou rien.

**H32. Tant qu'il n'a pas dit son nom, on ne le sait pas.** `stranger` : l'écran d'appel écrit « Quelqu'un, au téléphone », sans portrait. La liste « En attente » écrit « Le téléphone sonne au bureau » (`callSignals` renvoie un nom vide, `formatSignal` sait déjà le faire). Son visage et « Marc, ancien gérant » arrivent avec sa dernière réplique. Les appels suivants portent son nom.

**H33. Panneau.** Trois répliques au plus par écran, 75 mots au plus (mesuré : 64). La réponse du joueur se choisit au clic ou avec 1 et 2. Les appels du soir ont maintenant une réponse de Marc : il faut « Raccrocher ». Le robot de soirée et `fp-e2e` appuient déjà dessus.

---

## 7. Les missions Q01 à Q08

**H34. Identifiants, conditions, actions et prix inchangés. `STEP_ALIASES` reste vide.** Seuls des textes changent. Titres de 32 signes au plus, détails de 60 (testé). Une étape absente du tableau ne change pas. Le titre « Les clés » reste : la mission finit par de vraies clés.

| Étape | Titre | Détail | Texte de `sim/quests.js` |
|---|---|---|---|
| Q01 `curtain` | Regarde s'ils sont partis | Relève le rideau, à moitié. Pas plus. | Regarde s'ils sont partis : relève le rideau à moitié, pas plus. |
| Q01 `breaker` | Cherche de la lumière | Au tableau électrique, {lieu}. | Cherche de la lumière : le tableau électrique est au mur du bureau, derrière le comptoir. |
| Q02 `chassis` | Sors le banc bleu | Derrière la porte grise. Prends le chariot. | Sors le banc bleu de la réserve avec le chariot : la porte grise, à côté du bureau. |
| Q02 `kit` | Achète le kit du banc | La barre et les disques : 180 €, au catalogue du PC. | Achète la barre et les disques du banc : le kit de remise en service (180 €), au catalogue du PC. |
| Q03 `paint` | Donne un nom à ta salle | « Les Forges », ou le tien. Dans Style, au PC. | Choisis la couleur de la façade et le nom de la salle : garde « Les Forges » ou trouve le tien. |
| Q04 `nora` | Reçois ta première cliente | Elle arrive à 18 h 12. Attends-la au comptoir. | Ta première cliente arrive à 18 h 12 : reçois-la au comptoir. |
| Q05 `serve` | Reçois les trois suivants | *inchangé* | Reçois les trois personnes suivantes. Décide pour chacune : vendre, essai ou refus. |
| Q06 `pc` | Clôture la caisse | Au PC. Marc veut savoir combien il reste. | Ouvre le PC du bureau et clôture la caisse : Marc veut savoir combien il reste. |
| Q06 `ticket` | Accroche le vieux ticket | Au fond du tiroir : « 18 h 12 · repartis avant badge ». | Un vieux ticket était au fond du tiroir-caisse : « 18 h 12 · repartis avant badge ». Accroche-le au mur. |

La première étape a une raison : il vient de fermer pour se protéger, il ne rouvre que pour vérifier. Le héros ne connaît ni Nora, ni Malik, ni Lucie, ni Sami : il les apprend au comptoir.

**H35. Trois retouches à côté.**

| Où | À écrire |
|---|---|
| `sim/interactions.js`, geste `curtain` | « Relever le rideau à moitié » |
| `ui/pc/apps/catalog.js`, catalogue vide | « Aucune offre pour l'instant. » |
| « Enzo » dans les prénoms au hasard | `data/people.js` : le remplacer par « Loris », **à la même place**, sinon tous les tirages glissent. `ui/people-look.js` : **ajouter** « Loris » à `MEN` et **garder** « Enzo » : les clients des parties en cours gardent leur corps. |

---

## 8. Le carnet de Louise

**H36. Où.** Posé sur la table du bureau, à gauche du clavier : boîte x 0,31 à 0,51 ; z 1,50 à 1,78 ; y 0,75 à 0,79 (`sim/plan.js`, `NOTEBOOK`). Couverture bleu foncé, étiquette « Accueil ». Visé et ouvert avec E depuis tout le bureau (cinq places essayées). Invite : **« Lire le carnet »**. Lisible dès le premier soir.

**H37. Comment.** Un écran comme le PC : le temps s'arrête, la souris est libre, Échap ferme. Une page par vue, flèches ou boutons « Page d'avant », « Page d'après ». Un ruban marque la dernière page ouverte. Après la dernière page lisible, une ligne pâle : **« Tu gardes la suite pour plus tard. »** Écriture penchée pour Louise, droite et serrée pour Marc : style CSS, aucune police à télécharger. Réglage « Écriture simple », dans le carnet lui-même (`plainHand`, faux par défaut, à ajouter à la liste blanche de `fp/settings.js`, sinon il s'efface à la lecture).

**H38. Quand une page s'ouvre.** Lu dans `quests.done`, jamais sauvegardé. `fp/notebook.js`, pur : `pagesOf(state)` → pages lisibles, `isNew(page, state, lues)`. Une page est neuve si sa mission s'est finie aujourd'hui et qu'elle n'a pas été lue depuis l'ouverture du jeu (mémoire seule).

**H39. Annonce.** À la fin d'une mission qui ouvre une page : bruit de papier après la fête, ruban orange. La première fois seulement, le message « Le carnet : une page de plus. » Jamais ouvert de force, jamais demandé par une mission, aucune flèche.

**H40. Les dix pages de J3b-1.** Texte exact : annexe B, `data/notebook.js`. 41 à 68 mots chacune.

| Page | S'ouvre | Ce qu'elle dit | À quoi elle sert |
|---|---|---|---|
| 1. Cahier de l'accueil | dès le début | Ne pas sauter sur celui qui ne dit rien. Lui demander par quoi il veut commencer. | Commencer par le banc |
| 2. 11 mars, premier jour | Q01 | Le miroir, mis au fond exprès. | Comprendre la salle |
| 3. 2 avril | Q02 | Le banc bleu. Il est à la salle, pas au loueur. | Savoir d'où vient le banc |
| 4. 20 avril | Q02 | L'enseigne. « Le prochain la changera s'il veut. » | Choisir le nom, juste après |
| 5. 14 octobre, première année | Q03 | Une dame n'ose pas entrer. Elle cale la porte. | Reconnaître celle qui hésite devant la vitre (H53) |
| 6. 9 janvier, sixième année | Q04 | La pointe. Dire combien de temps, sans arrondir. | Les mains levées de Q05 |
| 7. 3 mai, vingtième année | Q05 | Inès et les tickets. Appeler ceux qui repartent. | Le vieux ticket, puis Q07 et Q08 |
| 8. Un mercredi, vingt-cinquième année | Q06 | D. a quatorze ans. Il siffle trois notes. | Rien. On comprend. |
| 9. 30 juin, dernier jour | Q07 | Elle donne les clés à Marc. « Maman, j'aurai un tableau pour ça. » | Demander aux gens ce qu'ils viennent faire |
| 10. 14 novembre | Q08 | L'écriture de Marc. « Tu ne sais pas que c'est fermé. » | La question reste ouverte |

Page 8 : en l'ouvrant, le sifflement de l'intro passe une fois, très bas, avec son sous-titre « (Trois notes, sifflées.) ». La page montre D. ; elle ne l'explique pas et ne l'excuse pas.

**H41. Pages écrites, à ne pas mettre dans le code maintenant.**

> *Après Q09. Une feuille volante.* Pour ceux qui viennent la première fois. Je la donne avec le badge. / Personne ne compte tes répétitions. / Si quelqu'un te regarde, c'est qu'il attend la machine. / Commence par le banc. Trois fois, c'est bien.

> *Après Q16. Le mercredi suivant.* D. n'est pas revenu. Un habitué lui avait dit un mot de trop, pour rire. J'étais au téléphone. J'ai entendu, je n'ai pas bougé. / La prochaine fois, raccrocher. Y aller tout de suite. / S'il revient, ne pas en faire une histoire. Lui demander par quoi il veut commencer.

> *Après Q24. Une feuille agrafée, l'écriture d'Inès.* À la porte, 18 h 12 : 52. Sur le logiciel : 38. Personne n'a rappelé les 14 autres.

Ensuite, le papier est blanc. C'est là que s'écrira le carnet des habitués (idée 13 de `BOUCLES-DE-JEU.md`).

---

## 9. Le miroir

**H42.** Le moment de J3a reste : silence, deux notes, aucun texte, affichage effacé 2,5 s, et le regard du reflet trouve celui du joueur. Il ne baisse pas les yeux. Une seule chose s'ajoute : **un souffle long et calme, dans le silence, avant les deux notes**. Le silence passe donc de 0,5 à 1,4 s (`fp/sounds-clean.js`, `REVEAL.wait`). Aucun mot du jeu sur l'image ni sur le corps.

---

## 10. La suite de la campagne

**H43. `data/campaign.js` : textes à remplacer.** Mêmes missions, mêmes conditions, mêmes seuils.

| Où | Devient |
|---|---|
| A2, réplique de Marc | Quinze mètres carrés près de la vitre. Tu sais ce que j'y avais mis ? Une affiche. Les gens cherchaient un tapis. Regarde ce que la place te rapporte à dix-huit heures. |
| A5, dernière phrase | Avant de signer, fais la liste de ce que tu dois déjà aux gens. |
| Q09, déclencheur et objectif | « avant le portique » → « avant la borne » (il n'y a pas de portique) |
| Q20, titre | L'offre d'Axial (« en face », c'est chez Marc) |
| Q21, déclencheur | Un devis arrive pour la première extension, à régler d'avance avec les abonnements du mois. Marc a signé le même. |
| Q24, déclencheur | Marc glisse son dernier bilan sous le rideau. |
| Q24, objectif | « le ticket du tiroir » → « le vieux ticket accroché au mur » (il y est depuis Q06) |
| Q24, conséquence | Marc met les contrats à ton nom. |
| Q38, déclencheur | Marc attend sur le trottoir, devant la porte ouverte, son double des clés dans la main. Il n'entre pas. |
| Q38, objectif | Décider quelle place donner à Marc. |
| Q38, validation | Lui confier les contrats et les fournisseurs, les fournisseurs seulement, ou rien. |
| Q40, déclencheur | Le loyer payé par Marc s'arrête. Le dossier est prêt pour Suzanne, la propriétaire des murs. |
| Fin « Indépendance » | Marc pose son double des clés sur le banc bleu. Le joueur garde ses prix et toutes les charges. |

Q21 est la plus importante : Marc a tout perdu en payant un chantier avec de l'argent pas encore gagné. Il ne peut pas proposer de recommencer. **La porte** : Marc ne la passe qu'une fois, dans la dernière scène, quelle que soit la fin. Ni le bonnet, ni Q24, ni Q38 ne le font entrer. Le mot « directeur » disparaît aussi des commentaires de `calls.js` et `bodies.js`, et de `gym-tycoon-design.md` §0 et `PROMPT-TYCOON.md` §3.

**H44. Ce que l'histoire promet plus tard** (rien à coder dans J3b, mais aucun texte ne doit le contredire).
- **Dylan, A3, vers J20.** À 18 h 12, trois notes devant la porte. Elles s'arrêtent. Il entre, regarde le sol : « C'est pour un essai. » Puis : « Je crois que je me suis trompé de porte. » Réponses : « Non. C'est la bonne. » · « On s'est déjà vus. Un soir, juste devant. » (« Je sais. C'était nul. Tu veux que je parte ? » « Non. Tu commences par quoi ? ») · « Comme tu veux. » (il repart, il revient le lendemain). Les trois se valent. Si le joueur n'en a pas parlé, Dylan le dit à sa troisième séance, en posant son badge : « Le soir, dehors, c'était moi. C'était nul. » Rien à répondre. C'est ensuite un client comme les autres. Venue écrite à l'avance, aucun tirage.
- **Enzo, A4, groupe d'Élodie.** Un des vingt-quatre reste au bord. Derrière lui, quelqu'un hésite aussi. « Laisse. Viens. » Et il y va avec lui. Plus tard, au comptoir : « Ton bonnet, je l'ai vu partir sous la voiture. J'aurais dû le ramasser. » « Quelqu'un l'a fait. »
- **Marc, Q38, sur le trottoir.** « Le premier soir, j'étais à la fenêtre. J'ai tout vu, et je ne suis pas descendu. » « Je sais. J'ai retrouvé le bonnet. » « Ça, c'était après. Après, c'est facile. » Ce soir-là, la fenêtre d'en face est éteinte.
- **La dernière scène, commune aux trois fins.** Louise entre. Marc passe la porte derrière elle, pour la première fois depuis novembre. Elle regarde le sol, puis le miroir : « C'est propre. » Elle lit la page de Marc : « Je savais. Jo m'appelle le dimanche. » Puis, au héros : « Et toi, tu commences par quoi ? » « Le banc. » « Vas-y. Je ne compte pas. » Une répétition. On voit le plafond. Il écrit son prénom.
- À corriger dans `gym-tycoon-design.md` §1 : « Premier regard moqueur d'un client » (contraire à la règle de respect) et « repéré par sa voix au téléphone » (il n'y a pas de voix). Dans `PLAN-PREMIERE-PERSONNE.md` § J3b : « pas lourds » (H5).

---

## 11. Les livraisons (J3b-2, puis J3b-3)

Études, mesures et prototype : `histoire/faisabilite-livraisons.md`, `histoire/livraisons/`. Ce qui suit tranche.

**H45. Un carton est une entrée du stock pas encore rentrée** : même identifiant, même forme. Le rentrer, c'est passer le même objet d'une liste à l'autre. Pas de position, pas de date, pas d'état « ouvert ».

**H46. Il n'existe que portes fermées** : jour 1 avant les horaires, ou nouvelle phase `morning` dès le jour 2. Au lever du rideau, ce qui reste va au stock, sans frais ni reproche. Aucun client ne croise jamais un carton.

**H47. Le geste.** Pile à gauche de l'entrée (6 visibles). On prend le carton, on vise l'endroit, on le pose. **E tenu une seconde : la lame fend le ruban, les rabats tombent.** La machine se monte en bleu, une partie par appui : trois ou quatre chocs sourds, 20 s au plus. Le carton vide se plie et s'en va. Dès le troisième carton, tout s'enchaîne en un seul appui. Pose refusée : le carton reste entier en main.

Un joueur peu équipé ne voit que 2 jours de livraison sur 30 après le premier, un joueur bien équipé 11 (mesuré). Chaque carton est donc une fête rare, pas une corvée à abréger.

| Cas | Décision |
|---|---|
| Q02 | Le kit arrive en carton. `kit` fini à l'achat, `place` quand le banc est monté. |
| Kit acheté, pas encore monté | **Il compte comme acheté.** `buyOffer` répond « Déjà acheté. » et la boutique affiche l'état `done` dès que `scenario.bought_bench_kit` est vrai. Sans cela, on paie 180 € deux fois et le serveur refuse la partie (essayé). |
| Q03 | Lot, casiers et WC achetés à la suite : une seule livraison, annoncée quand on se lève du PC. |
| Jours suivants | Le jour commence portes fermées, « Avant l'ouverture ». On achète, on monte, on nettoie, puis on lève le rideau au treuil (E maintenu, « Lever le rideau et ouvrir »). |
| Achat le soir | Livré le lendemain, avant l'ouverture. Le PC le dit avant de payer : « Livré demain, avant l'ouverture. » |
| Tapis neuf | Le lendemain, en carton. |
| Tapis de démonstration | Portes fermées seulement (règle serveur 15). |
| Plus de 40 cartons | « L'entrée est pleine : rentre d'abord les cartons. » |
| Après 8 achats | Devant la pile, E maintenu : « Tout ranger au stock ». Personne ne parle : le livreur arrive avec le fourgon, J3b-3. |
| Partie quittée carton en main, ou à moitié monté | Il est revenu entier dans la pile. |

Textes d'étapes de J3b-2, mêmes identifiants : Q02 `place` « Monte le banc » · « Le carton est dans l'entrée. Vise sa place. » ; Q03 `install` « Monte ton matériel » · « Les cartons sont dans l'entrée. »

**H48. Soldes et hasard ne bougent pas** : 12 parties de 30 jours identiques avec et sans cartons, au centime et au tirage près (essai de l'étude).

**H49. Règle serveur 20** (dans J3b-2, même livraison que le client).
1. `parcels` : liste, 40 au plus. Entrée `{ uid, def, offer, demo }` ou `{ uid, kit: 'bench', offer: 'bench_kit' }`. `uid` : `inv` et 1 à 9 chiffres, unique parmi cartons et stock.
2. Liste non vide seulement portes fermées.
3. Posés + stock + cartons + commandes ≤ banc de départ + livraisons des achats − reventes, par référence, hors démonstration.
4. Démonstration en carton : une seule, le jour de l'achat.
5. Kits en carton ≤ achats de `bench_kit`, et ≤ bancs pas encore en service.
6. **Bancs en service ≤ achats de `bench_kit` + bancs livrés − bancs revendus.** Aujourd'hui, le serveur ne regarde pas `serviceable` : un client modifié gagne 180 €. Essayé sur 147 états d'anciennes parties : aucun refus. À repasser sur celles du serveur avant de livrer.
7. `phase` parmi `preopen`, `morning`, `open`, `closing`, `closed` ; `morning` jamais au jour 1.
8. `orders[].deliverDay` vaut `day + 1`.
9. Création : `parcels` vide.

**H50. Le camion (J3b-3).** Un klaxon. Le fourgon se gare à droite du banc public. Le livreur dit une phrase, « Je te les rentre ? », après 8 achats. Les cartons sont sur le trottoir, on les rentre au diable : basculer, rouler, le seuil. Ni la sauvegarde ni le serveur ne changent. À faire : trottoir praticable (la grille du joueur s'arrête à la façade ; banc, bornes et arbres en obstacles), fourgon, diable. La façade vue du dehors est livrée par J3b-1. Poids : §17. **À dire à Matt avant de coder : le fourgon ne passera que 2 à 11 jours sur 30.**

**H51. L'écho.** La veille, un camion devait tout emporter. Celui-ci apporte. Personne ne le dit.

---

## 12. Les temps morts

Étude : `histoire/temps-morts.md`. Le joueur n'a rien à faire pendant 57 à 88 % de la soirée. Ajouter des tâches ne suffit pas, abréger non plus : il faut les deux, dans cet ordre.

**H52. « Laisser passer le temps » (J3b-1).** Rien n'attend depuis 6 s : invite discrète **« Tenir F : laisser passer le temps »**. Touche tenue, le temps passe à 18 secondes de jeu par seconde (×3). La plus longue attente tombe de plus de 3 minutes à 1 min 10 environ.

| Règle | Détail |
|---|---|
| S'arrête, à la seconde de jeu près | appel, main levée, client au comptoir, rideau à baisser |
| Continue | machine sale ou client mécontent : le joueur est libre |
| Premier soir | **jusqu'à 18 h 11, puis de nouveau quand tout est montré** : quatre réponses au comptoir, fuite réglée, aucune main levée (`firstEveningShown`, `sim/evening.js`). Entre les deux, jamais : l'horloge reprend son pas une minute avant la première cliente. Les deux minutes vides deviennent 47 s (mesuré), et la fin de soirée, jusqu'à 203 s sans rien à faire, 68 s (mesuré). |
| Réglage « Basculer » | un appui lance, un appui arrête |
| Image et son | l'heure grossit un peu, sons étouffés. Animations réduites : l'heure seule. |
| Sauvegarde | rien. Même partie au caractère près avec et sans la touche. |
| Serveur | rien. Journée la plus courte mesurée : 200 s ; le serveur en exige 120. |

Code : `Game.canWait()`, `Game.setWaiting(on)`, `effectiveSpeed` renvoie `'wait'`, `CFG.speeds.wait = 18`. Prototype : `finition/jeu-soir`, `game.js`. Touche F : nouvelle action `wait` dans `fp/keys.js`. Un joueur qui a donné F à autre chose : aujourd'hui, un doublon remet **toutes** ses touches par défaut. L'action nouvelle doit alors prendre la première touche libre parmi F, H, J, K. À tester.

**H53. Quelqu'un attend dehors (J3b-1).** Le premier soir, de 18 h 02 à 18 h 12, une femme reste devant la vitre. Elle regarde sa montre, fait trois pas, revient. À 18 h 12, elle entre : c'est Nora. La page 5 du carnet vient de s'ouvrir : une dame, devant la même vitre, il y a trente ans. Personne ne fait le lien à voix haute. Affichage seul : le corps de Nora, demandé un peu plus tôt qu'aujourd'hui, aucun visiteur, aucun évènement, aucun tirage. Elle se tient en x 8,5 ; z −1,9, là où l'affichage fait partir Nora à 18 h 12 (calculé) : le passage de l'une à l'autre ne se voit pas.

**H54. Les mains levées reviennent tous les soirs (J3b-2), une fois réglées.** Le geste, le cercle et les sons existent, et ne servent que le premier soir. Essayé dès le jour 2 (`finition/jeu-soir`) : trois au plus par soir, jamais deux à la fois, comptées dans le journal des visites (`timeline`, `asked: true`), aucun tirage, rien de plus à sauvegarder, un seul test existant à changer. Mais répondre change la caisse. 48 parties de 30 jours, mêmes graines, club sans autre achat que ceux du premier jour :

| Ce que fait le joueur | Caisse au jour 31 |
|---|---|
| aujourd'hui, aucune question | 997 € |
| il ne répond jamais | 987 € |
| « Alterner » quand c'est possible, sinon rien | 1 044 € |
| « Reporter » chaque fois | 1 083 € |
| « Attendre » chaque fois | 804 € |

Le hasard seul fait bouger ces moyennes de 13 à 20 €. Aider en disant « Attendre » coûte donc plus cher que se taire : c'est l'inverse de ce que le jeu raconte. **Condition pour livrer** : dès le jour 2, dire à quelqu'un combien de temps il attend ne fait jamais moins bien que l'ignorer, sur les mêmes 48 graines. Le premier soir ne change pas : 386, 344 et 218 €.

Ensuite, dans d'autres jalons : ranger ce qui traîne, client perdu, série à rythme. **Ne pas** salir plus vite.

---

## 13. Sauvegarde et serveur (J3b-1)

**H55. Une seule donnée nouvelle : `hero`.** `null`, ou exactement `{ "v": 1, "name": "Zoé" }`. Partie neuve et partie d'avant : `null`. `Game.nameHero(texte)` l'écrit.

**H56. Règle serveur 19 : les noms.** Fichier nouveau `includes/games_tycoon_names.php`, appelé par `gl_games_tycoon_optional_blocks`. `'hero'` sort de `GL_TYCOON_V2_INERT`.

| Champ | Admis | Refus |
|---|---|---|
| `clubName` | règle H28, toujours | 400 `name` |
| `paint.name` | vide, ou règle H28 ; `paint` absent admis | 400 `name` |
| `hero` | absent, `null`, ou exactement `v` = 1 et `name` (H28) | 400 `name` |
| `hero` à la création | absent ou `null` | 400 `new_game` |

Trois expressions, toutes en `/u` : les plages refusées ; la forme, `/[^\S ]|  |^ | $|^[\x{200d}\x{fe00}-\x{fe0f}]|\x{200d}$|\p{M}{3}/` ; le signe visible, `/[^\s\p{M}\x{200d}\x{fe00}-\x{fe0f}]/`. `trim()` ne suffit pas : il laisse l'espace insécable.

Changer de prénom ou l'enlever est permis. Le prénom n'entre pas dans `gl_games_summary`. Essayé sur les règles pures : 32 cas, tous conformes. `games_tycoon.php` fait 792 lignes : ne rien y ajouter.

`mes-jeux.php` annonce aujourd'hui les clés et les 600 € dès le départ. Texte à mettre, avec cette livraison : « Une vieille salle, 600 € et un rideau à moitié levé. Combien de clients reviendront demain ? »

**H57. Ce qui ne s'enregistre pas** : intro vue, bonnet ramassé, pages lues, fenêtre de Marc, première nuit, femme devant la vitre.

**H58. `docs/jeux/etat-v2.md`** : ligne `hero` du §3, règle 19 au §4, « première nuit et bonnet » au §6. Client et serveur partent ensemble : l'ancien serveur refuse un prénom (`state_block`).

**H59. Relecture sécurité obligatoire** avant livraison : saisie du joueur et PHP.

---

## 14. Accessibilité

| N° | Règle |
|---|---|
| **H60** | Tout se fait au clavier seul, à la souris, au doigt. Pendant l'intro, E, Espace, le clic et le doigt font le geste demandé ; Entrée et le bouton passent (H9). Cela marche **même sans capture de la souris** : l'intro écoute ses propres touches. Dans la maquette, E passait par le mode « jeu » et ne répondait plus sans capture. |
| **H61** | Sous-titres de l'intro, du bonnet et de la page 8 : toujours affichés. Zone `aria-live="polite"`. Fond sombre à 62 %, texte de 18 à 26 px. |
| **H62** | Au plus 19 signes par seconde (testé, prénom de 28 signes compris). Aucun texte ne chevauche le suivant. |
| **H63** | Aucun clignotement au-delà de deux par seconde. Les battements du néon restent ceux d'aujourd'hui. |
| **H64** | Le sifflement se reconnaît aussi par écrit : « trois notes », partout les mêmes mots. |
| **H65** | L'écriture à la main a son équivalent simple. Contraste 7:1 sur le papier. |
| **H66** | Champ du prénom : étiquette liée, erreur annoncée, `autocomplete="off"`. |

---

## 15. Cas limites

| Cas | Ce qui se passe |
|---|---|
| Rechargement pendant l'intro | Elle recommence. Rien n'était à perdre. |
| Intro passée par erreur | Menu pause, « Revoir l'intro » : en entier, tant que le rideau n'est pas relevé. |
| Rideau levé puis rechargement | Plus d'intro. Il fait nuit, la carte dit où en est Q01. |
| Courant remis avant le rideau | L'appel part quand les deux sont faits, comme aujourd'hui. La fenêtre s'allume avec le courant. |
| Banc sorti avant l'appel | Même appel, toutes les phrases restent justes. |
| Salle nettoyée avant l'appel | Même chose. L'appel est la seule étape qui reste, la nuit dure jusque-là. |
| Horaires, pendant la nuit | La porte ne les propose pas : il vient de se cacher (§ 21). Une partie où c'est déjà fait garde son geste, et l'horloge du mur ne bouge pas. |
| Prénom laissé vide | Tout se lit sans. |
| Prénom « $& » ou « <b> » | Affiché tel quel. |
| Appel de Marc jamais décroché | Q01 attend, il fait nuit. Aucun reproche. |
| Appel du soir décroché le lendemain | La réplique donne la caisse de la veille. |
| Joueur qui ne ferme pas la photo | La nuit reste. Rien ne presse. |
| Bonnet jamais ramassé | Il disparaît à 18 h. Le mot de Marc se perd ; la carte de Q06 redit ce qu'il demande. |
| Partie d'avant J3a (`renov` null) | Ni intro, ni nuit, ni bonnet. Carnet lisible, avec les pages de ses missions finies. Appels nouveaux. |
| Partie J3a commencée | Q01 en cours : il fait nuit. Q01 finie : rien à rattraper. |
| Corps ou rue pas arrivés | On attend 6 s derrière le noir, puis l'intro est sautée. La partie s'ouvre comme après « Passer », phrase comprise. |
| Page cachée pendant l'intro | Pause. |
| Qualité basse, pas de carte graphique | Même intro, sans larmes. À mesurer. |
| Deux pages ouvertes par Q02 | Le ruban va à la première des deux. |

---

## 16. Hors sujet

Monnaie rendue (J3c), voix et rires, musique de l'intro, corps du joueur et séries (J6), arrivée de Dylan, d'Enzo, de Marc et de Louise (J7), objets oubliés, trait à la craie, ouverture au public. Aucun prix ne change.

---

## 17. Les lots

### J3b-1

| Lot | Taille | Fichiers nouveaux | Fichiers modifiés |
|---|---|---|---|
| **1. Règles et textes** | moyenne | `data/intro.js`, `data/notebook.js`, `sim/names.js`, `fp/moment.js`, `fp/notebook.js` | `data/calls.js`, `steps.js`, `campaign.js`, `people.js`, `bodies.js` ; `sim/quests.js`, `interactions.js`, `evening.js`, `plan.js`, `reach.js`, `places.js`, `signals.js` ; `game.js` ; `fp/evening.js`, `indicators.js`, `prompts.js` ; `ui/people-look.js` |
| **2. Serveur** | petite | `includes/games_tycoon_names.php` | `games.php`, `games_tycoon_renov.php`, `scripts/test_games.php`, `mes-jeux.php` ; `docs/jeux/etat-v2.md`, `tests/tycoon/parite.test.mjs` |
| **3. La scène** | grande | `fp/intro.js`, `fp/intro.css`, `fp/sounds-intro.js`, `ui/intro/intro.js`, `our-side.js`, `silhouettes.js`, `tears.js`, `cap.js`, `ui/room-night.js`, `ui/story-props.js` (carnet, bonnet du lendemain, fenêtre) | `fp/audio.js`, `sounds.js`, `sounds-clean.js` ; `ui/render.js`, `opening.js`, `room.js`, `room-lights.js`, `room-facade.js`, `room-drapes.js`, `dirtview.js`, `street.js`, `street-shader.js`, `furniture.js`, `props.js` |
| **4. Les écrans** | moyenne | `ui/notebook.js`, `ui/nextday.js`, `fp/story.css` (carnet, lendemain) | `ui/talk.js`, `ui/sheets.js`, `ui/pc/apps/style.js`, `catalog.js`, `ui/pc/desktop.js`, `menubar.js`, `miniature.js` ; `fp/status.js`, `hud.js`, `settings.js` |
| **5. Intégration** | moyenne | `ui/story.js`, `tests/tycoon/intro-navigateur.mjs` | `ui/app.js`, `fpview.js`, `fphooks.js`, `renovation.js`, `index.html` (deux feuilles de style) ; robots ; `ETAT.md`, `gym-tycoon-design.md`, `PROMPT-TYCOON.md`, `PLAN-PREMIERE-PERSONNE.md` |
| **6. Les temps morts** | petite | `ui/waiting-outside.js` (H53) | `game.js`, `data/config.js`, `fp/keys.js`, `ui/story.js`, `ui/app.js`, `ui/crowd.js`, `fp/hud.js` |

**Ordre : 1, puis 2, 3 et 4 ensemble, puis 5, puis 6.** Aucun fichier n'est touché par deux lots qui travaillent en même temps. J3b-1 part de `main` **après** la fusion de J3a : les lots 3 et 5 reprennent des fichiers que J3a vient d'écrire.

**`ui/app.js` a 381 lignes, la limite du projet est 400.** Le lot 5 crée `ui/story.js` : `createStory({ game, renderer, shell, still, … })` réunit intro, nuit, lendemain, bonnet et carnet, comme `ui/renovation.js` réunit le ménage. `app.js` ne connaît que lui.

**Budget de poids**, compté comme le test `chargement-3d` (tout ce qui part sans action du joueur, même après l'ouverture). Limite : 15 Mo. Aujourd'hui : 14,47.

| Livraison | Finit à |
|---|---|
| J3b-1 (silhouette 0,28 ; code et textes 0,05 ; reste pour le carnet, le lendemain et le bonnet) | 14,85 Mo au plus |
| J3b-2 (du code seulement : `carton.glb` est déjà chargé avec la réserve) | 14,88 Mo au plus |
| J3b-3 : fourgon et diable tiennent dans 0,1 Mo, ou le lot commence par alléger une texture d'autant | 14,98 Mo au plus |

Le corps des silhouettes n'est demandé que si `wantsIntro` est vrai, ou pour « Revoir l'intro ». Chaque lot écrit son poids mesuré dans son compte rendu.

**Contrat entre les lots** (le lot 1 le pose, les autres s'y tiennent).

```js
// lot 1 → tous
Game.nameHero(text)            // { ok, message } ; vide → hero null
Game.pickUpCap()               // { ok } ; mémoire seule, aucun évènement numéroté ; ensuite le bonnet ne se vise plus
Game.interactAt('notebook', p) // { ok, open: 'notebook' } ; 'cap' → { ok, open: 'cap' }
Game.pcAccess()                // { ok, open: 'pc' } ou { ok: false, code: 'no_power', message }
Game.callView(c)               // + ask ('name' | null) ; textes déjà remplis ; from, role : stranger tant que ça sonne
callText(state, call, text)    // call null : le mot de Marc
firstNight(state); momentOf(state) /* { clock, day, cash, phrase } */; windowLit(state); pagesOf(state); repairNames(state)
// lot 3 → lot 5
renderer.intro.set / start / stop ; renderer.holdNight(on) ; renderer.story.cap(visible) ; renderer.clearDrapes()
createIntro({ renderer, audio, settings, still, until, onDone, gesture }) // { active, frame(dt, { paused }), look, turn, hold, finish } ; onDone({ skipped })
// lot 4 → lot 5
createNextDay({ root, still, audio, onDark, onDone }) // play() ; active ; skip()
sheets.open('notebook')
```

### Ce que chaque lot écrit d'abord, et quand il a fini

**Lot 1.** Tests d'abord :
1. Textes : appels à 3 répliques et 75 mots au plus, rôle « ancien gérant » partout, rien entre accolades après `callView` ; étapes à 32 et 60 signes ; pages à 70 mots ; intro sans chevauchement et à 19 signes par seconde au plus ; « en face » absent de la campagne. Modèle : `finition/jeu/tests/tycoon/contrat-j3b.test.mjs`.
2. `365 € < 600 €` (somme des offres du tutoriel).
3. Première nuit : les quatre états de `momentOf`, l'heure du dehors, horaires posés la nuit, une partie d'avant.
4. Noms : 18 bons, 14 mauvais, 20 000 au hasard, réparation des trois champs ensemble, « $& » dans un appel.
5. Visée du carnet depuis cinq places ; du bonnet depuis x 6 ; z 2,4 sans bouger, puis plus rien après `pickUpCap()` ; PC sans courant.
6. Appel du soir décroché après un achat du jour 2 : la réplique dit toujours 386,00 €.
7. `sexOfName('Enzo')` vaut `'h'`, `FIRST_NAMES` n'a plus « Enzo ».
8. `respect.test.mjs` lit `intro.js` et `notebook.js` ; `essai-dabord.test.mjs` interdit « Enzo ».

*Fini quand* : toute la suite passe, 235, 386, 344 et 218 € inchangés, sauvegarde d'une même partie identique à `hero` près.

**Lot 2.** Tests d'abord dans `test_games.php` : les 32 cas de H56 (`finition/noms32.php`), une création avec prénom refusée, un prénom changé puis enlevé accepté, un aller-retour HTTP, « Voilà » (une coupe par octets le casserait). `gl_games_summary` rend un `clubName` contenant `<b>` tel quel, coupé au caractère, et ne contient jamais `hero`. L'échappement de `mes-jeux.php` se testera le jour où la page affichera le nom. *Fini quand* : parité verte, relecture sécurité sans constat ouvert.

**Lot 3.** D'abord les deux contrôles auprès de personnes : le sifflement (H16), les silhouettes (H14). Puis les tests (`intro.test.mjs`) : `wantsIntro` (neuve, relue, rideau levé, `renov` null, v1) ; bornes des courbes, **appuyé et pas appuyé** (90° par seconde, 3 m/s, trottoir z entre −2 et −0,7 dehors, fin égale à `startPose` à 1 mm) ; horloge et ses trois attentes ; plans fixes ; aucun souffle avant 31 s ; horaires posés la nuit, l'horloge du mur reste à 18 h 12. Puis `chargement-3d` : 14,85 Mo au plus, silhouettes comprises.
*Fini quand* : intro jouée en 80 s à 60 images par seconde en 1080p, aucune image au-dessus de 25 ms ; « Passer » à 10 moments donne le même état ; Espace et un clic hors du bouton ne passent jamais ; 11 lampes et 2 ombres tout du long ; sons **écoutés par une personne**.

**Lot 4.** Tests d'abord avec `fake-dom` : prénom vide, bon, refusé, touche 1 dans le champ sans effet, Entrée répétée juste après la réponse (l'appel reste ouvert) ; carnet (pages selon `quests.done`, ruban, dernière ligne, clavier, écriture simple gardée après relecture des réglages) ; écran du lendemain (ordre noir, préparation, lumière ; abrégé ; animations réduites) ; pilule sans jour ni heure. *Fini quand* : tout se fait au clavier, contrastes tenus.

**Lot 5.** `intro=non` dans l'adresse, accepté seulement sur l'hôte de développement, pour `soiree-navigateur`, `fp-e2e`, `fp-mesure` et `tycoon-e2e`. Il ne coupe que l'intro. `soiree-navigateur` **et `tycoon-e2e`** finissent Q01 : ils attendent la fin de l'écran du lendemain. `fp-e2e` et `fp-mesure` remplacent l'état : ils vérifient que cet écran ne part pas. Vue plan sans courant, bouton du PC : aucun écran ne s'ouvre. Marche vers la rue pendant la nuit : « Pas tout de suite. », une fois. `intro-navigateur.mjs` joue une partie neuve de « Commencer » à la fin de Q01, prénom écrit, bonnet ramassé, puis recharge ; il la rejoue en passant, puis avec « Revoir l'intro » avant et après le rideau. *Fini quand* : une partie neuve va de l'intro à la fin de Q08 sans accroc, les robots passent, `app.js` a moins de 400 lignes, Matt l'a jouée.

**Lot 6.** Tests d'abord : les quatre de `livraisons/jeu/tests/tycoon/attendre.test.mjs`, **sans `g.openDoors()`** (le lot 7 le remet) ; celui du premier soir devient « permis avant 18 h 11, plus après » ; la touche F déjà prise ; H53 ne change ni la sauvegarde ni le numéro d'évènement. Modèle : `finition/jeu-soir/tests/tycoon/attendre.test.mjs`. *Fini quand* : même partie au caractère près avec et sans la touche.

**Si ça déborde, on coupe dans cet ordre** : la femme devant la vitre (H53), la fenêtre de Marc, le treuil à manivelle. On ne coupe ni le bonnet, ni le premier appel, ni le carnet et son écriture simple, ni « Passer » et sa phrase, ni « Revoir l'intro », ni la touche F.

### J3b-2 et J3b-3

| Lot | Contenu | Dépend de |
|---|---|---|
| 7. Règles des cartons | `sim/parcels.js`, phase `morning`, `openDoors`, boutique, étapes ; 37 tests existants à adapter (liste de l'étude). Premier test : deux achats du kit de suite, un seul paiement, 420 € en caisse, état admis par PHP | 5 |
| 8. Serveur des cartons | règle 20, `games_tycoon_parcels.php`, tests | 7 (forme) |
| 9. Cartons à l'écran | pile, carton en main, ruban, montage par parties, rideau au treuil, sons | 7 |
| 10. Mains levées | H54 : `sim/visits.js`, réglage sur 48 graines, `decisions-sans-gel` l. 71 | 6, puis après 7 |
| 11. Intégration, robots | | 8, 9 et 10 |
| 12. Trottoir, fourgon, livreur, diable (J3b-3) | | 11 |

---

## 18. Tests existants à changer en J3b-1

Mesuré en faisant tourner les tests d'aujourd'hui sur les textes et les règles pures de ce contrat, sans l'affichage de l'heure. Rien d'autre ne casse.

| Test | Changement |
|---|---|
| `jeu` l. 14 (trois tests) | l'appel commence par « Allô ? », dans les deux ordres |
| `ui-j1c` l. 21 | l'appel est annoncé par « Quelqu'un » |
| `etat-v2` l. 222 (texte de Q04) | « Ta première cliente arrive à 18 h 12… » |
| `hud-j1c` l. 45, 56, 59, 61 | « Regarde s'ils sont partis », « Cherche de la lumière » |
| `respect`, `essai-dabord` | listes de fichiers et de prénoms |
| `bureau-pc` l. 14 | « Jour 1, avant l'ouverture » : prévu, pas mesuré |
| `histoire-nuit`, `intro`, `intro-decor`, `visee`, `plan-aile` | horaires : plus proposés la première nuit (relecture finale) |
| `relecture-gestes` | « Vise le sol pour balayer » (relecture finale) |

---

## 19. Vérifié, pas vérifié

**Vérifié**

| Point | Résultat |
|---|---|
| Tous les textes de ce document, la première nuit, les noms, les cibles du carnet et du bonnet, le PC sans courant, dans la copie | 936 tests sur 943. Les 7 échecs existaient avant : `tools/` manque dans la copie. |
| Soldes | 235, 386, 344 et 218 € inchangés, « Enzo » remplacé compris |
| Intro complète avec ces textes, ces courbes, ces silhouettes et un bonnet provisoire | jouée trois fois en entier dans un vrai navigateur, dont une en animations réduites : 60 images par seconde, 16,8 ms au pire, aucune erreur ; état de la partie intact |
| Silhouettes en aplat bleu nuit, mains dans les poches, poussée | regardées sur captures : `finition/scene/captures/q-29_2.png`, `q-31_35.png`, `q-0064.png`. Ni visage ni peau lisibles. |
| Variante « il reste debout » | courbes dans les bornes ; bonnet et chaussure lisibles : `finition/scene/captures/d-36_4.png` |
| Règle des noms, deux côtés | 32 cas conformes ; même verdict sur 16 154 textes au hasard |
| Bonnet visé depuis la pose du lendemain | oui, sans bouger, puis plus rien une fois ramassé |
| Touche F, premier soir compris | même partie au caractère près ; 47 s avant la première cliente au lieu de 120 |
| Mains levées tous les soirs | 48 parties de 30 jours par réponse (H54) |
| Fenêtre de Marc | bien éteinte aujourd'hui, visible du comptoir |

**Pas vérifié**
- **Aucun son n'a été écouté.** Ni les anciennes notes, ni les nouvelles : à faire en premier dans le lot 3.
- Personne n'a joué l'intro. Mal des transports, longueur de 80 à 90 s : à essayer avec deux ou trois personnes. Le contrôle « tu vois qui ? » n'a été fait par personne d'autre que l'auteur.
- La variante debout n'a été vue qu'en images fixes. La règle « Entrée passe, Espace fait le geste » est écrite, pas codée : la maquette passe encore avec Espace.
- Le bonnet définitif, la main sur le rideau, la fenêtre allumée, l'écran du lendemain, le carnet à l'écran, le treuil, la femme devant la vitre, la fin de « Revoir l'intro » en noir : décrits, pas construits.
- La photo avant / après prise de nuit : pas regardée.
- « Revoir l'intro » dans une autre séance : pas essayé.
- Safari, Firefox, téléphone, qualité basse, ordinateur sans carte graphique.
- `test_games.php` complet : la copie n'a ni la base ni la session. L'extension `intl` de l'hébergeur : inconnue ; sans elle, PHP saute la seule vérification NFC.
- Le réglage qui rend « Attendre » juste (H54) : pas cherché.
- « Axial » : recherche de marque dans le sport et les logiciels, à faire avant toute mise en ligne.
- Le droit du bail : l'arrangement tient pour un joueur, aucun juriste ne l'a lu.

---

## 20. Questions pour Matt

| N° | Question | Ma recommandation |
|---|---|---|
| 1 | **Les noms.** Le carnet de Louise ; Louise est vivante, c'est la mère de Marc ; les deux garçons s'appellent Dylan et Enzo. On garde ? | Oui. Dylan et Enzo n'apparaissent pas dans J3b : on peut encore changer. Louise, elle, est écrite partout. |
| 2 | **Le bonnet.** Dans l'intro, on fait tomber son bonnet et quelqu'un marche dessus. C'est le geste le plus dur. Le joueur n'est pas obligé de se baisser. Le lendemain, il le retrouve avec les clés et un mot dedans. On garde ? | Oui. Rien ne vise son corps, et c'est ce geste qui rend le lendemain beau. Sinon : le bonnet tombe, personne n'y touche, il le perd en courant. |
| 3 | **Laisser passer le temps.** Touche tenue, le temps passe trois fois plus vite quand personne n'a besoin du joueur. Une soirée passe de 15 minutes à 7 ou 9. Les clients trottinent. D'accord ? | Oui, ×3 ; le premier soir, seulement avant la première cliente. Si le trot gêne : ×2. |

Décidé sans attendre, à lui signaler :
- Q01 se joue de nuit et la salle ouvre le lendemain (affichage seulement).
- Dans J3b-2, un achat du soir arrive le lendemain avant l'ouverture (déjà dans le plan validé).
- Le fourgon ne passera que 2 à 11 jours sur 30, selon ce que le joueur achète. À peser avant de coder J3b-3.

---

## 21. Après l'intégration de J3b-1 (22/12/2026)

Ce que le code fait autrement que ce document, et pourquoi. En cas de doute, le code fait foi.

| Point | Dans le jeu |
|---|---|
| H14 | De vrais corps habillés, éclairés par la rue (encadré du début). Aucun fichier de plus : ils portent le corps d'un passant |
| H22.5 | « Pas tout de suite. » attend que le rideau soit à moitié levé : avant, on ne pousse que du métal |
| H24.4 | Le regard s'arrête à −0,70 et non −0,66 : l'invite passait sur le bonnet et le cachait |
| H24.4 | Vue plan ouverte quand la nuit finit : on revient en première personne sous le noir |
| H24.6 | La carte arrive une seconde après le retour de la lumière, comme après l'intro |
| H39 | Le matin, la page s'annonce après le bonnet ramassé, ou neuf secondes plus tard |
| H52 | Quand quelqu'un arrive, la touche s'arrête et il faut rappuyer, dans les deux réglages |
| H53 | Elle s'éloigne deux fois de trois pas et regarde sa montre cinq fois ; à 18 h 12, la visite reprend le même corps |
| Robots | `intro=non` coupe l'intro sur l'hôte de développement ; `intro-navigateur.mjs` la joue |
| H22, H43 | **Les vitrines sont blanchies** au blanc de vitrier jusqu'à 2,1 m, comme celles d'une boutique fermée. Sans cela, il se cachait derrière une grande vitre, face à eux. Le blanc fait partie de la crasse (`ui/dirt-glass.js`) : le chiffon l'enlève. Pendant l'intro, deux formes y passent. Le trumeau du treuil a une face côté rue |
| H10, annexe D | Le bonnet traverse la chaussée et finit vraiment sous la première voiture garée en face ; le regard le suit (0,36 rad). L'autre s'arrête à x 7,4 au lieu de 8,15 : la borne le cachait |
| H14 | Mains au fond des poches ; pas de liseré sur les capuches, il bordait le visage de points clairs |
| H22.4, H24 | Horaires proposés à partir du lendemain. La vue plan ne s'ouvre pas dans le noir, et son bouton du PC reste fermé tant que E et T le sont |
| H25 | La fenêtre de Marc est plus chaude et plus forte que ses voisines : 0,61 contre 0,46 et 0,53 à travers la vitre sale. À clarté égale, elle ne se voyait pas |
| H26 | Tant que les répliques de Marc arrivent, le premier appui sur Entrée les montre toutes ; le suivant raccroche |
| H37 | E referme aussi le carnet. Fermer un écran rend la souris au jeu, sans passer par « Clique pour reprendre » quand le navigateur l'accepte. La première nuit, cet écran est sombre |
| H39 | Chaque page neuve montre six secondes un petit carnet près de l'heure, sans un mot. Le ruban du carnet posé est orange tant qu'une page attend |
| H40, page 3 | L'assise du banc est bleue |
| H42 | L'aide du balai dit « Vise le sol pour balayer », et jamais quand le regard tombe sur la glace |
| H52 | Voir plus haut : la touche revient en fin de premier soir |
| H9, H60 | Touche d'action réglée sur Entrée : pendant l'intro, Espace fait les gestes et l'invite le dit |
| H17 | Partie ouverte ailleurs, session finie ou envoi refusé : l'intro finit sur-le-champ, la carte est devant. Une panne du décor ne coûte que l'intro |
| Première nuit | Les plantes sont sèches et reverdissent le lendemain. Personne n'en parle |
| Hors contrat | Finances : l'ouverture du jour 1 compte les 600 € du départ (affichage seul) |
| Hors contrat | Q08 finit au jour 5 au plus tard (`sim/retry.js`), chiffon dès 0,05, porte de la cabine WC |

---

## Annexe A. `data/calls.js`

```js
// Appels de Marc, l’ancien gérant : quelques phrases courtes, sous-titrées, rejouables. Un appel ignoré devient un message lisible avec la même décision.
// {caisse} : la caisse à la clôture du jour de l’appel ; {toi} : « , Samir », ou rien tant que le prénom n’est pas écrit (sim/quests.js callText).
// stranger : qui l’écran annonce tant que l’appel n’a pas reçu de réponse. ask : 'name' : le champ du prénom sous la dernière réplique.
const MARC = Object.freeze({ from: 'Marc', role: 'ancien gérant' });
const STRANGER = Object.freeze({ from: 'Quelqu’un', role: 'au téléphone' });
const RENT = 'Bon. Le camion attendra. Ses six cents euros restent dans la caisse. Et le loyer est payé jusqu’à fin décembre, c’est mon préavis.';
const LAST = 'Tu peux rester cette nuit. Moi, la porte, je n’arrive plus à la passer. Je m’appelle Marc. Et toi ?';
const HOW_MUCH = ['J’en ai vu entrer quatre, de ma fenêtre.', 'Alors, il reste combien ?'];
export const CALLS = Object.freeze({
  marc_intro: {
    ...MARC, stranger: STRANGER, ask: 'name',
    lines: ['Allô ? Ne raccroche pas. J’habite en face, j’ai vu la lumière. C’est moi qui tenais la salle.', 'La rue est vide maintenant. Tu peux rentrer chez toi quand tu veux.',
      'Et ne range rien. Le loueur a repris ses machines hier. Demain matin, un camion vide le reste, pour six cents euros.'],
    answers: [
      { id: 'equipped', label: '« Ne le faites pas venir. »', set: { hintReserve: true },
        reply: ['Tu t’y connais, en salles ? … Moi non plus, au début.', RENT, LAST] },
      { id: 'prices', label: '« Et pour rouvrir, il faudrait combien ? »', set: { hintReserve: true, pricesAsked: true },
        reply: ['Moins que le camion. Les prix sont au catalogue, sur le PC. Tu t’y connais, en salles ? … Moi non plus, au début.', RENT, LAST] },
    ],
  },
  marc_close_4: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Les quatre ont signé. »', set: {}, reply: ['Quatre sur quatre{toi}. Moi, je me serais arrêté là.', 'Et le banc, ils l’ont attendu combien de temps ?'] }] },
  marc_close_some: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Ils n’ont pas tous signé. »', set: {}, reply: ['D’accord{toi}. Ce soir, tu vas avoir envie de baisser les prix.', 'Regarde plutôt ce qu’ils ont dit en partant.'] }] },
  marc_close_none: { ...MARC, lines: HOW_MUCH,
    answers: [{ id: 'ok', label: '« {caisse}. Personne n’a signé. »', set: {}, reply: ['J’ai eu des soirs comme ça{toi}. J’ai pris un crédit pour ne plus y penser.', 'Ne fais pas ça. Rappelle ceux qui sont partis. Et demain, rallume.'] }] },
  marc_axial: { ...MARC,
    lines: ['J’ai un prospectus dans ma boîte : Axial, la grande salle du centre, baisse son premier mois. L’an dernier, j’ai fait pareil.', 'Avant de toucher aux prix, regarde qui est reparti, et à quelle heure. S’il manque un tapis, une remise ne le fera pas apparaître.'],
    answers: [{ id: 'ok', label: '« Je regarde les avis. »', reply: [], set: {} }] },
});
```

## Annexe B. `data/notebook.js`

```js
// Le carnet de Louise : un cahier d’accueil posé sur le bureau. after : mission qui ouvre la page (null : lisible dès le début) ; hand : écriture ;
// sound : son joué une fois, très bas, quand la page s’ouvre. Aucune règle, rien de sauvegardé : quests.done dit tout (fp/notebook.js).
// Louise compte les années depuis l’ouverture : c’est ainsi qu’on situe D. Aucun millésime.
const page = (id, after, date, lines, more = {}) => Object.freeze({ id, after, date, lines: Object.freeze(lines), hand: 'louise', sound: null, ...more });
export const PAGES = Object.freeze([
  page('garde', null, 'Cahier de l’accueil', ['Salle Les Forges. Louise.', 'Les comptes sont dans l’autre cahier. Ici, je note les gens. Pas tous les jours.',
    'Quelqu’un entre et ne dit rien : ne pas lui sauter dessus. Il a mis du temps à pousser la porte.', 'Lui montrer où poser son sac. Lui demander par quoi il veut commencer. S’il ne sait pas : le banc.']),
  page('miroir', 'Q01', '11 mars, premier jour', ['J’ai lavé le sol trois fois. Huit seaux.', 'Le poseur voulait le miroir devant les haltères. Je l’ai fait mettre au fond : celui qui veut se regarder y va, les autres sont tranquilles.',
    'Ouvert à 18 h. Personne n’est venu. J’ai laissé allumé jusqu’à 22 h, qu’on sache que c’est ouvert.']),
  page('banc', 'Q02', '2 avril', ['Acheté un banc d’occasion, payé en quatre fois. Jo l’a recousu. Elle voulait du noir, j’ai dit bleu.', 'Marc l’a essayé avant tout le monde. Trois répétitions, et il a demandé si c’était tout.',
    'Les machines sont louées, le banc est à nous. Penser à payer Jo pour le cuir.']),
  page('enseigne', 'Q02', '20 avril', ['L’enseigne est posée. LES FORGES, comme le quartier : les gens savent déjà où c’est.', 'C’est mon fils qui l’a vissée. Dix-sept ans, en haut de l’échelle, il ne voulait pas que je la tienne.',
    'Elle penche d’un doigt. D’en bas, ça ne se voit pas. Le prochain la changera s’il veut.']),
  page('porte', 'Q03', '14 octobre, première année', ['Une dame reste dix minutes devant la vitre. Elle regarde sa montre, elle repart. Hier, pareil.',
    'Ce soir, j’ai calé la porte avec un haltère de cinq kilos et je suis retournée au comptoir. Elle est entrée. Je n’ai rien dit, elle non plus.', 'Ajouté onze ans après : elle déménage. Elle est venue me rendre sa carte.']),
  page('pointe', 'Q04', '9 janvier, sixième année', ['Le bus arrive à 18 h 06. Six minutes à pied. À 18 h 12, ils sont douze devant moi, tous les soirs.', 'J’ai fait une liste, personne ne la lit. J’ai crié, ça ne sert à rien.',
    'Ce qui marche : aller voir celui qui attend et lui dire combien de temps, sans arrondir. Racheter des piles pour l’horloge.']),
  page('ticket', 'Q05', '3 mai, vingtième année', ['Inès s’est mise à la porte avec un compteur à main. Je lui ai dit que la caisse comptait déjà. Elle m’a répondu : la caisse compte ceux qui entrent.', 'Les autres, elle les note sur un ticket, avec l’heure. Quatre ce soir.',
    'Je les appelle demain, je veux savoir ce qui manquait. Il me faut un autre carnet de tickets.']),
  page('mercredi', 'Q06', 'Un mercredi, vingt-cinquième année', ['D. a quatorze ans. Il attend près des casiers, les mains dans les poches, et il siffle trois notes. Toujours les mêmes.', 'Son copain reste dehors. J’ai tenu la porte, il a dit non merci.',
    'La tenir aussi la semaine prochaine.'], { sound: 'whistle' }),
  page('cles', 'Q07', '30 juin, dernier jour', ['Je donne les clés à Marc. Vingt-huit ans, ça suffit. Mes genoux sont d’accord.', 'Il a des idées. Une façade en verre, une borne, un logiciel.',
    'Je lui ai dit : demande-leur ce qu’ils viennent faire. Il m’a dit : maman, j’aurai un tableau pour ça.']),
  page('marc', 'Q08', '14 novembre', ['C’est Marc. Je ne savais pas à qui le dire, alors je l’écris ici.', 'J’ai fermé ce soir. J’ai mis les draps, en commençant par le miroir. Jo a caché le banc : celui-là, le loueur ne l’aura pas.',
    'J’ai lu ton cahier debout au comptoir, jusqu’au bout. Toi vingt-huit ans, moi trois.', 'Tu ne sais pas que c’est fermé. Je te le dirai dimanche. Enfin, dimanche ou l’autre.'], { hand: 'marc' }),
]);
```

## Annexe C. `data/intro.js`

```js
// Textes de l'intro, à la seconde près. who : 'un' | 'autre' | 'toi' (une parole) ou null (un son, un lieu). Contrôlé par respect.test.mjs.
const line = (t, d, text, who = null) => Object.freeze({ t, d, text, who });
export const WHO = Object.freeze({ un: 'L’un', autre: 'L’autre', toi: 'Toi' });
export const LINES = Object.freeze([
  line(1.2, 3.6, 'Un soir d’octobre. Tu rentres chez toi.'),
  line(5.6, 2.2, '(Tes pas sur le trottoir.)'),
  line(17, 2.4, '(On siffle trois notes.)'),
  line(22, 2.6, '« Tu t’es trompé de trottoir. »', 'un'),
  line(25.2, 2.4, '« Je veux juste passer. »', 'toi'),
  line(28.4, 2.2, '« Eh ben, passe. »', 'un'),
  line(31.7, 2.4, '(On te pousse. Ton bonnet tombe.)'),
  line(35.6, 2.1, '(Une chaussure se pose dessus.)'),
  line(38, 1.9, '« Vas-y, prends-le. »', 'un'),
  line(40.2, 1.7, '« Laisse. Viens. »', 'autre'),
  line(42, 2.2, '(Le bonnet file sous une voiture.)'),
  line(45.4, 2.3, '« Mais cours pas, on rigole ! »', 'un'),
  line(48.6, 2, '(Tu pleures.)'),
  line(54, 2.3, '(Le bruit de la rue s’étouffe.)'),
  line(59.4, 2.5, '(Des pas, dehors. On siffle trois notes.)'),
  line(62.4, 2.8, '(Deux notes. Le sifflement s’arrête.)'),
  line(65.6, 1.9, '« Il est passé où ? »', 'un'),
  line(67.8, 1.7, '« Laisse. Viens. »', 'autre'),
  line(69.6, 1.7, '(Les pas s’éloignent.)'),
  line(75.6, 2.6, '(Plus rien.)'),
]);
export const GESTURES = Object.freeze({ bonnet: 'Ramasser ton bonnet', rideau: 'Baisser le rideau', yeux: 'Essuyer tes yeux' });
// Textes autour de l'intro et de la première nuit. {toi} : comme dans data/calls.js.
export const COPY = Object.freeze({
  warn: 'L’histoire commence par une bousculade et des mots blessants, dans la rue.', start: 'Commencer', skip: 'Passer l’intro', skipShort: 'Passer', paused: 'Clique pour reprendre', replay: 'Revoir l’intro',
  skipped: 'Un soir d’octobre, deux garçons t’ont barré le trottoir. Ton bonnet est resté sous une voiture. Tu t’es caché ici.',
  notYet: 'Pas tout de suite.', next: 'Le lendemain. Tu as dormi dans le bureau.', cap: 'Ramasser ton bonnet',
  keys: '(Dedans, des clés et un mot : « Ouvre ce soir si tu veux{toi}. Tu me diras combien il reste. Marc. »)',
  note: 'Le carnet : une page de plus.', later: 'Tu gardes la suite pour plus tard.',
});
```

## Annexe D. Horloge et courbes de l'intro (`fp/intro.js`)

Essayées telles quelles, les deux variantes. `track([seconde, valeur], …)` ; `at(courbe, t)` : interpolation lisse sans dépassement (Hermite monotone, code dans `finition/scene/static/jeux/gym-tycoon/js/fp/intro.js`). `Q` = π/2.

```js
export const LAMP = Object.freeze({ x: -16.5, y: 4.59, z: -2.72 });      // lampadaire de la rencontre (rue.glb, lampes[2])
export const GATES = Object.freeze([{ id: 'bonnet', at: 34.2, end: 34.25, wait: 2.5 }, { id: 'rideau', at: 56.6, end: 58.4, wait: 4 }, { id: 'yeux', at: 71.4, end: 72.8, wait: 3 }].map(Object.freeze));
export const END = 80;
const CAM = Object.freeze({
  x: track([0, 15.4], [18.6, -9.2], [20.4, -10.3], [31, -10.3], [31.5, -9.65], [32.6, -9.5], [43.4, -9.5], [43.8, -9.3], [49.6, 4.4], [51, 5.95], [53.5, 6.1], [58.4, 6.1], [60.5, 5.1], [68, 5], [75, 5.4], [END, 5.536]),
  z: track([0, -1.45], [20.4, -1.45], [43.4, -1.4], [49.2, -1.5], [50.6, -1.15], [51.4, -0.75], [53.2, 1.75], [58.4, 1.8], [60.5, 3.3], [68, 3.5], [75, 2.8], [END, 2.65]),
  y: track([0, 1.6], [31, 1.6], [31.6, 1.36], [32.6, 1.42], [34.25, 1.42], [35.5, 1.02], [38, 1.05], [41, 1.36], [43, 1.45], [44.8, 1.58], [50.4, 1.55], [51.3, 0.86], [52.6, 0.84], [54.4, 1.42], [59, 1.42], [61, 1.05], [69, 1.05], [73.5, 1.65], [END, 1.65]),
  yaw: track([0, -Q], [4.7, -Q], [6.9, -Q + 0.62], [7.9, -Q + 0.62], [10.4, -Q], [31, -Q], [31.7, -Q + 0.08], [33, -Q], [43.45, -Q], [43.46, Q], [49, Q], [50.7, 0], [53.4, 0], [56.6, Math.PI], [58.2, Math.PI], [60.5, Math.PI - 0.72], [67.5, Math.PI - 0.86], [69.4, Math.PI - 0.8], [73.6, 0.25], [75.6, 0.15], [79.5, 2.0944], [END, 2.0944]),
  pitch: track([0, -0.13], [12, -0.1], [17, 0], [31, 0.03], [31.6, -0.6], [32.6, -0.74], [34.25, -0.78], [35.5, -0.66], [38, -0.6], [40, -0.5], [42.8, -0.5], [44, -0.1], [49, -0.02], [50.8, -0.12], [52.6, -0.2], [55, 0], [59, -0.05], [69, 0], [75, 0], [79.5, -0.2], [END, -0.2]),
});
// Le joueur n'a pas touché au bonnet : il reste debout. Les deux courbes rejoignent les autres avant et après.
const STANDING = Object.freeze({
  y: track([0, 1.6], [31, 1.6], [31.6, 1.36], [32.6, 1.42], [34.25, 1.42], [43, 1.45], [44.8, 1.58], [50.4, 1.55], [51.3, 0.86], [52.6, 0.84], [54.4, 1.42], [59, 1.42], [61, 1.05], [69, 1.05], [73.5, 1.65], [END, 1.65]),
  pitch: track([0, -0.13], [12, -0.1], [17, 0], [31, 0.03], [31.6, -0.6], [32.6, -0.74], [34.25, -0.78], [36, -0.7], [40, -0.66], [42.8, -0.55], [44, -0.1], [49, -0.02], [50.8, -0.12], [52.6, -0.2], [55, 0], [59, -0.05], [69, 0], [75, 0], [79.5, -0.2], [END, -0.2]),
});
const VEIL = track([0, 1], [1.6, 1], [4.6, 0], [42.9, 0], [43.3, 1], [43.7, 1], [44.3, 0], [END, 0]);
const TEARS = track([0, 0], [33, 0], [38, 0.22], [43, 0.6], [46, 1], [51, 0.8], [56, 0.55], [71.4, 0.5], [72.8, 0], [END, 0]);
const EYES = track([0, 1.05], [50.5, 1.05], [53.5, 0.8], [56, 0.95], [61, 1.7], [68, 1.8], [76, 2.1], [END, 2.1]);
const DOWN = track([56.6, 1.1], [58.25, 0], [END, 0]);
const TWO = Object.freeze([
  { x: track([0, -14.7], [15.5, -14.7], [19, -12.9], [29.8, -12.9], [30.9, -11.55], [34.4, -11.5], [35.5, -10.85], [39.9, -10.85], [41, -11.3], [43.4, -11.2], [52, -7], [58, 2], [62.6, 10.3], [67.8, 10.3], [73, 17.5]), z: track([0, -2.35], [15.5, -2.35], [19, -1.95], [30.9, -1.65], [34.4, -1.6], [35.5, -1.52], [39.9, -1.52], [43.4, -1.65], [57, -1.75], [70, -1.75]), yaw: track([0, 2.6], [15, 2.6], [16, Q], [56, Q], [70, Q]) },
  { x: track([0, -14.1], [14.6, -14.1], [18.3, -12.6], [43.6, -12.6], [52, -8.2], [58, 1], [63, 9.5], [67.2, 9.5], [73, 16.5]), z: track([0, -1.15], [14.6, -1.15], [18.3, -0.8], [43.6, -0.8], [57, -1.05], [70, -1.05]), yaw: track([0, 4.0], [14.1, 4.0], [15.1, Q + 0.12], [43.6, Q + 0.12], [47, Q], [70, Q]) },
]);
const PUSH = track([30.5, 0], [31.1, 0.25], [31.3, 1], [31.65, 1], [32.5, 0]);
const CAP = Object.freeze({ x: track([31.3, -9.95], [31.8, -10.72], [40.9, -10.72], [41.6, -11.7], [42.2, -12.2], [END, -12.2]), y: track([31.3, 1.7], [31.8, 0.02], [END, 0.02]), z: track([31.3, -1.4], [31.8, -1.62], [40.9, -1.62], [41.6, -3], [42.2, -4.3], [END, -4.3]) });
const SHOTS = Object.freeze([[0, 3], [6, 7.4], [10, 14], [18, 22], [31.2, 32.6], [34.25, 36.5], [40.8, 41.4], [44, 47.6], [50.4, 50.9], [53.6, 56.6], [59, 63], [69.5, 75.5], [76.5, 80]].map(([from, pose]) => Object.freeze({ from, pose })));
```

| Courbe | Sens |
|---|---|
| `GATES` | moments où l'horloge attend un geste, `wait` secondes au plus |
| `CAM` | œil : x, z, hauteur, cap, regard, pour qui se baisse |
| `STANDING` | hauteur et regard, pour qui n'a pas appuyé ; choisi quand l'attente `bonnet` se termine, égal à `CAM` avant 34,25 et après 44,8 |
| `VEIL` | noir, 0 à 1 |
| `TEARS` | force des larmes ; de 71,4 à 72,8, c'est le geste qui les efface |
| `EYES` | exposition : l'œil s'habitue au noir |
| `DOWN` | hauteur du rideau (m) |
| `TWO` | les deux silhouettes, « L'un » d'abord. À l'arrêt entre 62,6 et 67,8 : leur ombre reste sur le mur. |
| `PUSH` | bras tendus de « L'un », 0 à 1 |
| `CAP` | le bonnet, de sa chute à la voiture ; caché après 43,4 |
| `SHOTS` | animations réduites : [début, instant montré] |
