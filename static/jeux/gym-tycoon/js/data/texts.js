// Dictionnaire de variantes conditionnelles : aucun appel IA payant par PNJ. Les mots entre accolades viennent de needWords (formes
// accordées d'un équipement) et des valeurs du moment. Le nombre de variantes compte : il entre dans le tirage.
export const NEED_LABEL = Object.freeze({
  bench: 'le banc', run: 'un tapis de course', bike: 'un vélo', dumbbells: 'des haltères', carry: 'le couloir de portage',
  kettlebells: 'des kettlebells', rower: 'un rameur', wc: 'les WC', locker: 'un casier', lat: 'une poulie', chest: 'une machine pectoraux', legs: 'une machine jambes', pull: 'une barre de traction',
});
// Nom d'un équipement en tête de ligne.
export const NEED_NAME = Object.freeze({ bench: 'Banc', run: 'Tapis de course', bike: 'Vélo', dumbbells: 'Haltères', carry: 'Couloir de portage', kettlebells: 'Kettlebells', rower: 'Rameur', wc: 'WC', locker: 'Casiers', lat: 'Poulie', chest: 'Machine pectoraux', legs: 'Machine jambes', pull: 'Barre de traction' });
// Résumé des avis (sim/demand.js).
export const DEMAND_TEXT = Object.freeze({
  topics: Object.freeze({ none: '{nom}', wait: 'Trop d’attente : {nom}', locker: 'Casiers', dirty: 'Propreté', wc: 'WC fermés', wcbusy: 'La queue aux WC', broken: 'En panne : {nom}', blocked: 'Passage bouché : {nom}' }),
  hints: Object.freeze({ none: 'Il n’y en a pas dans la salle', wait: 'Il y en a, mais c’est toujours pris', locker: 'Tous pris', dirty: 'Essuie les machines dans la salle', wc: 'À remettre en état', wcbusy: 'Pas assez de cabines', broken: 'À réparer dans la salle', blocked: 'Déplace ce qui gêne' }),
  tags: Object.freeze({ none: 'Manque : {nom}', wait: 'Attente : {nom}', locker: 'Pas de casier', dirty: 'Sale', wc: 'WC fermés', wcbusy: 'Attente : WC', broken: 'En panne : {nom}', blocked: 'Bouché : {nom}', price: 'Trop cher', ok: 'Content', request: 'Demande' }),
  good: Object.freeze({ one: '1 séance finie', many: '{n} séances finies', clean: 'Propreté', cleanDetail: 'personne ne s’est plaint', wc: 'ouverts', locker: 'assez pour tout le monde' }),
  fixed: 'Réglé, à confirmer ce soir',
});
export const NEED_SHORT = Object.freeze({ bench: 'banc', run: 'tapis', bike: 'vélo', dumbbells: 'haltères', carry: 'portage', kettlebells: 'kettlebells', rower: 'rameur', wc: 'WC', locker: 'casier', lat: 'poulie', chest: 'pectoraux', legs: 'jambes', pull: 'traction' });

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
  pull: form('la barre de traction', 'une barre de traction', 'de barre de traction', ONE.f, 'de traction'),
});
const UNKNOWN = form('cet équipement', 'cet équipement', 'cet équipement', ONE.m, 'de sport');
export const needWords = (need) => (Object.hasOwn(WORDS, need ?? '') ? WORDS[need] : UNKNOWN);
// Attente en minutes entières. Sous trois minutes, pas de chiffre : « 1 minute d'attente, c'est trop » paraît absurde (le client est
// parti avant d'attendre, le chiffre ne compte que le temps de la réponse).
const WAIT_SAID_MIN = 3;
export const waitText = (n) => (n >= WAIT_SAID_MIN ? `${n} minutes d’attente, c’est trop.` : 'Trop long pour moi.');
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
  POSITIVE: ['J’ai pu terminer ma séance sans attendre. Ça fait plaisir.', 'Tout était à sa place. Je reviens demain.', 'Ils ont mis un deuxième banc depuis ma dernière visite.'],   // conditions : POSITIVE_IF
  SERVICE_KEPT: ['On m’avait promis {le} sans longue attente. C’était vrai.'],
  SERVICE_BROKEN: ['On m’avait promis {le} sans longue attente. J’ai attendu bien plus.'],
  COUNTER: ['Personne à l’accueil. Je repars.', 'J’attends au comptoir depuis un moment. Tant pis.'],
  WC_CLOSED: ['Les WC sont fermés. Pas pratique.', 'Cabine WC fermée ce soir. J’espère que ça ne dure pas.'],
  WC_BUSY: ['La queue pour les WC, à cette heure-ci. Il en faudrait d’autres.', 'Une cabine pour tout ce monde ? J’ai attendu longtemps.'],
  WC_LEAK: ['Le sol est trempé devant les WC. Personne n’a épongé ?', 'Une flaque devant les WC. Pas très propre ce soir.'],
});

// Ce qui doit être vrai pour dire chaque phrase de THOUGHTS.POSITIVE, dans le même ordre (sim/thoughts.js) ; null : toujours vraie.
export const POSITIVE_IF = Object.freeze(['noWait', null, 'secondBench']);

export const REVIEWS = Object.freeze({
  MISSING: ['J’avais prévu {dur} minutes {sport}. J’ai fait deux fois le tour de la salle, sans trouver {le}.', 'Pas {de}. Dommage, le reste est correct.'],
  FULL: ['{Le} {occupe}. {wait}', 'À l’heure de pointe, trop d’attente pour {le}.'],
  ALT: ['J’ai fait autre chose à la place. La prochaine fois, je voudrais vraiment {le}.', 'Séance correcte, mais je venais pour {le}.'],
  OK: ['Séance terminée sans attendre. Accueil sympa.', 'Rien à redire ce soir.'], FINE: ['Rien à redire ce soir.'],
  BROKEN: ['{Le} {est} en panne. Dommage, je venais pour ça.'], BLOCKED: ['Je voyais {le}, mais impossible d’y aller : le passage est bouché.'], TIME: ['Je n’ai pas eu le temps de faire {le}. Séance trop courte.'],
  // Séance finie, mais quelque chose a gêné (sim/reasons.js doneReview).
  NO_LOCKER: ['Bonne séance, mais aucun casier libre. J’ai gardé mon sac avec moi.'], DIRTY: ['Les machines sont bien, mais il faudrait passer un coup de chiffon.'],
  WC_CLOSED: ['WC fermés. Pour une séance d’une heure, c’est long.'], WC_BUSY: ['Bonne séance, mais une seule file pour les WC. Il faudrait une autre cabine.'],
  WAITED: ['J’ai tout fait, mais j’ai beaucoup attendu {le}.'], PROMISE: ['On m’avait promis {le} sans longue attente. Ce n’était pas le cas.'], PRICE: ['La salle me plaît, mais c’est un peu cher pour moi.'],
  COMPLIMENT: ['Petite salle mais bien tenue. J’y reviens.'],
});
// « On essaie d'abord, on signe après » : ce que dit le client au comptoir, pourquoi il signe, pourquoi il s'en va. La raison est lue
// dans sa visite (sim/reasons.js) et la tournure choisie par l'identité de la visite : aucun tirage. {minutes} : attente réelle.
export const minutesText = (n) => `${n}\u00a0minute${n > 1 ? 's' : ''}`;
export const COUNTER_LINES = Object.freeze({
  ASK: ['Je viens pour {le}. Je peux essayer avant de m’inscrire ?', 'Bonsoir ! J’aimerais faire une séance avant de me décider.', 'Je cherche une salle avec {un}. Je peux essayer ce soir ?'],
  AGAIN: ['Me revoilà. Je peux essayer ce soir ?', 'Bonsoir, c’est encore moi. Je retente ma séance ?'],
  TRY_FIRST: ['Je préfère essayer d’abord.', 'Pas tout de suite : je voudrais faire une séance avant.'],
  HONEST: ['Merci pour ta franchise. Bonne soirée !', 'Merci de me le dire avant. Bonne soirée !'],
  BYE: ['D’accord. Bonne soirée !', 'Pas de souci. Bonne soirée !'],
});
export const WHY_SIGN = Object.freeze({
  NO_WAIT: ['J’ai fait toute ma séance sans attendre. Je m’inscris !', 'Séance complète, et personne devant moi. Je prends !'],
  CLEAN: ['C’est propre et j’ai fini ma séance. Je m’inscris !', 'Des machines propres, une séance entière : je reste.'],
  WAITED: ['J’ai attendu {le} {minutes}, mais j’ai fini ma séance. Je m’inscris.', 'Il y a eu {minutes} d’attente pour {le}, puis une bonne séance : ça me va.'],
  ALT: ['Je n’ai pas eu {le}, mais j’ai fait autre chose et ça m’a plu. Je m’inscris.', 'Je venais pour {le}. J’ai fait autrement, et ça me va.'],
  MISSING: ['Il manque {un}, mais le reste me va. Je m’inscris.', 'J’aurais aimé {un}. Le reste me plaît : je signe.'],
  SKIPPED: ['Je n’ai pas pu faire tout mon programme, mais le reste me va. Je m’inscris.', 'Tant pis pour {le} ce soir. Le reste me plaît : je signe.'],
});
export const WHY_LEAVE = Object.freeze({
  MISSING: ['Il n’y a pas {de} ici, et je venais pour ça.', 'Je cherche {un}. Sans ça, pas de séance pour moi.'],
  WAITED: ['J’ai attendu {le} {minutes}. Je n’ai pas pu faire ma séance.', 'Il y a eu {minutes} d’attente pour {le} : c’est trop pour moi.'],
  FULL: ['Il y avait trop de monde pour {le} ce soir.', 'Je n’ai pas pu avoir {le} ce soir.'],
  BROKEN: ['{Le} {est} en panne. Je ne peux pas faire ma séance.', 'Je venais pour {le}, mais c’est en panne.'],
  BLOCKED: ['Je n’ai pas pu atteindre {le} : le passage est bouché.', 'Il y a {un}, mais aucun passage pour y aller.'],
  TIME: ['Je n’avais plus le temps pour {le}.', 'L’heure a tourné avant que j’arrive à {un}.'],
  ALT: ['J’ai dû faire autre chose, et je venais pour {le}.', 'Je n’ai pas eu {le}. Ce n’est pas ce que je cherche.'],
  DIRTY: ['Ce n’était pas assez propre pour moi.', 'Les machines n’étaient pas assez propres pour moi.'],
  NO_LOCKER: ['Je n’ai pas trouvé de casier pour mon sac.', 'Pas de casier libre : j’ai gardé mon sac avec moi.'],
  WC_CLOSED: ['Les WC étaient fermés. Ça ne me va pas.', 'Pas de WC ouverts ce soir : je préfère chercher ailleurs.'],
  WC_BUSY: ['Trop de monde aux WC. Il faudrait une autre cabine.', 'J’ai fait la queue pour les WC : ça ne me va pas.'],
  PROMISE: ['On m’avait promis {le}, et ça n’a pas marché.', 'Je n’ai pas eu {le} comme prévu.'],
  PRICE: ['La séance était bien, mais c’est au-dessus de mon budget.', 'Ça me plaît, mais mon budget ne suit pas.'],
  COUNTER: ['Je voulais m’inscrire, mais je dois filer.', 'Je n’ai plus le temps d’attendre pour m’inscrire.'],
  DEFERRED: ['D’accord, je reviens demain pour {le}.', 'Entendu, à demain pour {le}.'],
});
// Même cause, autre séance (sim/reasons.js caseOf) : la phrase ne contredit pas ce que le joueur vient de voir. 'done' il a fait
// l'exercice, mais trop attendu, 'extra' il lui manque un exercice en plus, 'rest' il a fait le reste et pas l'exercice pour lequel il venait,
// 'replaced' le poste n'existe pas ici et son remplacement ({autre}) était pris.
export const WHY_LEAVE_CASE = Object.freeze({
  done: Object.freeze({
    WAITED: ['J’ai attendu {le} {minutes} : c’est trop pour moi.', 'Il y a eu {minutes} d’attente pour {le} : c’est trop pour moi.'],
    FULL: ['Il y avait trop de monde pour moi ce soir.', 'Trop de monde ce soir. Je préfère chercher ailleurs.'],
  }),
  extra: Object.freeze({
    MISSING: ['Il me manque {un}, et le reste ne me suffit pas.', 'J’ai fait l’essentiel, mais il n’y a pas {de} ici.'],
    WAITED: ['J’ai attendu {le} {minutes} : c’est trop pour moi.', 'Il y a eu {minutes} d’attente pour {le} : c’est trop pour moi.'],
    BROKEN: ['J’ai fait l’essentiel, mais {le} {est} en panne.', '{Le} {est} en panne, et le reste ne me suffit pas.'],
    ALT: ['Je n’ai pas eu {le}, et ça m’a manqué.', 'J’ai fait autre chose, faute d’avoir {le}.'],
  }),
  rest: Object.freeze({
    MISSING: ['J’ai fait le reste, mais je venais pour {le}.', 'Il n’y a pas {de} ici. J’ai fait autre chose, mais je venais pour ça.'],
    WAITED: ['J’ai attendu {le} {minutes} pour rien, et je venais pour ça.', 'Il y a eu {minutes} d’attente pour {le}. J’ai fait le reste, mais je venais pour ça.'],
    FULL: ['J’ai fait le reste, mais il y avait trop de monde pour {le}.', 'Je n’ai pas pu avoir {le} ce soir, et je venais pour ça.'],
    BROKEN: ['J’ai fait le reste, mais {le} {est} en panne.', 'Je venais pour {le}, mais c’est en panne.'],
  }),
  replaced: Object.freeze({
    MISSING: ['Il n’y a pas {de} ici, et {autre} {autreOccupe}.', 'Je cherche {un}, il n’y en a pas. Et {autre} {autreOccupe}.'],
  }),
});
// La même chose en quelques mots, pour le message bref en haut de l'écran : la phrase entière est dans la bulle du client.
export const LEAVE_SHORT = Object.freeze({
  MISSING: '{nom} s’en va : pas {de} ici.', WAITED: '{nom} s’en va : {minutes} d’attente pour {le}.', FULL: '{nom} s’en va : trop de monde pour {le}.', BROKEN: '{nom} s’en va : {le} en panne.',
  BLOCKED: '{nom} s’en va : passage bouché vers {le}.', TIME: '{nom} s’en va : plus le temps pour {le}.', ALT: '{nom} s’en va sans avoir eu {le}.', DIRTY: '{nom} s’en va : pas assez propre.',
  NO_LOCKER: '{nom} s’en va : plus de casier libre. Un module de plus : 4 places.', WC_CLOSED: '{nom} s’en va : WC fermés.', WC_BUSY: '{nom} s’en va : la queue aux WC. Il faut une autre cabine.', PROMISE: '{nom} s’en va sans avoir eu {le} comme prévu.', PRICE: '{nom} s’en va : budget trop juste.',
  COUNTER: '{nom} s’en va : plus le temps d’attendre.', DEFERRED: '{nom} revient demain pour {le}.',
});
// Dit dès qu'un client garde son sac avec lui, abonné ou non.
export const LOCKERS_FULL = 'Plus de casier libre. Un module de plus au catalogue : 4 places.';
// Deuxième raison, dite à la suite quand elle a compté aussi.
export const WHY_ALSO = Object.freeze({
  NO_LOCKER: ['Et aucun casier pour mon sac.', 'Et je n’ai pas trouvé de casier.'],
  DIRTY: ['Et ce n’était pas très propre.', 'Et les machines n’étaient pas très propres.'],
});
// Le rideau : pourquoi il ne se baisse pas encore, et quand il le peut. {n} : clients présents ; {heure} : heure la plus tôt.
export const CURTAIN_TEXT = Object.freeze({
  ready: 'Plus personne n’est attendu : tu peux baisser le rideau.', done: 'Rideau baissé, la soirée est finie.', closed: 'Le rideau est baissé.', waiting: 'La soirée n’a pas encore commencé.',
  present: 'Un client est encore là.', presentMany: '{n} clients sont encore là.', expected: 'Quelqu’un est encore attendu ce soir.', leak: 'Règle d’abord la fuite devant les WC.', early: 'Encore un peu tôt : le club reste ouvert jusqu’à {heure} au moins.',
});
// Signaux de la première personne (ce qui attend le joueur) et choix d'une décision en cercle. {equip} est remplacé.
export const SIGNAL_TEXT = Object.freeze({
  call: 'le téléphone du bureau', counter: 'attend au comptoir', counterBack: 'revient pour s’inscrire', unknownName: 'Un client',
  wrongSide: 'Passe derrière le comptoir pour servir.', phoneSilent: 'Le téléphone ne sonne pas.', phoneElsewhere: 'Le téléphone sonne au bureau.',
  noPower: 'L’écran reste noir : il n’y a pas de courant.', noKit: 'Il lui faut d’abord son kit : au PC, dans Catalogue.',
});
// La réserve : où attend un article acheté, livré ou rangé.
export const PARCEL_TEXT = Object.freeze({
  rack: 'sur l’étagère', pile: 'au sol, à côté du chariot', one: 'Dans la réserve, {ou} : {nom}.', many: '{n} cartons t’attendent dans la réserve.', landed: 'Livré dans la réserve : {nom}.', landedMany: 'Livré dans la réserve : {n} cartons.', aim: 'Vise une machine libre ou un carton pour le prendre.',
  bought: '{nom} : le livreur arrive. Va chercher le carton dans la réserve.', tomorrow: '{nom} : livré demain, dans la réserve.', kit: 'La barre et les disques sont avec le banc, dans la réserve. Va le prendre.',
  coming: 'en route, livraison dans la réserve', far: 'Tes achats arrivent dans la réserve : va les y chercher. Tu peux aussi les placer d’ici, sans marcher.', here: 'Placer sans marcher',
});
// L'horloge avance d'elle-même, avant le premier client.
export const LULL_TEXT = Object.freeze({ top: 'Tout est prêt', idle: 'Personne n’attend', foot: 'Le temps passe jusqu’au premier client.', next: 'Le temps passe jusqu’à ce qu’on ait besoin de toi.', rush: 'Rien ne t’attend : le temps file.', said: 'Il est {heure}.',
  soon: 'Quelqu’un arrive : encore un instant.', early: 'La soirée commence à peine : encore un instant.' });
export const DECISION_CHOICES = Object.freeze({
  rotate: Object.freeze({ label: 'Alterner', hint: 'Un autre exercice en attendant {equip}' }),
  wait: Object.freeze({ label: 'Attendre', hint: 'Garder sa place pour {equip}' }),
  defer: Object.freeze({ label: 'Reporter', hint: 'Revenir demain pour {equip}' }),
});
// Choix qui ne peut pas marcher : montré grisé avec sa vraie raison. {min} : attente annoncée, en minutes.
export const DECISION_BLOCKED = Object.freeze({ wait: '{min}\u00a0min d’attente : il ne lui reste pas assez de temps' });

// Tapis prêté par le fournisseur : annoncé sur la machine, au PC à la clôture, puis le matin.
export const DEMO_TEXT = Object.freeze({
  tag: 'Prêté, repris demain', ask: 'Le fournisseur reprend son tapis demain. Le garder : {prix}.', keep: 'Le garder', back: 'Le rendre',
  short: 'Il manque {manque} pour le garder.', noted: 'Le tapis prêté repart demain matin.', gone: 'Le fournisseur a repris son tapis prêté.',
});
