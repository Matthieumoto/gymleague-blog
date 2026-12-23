// La réputation de la salle et les paliers du corps, en données : la frise de quarante niveaux, ce que chaque niveau donne, d'où viennent les points.
// Règles : sim/reputation.js, sim/body.js. Seuils, cadeaux, paliers et styles sont recopiés côté serveur (games_tycoon_longue.php, test de parité).
import { SCRIPTED, FIRST_NAMES } from './people.js';
import { at } from './config.js';

const F = Object.freeze;

// Points qu'il faut pour chaque niveau, du premier au quarantième.
export const FRISE = F([1, 3, 5, 9, 18, 29, 43, 60, 80, 110, 140, 180, 220, 270, 330, 390, 460, 530, 610, 700,
  800, 900, 1000, 1150, 1250, 1400, 1550, 1700, 1900, 2050, 2250, 2450, 2650, 2850, 3100, 3350, 3600, 3850, 4100, 4400]);

// Points. finies : une séance finie par un client ; avis : un avis d'au moins stars étoiles, reviews au plus par matin ; propre : toutes les machines
// sous dirt de saleté à la clôture ; devant : une série juste devant des clients, shows au plus par jour ; palier : un palier du corps.
export const POINTS = F({ finies: 1, avis: 1, stars: 4, reviews: 3, propre: 2, dirt: 0.15, devant: 1, shows: 3, palier: 6 });
export const SOURCES = F(['finies', 'avis', 'propre', 'heros']);
// Lignes de la feuille du soir, au singulier puis au pluriel. {n} : points gagnés par cette voie.
export const SOURCE_TEXT = F({
  finies: F(['1 séance finie', '{n} séances finies']), avis: F(['1 bon avis', '{n} bons avis']), propre: F(['Une salle propre', 'Une salle propre']), heros: F(['Tes séries', 'Tes séries']),
});
// Partie commencée avant la réputation : part des visites déjà payées comptées comme finies.
export const CATCH_UP = 0.6;

// Un curieux de plus par soir à chacun de ces niveaux, tant que la salle n'est pas débordée : perStation personnes par machine dans la soirée, au plus
// (au-delà, les abonnés attendent trop et ne renouvellent plus). Il vient quand il y a de la place : moins de monde arrivé depuis stay minutes que de machines.
// from, to : première et dernière heure possibles (avant le dernier client habituel) ; every : minutes entre deux heures essayées.
export const CURIOUS = F({ levels: F([6, 10, 14, 19, 24, 29, 34, 39]), perStation: 6.5, stay: 20, every: 2, from: at(17, 30), to: at(18, 26) });

// Les douze premiers cadeaux. kind : 'prenom' (peint au mur), 'lampe', 'plante', 'decor' (objet à montrer, object), 'machine' (def, un carton dans la réserve).
const gift = (n, kind, title, text, more = {}) => F({ n, kind, title, text, object: null, def: null, ...more });
export const GIFTS = F([
  gift(1, 'prenom', 'Un prénom au mur', '{prenom} a fini sa séance. Son prénom est peint au mur, le premier.'),
  gift(2, 'lampe', 'La lampe du comptoir', 'Malik a réparé la vieille lampe du comptoir. Elle éclaire à nouveau.', { object: 'lampe-comptoir' }),
  gift(3, 'plante', 'Une plante à l’entrée', 'Quelqu’un l’a posée près de la vitrine, sans un mot.', { object: 'plante-entree' }),
  gift(4, 'machine', 'Un rack de kettlebells', 'Un voisin vide son garage. Le carton est dans la réserve.', { def: 'kettlebell_rack' }),
  gift(5, 'decor', 'La salle en photo', 'Nora l’a fait encadrer. Elle est au mur.', { object: 'cadre-salle' }),
  gift(6, 'plante', 'Une plante au fond', 'Elle vient de chez Lucie. Le coin du fond respire.', { object: 'plante-fond' }),
  gift(7, 'decor', 'Les fanions', 'Les habitués les ont tendus sous le plafond.', { object: 'fanions' }),
  gift(8, 'lampe', 'La lampe du fond', 'Le coin du fond a enfin sa lumière.', { object: 'lampe-fond' }),
  gift(9, 'machine', 'Un couloir de portage', 'Sami a tout tracé au propre. Le rouleau est dans la réserve.', { def: 'carry_lane' }),
  gift(10, 'decor', 'Un tapis d’entrée', 'On s’essuie les pieds, et on se sent chez soi.', { object: 'tapis-entree' }),
  gift(11, 'lampe', 'La lampe de la vitrine', 'Le soir, on voit la salle depuis le bout de la rue.', { object: 'lampe-vitrine' }),
  gift(12, 'machine', 'Un vélo d’occasion', 'Laissé devant la porte, avec un mot : merci. Il est dans la réserve.', { def: 'bike_upright' }),
]);
const NAME_GIFT = F({ kind: 'prenom', title: 'Un prénom de plus au mur', text: '{prenom} rejoint le mur.', object: null, def: null });
export const giftOf = (n) => GIFTS[n - 1] ?? F({ ...NAME_GIFT, n });

// Prénoms qu'on peut peindre : la partie ne garde que leur rang dans cette liste (rien d'autre qu'un nombre ne part au serveur). Ajouter à la fin seulement.
export const WALL_NAMES = F([...SCRIPTED.map((p) => p.name), ...FIRST_NAMES]);

// --- Corps du héros ---------------------------------------------------------------------------------------------------------
// Paliers visibles : somme des trois forces, au centième (2100 : 7 de moyenne). La même personne, du premier au dernier jour.
export const BODY_STEPS = F([
  { sum: 2100, title: 'On le devine' }, { sum: 2800, title: 'Tu te tiens plus droit' }, { sum: 3600, title: 'Tout le monde le voit' }, { sum: 5700, title: 'Les épaules sont là' },
  { sum: 9000, title: 'Solide' }, { sum: 13500, title: 'Athlète' }, { sum: 19500, title: 'Athlète, et de loin' },
].map(F));
// Style, libre et gratuit. palier : ouvert à partir de ce palier. « auto » : la tenue suit les paliers (AUTO_OUTFIT).
export const OUTFITS_HERO = F([{ id: 'auto', name: 'Suivre mes progrès', palier: 0 }, { id: 'sweat', name: 'Sweat', palier: 0 }, { id: 'tshirt', name: 'T-shirt', palier: 2 }, { id: 'debardeur', name: 'Débardeur', palier: 4 }].map(F));
export const AUTO_OUTFIT = F([{ id: 'sweat', palier: 0 }, { id: 'tshirt', palier: 2 }].map(F));
export const HAIRCUTS = F([{ id: 'origine', name: 'Comme avant', palier: 0 }, { id: 'courte', name: 'Courte', palier: 1 }, { id: 'degrade', name: 'Dégradé', palier: 3 }].map(F));

export const BODY_TEXT = F({ locked: 'Ça s’ouvrira avec l’entraînement.', unknown: 'Ce choix n’existe pas.', style: 'C’est enregistré.' });
export const REP_TEXT = F({
  next: 'Encore {n} points : {gift}.', nextOne: 'Encore 1 point : {gift}.', top: 'Quarante niveaux. Le quartier a signé la frise.', morning: 'Le quartier a préparé quelque chose. C’est pour demain matin.',
  catchUp: 'Pendant ce temps, la salle s’est fait un nom : niveau {n}. Le quartier est passé ce matin.', dose: 'Encore {n} séries à plein effet', doseOne: 'Encore 1 série à plein effet', bodyNext: 'Prochain palier : {title}.', tidy: 'Essuie encore {n} machines avant de clôturer : +{p} en réputation.', tidyOne: 'Essuie encore 1 machine avant de clôturer : +{p} en réputation.', encore: 'Encore une série ?',
});
// Choses déjà montrées une fois (longue.perso.vus) : liste fermée, qui ne fait que s'allonger.
export const SEEN_IDS = F(['serie', 'reputation', 'encore', ...BODY_STEPS.map((_, i) => `photo_${i + 1}`)]);
