# Plan de diffusion Gym League : 10 publications, 30 jours, KPI

Règles : démonstrations réelles des outils en ligne (visuels dans `growth/assets/visuels/`, données d'exemple annoncées comme telles), aucun faux témoignage, aucun faux compte, aucun commentaire automatisé, aucun lien acheté. Une publication = un apport utile, le lien vient en dernier.

## Où présenter les outils (à vérifier avant chaque publication)

| Lieu | Approche légitime | Précaution |
|---|---|---|
| Compte Instagram et TikTok Gym League | Reels et carrousels de démonstration | Compte à soi, identifié |
| Sous-forums et groupes de musculation francophones (Reddit, Facebook, Discord) | Répondre à une question réelle sur la progression ou les protéines, puis mentionner l'outil | Lire les règles d'auto-promotion de chaque groupe ; une seule mention, déclarer que c'est son site |
| Forums de passionnés (ex. SuperPhysique) | Participer à un fil existant | Règlement du forum, signature autorisée ou non |
| Pages « liens » de clubs, SUAPS, EPS | Voir le système de prospection (`growth.php`) | Validation humaine, une relance maximum |
| LinkedIn (coachs, enseignants EPS) | Une publication courte sur l'outil et ses limites | Pas de message automatisé |

## Les 10 publications

| # | Support | Sujet | Visuel | Texte (extrait) | Lien |
|---|---|---|---|---|---|
| 1 | Reel / TikTok 20 s | Double progression : « garde la charge, puis monte » | `demo-double-progression.png`, défilement filmé | « 3×8-12 à 60 kg. Tu fais 10, 9, 8 : l'outil dit de garder la charge. Données d'exemple. » | /musculation/double-progression-musculation/ |
| 2 | Carrousel Instagram | La règle de la double progression en 4 étapes | Visuel 1 | Les 4 étapes de l'article, une par slide | idem |
| 3 | Reel / TikTok 20 s | Suivre son développé couché : CSV et PDF | `demo-suivi-developpe.png` | « Trois séances saisies, 1RM estimé, export CSV et PDF. Les données restent sur ton appareil. » | /musculation/tableau-progression-developpe-couche/ |
| 4 | Post LinkedIn | Pour les coachs : un tableau de suivi à donner à ses élèves | Visuel 3 | Ce que l'outil fait, et ce qu'il ne garantit pas (Brzycki limité à 1-10 répétitions) | idem |
| 5 | Carrousel Instagram | Protéines par jour : trois repères, trois réponses | `demo-proteines.png` | Pour 75 kg : ANSES 62 g, ISSN 105 à 150 g, Morton 120 g | /nutrition/proteines-par-jour-prise-de-muscle/ |
| 6 | Réponse forum / groupe | Réponse à « combien de protéines ? » | `demo-proteines.png` | Réponse chiffrée d'abord, outil en dernière ligne, site déclaré comme le sien | idem |
| 7 | Reel / TikTok 20 s | « Quel niveau au développé couché ? » | `demo-standards-force.png` | Repères par poids de corps, avec les deux sources et leurs limites | /musculation/developpe-couche-poids-selon-niveau/ |
| 8 | Post LinkedIn | Les limites des standards de force | `ratios-developpe-couche.svg` | Pourquoi une moyenne de 96 kg ne dit rien de ton niveau | idem |
| 9 | Story + Reel | Combien de séances par semaine ? | `semaine-type-debutant.svg` | Les repères OMS et ACSM, trois cas | /fitness/combien-de-seances-par-semaine/ |
| 10 | Carrousel récapitulatif | Les 4 outils gratuits de Gym League | Les 4 visuels | Un outil par slide, sans inscription, sans publicité | /musculation/ |

## Calendrier sur 30 jours

| Semaine | Lundi | Mercredi | Vendredi | Hors réseaux |
|---|---|---|---|---|
| 1 | Post 1 | Post 2 | Post 3 | Valider et envoyer les 10 messages (J1 à J3) |
| 2 | Post 4 | Post 5 | Post 6 | Traiter les réponses : `growth.php reply` |
| 3 | Post 7 | Post 8 | Post 9 | Relance unique à J10 après envoi : `growth.php followup` |
| 4 | Post 10 | Bilan KPI | Ajustement | `growth.php backlinks`, puis `dashboard` |

## Tableau des KPI

| KPI | Source | Fréquence | Départ | Objectif 30 jours |
|---|---|---|---|---|
| Messages envoyés | `growth.php dashboard` | Hebdo | 0 | 10 |
| Réponses | idem | Hebdo | 0 | 3 |
| Backlinks obtenus | `growth.php backlinks` | Hebdo | 0 | 1 à 3 |
| Domaines référents | Search Console (rapport Liens) ou Ahrefs une fois connecté | Mensuelle | non disponible | à relever |
| DR | Ahrefs (non connecté) | Mensuelle | 0 (communiqué) | à relever |
| Impressions et clics | Search Console | Hebdo | à relever | à relever |
| Visiteurs et événements d'outils | Ahrefs Web Analytics | Hebdo | à relever | à relever |

Saisie : `php growth/growth.php kpi impressions 1200`, puis `php growth/growth.php dashboard`. Les objectifs sont des hypothèses de travail, pas des prévisions.
