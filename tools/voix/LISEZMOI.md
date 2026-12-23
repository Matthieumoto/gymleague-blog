# Voix et bruitages de Gym Tycoon

Générés avec ElevenLabs (connecteur Claude, flow `oZZdKrYbkSw2aevLVMbY`, une prise par fichier, aucun essai refait).

## Distribution (modèle eleven_v4, français)
| Personnage | Voix | voice_id |
|---|---|---|
| Louise (récit, carnet) | Grandma Clo - Warm Storyteller | EMuO6fFLrXKOryHzij6K |
| Marc (appels, clés, page « marc ») | Bastien - Relaxed and Gravelly | ix5nnrQIUA6ePCjg56t5 |
| Toi (héros) | Eliott | NzGxk2agdd6IuJsT5wZk |
| L'un (Dylan) | Hugo - Breezy and Playful | ma0VAF0g0SUBIfA6Hu3t |
| L'autre (Enzo) | Barbu - Deep French voice | z7CsRcSt1mjWPk2rlNTR |

Balises d'intention d'eleven_v4 (une par réplique d'intro, voir `prompt_envoye` dans `manifeste.json`) : sarcastic, mockingly, nervous, quietly. Aucune pour Louise et Marc.
Bruitages : modèle eleven_text_to_sound_v3, durée et boucle réglées dans la requête.

## Traitement (`traiter.py`, ffmpeg)
- Voix : mono, silences de début et de fin coupés (40 ms gardés), loudnorm -18 LUFS, 24 kHz, MP3 48 kbit/s.
- Appels de Marc (`appel-*`) : filtre téléphone en plus (300-3400 Hz, compression douce).
- Bruits : mono, 44,1 kHz, MP3 64 kbit/s, -22 LUFS (-28 pour les ambiances).
- Boucles (rue_nuit, pas_trottoir, course_trottoir, souffle_peur, rue_etouffee, silence_salle) : fondu croisé de 0,8 s de la fin sur le début, donc 0,8 s plus courtes que demandé.
- Limiteur : crête sous -0,5 dB (pas d'écrêtage).
- `intro-18-autre.mp3` est une copie de `intro-10-autre.mp3` (même réplique « Laisse. Viens. »).
- Phrases partagées : `appel-loyer` (RENT), `appel-last` (LAST), `appel-how_much-1/2` (HOW_MUCH). Les réponses « equipped » et « prices » = `appel-marc_intro-<id>-1` puis `appel-loyer` puis `appel-last`.

## Refaire un fichier
1. Dans le flow ElevenLabs, ouvrir le nœud (étiquette = nom du fichier), changer le texte ou la voix, relancer une prise.
2. Mettre le nouvel identifiant de génération dans `ids.py`, sauvegarder la réponse d'état en JSON.
3. `python3 -I telecharger.py reponse.json` (masters dans `brut/`, ignoré par git), puis `python3 -I traiter.py` (régénère aussi `manifeste.json`).
