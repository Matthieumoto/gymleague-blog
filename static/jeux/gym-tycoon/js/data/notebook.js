// Le carnet de Louise : un cahier d’accueil posé sur le bureau. after : mission qui ouvre la page (null : lisible dès le début) ; hand : écriture ;
// sound : son joué une fois, très bas, quand la page s’ouvre. Aucune règle, rien de sauvegardé : quests.done dit tout (fp/notebook.js).
// Louise compte les années depuis l’ouverture : c’est ainsi qu’on situe D. Aucun millésime.
const page = (id, after, date, lines, more = {}) => Object.freeze({ id, after, date, lines: Object.freeze(lines), hand: 'louise', sound: null, ...more });
export const PAGES = Object.freeze([
  page('garde', null, 'Cahier de l’accueil', ['Salle Les Forges. Louise.', 'Les comptes sont dans l’autre cahier. Ici, je note les gens. Pas tous les jours.',
    'Quelqu’un entre et ne dit rien : ne pas lui sauter dessus. Il a mis du temps à pousser la porte.', 'Lui montrer où poser son sac. Lui demander par quoi il veut commencer. S’il ne sait pas : le banc.']),
  page('miroir', 'Q01', '11 mars, premier jour', ['J’ai lavé le sol trois fois. Huit seaux.', 'Le poseur voulait le miroir devant les haltères. Je l’ai fait mettre au fond : celui qui veut se regarder y va, les autres sont tranquilles.',
    'Ouvert à 18 h. Personne n’est venu. J’ai laissé allumé jusqu’à 22 h, qu’on sache que c’est ouvert.']),
  page('banc', 'Q02', '2 avril', ['Acheté un banc d’occasion, payé en quatre fois. Jo l’a recousu. Elle voulait du noir, j’ai dit bleu.', 'Marc l’a essayé avant tout le monde. Trois répétitions, et il a demandé si c’était tout.',
    'Les machines sont louées, le banc est à nous. Penser à payer Jo pour le cuir.']),
  page('enseigne', 'Q02', '20 avril', ['L’enseigne est posée. LES FORGES, comme le quartier : les gens savent déjà où c’est.', 'C’est mon fils qui l’a vissée. Dix-sept ans, en haut de l’échelle, il ne voulait pas que je la tienne.',
    'Elle penche d’un doigt. D’en bas, ça ne se voit pas. Le prochain la changera s’il veut.']),
  page('porte', 'Q03', '14 octobre, première année', ['Une dame reste dix minutes devant la vitre. Elle regarde sa montre, elle repart. Hier, pareil.',
    'Ce soir, j’ai calé la porte avec un haltère de cinq kilos et je suis retournée au comptoir. Elle est entrée. Je n’ai rien dit, elle non plus.', 'Ajouté onze ans après : elle déménage. Elle est venue me rendre sa carte.']),
  page('pointe', 'Q04', '9 janvier, sixième année', ['Le bus arrive à 18 h 06. Six minutes à pied. À 18 h 12, ils sont douze devant moi, tous les soirs.', 'J’ai fait une liste, personne ne la lit. J’ai crié, ça ne sert à rien.',
    'Ce qui marche : aller voir celui qui attend et lui dire combien de temps, sans arrondir. Racheter des piles pour l’horloge.']),
  page('ticket', 'Q05', '3 mai, vingtième année', ['Inès s’est mise à la porte avec un compteur à main. Je lui ai dit que la caisse comptait déjà. Elle m’a répondu : la caisse compte ceux qui entrent.', 'Les autres, elle les note sur un ticket, avec l’heure. Quatre ce soir.',
    'Je les appelle demain, je veux savoir ce qui manquait. Il me faut un autre carnet de tickets.']),
  page('mercredi', 'Q06', 'Un mercredi, vingt-cinquième année', ['D. a quatorze ans. Il attend près des casiers, les mains dans les poches, et il siffle trois notes. Toujours les mêmes.', 'Son copain reste dehors. J’ai tenu la porte, il a dit non merci.',
    'La tenir aussi la semaine prochaine.'], { sound: 'whistle' }),
  page('cles', 'Q07', '30 juin, dernier jour', ['Je donne les clés à Marc. Vingt-huit ans, ça suffit. Mes genoux sont d’accord.', 'Il a des idées. Une façade en verre, une borne, un logiciel.',
    'Je lui ai dit : demande-leur ce qu’ils viennent faire. Il m’a dit : maman, j’aurai un tableau pour ça.']),
  page('marc', 'Q08', '14 novembre', ['C’est Marc. Je ne savais pas à qui le dire, alors je l’écris ici.', 'J’ai fermé ce soir. J’ai mis les draps, en commençant par le miroir. Jo a caché le banc : celui-là, le loueur ne l’aura pas.',
    'J’ai lu ton cahier debout au comptoir, jusqu’au bout. Toi vingt-huit ans, moi trois.', 'Tu ne sais pas que c’est fermé. Je te le dirai dimanche. Enfin, dimanche ou l’autre.'], { hand: 'marc' }),
]);
