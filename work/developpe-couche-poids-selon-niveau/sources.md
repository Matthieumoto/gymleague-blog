# Sources et chiffres : développé couché

## Recherche
- 3 WebSearch (ExRx / multiples de poids de corps ; Kilgore-Rippetoe ; Rippetoe/Practical Programming). Aucune table Kilgore/Rippetoe/ExRx récupérable : exrx.net renvoie HTTP 403 (accès automatisé refusé), barbend.com bloqué, legionathletics.com 403. Aucun chiffre ExRx/Kilgore/Rippetoe n'est donc utilisé.
- Pages lues : strengthlevel.com (kg), strengthlog.com. SimpliFaster lu : pas de table chiffrée (images), non utilisé comme source de chiffres.

## Source 1 : Strength Level, "Bench Press Standards" (kg), https://strengthlevel.com/strength-standards/bench-press/kg
- Données : 48 718 584 lifts communautaires, dont 10 923 537 résultats retenus (9 906 475 hommes, 1 017 062 femmes), du 22 mars 2015 au 10 mars 2026, après filtrage des données irréalistes, doublons, soumissions automatisées.
- Niveaux (plus fort que X % des lifteurs) : Débutant 5 %, Novice 20 %, Intermédiaire 50 %, Avancé 80 %, Élite 95 %.
- Conditions d'entraînement : Débutant = fait le mouvement correctement, pratique depuis au moins 1 mois ; Novice = entraînement régulier depuis au moins 6 mois ; Intermédiaire = au moins 2 ans ; Avancé = progression sur plus de 5 ans ; Élite = plus de 5 ans de sport de force de compétition.
- Poids de la barre inclus (normalement 20 kg).
- Ratios 1RM / poids de corps : Hommes 0,50 / 1,00 / 1,25 / 1,50 / 2,00 ; Femmes 0,30 / 0,50 / 0,75 / 1,10 / 1,45 (Débutant / Novice / Intermédiaire / Avancé / Élite).
- Moyennes en kg : Hommes 49 / 70 / 96 / 127 / 160 ; Femmes 19 / 33 / 51 / 72 / 97 (non utilisées dans l'article).
- Données auto-déclarées par des utilisateurs de l'application ; pas une étude contrôlée.

## Source 2 : StrengthLog, "Bench Press Strength Standards", https://www.strengthlog.com/bench-press-strength-standards/
- Données : journaux d'entraînement de 24 408 utilisateurs (17 296 hommes, 7 112 femmes). La page ne décrit pas le filtrage ni si les valeurs sont des 1RM réels ou estimés.
- Niveaux (plus fort que X % des lifteurs) : Débutant 5 %, Novice 25 %, Intermédiaire 50 %, Avancé 75 %, Élite 95 %.
- Tableau par poids de corps, en kg (Débutant / Novice / Intermédiaire / Avancé / Élite) :
  - Homme 60 kg : 36 / 52 / 64 / 76 / 108 ; 80 kg : 54 / 74 / 90 / 109 / 143 ; 100 kg : 69 / 91 / 111 / 135 / 170.
  - Femme 50 kg : 20 / 30 / 39 / 46 / 65 ; 60 kg : 22 / 33 / 42 / 51 / 75 ; 80 kg : 26 / 37 / 47 / 60 / 91.
- Aucun tableau de multiples du poids de corps sur la page.

## Calculs faits pour l'article (ratio = charge / poids de corps, arrondi à 0,01)
- Strength Level, charges pour homme de 80 kg : 0,5 x 80 = 40 ; 1,0 x 80 = 80 ; 1,25 x 80 = 100 ; 1,5 x 80 = 120 ; 2,0 x 80 = 160 kg.
- Strength Level, femme de 60 kg : 0,3 x 60 = 18 ; 0,5 x 60 = 30 ; 0,75 x 60 = 45 ; 1,1 x 60 = 66 ; 1,45 x 60 = 87 kg.
- StrengthLog, ratios homme 80 kg : 54/80 = 0,68 ; 74/80 = 0,93 ; 90/80 = 1,13 ; 109/80 = 1,36 ; 143/80 = 1,79.
- StrengthLog, ratios femme 60 kg : 22/60 = 0,37 ; 33/60 = 0,55 ; 42/60 = 0,70 ; 51/60 = 0,85 ; 75/60 = 1,25.
- StrengthLog, niveau intermédiaire, ratio selon le poids : homme 60 kg 64/60 = 1,07 ; 80 kg 90/80 = 1,13 ; 100 kg 111/100 = 1,11. Femme 50 kg 39/50 = 0,78 ; 60 kg 42/60 = 0,70 ; 80 kg 47/80 = 0,59.

## Divergences entre sources
- Définition des niveaux différente (Novice 20 % vs 25 %, Avancé 80 % vs 75 %), bases d'utilisateurs différentes.
- Hommes de 80 kg : Strength Level donne des charges plus hautes à partir du niveau novice (80/100/120/160 kg contre 74/90/109/143 kg), mais plus basses au niveau débutant (40 contre 54 kg).
- Femmes de 60 kg : écart marqué à l'avancé (66 contre 51 kg) et à l'élite (87 contre 75 kg).
- Incertitude : ExRx / Kilgore / Rippetoe non consultables (403) ; on ne sait pas si les 1RM sont avec ou sans pause sur la poitrine dans ces deux bases.

## Mise à jour 2026-12-09 : « poids moyen », âge, poids de corps, représentativité
Relu dans `strengthlevel.com/strength-standards/bench-press/kg` et `strengthlog.com` (copies dans le scratchpad de session).
- Strength Level : « The average Bench Press is 96 kg for men and 51 kg for women (1RM) » ; moyenne = niveau intermédiaire de la base entière.
- Par âge (intermédiaire) : hommes 96 (25-40 ans), 91 (45), 85 (50), 72 (60) ; femmes 51, 48, 45, 38.
- Par poids de corps (intermédiaire, Strength Level) : hommes 60→72, 70→85, 80→98, 90→109, 100→120 ; femmes 50→40, 60→47, 70→53, 80→59, 90→64.
- StrengthLog (intermédiaire) : hommes 60→64, 70→78, 80→90, 90→101, 100→111 ; femmes 50→39, 60→42, 70→45, 80→47, 90→49.
- Parts d'hommes (calcul) : 9 906 475 ÷ 10 923 537 ≈ 91 % ; 17 296 ÷ 24 408 ≈ 71 %.
- « Médiane » : rapprochement de l'équipe, signalé comme tel dans l'article.
