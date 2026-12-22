// Dictionnaire de variantes conditionnelles : aucun appel IA payant par PNJ. Les mots entre accolades viennent de needWords (formes
// accordées d'un équipement) et des valeurs du moment. Le nombre de variantes compte : il entre dans le tirage.
export const NEED_LABEL = Object.freeze({
  bench: 'le banc', run: 'un tapis de course', bike: 'un vélo', dumbbells: 'des haltères', carry: 'le couloir de portage',
  kettlebells: 'des kettlebells', rower: 'un rameur', wc: 'les WC', locker: 'un casier', lat: 'une poulie', chest: 'une machine pectoraux', legs: 'une machine jambes',
});
export const NEED_SHORT = Object.freeze({ bench: 'banc', run: 'tapis', bike: 'vélo', dumbbells: 'haltères', carry: 'portage', kettlebells: 'kettlebells', rower: 'rameur', wc: 'WC', locker: 'casier', lat: 'poulie', chest: 'pectoraux', legs: 'jambes' });

// Formes accordées d'un équipement, pour des phrases justes : article défini, « pas de… », verbe et participe au bon genre et au bon
// nombre. sport : ce que la personne venait faire (« 20 minutes de course »).
const form = (le, un, de, [est, libre, pris, occupe], sport = de) => Object.freeze({ le, Le: le.charAt(0).toUpperCase() + le.slice(1), un, de, est, libre, pris, occupe, sport });
const ONE = Object.freeze({ m: ['est', 'libre', 'pris', 'était occupé'], f: ['est', 'libre', 'prise', 'était occupée'] });
const MANY = Object.freeze({ m: ['sont', 'libres', 'pris', 'étaient occupés'], f: ['sont', 'libres', 'prises', 'étaient occupées'] });
const WORDS = Object.freeze({
  bench: form('le banc', 'un banc', 'de banc', ONE.m), run: form('le tapis de course', 'un tapis de course', 'de tapis de course', ONE.m, 'de course'), bike: form('le vélo', 'un vélo', 'de vélo', ONE.m),
  dumbbells: form('les haltères', 'des haltères', 'd’haltères', MANY.m), carry: form('le couloir de portage', 'un couloir de portage', 'de couloir de portage', ONE.m, 'de portage'),
  kettlebells: form('les kettlebells', 'des kettlebells', 'de kettlebells', MANY.f), rower: form('le rameur', 'un rameur', 'de rameur', ONE.m), wc: form('les WC', 'des WC', 'de WC', MANY.m), locker: form('le casier', 'un casier', 'de casier', ONE.m),
  lat: form('la poulie', 'une poulie', 'de poulie', ONE.f), chest: form('la machine pectoraux', 'une machine pectoraux', 'de machine pectoraux', ONE.f, 'de pectoraux'), legs: form('la machine jambes', 'une machine jambes', 'de machine jambes', ONE.f, 'de jambes'),
});
const UNKNOWN = form('cet équipement', 'cet équipement', 'cet équipement', ONE.m, 'de sport');
export const needWords = (need) => (Object.hasOwn(WORDS, need ?? '') ? WORDS[need] : UNKNOWN);
// Attente en minutes entières ; moins d'une minute (départ avant même d'attendre) : pas de chiffre.
export const waitText = (n) => (n >= 1 ? `${n} minute${n > 1 ? 's' : ''} d’attente, c’est trop.` : 'Trop long pour moi.');
export const fmt = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
// Phrase d'un client : formes de l'équipement (need), attente (min, en minutes), durée prévue (dur).
export const phrase = (tpl, vars = {}) => fmt(tpl, { ...needWords(vars.need), wait: waitText(vars.min), ...vars });

export const THOUGHTS = Object.freeze({
  MISSING: ['Je ne vois pas {de} ici.', 'Pas {de}. C’est pourtant pour ça que je venais.', 'On m’avait parlé d’une salle avec {un}. J’ai cherché partout.'],
  FULL: ['{Le} : déjà du monde devant moi. {wait}', '{Le} {est} {pris}, et je n’ai pas le temps d’attendre.', 'Je regarde l’heure. Trop d’attente pour {le}.'],
  BLOCKED: ['{Le} {est} {libre} au fond, mais je ne peux pas y aller.', 'Je vois {le} au fond. Il y a un meuble en travers.'],
  BROKEN: ['{Le} {est} encore hors service.', '{Le} en panne. Ça ne me donne pas envie de revenir.'],
  DIRTY: ['Je préfère partir que retourner dans ces vestiaires.', 'Le sol n’est pas propre près des WC. Ça gâche tout.'],
  NO_LOCKER: ['J’ai payé mais j’ai toujours mon sac à la main.', 'Aucun casier libre. Je range où, mon sac ?'],
  PRICE: ['À ce tarif je pensais avoir plus de postes.', 'Quarante-deux euros pour ça ? Il manque des machines.'],
  RESERVATION: ['Le poste est vide et pourtant il est réservé.', 'On me dit que c’est réservé, mais personne n’y est.'],
  ALT: ['J’ai fait autre chose. La prochaine fois, je veux vraiment {le}.', 'J’ai fait autre chose, faute de mieux. Ça passe, sans plus.'],
  POSITIVE: ['J’ai pu terminer ma séance sans attendre. Ça fait plaisir.', 'Tout était à sa place. Je reviens demain.', 'Ils ont mis un deuxième banc depuis ma dernière visite.'],
  SERVICE_KEPT: ['On m’avait promis {le} sans longue attente. C’était vrai.'],
  SERVICE_BROKEN: ['On m’avait promis {le} sans longue attente. J’ai attendu bien plus.'],
  COUNTER: ['Personne à l’accueil. Je repars.', 'J’attends au comptoir depuis un moment. Tant pis.'],
  WC_CLOSED: ['Les WC sont fermés. Pas pratique.', 'Cabine WC fermée ce soir. J’espère que ça ne dure pas.'],
  WC_LEAK: ['Le sol est trempé devant les WC. Personne n’a épongé ?', 'Une flaque devant les WC. Pas très propre ce soir.'],
});

export const REVIEWS = Object.freeze({
  MISSING: ['J’avais prévu {dur} minutes {sport}. J’ai fait deux fois le tour de la salle, sans trouver {le}.', 'Pas {de}. Dommage, le reste est correct.'],
  FULL: ['{Le} {occupe}. {wait}', 'À l’heure de pointe, trop d’attente pour {le}.'],
  ALT: ['J’ai fait autre chose à la place. La prochaine fois, je voudrais vraiment {le}.', 'Séance correcte, mais je venais pour {le}.'],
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
