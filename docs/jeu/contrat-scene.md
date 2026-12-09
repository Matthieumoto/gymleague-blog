# Bench Clicker : contrat entre la scène 3D et le reste du jeu

Deux chantiers travaillent en parallèle. Ce fichier fixe ce qu'ils se promettent.

- **Scène** (rendu three.js) : `static/jeu/js/scene.js` et les modules `static/jeu/js/scene-*.js`, `static/jeu/js/three-*.js`, plus `static/jeu/vendor/three/` (three.js 0.187.0, MIT, déjà installé, ne pas modifier).
- **Jeu** (progression, économie, interface) : tout le reste de `static/jeu/` (`main.js`, `hud.js`, `config.js`, `economy.js`, `save.js`, `words.js`, `index.html`, `jeu.css`, etc.) et `tests/jeu/`.

Aucun chantier ne modifie les fichiers de l'autre.

## Lieux (index de `setStage`)

L'histoire avance dans 10 lieux. L'index ne recule jamais, même après une nouvelle saison.

| Index | Lieu | Ambiance attendue |
|---|---|---|
| 0 | Garage | Dalle béton, porte basculante à lattes, établi, ampoule nue. |
| 1 | Salle de quartier | Dalles caoutchouc, murs peints, fenêtre, miroir, rack d'haltères. |
| 2 | Club municipal | Parquet, hautes fenêtres, espaliers, fanions du club. |
| 3 | Salle premium | Murs sombres mats, bandeaux LED, sol noir, haltères chromés, plantes. |
| 4 | Centre de performance | Plateformes d'haltérophilie, station de magnésie, grand écran, paroi vitrée, accents bleus. |
| 5 | Compétition régionale | Plateau de compétition, table des 3 juges avec lampes, bâche de fond, projecteurs. |
| 6 | Championnat national | Plateau plus grand, mur LED, tableau d'affichage, drapeaux. |
| 7 | Championnat d'Europe | Scène d'arène, portique d'éclairage, grands écrans. |
| 8 | Championnat du monde | Arène immense, accents dorés, colonnes de lumière, fond carte du monde. |
| 9 | Panthéon | Hall en marbre, statues dorées en blocs, disques dorés sur socles, lumière chaude. |

Règles visuelles : pas de foule, pas de podium, pas de chrono. Chaque lieu est plus haut de gamme que le précédent grâce aux matériaux et à la lumière, pas en empilant des objets. Une affiche « NO PAIN » originale reste au mur dans les lieux 0 à 4.

## API de `createScene(root)`

`main.js` appelle ces méthodes. La scène doit toutes les fournir.

| Méthode | Rôle |
|---|---|
| `setStage(i)` | Lieu 0 à 9 (borné). |
| `setBuild(n)` | Physique 0 à 9 (borné), de plus en plus massif. |
| `setWeight(kg)` | Charge réelle de la barre (≥ 20). Au-delà de ce qui tient sur les manchons, la scène change la matière des disques (paliers) au lieu d'en ajouter. |
| `setTrophies(n)` | Étagère de trophées (affiche au plus 12 objets). |
| `setGear({ headband, wraps, belt, chalk, shoes })` | Équipement visible sur le personnage (booléens). |
| `onRep()` | Petit retour visuel du lieu à chaque rep manuelle (lampes des juges, flashs). Sans son. |
| `celebrate(kind, power = 1)` | Effet 3D ponctuel. `kind` : `'crit'` (étincelles depuis la barre, disques qui brillent, petit zoom caméra), `'combo'` (flammes/étincelles selon `power` 0..1), `'golden'` (pluie dorée), `'upgrade'` (éclat bref autour du perso), `'chapter'` (confettis + balayage de lumière), `'rebirth'` (flash blanc, explosion de lumière, caméra qui recule puis revient). Respecte `prefers-reduced-motion` (pas de mouvement caméra, effets réduits). |
| `coach.setVisible(bool)`, `coach.cheer(0..1)` | Coach à côté du banc. |
| `describe(kg)` | Met à jour l'`aria-label` de la scène. |
| `setPose({ depth, effort, breath, shakeX, shakeY })` | Appelée à chaque image ; déclenche le rendu. |
| `mouth()` | Point de la bouche, en coordonnées de `fx`. |
| `fx` | Calque SVG au-dessus du canvas pour les mots « HUSS ». |
| `fit()` | Recadrage au redimensionnement. |

Compatibilité pendant la transition : `scene.js` exporte encore `MOUTH` (point fixe approximatif). Le chantier Jeu passe à `scene.mouth()`. Les nouvelles méthodes (`setTrophies`, `setGear`, `onRep`) sont appelées avec `?.` tant que la scène 3D n'est pas livrée.
