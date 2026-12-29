# Fiches d'exercices avec mannequin 3D

**État (2026-12-29)** : en ligne. 22 fiches `/exercices/<slug>/`, une page d'accueil, un lecteur 3D sur chaque fiche et chaque page `/muscles/<muscle>/`.

- Textes : `donnees/exercices/*.php`. Pages : `src/exercices.php`, `templates/exercice.php`, `templates/lecteur-3d.php`.
- Mouvements : `tools/mannequin/src/exercices.js`. Après un changement : voir `tools/mannequin/README.md`, puis `php build.php`.
- Ajouter un exercice : une fiche, un mouvement du même nom (`app`), deux images. Les tests vérifient les trois.
- Les couleurs du mannequin et les muscles cités doivent rester identiques (contrôlé par `tests/exercices_tests.php`).
- Anciennes adresses `/exercices/*.php` : redirigées vers les nouvelles fiches (`redirects.php`).
- Langue : français seulement (décision du 2026-12-29).
