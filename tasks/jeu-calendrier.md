# Jeu : calendrier, bonus, plaque dorée 3D (branche feat/jeu-calendrier)

## État (2026-12-12)
- Fait et testé (268 tests Node, Browser) : cumul des bonus, armoire, calendrier mystère 28 cases, bonus +2 %, 16 succès, 4 tenues, plaque dorée 3D, pièces sur les récompenses, tour de roue offert.
- En ligne sur gymleague.fr/jeu/ le 2026-12-12 (version fe23cb3, 89 fichiers vérifiés), envoi par pulse_write/pulse_edit car pulse_upload refuse les fichiers locaux. Non poussé.

- 2026-12-14 : en ligne (44b015e), bonus de production par tenue (Doré ×100, Galaxie ×1000, le reste choisi par Claude), succès au-dessus des fenêtres et mis à la file. Non poussé. Rythme non resimulé avec ces bonus.

- 2026-12-14 : en ligne aussi : succès de records jusqu'à 100 000, 8 quêtes, caisses ×10/×100/MAX (1000) en plein écran par 20. Phrase de l'utilisateur sur la « ligne de ×1,2 » coupée, à préciser.

- 2026-12-14 : en ligne aussi : caisses avec feux d'artifice (×15), flammes (×6), combos, barre orange, ouverture rapide et « Passer ». Couleurs du site (le thème casino violet a été refusé).

- 2026-12-14 : en ligne aussi : 30 rangs au-dessus d'Éternel (×10 chacun), ouverture en masse sans défilement, combos et jackpots plus longs, bilan « TOTAL ».

- 2026-12-14 : bouton « Passer » des caisses retiré (jugé trop avantageux par l'utilisateur), en ligne.

- Classement en ligne le 2026-12-14 (pseudo facultatif) : script dans server/api-jeu/ (en ligne /api-jeu/, scores dans data.php, ne jamais l'envoyer ni l'écraser). Bouton « Passer » remis en haut à droite, en ligne.

## Décisions à prendre
- Rythme : Panthéon 13 h 33 avant, ~11 h après (34 h 49 en passif). L'objectif 45-55 h du doc n'était déjà plus tenu.
- Une autre session a commité dans ce dossier pendant le travail : f4a45da mélange les fichiers du jeu avec du SEO.

## Idées (inspiration Roblox)
- Familier qui suit le coach, auras de tenue, skins de barre et de disques, titres au-dessus du pratiquant, quêtes hebdomadaires.

## Fichiers clés
- static/jeu/js/{calendar,calendar-ui,perks,burst,scene-golden}.js, docs/jeu/game-design.md
- Avant le prochain envoi du jeu : fusionner fix/semrush-audit (jeu/index.html en ligne a son JSON-LD « Game » ; manifeste à jour sur cette branche).

## Classement lié au compte (2026-12-23, branche feat/bench-classement-compte)
- Demande de Matt : un joueur connecté est toujours affiché dans le classement sous le jeu.
- Choix : nom neutre « Athlète NNNN » attribué d'office (jamais le prénom du compte), modifiable ; ligne « (toi) » ajoutée si hors des dix premiers ; ancien pseudo du navigateur repris sur le compte ; bouton « Quitter » retiré.
- Mise en ligne (accord de Matt requis) : d'abord `api-jeu/lib.php` et `scores.php`, puis `jeu/js/dashboard-api.js`, `dashboard-ui.js`, `main.js`, `jeu-ui.css`, enfin le paragraphe des mentions légales (modifier la page en ligne, en avance sur Git). Ne jamais toucher `api-jeu/data.php`.
