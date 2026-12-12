# Jeu : calendrier, bonus, plaque dorée 3D (branche feat/jeu-calendrier)

## État (2026-12-12)
- Fait et testé (268 tests Node, Browser) : cumul des bonus, armoire, calendrier mystère 28 cases, bonus +2 %, 16 succès, 4 tenues, plaque dorée 3D, pièces sur les récompenses, tour de roue offert.
- Non déployé (pulse_upload refuse les fichiers du Mac) : 23 fichiers prêts dans dist/_envoi/jeu/ à glisser sur /gymleague.fr/jeu/ ; ensuite vérifier les sha1 et mettre à jour deploy/manifest-en-ligne.json.

## Décisions à prendre
- Rythme : Panthéon 13 h 33 avant, ~11 h après (34 h 49 en passif). L'objectif 45-55 h du doc n'était déjà plus tenu.
- Une autre session a commité dans ce dossier pendant le travail : f4a45da mélange les fichiers du jeu avec du SEO.

## Idées (inspiration Roblox)
- Familier qui suit le coach, auras de tenue, skins de barre et de disques, titres au-dessus du pratiquant, quêtes hebdomadaires.

## Fichiers clés
- static/jeu/js/{calendar,calendar-ui,perks,burst,scene-golden}.js, docs/jeu/game-design.md
