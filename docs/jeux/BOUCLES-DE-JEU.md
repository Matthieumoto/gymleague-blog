# Gym Tycoon : les boucles qui donnent envie de faire encore une journée

Document de conception, 22/12/2026. Il complète `gym-tycoon-design.md` (histoire, entraînement, fin de partie) et suit les jalons de `PLAN-PREMIERE-PERSONNE.md`. Il intègre deux relectures critiques et une dernière série de mesures. Rien n'est codé.

**Résumé en 10 lignes**
1. Le moteur du plaisir : chaque geste laisse une trace visible dans la salle.
2. Le jeu actuel a trois trous mesurés : des soirées de 30 minutes, un argent inutile après J11, des décisions sans effet.
3. **La soirée dure la moitié.** Le monde arrive autour de 18 h 12, puis le joueur baisse lui-même le rideau.
4. **On essaie d'abord, on signe après.** La vente dépend enfin de la qualité de la salle.
5. Avec ces deux règles, un joueur moyen a toujours quelque chose à s'offrir jusque vers J60.
6. La journée finit sur une feuille : une chose finie, une personne, une chose presque finie, puis « Jour suivant » et « Finir ici », à égalité.
7. Tes quatre idées sont gardées : photo, camion, musique, portique. Le portique passe à 350 € et devient utile.
8. L'histoire se termine en 12 heures environ, au lieu de 30, grâce à des « semaines tranquilles » proposées dès J15.
9. Première vague : 14 à 19 jours de travail, puis essai avec 5 personnes. Tout le document : 120 à 165 jours, dont une partie est déjà au plan.
10. Cinq décisions t'attendent (§9). Les deux premières débloquent tout le reste.

**Comment lire les chiffres**
- **[Mesuré]** : obtenu en faisant tourner le moteur du jeu sur des copies, avec un robot, sur 6 parties.
- **[Sourcé]** : vient du web, adresse donnée au §11.
- **[Avis]** : mon jugement.
- Sans étiquette : réglage de départ, à essayer.

---

## 1. Le constat mesuré

| Mesure [Mesuré] | Jeu actuel | Avec les règles proposées |
|---|---|---|
| Durée d'une soirée à ×1 | 30 min | 13 à 16 min |
| Moments où le jeu appelle le joueur, par soir | 4 à 8 | 10 à 16 |
| Plus long moment sans appel | environ 9 min | environ 4 min |
| La caisse dépasse 1 800 € (prix du rachat final) | vers J18 | vers J35, dépenses du §2.4 comprises |
| Séances finies à J46-J60, salle bien équipée | 38 % | 55 % |
| Caisse à J60, salle bien équipée | environ 14 200 € | 9 280 € |
| Caisse à J60, trois machines seulement | environ 15 000 € | 4 307 € |
| Soldes de la première soirée (386, 344, 218, 235 €) | justes | **inchangés** |

Lecture :
- Aujourd'hui, une salle bien tenue et une salle négligée finissent avec la même caisse. Demain, l'écart est du simple au double.
- « Bien équipée » : 15 machines achetées, dans les deux colonnes. Pour comparer à égalité, la colonne « Jeu actuel » garde ici la règle de vente d'aujourd'hui, avec les nouveaux horaires. Les lignes à J60 ne comptent aucune dépense de confort. Avec elles, voir §2.4.
- Vérification : 577 tests réussis sur 578 sur la copie. L'échec vient d'un document absent de cette copie. Ce passage est fait sans le rameur ni le vestiaire : avec eux, six autres tests échouent tant que leurs prix ne sont pas aussi côté serveur et dans la boutique.

**Trois défauts trouvés dans le code**, à corriger au passage :

| Défaut | Correction |
|---|---|
| « Reporter » écrit une date de retour que rien ne relit. Le client perd sa séance. | Le faire vraiment revenir le lendemain. |
| Les clients hybrides demandent un rameur absent du catalogue. Personne ne demande le pec deck ni le leg curl. | Ajouter le rameur (220 €) et des clients pour les deux machines. |
| 30 prénoms seulement, dont « Dylan », l'un des anciens harceleurs. | Environ 200 prénoms, une initiale, et « Dylan » retiré. |

---

## 2. Les trois boucles

### 2.1 Trente secondes : un geste, une trace

Le même schéma partout : **viser, faire, voir changer, entendre, passer au suivant.**

| Geste | Durée | Ce qui change dans la salle |
|---|---|---|
| Retirer un drap | 1,6 s | La machine apparaît |
| Essuyer une pièce de machine | 6 à 12 s | Le métal reprend son éclat |
| Monter une machine | 20 à 40 s | Quatre parties s'emboîtent |
| Accueillir au comptoir | 8 à 15 s | Le client part essayer, ou reçoit son badge |
| Répondre à une main levée | 3 à 5 s | Deux clients se partagent la machine |
| Ramasser une trace | 5 à 10 s | Le sol est net |
| Faire une série | 20 à 25 s | La barre monte, une petite mélodie se construit |

Règles de rythme :
- Matin : une petite fin toutes les 10 à 25 secondes.
- Soir : jamais deux appels urgents à la fois.
- Jamais plus de trois fois le même geste d'affilée.

### 2.2 Une journée : 18 à 22 minutes

| Moment | Durée | Ce que fait le joueur | Récompense |
|---|---|---|---|
| Réveil | 20 s | Il entre dans la salle comme il l'a laissée. | Ce qu'il a lancé hier est là. |
| Matin, horloge arrêtée | 3 à 4 min | Rentrer un carton, monter, nettoyer, dépenser. | Une machine ou un coin fini. |
| Ouverture | 5 s | Lever le rideau. | La lumière et la musique entrent. |
| Montée, 17 h 30 à 18 h | 4 à 5 min | Accueillir, envoyer essayer, ranger. | Les premiers badges. |
| **Pointe, 18 h à 18 h 20** | 3 à 4 min | Décider qui partage, qui attend. | La salle est pleine et ça tient. |
| Retours au comptoir | 4 à 5 min | Voir qui signe après son essai. | « +42,00 € », et la raison. |
| Descente | 2 min | Trois traces, un mot à un habitué. | Le calme. |
| Rideau | 5 s | Le baisser soi-même. | La journée est finie. |
| Nuit (à partir de l'entraînement) | 1 à 2 min | Trois séries, rideau baissé. | Son propre progrès. |
| Feuille du soir | 40 s | Lire quatre lignes, choisir. | L'envie de demain, ou un vrai départ. |

### 2.3 L'histoire entière : environ 12 heures

90 journées de 20 minutes feraient 30 heures. C'est trop pour ce jeu [Avis]. Sur un jeu de station-service, une critique de presse dit que l'intérêt s'usait déjà à la fin, au bout de 13 heures [Sourcé, n° 9]. Un concurrent direct est jugé vite répétitif par un joueur [Sourcé, n° 15].

La réponse : environ 36 journées jouées en entier. Les autres passent en « semaine tranquille » de 2 minutes, si le joueur le veut.

| Acte | Jours joués | Ce qui arrive de nouveau |
|---|---|---|
| A1, J1 à J3 | 3 sur 3 | Drap, chiffon, montage, comptoir, premier morceau d'enseigne |
| A2, J4 à J14 | 11 sur 11 | Balai, monnaie, musique, vestiaire, série à rythme, carnet, premier intrus, Jo |
| A3, J15 à J32 | 8 sur 18 | Portique, coacher un débutant, vitrine, coin repos, jours spéciaux |
| A4, J33 à J60 | 8 sur 28 | Douches, mur mitoyen, grand groupe, décoration |
| A5, J61 à J90 | 6 sur 30 | Événement, dernier morceau d'enseigne, vote, trois fins |

Trois règles :
- Deux nouveautés n'arrivent jamais le même jour.
- **Une fois par semaine de jeu, un soir de fin nette** : loyer payé, tout rangé, rien en suspens. On peut s'arrêter là, content.
- Tout se compte en jours de jeu, jamais en heures réelles.

### 2.4 L'argent garde un sens

Calendrier simulé avec toutes les règles proposées [Mesuré]. Le « joueur moyen » perd un client sur cinq, prend une décision par soir et garde 150 € de côté.

| Achat | Prix | Bon robot | Joueur moyen |
|---|---|---|---|
| Tapis, puis deuxième banc | 160 €, 150 € | J2 | J2 à J5 |
| Balai large | 45 € | J3 | J4 à J5 |
| Couloir de portage, haltères, rameur | 90, 110, 220 € | J3 à J7 | J4 à J12 |
| Vestiaire | 200 € | J8 à J9 | J12 à J16 |
| Enceintes | 120 € | J10 à J13 | J17 à J20 |
| Portique | 350 € | J14 à J19 | J23 à J26 |
| Vitrine | 300 € | J17 à J21 | J29 à J30 |
| Coin repos | 250 € | J20 à J23 | J31 à J34 |
| Douches | 600 € | J26 à J28 | J36 à J39 |
| Mur mitoyen | 2 000 € | J40 | J48 à J52 |
| Décoration, en trois fois | 1 500 € | J45 à J65 | J51 à J65 |

- S'ajoutent 10 machines en plus et Jo, à 25 € par soir dès J14. Total : 7 915 €, plus les salaires.
- Un achat tombe environ tous les deux jours pendant le premier mois.
- Caisse du joueur moyen : 328 € à J30, 858 € à J60, 5 736 € à J90. Le rachat final à 1 800 € reste donc accessible.
- Le bon robot, lui, dépasse 10 000 € à J90. Il manque encore une grosse dépense dans l'acte 5 pour les très bons joueurs.

---

## 3. Les idées retenues, classées

**Plaisir** : ma note sur 5 [Avis]. **Jours** : travail effectif, même unité que le plan. Quand les deux relectures n'étaient pas d'accord, j'ai suivi l'estimation la plus prudente, ou découpé l'idée. Classement : plaisir divisé par jours.

| Rang | Idée | Plaisir | Jours | Jalon |
|---|---|---|---|---|
| 1 | Essayer d'abord, signer ensuite | 4 | 2 à 3 | Avant J2 |
| 2 | La machine pièce par pièce **(faite, 22/12/2026)** | 4 | 2 à 3 | J3a |
| 3 | L'enseigne qui se rallume | 4 | 2 à 3, puis 4 à 6 par chantier | J3b, puis J8 |
| 4 | Le trait à la craie | 3 | 2 à 3 | J6 |
| 5 | La feuille du soir | 4 | 3 à 4 | Avant J2 |
| 6 | Le rideau et la pointe de 18 h 12 | 5 | 4 à 5 | Avant J2 |
| 7 | La photo avant / après *(validée)* **(faite, 22/12/2026)** | 4 | 4 à 5 | J3a |
| 8 | La monnaie rendue | 3 | 3 à 4 | J3c |
| 9 | À deux, chacun son tour | 3 | 3 à 4 | Avant J2 |
| 10 | Donner le rythme (coach) | 4 | 4 à 6 | J6, J7 |
| 11 | Les objets oubliés | 4 | 5 à 6 | J3b |
| 12 | Les semaines tranquilles | 3 | 4 à 5 | J7 |
| 13 | Le carnet des habitués | 5 | 7 à 9 | J7 |
| 14 | Les jours spéciaux | 4 | 6 à 7 | J7 |
| 15 | Décorer la salle | 3 | 5 à 6 | J8 |
| 16 | Les traces du soir et le balai | 3 | 5 à 6 | J3b |
| 17 | La série à rythme | 5 | 10 à 12 | J6 |
| 18 | Le camion et le diable *(validée)* | 4 | 8 à 10 | J3b |
| 19 | La musique de la salle *(validée)* | 3 | 6 à 8 | J5, J7 |
| 20 | Le portique *(validée)* | 2 | 4 à 6 | J8 |
| 21 | Confier à Jo | 3 | 10 à 14 | J7, J8 |

**Un bas de tableau ne veut pas dire inutile.** La série à rythme et le camion coûtent cher, mais ils font l'identité du jeu. Le classement dit seulement par quoi commencer.

### Ordre conseillé

| Vague | Contenu | Jours |
|---|---|---|
| 1. Avant J2 | Rideau et pointe, essayer d'abord, feuille du soir, banc pièce par pièce, à deux | 14 à 19 |
| Pause | Essai avec 5 personnes (§8) | 1 |
| 2. J3a à J3c | Photo (faite), camion, enseigne, objets oubliés, traces et balai, monnaie, machines pièce par pièce (faites) | 30 à 38 |
| 3. J5 et J6 | Musique, série à rythme, trait à la craie, coach | 22 à 29 |
| 4. J7 et J8 | Carnet, jours spéciaux, Jo, semaines tranquilles, décoration, portique, cinq chantiers | 56 à 77 |

Dans la vague 1, « essayer d'abord » et « rideau » partent ensemble. Sinon la salle se remplit trop.

---

## 4. Fiche de chaque idée

### 1. Essayer d'abord, signer ensuite
- **Le geste** : dès J2, un inconnu demande à essayer. Le joueur l'envoie dans la salle, ou lui dit honnêtement ce qui manque encore. Après sa séance, la personne revient au comptoir.
- **On voit, on entend** : elle signe avec le sourire, ou explique : « J'ai attendu le banc six minutes. » Le badge claque sur le comptoir.
- **Pourquoi c'est bon** : un petit suspense à chaque client. La vente devient une victoire méritée.
- **Chiffres** : la signature demande une séance notée 60 sur 100, seuil déjà présent dans le moteur. Le comptoir est appelé 8 à 12 fois par soir au lieu de 5 à 8 [Mesuré].
- **Effet** [Mesuré] : à J60, 9 280 € pour une salle bien équipée, 4 307 € avec trois machines, 1 644 € sans aucun achat.
- **Remplace** la jauge de réputation. La porte affiche seulement un mot : « inconnue », « on en parle », « recommandée ». Il est calculé sur les séances finies des 14 derniers jours.
- **Limite** : le premier soir garde la vente directe. Les soldes figés ne bougent pas.
- **Technique** : rien de nouveau à sauvegarder. Suzanne (Q40) et Axial (Q36) lisent ce même calcul.

### 2. La machine pièce par pièce (faite)
- **Fait en J3a** : les onze équipements du catalogue, 2 à 4 pièces chacun, 1,5 à 3 s par pièce. Un reflet et une note plus haute par pièce, un accord à la fin. Un client qui s'installe passe avant, les pièces finies restent.
- **Différent de la fiche** : seule la saleté de la machine (`items[].dirt`) est sauvegardée, pas un pourcentage par pièce. `renov.zones` sert à la salle. Le seuil de 97 % vaut pour les sols et les vitres.
- **Pas fait** : la lampe torche, le chiffon plus large à la quatrième machine.
- **Limite mesurée** : au seuil de 0,15, les premières soirées n'offrent presque rien à essuyer (`ETAT.md`).
- **Le geste** : frotter une machine divisée en trois ou quatre pièces.
- **On voit, on entend** : chaque pièce finie s'éclaire et joue une note plus haute. La dernière ferme l'accord. À 97 %, le reste s'efface seul.
- **Pourquoi c'est bon** : quatre petites victoires au lieu d'une longue attente. Personne ne cherche la dernière tache.
- **Chez nous** : pour trouver ce qui reste, le héros passe sa **lampe torche** au ras de la machine. La poussière brille. C'est la lampe de l'intro, pas un contour coloré.
- **Chiffres** : 6 à 12 s par pièce. Seuil à 97 % au lieu de 99 %. Chiffon plus large dès la quatrième machine.
- **Technique** : le banc d'aperçu d'abord. Le châssis et les pieds restent à rendre visables. Les autres machines attendent les modèles du J2 (3 à 4 jours de plus).
- **Sauvegarde** : `renov.zones`, un pourcentage par pièce. **Serveur** : liste fermée, 0 à 100, jamais en baisse.

### 3. L'enseigne qui se rallume
- **Le geste** : après un grand chantier, sortir sur le trottoir et remettre un morceau de l'enseigne sous tension.
- **On voit, on entend** : le néon hésite, bourdonne, tient. La rue s'éclaire un peu plus.
- **Pourquoi c'est bon** : la progression totale est un lieu. On la voit chaque matin.
- **Chiffres** : six morceaux de façade, de taille égale.

| Morceau | Quand | Prix | Ce qu'il apporte |
|---|---|---|---|
| La salle | J1 | tutoriel | On ouvre |
| Le vestiaire | J8 à J16 | 200 € | Quatre casiers de plus |
| La vitrine | J17 à J30 | 300 € | On voit l'intérieur depuis la rue |
| Le coin repos | J20 à J34 | 250 € | L'attente pèse moins |
| Les douches | J26 à J39 | 600 € | De la patience, pas du monde en plus |
| Le mur mitoyen (Q26) | J40 à J52 | 2 000 € | Une deuxième zone |

- **Pourquoi le vestiaire tôt** : sans lui, une visite sur deux n'a pas de casier entre J8 et J14. Avec lui, une sur cinq [Mesuré].
- **Règle** : un chantier donne de la place ou de la patience. Amener plus de monde dans une salle pleine fait baisser les séances finies [Mesuré].
- **Point à régler** : six morceaux allumés vers J50, mais l'histoire finit à J90. Le nom de la salle, au centre, ne s'allume en entier qu'après le vote (Q40).
- **Sauvegarde** : étapes dans `renov.zones`, achats au registre. **Serveur** : un prix par offre, achetée une fois au plus.

### 4. Le trait à la craie
- **Le geste** : porter deux disques le long du trottoir. Là où il s'arrête, le héros trace un trait et la date.
- **On voit, on entend** : le souffle, les pas lourds, puis la craie. Les anciens traits restent.
- **Pourquoi c'est bon** : même poids, même trottoir, trait plus loin. La preuve la plus simple qu'on a changé.
- **Histoire** : c'est la rue où il fuyait. À la fin, il porte jusqu'au bout de la façade.
- **Chiffres** : 15 s, une fois par semaine de jeu si on veut. 2 m au début, 12 m vers Force 40. Un essai moins bon ne trace rien.
- **Originalité** : porter, et non pousser. Un jeu en ligne qui porte le même nom que notre site a déjà une épreuve de poussée [Sourcé, n° 7].
- **Sauvegarde** : `body.carry`, en centimètres. **Serveur** : jamais en baisse, bornée par la Force.

### 5. La feuille du soir
- **Le geste** : le rideau baissé, une feuille se pose sur le comptoir. Quatre lignes arrivent une à une.
- **Pourquoi c'est bon** : on part avec une chose finie et une envie claire. Le détail est au §6.
- **Chiffres** : 40 s, passable. 90 soirs à couvrir, donc au moins 60 phrases de départ.
- **Deuxième étape (1 à 2 jours de plus)** : l'intention du matin. Le joueur en choisit une sur trois, par exemple « Ce soir, personne n'attend le banc plus de trois minutes ». Réussie, elle est écrite sur la feuille. Ratée, il ne se passe rien.
- **Technique** : rien à sauvegarder pour la feuille.

### 6. Le rideau et la pointe de 18 h 12
- **Le geste** : quand la salle est vide et que plus personne n'est attendu, le joueur baisse le rideau.
- **On voit, on entend** : un signe clair, « plus personne n'est attendu », puis les lames qui descendent. La rue s'éteint.
- **Pourquoi c'est bon** : la soirée a une forme : elle monte, elle culmine, elle se vide. On finit par un geste, pas par une attente.
- **Histoire** : 18 h 12 est l'heure du vieux ticket. Toute la soirée tourne autour.
- **Chiffres** [Mesuré] : ouverture de 17 h 30 à 19 h 30. La moitié des arrivées tombe entre 17 h 55 et 18 h 18, la dernière avant 18 h 30. Aucun tirage au sort en plus.
- **Correction obligatoire, testée** : si le joueur refuse les quatre premiers clients, la salle se vide avant la fuite des WC, et la mission Q05 reste bloquée. Sur ma copie, la fuite démarre dès que la salle se vide, et le rideau attend qu'elle soit réglée. Q05 puis Q06 s'enchaînent.
- **À changer aussi** : les textes « 17 h à 20 h » et « À 19 h ». Le créneau calme du matin de Q12 devient une récompense à débloquer.
- **Serveur** : une journée doit dépasser 120 s réelles. La plus courte de mon essai en fait 130, en refusant tout le monde. À garder dans les tests.

### 7. La photo avant / après *(validée)* (faite)
- **Fait en J3a** : la carte s'ouvre une fois toute la salle propre, puis reste au PC, dans Style. Un seul point de vue, 1 200 × 1 500 px, nom de la salle et jour, sans adresse. Rien n'est stocké ni envoyé. À la cinquième machine posée, une ligne rappelle qu'elle se refait.
- **Différent de la fiche** : pas d'appareil que le héros lève, pas de photo par zone ni par chantier.
- **Le geste** : une zone est finie. Le héros lève l'appareil et déclenche.
- **On voit, on entend** : l'image en deux moitiés, sale et propre, sous le même angle, avec le nom de la salle et le jour.
- **Pourquoi c'est bon** : c'est l'instant où l'on est fier. Un jeu de rénovation connu a ajouté l'avant / après après sa sortie [Sourcé, n° 11].
- **Chez nous** : la salle seulement. Aucun client, aucun corps comparé. Partage libre, jamais récompensé.
- **Chiffres** : 1 200 × 1 500 px. Un point de vue fixe par chantier, donc rien à stocker.
- **Technique** : bouton « Partager » seulement si le navigateur accepte les images. Sinon, « Enregistrer l'image ». Sur Firefox, le partage est annoncé comme non activé par défaut [Sourcé, n° 12].

### 8. La monnaie rendue
- **Le geste** : prendre le billet, ouvrir le tiroir, choisir les pièces, tendre le badge.
- **On voit, on entend** : le tiroir, les pièces, et un coup net quand le compte est juste.
- **Chiffres** : une vente sur trois en espèces. On rend 3, 8 ou 18 € sur 42 €. Après 10 rendus justes, un seul geste suffit.
- **En cas d'erreur** : le tiroir reste ouvert et montre l'écart. Aucune perte, aucune remarque.
- **Technique** : le choix espèces ou carte vient de l'identité du client, jamais du tirage du jeu. Rien côté serveur.

### 9. À deux, chacun son tour
- **Le geste** : deux clients veulent le même banc. Le joueur propose de le partager.
- **On voit, on entend** : l'un pousse, l'autre se repose, puis ils échangent. Un signe de tête.
- **Pourquoi c'est bon** : c'est la première décision qui change vraiment la soirée. Et c'est un vrai geste de salle.
- **Effet** [Mesuré] : avec trois partages par soir, les séances finies passent de 74 à 82 % entre J8 et J14.
- **Chiffres** : chacun met 25 % de temps en plus. Au plus 3 mains levées par soir jusqu'à J30, puis 5. Sans ce plafond, il y en aurait des dizaines en fin de partie.
- **Le cercle de choix devient** : « À deux », « Attendre, 6 min », « Revenir demain » (réparé). « Alterner » disparaît : le client le fait déjà seul.
- **Technique** : rien à sauvegarder. L'animation à deux est à créer.

### 10. Donner le rythme
- **Le geste** : le héros accompagne un débutant. Il suit le souffle du client et donne la cadence.
- **On voit, on entend** : l'anneau du client se cale sur le sien. À la fin, une phrase précise : « J'ai enfin compris le rameur. »
- **Pourquoi c'est bon** : on réussit pour quelqu'un.
- **Histoire** : personne ne lui avait dit par où commencer. Il le dit à un autre. Q17 et Q18 passent par là.
- **Chiffres** : un premier essai de coach s'ouvre à Force 20 et Endurance 15. S'il va au bout, le badge arrive. Un ou deux accompagnements par soir. Anneau 40 % plus large.
- **Correction** : la condition de Charisme est retirée. Le Charisme vient du coaching, elle se bloquait elle-même.
- **Sauvegarde** : `body.charisma`. **Serveur** : gain seulement par séance accompagnée, 2 par jour au plus.

### 11. Les objets oubliés
- **Le geste** : trouver un objet sous un drap, derrière un casier, au fond d'un tiroir. Le tourner dans sa main, puis le ranger.
- **On voit, on entend** : une phrase, un clac de verre.
- **Pourquoi c'est bon** : la surprise est dans le lieu. Aucun hasard, aucun doublon, rien de manqué pour toujours.
- **Chiffres** : 12 objets, chacun lié à un nom du carnet et annoncé par un indice. Quatre avant la fin de J3.
- **Exemples** : un sifflet sous le banc. Une horloge arrêtée à 18 h 12. Une cassette, qui donne une ambiance de musique en plus.
- **Jamais** d'argent ni de stat en récompense.
- **Sauvegarde** : `renov.finds`. **Serveur** : 12 identifiants connus, la liste ne fait que s'allonger.

### 12. Les semaines tranquilles
- **Le geste** : à la clôture d'un jour ordinaire, le jeu propose : « Rien de spécial avant jeudi. Passer jusque-là ? »
- **On voit, on entend** : la rue change de lumière plusieurs fois, puis une feuille résume la semaine.
- **Pourquoi c'est bon** : on ne joue que les journées qui ont quelque chose à dire.
- **Chiffres** : dès J15, 2 minutes pour 3 à 7 jours. Le jeu s'arrête seul avant une mission, un jour spécial, une livraison ou une échéance.
- **Règle** : la semaine passée ne rapporte pas plus que la semaine jouée. Les trouvailles et les séries restent aux journées jouées.
- **Histoire** : Jo tient l'accueil. Q32 garde sa récompense : l'équipe tient aussi les grosses soirées, seule.
- **Technique** : la limite du serveur se compte en temps cumulé depuis le début de la partie. À confirmer par un test.

### 13. Le carnet des habitués
- **Le geste** : retrouver les mêmes visages, puis ouvrir le carnet et voir une ligne de plus.
- **On voit, on entend** : à 3 séances finies, la personne salue. À 8, une ligne s'écrit à l'encre, avec une phrase à elle.
- **Pourquoi c'est bon** : c'est le cœur du jeu. Le carnet se remplit de gens, pas de trophées.
- **Chiffres** : 12 personnes écrites, dont Nora, Malik, Lucie et Sami. On les reconnaît à leur tenue et à leur heure.
- **Rythme** [Mesuré, joueur moyen] : première personne à 3 séances entre J4 et J7. Première à 8 entre J14 et J23, douzième vers J32. Les 12 soutiens de Q37 (J61 et après) sont donc possibles.
- **Rien ne redescend.** Une absence n'efface rien.
- **Le carnet réunit** les objets, les photos et le trait à la craie. Un seul tableau de progrès personnel.
- **Sauvegarde** : `people[].finished`. Une personne du carnet n'est jamais effacée par la purge. **Serveur** : 0 à 999, +1 par jour au plus.

### 14. Les jours spéciaux
- **Le geste** : on l'apprend la veille. On s'y prépare, ou on le reporte.
- **On voit, on entend** : une salle vraiment différente.
- **Pourquoi c'est bon** : une soirée qui change relance les suivantes. C'est le meilleur remède au milieu de partie.
- **Chiffres** : un jour sur cinq, le premier vers J6. Quatre pour commencer, puis d'autres.
- **Les quatre premiers** : grosse pluie et tapis d'entrée ; une équipe du quartier après son match ; panne de chauffage et gros pulls ; portes ouvertes.
- **Un choix à deux options** peut accompagner un jour spécial, par exemple « un tapis à réparer, 110 € » ou « un support d'haltères prêt à poser, 90 € ». Le prix reste toujours au-dessus de la revente.
- **Sauvegarde** : `vie.special`. **Serveur** : liste fermée, un par jour au plus.

### 15. Décorer la salle
- **Le geste** : passer le rouleau, poser une dalle, accrocher une affiche, choisir une plante.
- **On voit, on entend** : la couleur couvre le mur en trois passes.
- **Pourquoi c'est bon** : la salle devient vraiment la sienne. C'est une dépense sans fin qui ne déséquilibre rien.
- **Chiffres** : 20 à 150 € par élément. Aucun effet sur les notes. Un habitué peut le remarquer.
- **Contenu** : tout est dessiné par nous. Aucune marque, même déguisée.
- **Sauvegarde** : le champ `paint` existe déjà, à étendre. **Serveur** : prix par offre, liste fermée.

### 16. Les traces du soir et le balai
- **Le geste** : ramasser une serviette, un disque, de la craie, éponger des pas mouillés.
- **On voit, on entend** : la serviette vole dans le bac. Le disque glisse sur sa barre avec un choc clair.
- **Pourquoi c'est bon** : 5 à 10 s, toujours finissable entre deux clients. Et les traces parlent : trois au même endroit, c'est la place d'une deuxième machine.
- **Chiffres** : 3 par soir, 6 au plus. Oubliées, elles baissent un peu la propreté du lendemain, rien d'autre.
- **Garde-fou** : dans un jeu de supermarché, des joueurs disent avoir moins joué après l'ajout d'un ménage obligatoire [Sourcé, n° 6]. Chez nous, il reste léger, le balai large (45 €) le divise par deux, puis Jo s'en charge.
- **Sauvegarde** : `messes`, déjà autorisé et inutilisé. Sinon, les traces ramassées reviendraient au rechargement.
- **À corriger** : Q07 se valide avec n'importe quel achat. Elle ne doit compter que les machines.

### 17. La série à rythme
- **Le geste** : choisir une charge, puis appuyer quand l'anneau entre dans la zone.
- **On voit, on entend** : chaque répétition propre joue une note de plus. Une ratée baisse d'un cran, sans tout effacer. Douze propres finissent sur un accord.
- **Pourquoi c'est bon** : on progresse avec ses mains, puis avec le corps du héros.
- **Un rythme par machine**, pour ne pas lasser : le banc est lent et régulier. Le tapis alterne deux touches. Le tirage se tient puis se relâche.
- **Chiffres** : 8 à 12 répétitions, une toutes les 1,7 à 2,5 s. Zone propre de ±110 ms, plus large avec la maîtrise. 3 séries par nuit, 5 plus tard. La première se réussit presque toute seule.
- **Entraînement automatique** : après 30 séries, avec des rangs à 5, 15 et 30. À 200 séries, il faudrait 67 nuits.
- **Jamais** une stat qui baisse. C'est un reproche fréquent fait à un jeu de boxe connu [Sourcé, n° 5].
- **Le jeu n'affiche pas de compteur** pendant la série. Le carnet le dit : personne ne compte tes répétitions.
- **Réglage d'accessibilité** : zone plus large, ou série sans rythme.
- **Sauvegarde** : `body`. **Serveur** : gains bornés par série et par temps réel, stats jamais en baisse.

### 18. Le camion et le diable *(validée)*
- **Le geste** : un klaxon. Un carton attend sur le trottoir. On bascule le diable, on roule, on pose, on ouvre, on monte.
- **On voit, on entend** : les roues sur le seuil, le scotch, puis quatre parties qui s'emboîtent avec un choc sourd.
- **Pourquoi c'est bon** : attendre, ouvrir, voir, poser. Un achat donne quatre plaisirs.
- **Histoire** : c'est le trottoir de la fuite. On y revient chaque matin en patron.
- **Chiffres** : 1 à 3 cartons, moins de 15 s par voyage. Montage de 20 à 40 s la première fois. Dès le troisième carton, ouverture en un geste.
- **La Force aide** : à 10, on porte un petit carton. À 20, deux cartons sur le diable. À 35, une machine entière.
- **Délais inchangés** : occasion le matin même, neuf le lendemain. Contenu toujours connu.
- **Technique** : le trottoir n'est pas accessible aujourd'hui, il faut l'ouvrir. Le kit du banc ne livre rien pour le serveur : lui donner un type de carton à part.
- **Sauvegarde** : `parcels`. **Serveur** : règle déjà écrite dans le plan (J3b).

### 19. La musique de la salle *(validée)*
- **Le geste** : choisir l'ambiance du soir au PC.
- **On voit, on entend** : le son sort des enceintes et s'éloigne dans la réserve. Une tête bat la mesure.
- **Pourquoi c'est bon** : un choix sans mauvaise réponse, avec un effet qu'on entend.
- **L'effet se voit le lendemain** : Guitares attire un peu plus de gens venus pour la force, Rythmée pour la course, Calme pour les débutants. Personne ne part à cause de la musique.
- **Chiffres** : un vieux poste trouvé sous un drap joue une ambiance. Les enceintes (120 €) en ouvrent d'autres. Deux ambiances au départ, quatre ensuite.
- **Contenu** : morceaux composés par nous, en WebAudio. Volume séparé, coupure totale.
- **Bonus** : la musique donne la gamme des séries et des pièces nettoyées.
- **Technique** : même nombre de tirages qu'aujourd'hui, seule la table change. Rien ne bouge au premier soir.
- **Sauvegarde** : `vie.music`. **Serveur** : liste fermée.

### 20. Le portique *(validée)*
- **Le geste** : quelqu'un entre derrière un abonné sans badger, et prend une machine. Le joueur le rejoint : « Un essai ? », « L'accueil, c'est ici », « Pas ce soir ». Puis il s'offre le portique.
- **On voit, on entend** : badge, déclic, deux battants, voyant vert. Le soir de la pose, la même personne s'arrête, recule et vient au comptoir.
- **Pourquoi c'est bon** : un petit souci devient une fierté.
- **Ce qu'il apporte vraiment** : sans lui, l'intrus occupe une machine. Avec lui, il passe par le comptoir et peut signer comme les autres. Il compte aussi les entrées, ce qui sert à Q24.
- **Chiffres** : premier cas avec Q09. Un par soir au plus, puis un soir sur trois. Prix : 350 €, au lieu des 900 € envisagés, trop chers pour si peu de cas.
- **Ton** : on accueille, on ne chasse pas. Aucune poursuite. Un réglage « soirée tranquille » coupe l'événement, comme l'a fait un jeu de supermarché [Sourcé, n° 8].
- **À corriger** : le texte de Q09 parle déjà d'un portique. Écrire « avant la borne ».
- **Serveur** : une offre, une revente, un test de parité.

### 21. Confier à Jo
- **Le geste** : Jo se présente (Q13). On lui montre une tâche une fois, puis elle s'en charge.
- **On voit, on entend** : elle pose son sac, met la musique. Le lendemain, les traces ont disparu.
- **Pourquoi c'est bon** : on connaît la corvée, donc on savoure de la confier.
- **Le joueur ne se retrouve pas spectateur** : quand Jo prend le ménage, lui devient coach (idée 10). Les deux arrivent dans le même acte.
- **Chiffres** : 25 € par soir. Les traces d'abord, l'accueil des abonnés ensuite. Yann répare plus tard, quand les pannes seront actives.
- **Toujours au joueur** : les nouveaux clients d'une journée jouée, les décisions, le coaching, la remise en état.
- **Sauvegarde** : `vie.jobs`. **Serveur** : une seule écriture de salaire par soir pour toute l'équipe, montant fixe.

---

## 5. Les retours visuels et sonores

### 5.1 Trois niveaux, jamais plus

| Niveau | Quand | Image | Son | Limite |
|---|---|---|---|---|
| 1. Geste | Chaque action | 120 à 180 ms, sur l'objet touché | Bref, matière réelle | Aucune |
| 2. Fini | Pièce, machine, vente, étape | 260 à 420 ms | Deux ou trois notes | Un toutes les 10 s |
| 3. Cap | Chantier, badge de coach, scène | La lumière de la salle change | Un silence, puis un accord | Un par jour de jeu |

**Pourquoi rester sobre.** Une étude sur 3 018 joueurs a comparé quatre niveaux d'effets : aucun, moyen, fort, extrême. Le moyen et le fort l'emportent [Sourcé, n° 2]. Une autre montre que trop d'effets peut réduire l'envie, quand on ne sent plus le lien entre son geste et le résultat [Sourcé, n° 3]. D'où notre règle : **l'effet est toujours sur l'objet touché.**

### 5.2 Une seule famille de notes

Les notes montantes suivent **une gamme de cinq notes** (do, ré, mi, sol, la), dans la tonalité de la musique du soir. Toute suite sonne juste. Monter par demi-tons sonnerait faux.

| Geste | Image | Son | Existe déjà |
|---|---|---|---|
| Drap retiré | Tissu simulé, poussière dans la lumière | Froissement | Oui |
| Frottement | Le métal s'éclaircit | Chiffon, plus clair quand c'est propre | En partie |
| Pièce finie | Éclat de 0,4 s | Note suivante de la gamme | À faire |
| Machine à 100 % | Diode verte | Accord | En partie |
| Lampe rasante | La poussière restante brille | Aucun | À faire |
| Carton ouvert | Rabats qui s'écartent | Scotch, carton | À faire |
| Partie montée | Mains arrêtées 80 ms | Choc sourd | En partie |
| Badge remis | « +42,00 € » près de la caisse | Tiroir, badge sur le comptoir | En partie |
| Monnaie juste | Le tiroir se ferme seul | Pièces, déclic | À faire |
| Partage accepté | Les deux clients se font signe | Deux notes ensemble | À faire |
| Répétition propre | Anneau plein | Note suivante | À faire |
| Répétition ratée | Anneau gris, barre qui tremble | Note plus basse, sans alarme | À faire |
| Trouvaille | Objet en main, fond adouci | Verre | À faire |
| Habitué | Signe de la main | Deux notes, toujours les mêmes pour lui | À faire |
| Enseigne | Le néon hésite puis tient | Bourdonnement | En partie |
| Rideau baissé | La rue disparaît | Lames, puis silence | En partie |
| Refus | Objet hachuré | Deux coups graves | Oui |

### 5.3 Règles communes
1. L'orange `#ff6a13` marque ce qui avance ou vient de finir. Jamais de texte en orange vif.
2. Pas de confettis, pas de pluie de pièces, pas de compteur qui s'emballe.
3. L'arrêt bref ne touche que les mains. Jamais la caméra ni la simulation.
4. Chaque son a un sous-titre ou un signe visuel. Aucune information par la couleur seule.
5. « Réduire les animations » remplace le mouvement par un fondu. Néons limités à 2 éclats par seconde.
6. Trois variantes par son répété.
7. Un effet n'efface jamais la file, un prénom ou l'heure.

---

## 6. La feuille du soir

```
JOUR 8                                    Caisse  412,50 €   (encaissé : 126,00 €)

Fini ce soir     Le tapis du fond marche. Lucie a couru vingt minutes.
Quelqu'un        « Je suis restée plus longtemps que prévu. » Nora
La salle         Vestiaire : 3 étapes sur 4.
À regarder       Trois personnes ont attendu le banc à 18 h 20.

Demain           Le camion livre un support d'haltères.
                 Malik revient. Il lui manque une séance pour le carnet.

        [ Jour 9 ]                    [ Finir ici ]
                 Partie enregistrée
```

| Ligne | Ce qu'elle montre, par ordre de priorité |
|---|---|
| Fini ce soir | Chantier, machine, séance d'un habitué, coin propre |
| Quelqu'un | Un habitué, un client bien aidé, un nouveau |
| La salle | Le travail le plus avancé, **quel que soit son pourcentage** |
| À regarder | La première raison de départ. Absente s'il n'y en a pas. |
| Demain | Livraison, retour attendu, jour spécial. Trois au plus. |

**Le ressort honnête.** Des clients dont la carte de fidélité est déjà entamée la finissent à 34 %, contre 19 % pour une carte vide, à effort égal [Sourcé, n° 1]. Chez nous, l'avance montrée est toujours vraie. On ne promet donc pas une jauge « toujours au-dessus de 70 % » : il faudrait tricher.

**Partir est aussi simple que continuer**
- Les deux boutons ont la même taille et le même style. Aucun n'est orange.
- « Partie enregistrée » n'apparaît qu'après la réponse du serveur.
- « Finir ici » montre la façade, puis : « La salle est fermée. Tout sera là quand tu reviendras. »
- Au retour : « Hier, tu as fini le tapis du fond. Le camion est passé. »
- Une étude sur la fin des parties note que les joueurs partent contents quand ils ressentent une fin nette, et qu'ils veulent choisir quand s'arrêter [Sourcé, n° 4].

---

## 7. La première heure

**D'où viennent les temps.** Les soirées sont chronométrées avec le robot, sur les règles finales [Mesuré] : premier soir 7 min, Nora 2 min après l'ouverture, Q08 finie 28 min 38 après l'ouverture. J'ajoute 1 à 2 min par soir pour les écrans qui arrêtent le temps. L'intro et les matins sont estimés.

**Un point à surveiller** : le premier client arrive vers la minute 16. Une relecture visait la minute 12, je n'y arrive pas sans couper une étape de Q03. Or une visite sur un site de jeux dure 30 minutes en moyenne, et un jeu réussi y retient souvent 10 minutes ou plus [Sourcé, n° 10]. Il faut donc de vraies récompenses bien avant ce client. Pour gagner du temps, les trois derniers achats arrivent en **une seule livraison**. Une nouvelle partie propose de passer l'intro.

**Émotion** : de 0 (calme) à 5 (sommet).

### Acte 1 : la nuit et la salle

| Min | Ce qui se passe | Récompense | Ém. |
|---|---|---|---|
| 0 | La rue, le soir, le souffle court. On marche, puis on court. | Aucune, tension | 3 |
| 1 | Une porte cède. Silence. La lampe éclaire des draps. | Le calme | 2 |
| 2 | Premier drap. Le tissu glisse. | **Premier geste réussi** | 3 |
| 3 | Un chiffon. Assise, puis dossier. | Deux notes qui montent | 2 |
| 4 | Le banc est propre. Dessous, un sifflet et un prénom. | Accord, **première trouvaille** | 3 |
| 5 | Le tableau électrique du bureau. | Les néons, **la salle entière apparaît** | **4** |
| 6 | Le fixe sonne. Marc parle du bail et de 600 €. | Un but clair : ouvrir ce soir | 2 |
| 7 | Au PC, le kit du banc. Un klaxon dehors. | Le camion est déjà là | 3 |
| 8 | Le diable, le seuil, quatre parties à emboîter. | **Première machine à soi** | **4** |
| 9 | Il s'allonge et essaie : trois répétitions. | Trois notes. Il n'avait jamais osé. | **4** |
| 10 | Une commande groupée : spécialité, casiers, WC. | Un vrai choix de style | 2 |
| 11 | Un seul voyage, trois montages courts. | Trois chocs sourds | 2 |
| 12 | L'eau, la cuvette, le lavabo. | L'eau coule dans les tuyaux | 2 |
| 13 | Le nom, la couleur. Dehors, l'enseigne hésite, puis tient. Photo. | **Premier morceau d'enseigne** | **5** |

Caisse à cet instant : 235 €, comme aujourd'hui.

### Acte 2 : le premier soir

| Min | Ce qui se passe | Récompense | Ém. |
|---|---|---|---|
| 14 | Horaires posés, rideau levé, 18 h 00. | La rue entre | 3 |
| 15 | Deux minutes calmes : une vitre, un disque à ranger. | Une petite fin | 1 |
| 16 | 18 h 12, Nora. Puis Malik. | « +42,00 € », **premier badge** | **4** |
| 17 | Le banc est pris, Malik lève la main. | « À deux, chacun son tour » | 4 |
| 18 | Lucie veut courir : vendre, essai ou refus. Sami arrive. | Un choix honnête | 3 |
| 19 | La fuite des WC : fermer, éponger, rouvrir. | Réglé avec ses mains | 4 |
| 20 à 21 | Le calme revient. Une serviette, des pas mouillés. | Regarder sa salle vivre | 2 |
| 22 | Le dernier client sort. Rideau baissé. | 386 € si les quatre ont signé | **4** |
| 23 | Marc rappelle. Le vieux ticket « 18 h 12 ». Première feuille du soir. | Une question : qui est reparti ? | 3 |

### Acte 3 : le jour 2

| Min | Ce qui se passe | Récompense | Ém. |
|---|---|---|---|
| 24 à 25 | La salle est propre. Un avis : Lucie voulait un tapis. | Le besoin est clair | 2 |
| 26 à 27 | Tapis d'occasion, 160 €. Klaxon, diable, montage plus rapide. Lucie est invitée à revenir. | La bande tourne à vide | 3 |
| 28 | Rideau levé. | La rue entre de nouveau | 2 |
| 29 | Un inconnu demande à essayer. | On l'envoie dans la salle | 2 |
| 30 à 32 | Deuxième drap au fond, deux pièces frottées. | Deux notes, ce n'est pas fini | 3 |
| 33 | L'inconnu revient au comptoir. | **Il signe. On l'a mérité.** | **4** |
| 34 à 39 | La pointe : trois essais, un partage, deux retours. | Un vrai rythme | 3 |
| 40 | Troisième pièce. Un objet tombe du dossier de la machine. | **Deuxième trouvaille** | **4** |
| 41 | Rideau, feuille. « Demain, Lucie essaie le tapis. » | L'envie du jour 3 | 3 |

### Acte 4 : le jour 3

| Min | Ce qui se passe | Récompense | Ém. |
|---|---|---|---|
| 42 à 43 | Un balai large au catalogue, 45 €. L'allée en deux passages. | Le premier outil | 2 |
| 44 à 45 | La dernière pièce de la machine du fond. | Machine à 100 % | 3 |
| 46 | Rideau levé. Quelqu'un attend déjà. | On nous attend | 3 |
| 47 à 51 | Essais, un partage, un retour au comptoir. | Le rythme est pris | 3 |
| 52 | « On m'a parlé d'ici. » | La salle est connue | 3 |
| 53 | Lucie entre et cherche le tapis. | On la suit des yeux | **4** |
| 54 à 57 | Elle court. Une trace à ramasser pendant ce temps. | Sa pensée change | **4** |
| 58 | Au PC, ses deux visites côte à côte. | **Q08 finie, la preuve qu'on a bien fait** | **5** |
| 59 à 60 | Rideau. Le carnet a une page de plus. | « Jour 4 » ou « Finir ici » | 3 |

À retenir :
- Premier plaisir à la minute 2, première trouvaille à la 4, premier sommet à la 13.
- Jamais plus de deux minutes sans petite fin pendant l'acte 1.
- Avec les horaires actuels, Q08 arriverait près d'une demi-heure plus tard.
- Si l'essai montre que l'acte 1 est trop long, déplacer les WC après la première soirée. Attention : cela touche aux soldes figés.

---

## 8. Ce qu'il faut protéger

**Sauvegarde et serveur**

| Sujet | Constat | Décision |
|---|---|---|
| Taille de la partie | Règle actuelle : la limite de 1 Mo est franchie entre J97 et J107. Avec « essayer d'abord » : 723 à 770 Ko à J90, 870 à 890 Ko à J150 [Mesuré, 3 parties, robot]. | L'histoire tient. Alléger quand même `people` et `visits` avant le mode libre. |
| Nouveau champ | Un seul bloc de plus : `vie` (musique, jour spécial, équipe). | La liste blanche ne change qu'une fois. |
| Offres uniques | Le serveur ne les contrôle pas. Un client modifié peut racheter un lot. | Règle « une fois au plus » pour chaque offre unique. Prix toujours au-dessus de la revente. |
| Hasard du jeu | Tout tirage en plus ferait bouger les soldes figés. | Espèces, musique, intrus : décidés par l'identité du client. |
| Fichier serveur | `includes/games_tycoon.php` fait 799 lignes. | Le découper avant d'ajouter des règles. |

Chaque règle serveur part dans le même lot que sa donnée, avec un test des deux côtés.

**Originalité**
- Ne jamais réunir plusieurs traits reconnaissables d'un même jeu. Pour le nettoyage, on garde la note qui monte. La lampe remplace le contour coloré, et il n'y a pas de film accéléré.
- Trottoir, caisse, intrus et employés rappellent les jeux de boutique. Les pensées des clients, le carnet et l'histoire doivent rester devant.
- Tout nouveau fichier de textes entre dans `respect.test.mjs`, qui n'en lit que quatre aujourd'hui.

**Comment savoir si ça marche**
Faire jouer 5 personnes sans les aider. Noter trois choses : la minute du premier sourire, le nombre de « je fais quoi ? », et la réponse à « tu voudrais voir demain ? ». Aucun suivi caché dans le jeu.

---

## 9. Décisions pour Matt

| N° | Question | Ma recommandation | Choix de Matt |
|---|---|---|---|
| 1 | Ouvrir de 17 h 30 à 19 h 30, avec la pointe à 18 h 12 et le rideau baissé dès que la salle est vide ? | Oui | **Oui** (22/12/2026), codé |
| 2 | Dès J2, on essaie d'abord et on signe après la séance ? | Oui | **Oui** (22/12/2026), codé |
| 3 | Une histoire d'environ 12 h, avec des semaines tranquilles proposées dès J15 ? | Oui | en attente |
| 4 | Entraînement automatique après 30 séries au lieu de 200, et badge de coach sans condition de Charisme ? | Oui | en attente |
| 5 | Sous la photo : le nom de la salle seul, ou aussi l'adresse du site ? | Le nom seul | en attente |

Toujours en attente depuis le plan : le nom du carnet, le rôle de Marc, les prénoms des deux harceleurs.

---

## 10. Idées écartées, et pourquoi

**Écartées après essai ou relecture**

| Idée | Pourquoi |
|---|---|
| Jauge de réputation | Elle atteint 100 vers J30, puis ne sert plus. Avec son frein « longue file », elle avantageait même la salle mal équipée, dans un des essais [Mesuré]. Remplacée par l'idée 1. |
| Arrivées liées aux séances finies la veille | L'écart entre joueurs se creuse, mais un débutant risque la spirale. À réessayer plus tard. |
| Deux offres chaque semaine | Un troisième calendrier. Et un tapis à 60 €, revendu 90 €, créait de l'argent. Le choix à deux options vit dans les jours spéciaux. |
| Soirée partagée avec un ami | Tardif et coûteux. Le jeu demande un compte, et chaque mise à jour changerait le résultat. À revoir pour le mode libre. |
| Film accéléré de 6 s | Cher, et trop proche d'un jeu connu. L'image suffit. |
| 24 objets avec paliers | Trop de contenu, et une impression de liste à cocher. 12 suffisent. |
| Chariot de ménage et autolaveuse | Jo prend le ménage avant qu'on ait envie de les acheter. |
| Sept rendez-vous fixes par semaine | Trop mécanique. Il faudrait 13 nouveautés, on ne les a pas. |
| « Un chantier commence avant que le précédent finisse » | Cela empêche de finir. Remplacé par un soir de fin nette. |

**Refusées par principe, même si elles retiennent**

| Pratique | Pourquoi |
|---|---|
| Tirage au sort payant, même en argent du jeu | Trop proche du jeu d'argent |
| Mini-jeu disponible toutes les 30 minutes | Rendez-vous imposé |
| Cadeau quotidien, série de jours, notification | Pousse à revenir |
| Stats, relations ou propreté qui baissent pendant l'absence | Punit de partir |
| Offre qui expire, objet manqué pour toujours | Joue sur la peur |
| Classement mondial | Décourage presque tout le monde |
| Énergie ou confort à acheter | Aucun argent réel |
| Gag sur l'odeur, le poids ou l'allure | Aucune moquerie du corps |

---

## 11. Sources

Je n'ai lu que des résultats de recherche, jamais les pages entières. Les fils de joueurs sont des avis, pas des mesures.

| N° | Ce que ça appuie | Adresse | État |
|---|---|---|---|
| 1 | Carte entamée : 34 % contre 19 % | https://www.coglode.com/nuggets/endowed-progress-effect | Recroisé |
| 2 | Quatre niveaux d'effets, 3 018 joueurs | https://www.x-mol.com/paper/1307980428882448384 | Méthode recroisée. Résultat vu par la deuxième relecture seulement. |
| 3 | Trop d'effets peut réduire l'envie | https://publikationen.bibliothek.kit.edu/1000171104/152952099 | Vu en recherche |
| 4 | Fin de partie nette et choisie | https://arxiv.org/html/2406.00189v1 | Recroisé |
| 5 | Stats qui baissent : reproche fréquent | https://opencritic.com/game/2166/punch-club | Recroisé |
| 6 | Ménage obligatoire mal reçu | https://steamcommunity.com/app/2670630/discussions/0/591761765318012793/ | Avis de joueurs, recroisé avec d'autres fils |
| 7 | Épreuve de poussée, toutes les 30 min | https://www.sportskeeda.com/roblox-news/roblox-gym-league-sisyphus-minigame-guide | Recroisé |
| 8 | Réglage qui coupe les voleurs | https://store.steampowered.com/news/app/2670630/view/786541361952194759 et https://www.trueachievements.com/game/Supermarket-Simulator/walkthrough/3 | Réglage recroisé. Des joueurs signalent qu'il marche mal. |
| 9 | Lassitude vers la fin, à 13 h (note : 7,5 sur 10) | https://www.destructoid.com/reviews/review-gas-station-simulator/ | Recroisé |
| 10 | Visite de 30 min en moyenne, aux États-Unis. Souvent 10 min ou plus par jeu réussi. | https://www.pocketgamer.biz/report-hypercasual-and-puzzle-games-dominate-the-browser-gaming-space/ et https://docs.crazygames.com/resources/basic-launch-metrics/ | Recroisé |
| 11 | Avant / après ajouté après la sortie | https://gamedeveloper.com/press-release/house-flipper-2-celebrates-anniversary-with-exciting-new-features-discounts-and-contest | Vu par la deuxième relecture |
| 12 | Partage d'image selon le navigateur | https://web.dev/articles/web-share | Recroisé. État actuel de Firefox à vérifier. |
| 13 | Pièce validée vers 95 à 98 % (idée 2) | https://scientificgamer.com/thoughts-powerwash-simulator/ | Vu par la deuxième relecture |
| 14 | Saleté restante surlignée en orange, à ne pas reprendre (idée 2) | https://techraptor.net/gaming/reviews/powerwash-simulator-review | Vu en recherche |
| 15 | Concurrent direct jugé vite répétitif (§2.3) | https://steamcommunity.com/app/2559270/discussions/0/3950280854047448227 | Avis d'un joueur. Les avis du jeu restent plutôt positifs. |

**Retirées faute de preuve**
- « Les mots positifs renforcent l'envie » : les extraits confirment seulement que des récompenses annoncées peuvent l'affaiblir (https://pubmed.ncbi.nlm.nih.gov/10589297/).
- « L'argent est trop facile » chez le concurrent direct : avis non retrouvé.

---

## 12. Limites

- Les mesures viennent d'un robot, trop efficace. Le « joueur moyen » est une approximation. Fie-toi aux écarts, pas aux euros exacts.
- Dans la simulation, portique, vitrine, coin repos, douches, mur mitoyen et décoration coûtent de l'argent, mais **n'ont encore aucun effet**. Le mur mitoyen devrait faire remonter les séances finies après J40.
- Non testés : la musique, l'intrus, les semaines tranquilles, les jours spéciaux, la vitesse à laquelle la Force monte.
- « À deux » et la correction de la fuite sont des essais rapides sur une copie, pas du code prêt.
- Les notes de plaisir et les jours de travail sont des estimations.
- Le dépôt avance en parallèle. Refaire les mesures avant de coder.
- Scripts relançables : `/private/tmp/claude-501/s/220769054276/scratchpad/idees/final`. Ce dossier est temporaire : copier `budget.mjs` dans `tests/tycoon/` si on veut le garder.
