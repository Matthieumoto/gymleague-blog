// Dictionnaire de variantes conditionnelles : aucun appel IA payant par PNJ. {equip} {min} {need} {name} sont remplacés.
export const NEED_LABEL = Object.freeze({
  bench: 'le banc', run: 'un tapis de course', bike: 'un vélo', dumbbells: 'des haltères', carry: 'le couloir de portage',
  kettlebells: 'des kettlebells', rower: 'un rameur', wc: 'les WC', locker: 'un casier', lat: 'une poulie', chest: 'une machine pectoraux', legs: 'une machine jambes',
});
export const NEED_SHORT = Object.freeze({ bench: 'banc', run: 'tapis', bike: 'vélo', dumbbells: 'haltères', carry: 'portage', kettlebells: 'kettlebells', rower: 'rameur', wc: 'WC', locker: 'casier', lat: 'poulie', chest: 'pectoraux', legs: 'jambes' });

export const THOUGHTS = Object.freeze({
  MISSING: ['Je ne vois aucun poste pour {equip}.', 'Pas de {equip} ici. Je suis venu(e) pour ça.', 'On m’avait parlé de {equip}. Je ne le trouve nulle part.'],
  FULL: ['{equip} : déjà du monde devant moi, {min} minutes que j’attends.', 'Un seul poste pour {equip} et il est pris. Je n’ai pas le temps.', 'Je regarde l’heure. {min} minutes pour {equip}, c’est trop.'],
  BLOCKED: ['{equip} est libre, mais je ne peux pas y aller.', 'Je vois {equip} au fond. Il y a un meuble en travers.'],
  BROKEN: ['{equip} est encore hors service.', 'Panne sur {equip}. Ça ne me donne pas envie de revenir.'],
  DIRTY: ['Je préfère partir que retourner dans ces vestiaires.', 'Le sol n’est pas propre près des WC. Ça gâche tout.'],
  NO_LOCKER: ['J’ai payé mais j’ai toujours mon sac à la main.', 'Aucun casier libre. Je range où, mon sac ?'],
  PRICE: ['À ce tarif je pensais avoir plus de postes.', 'Quarante-deux euros pour ça ? Il manque des machines.'],
  RESERVATION: ['Le poste est vide et pourtant il est réservé.', 'On me dit que c’est réservé, mais personne n’y est.'],
  ALT: ['{equip} m’a dépanné(e). Pour mon prochain passage, je voudrais vraiment {want}.', 'J’ai pris {equip} faute de mieux. Ça passe, sans plus.'],
  POSITIVE: ['J’ai pu terminer ma séance sans attendre. Ça fait plaisir.', 'Tout était à sa place. Je reviens demain.', 'Ils ont mis un deuxième banc depuis ma dernière visite.'],
  SERVICE_KEPT: ['On m’avait promis {equip} en moins de {min} minutes. C’était vrai.'],
  SERVICE_BROKEN: ['On m’avait promis {equip} en moins de {min} minutes. J’ai attendu bien plus.'],
  COUNTER: ['Personne à l’accueil. Je repars.', 'J’attends au comptoir depuis un moment. Tant pis.'],
  WC_CLOSED: ['Les WC sont fermés. Pas pratique.', 'Cabine WC fermée ce soir. J’espère que ça ne dure pas.'],
  WC_LEAK: ['Le sol est trempé devant les WC. Personne n’a épongé ?', 'Une flaque devant les WC. Pas très propre ce soir.'],
});

export const REVIEWS = Object.freeze({
  MISSING: ['J’avais prévu {dur} minutes de {sport}. J’ai fait le tour de la salle deux fois et je suis rentré(e).', 'Pas de {equip}. Dommage, le reste est correct.'],
  FULL: ['{equip} occupé pendant {min} minutes. Je suis parti(e) avant mon tour.', 'Une seule machine pour {equip} à l’heure de pointe : trop juste.'],
  ALT: ['Le vélo m’a dépanné(e). Pour mon prochain passage, je voudrais vraiment courir.', '{equip} a fait l’affaire, mais ce n’est pas ce que je cherchais.'],
  OK: ['Séance terminée sans attendre. Accueil sympa.', 'Rien à redire ce soir.'],
  COMPLIMENT: ['Petite salle mais bien tenue. J’y reviens.'],
});
// Signaux de la première personne (ce qui attend le joueur) et choix d'une décision en cercle. {equip} est remplacé.
export const SIGNAL_TEXT = Object.freeze({
  call: 'le téléphone du bureau', counter: 'attend au comptoir', counterBack: 'revient pour s’inscrire', unknownName: 'Un client',
  wrongSide: 'Passe derrière le comptoir pour servir.', phoneSilent: 'Le téléphone ne sonne pas.', phoneElsewhere: 'Le téléphone sonne au bureau.',
});
export const DECISION_CHOICES = Object.freeze({
  rotate: Object.freeze({ label: 'Alterner', hint: 'Un autre exercice en attendant {equip}' }),
  wait: Object.freeze({ label: 'Attendre', hint: 'Garder sa place pour {equip}' }),
  defer: Object.freeze({ label: 'Reporter', hint: 'Revenir demain pour {equip}' }),
});
// Aperçu « drap et chiffon » (mode local) : libellés du banc selon l'étape et messages.
export const PREVIEW_TEXT = Object.freeze({
  covered: 'Banc sous un drap', dirty: 'Banc poussiéreux', clean: 'Banc propre',
  stillCovered: 'Retire d’abord le drap : maintiens E.', alreadyRemoved: 'Le drap est déjà retiré.',
});
export const fmt = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
