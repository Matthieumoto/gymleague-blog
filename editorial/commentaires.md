# Commentaires des articles : modération et réponses

Chaque article a un espace de commentaires (pseudo + message, sans compte, sans lien). Le serveur est `server/api-commentaires/`, en ligne sur `/api-commentaires/`.

## Règles automatiques

- Liens et e-mails refusés (même déguisés). Pot de miel, délai minimal d'envoi, limites par adresse (3 par 10 min, 10 par jour), doublons refusés.
- Un commentaire propre est publié tout de suite. Un commentaire avec un mot de la liste d'insultes, trop de majuscules ou des répétitions est mis **en attente** (motif noté) : invisible du public.
- Les pseudos qui contiennent « matthieu », « admin », « gymleague », « modo »… sont réservés au propriétaire.
- Les réponses et les commentaires du propriétaire sont signés **Matthieu**.

## Modérer (Matt)

`https://gymleague.fr/api-commentaires/admin.php` : mot de passe, puis liste « À relire », « Publiés », « Masqués » (publier, masquer, supprimer, répondre, écrire sous le nom de Matthieu).

## Modérer et répondre (Claude, tâche quotidienne)

1. Lire `/gymleague.fr/api-commentaires/data.php` avec l'accès PulseHeberg (`pulse_read`) : fichier gardé par `<?php exit; ?>` puis un JSON. Les commentaires sont dans `comments`, par identifiant (`status` : `pending`, `published`, `hidden`).
2. Ne **jamais** modifier `data.php` directement. Déposer les actions dans `/gymleague.fr/api-commentaires/actions.php` (`pulse_write`) : première ligne `<?php exit; ?>`, puis un tableau JSON :
   `[{"id":"abc123abc123","action":"approve"},{"id":"…","action":"reply","reply":"Texte"},{"id":"…","action":"hide"},{"id":"…","action":"delete"},{"id":"…","action":"unreply"}]`
   Elles s'appliquent à la prochaine visite de n'importe quel article (ou de l'admin), puis le fichier est vidé. Écrire l'**ancien contenu en entier** si une action précédente n'est pas encore passée (lire d'abord `actions.php`).
3. Décider : `approve` si le message est correct (une insulte ou un propos haineux : `delete`, jamais `approve`), `reply` pour toute vraie question.
4. Une réponse (`reply`) publie aussi le commentaire en attente. Elle est signée « Matthieu ».

## Ton des réponses

Passer chaque réponse par `/unslop` si la skill est disponible, sinon appliquer la même consigne à la main : la voix d'un étudiant passionné de sport qui répond à un inconnu. Naturelle, courte (2 à 4 phrases), tutoiement, pas robotique, pas de formule d'assistant, pas de « Bonne question ! ». Une réponse s'appuie sur les chiffres de l'article et le cite par son lien `/rubrique/slug/` ; elle ne donne aucun conseil médical individuel (renvoyer vers un professionnel) et n'invente aucun chiffre. Ne pas répondre à un message hors sujet ou qui n'attend rien.
