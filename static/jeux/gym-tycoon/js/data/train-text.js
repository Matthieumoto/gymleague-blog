// Mots de l'écran pendant une série, et de la réputation affichée. Courts : le geste se comprend avant de se lire. Règles : sim/training.js, sim/reputation.js.
const F = Object.freeze;

// cue : ce que la touche demande, à la force puis au cardio ; verdict : lu par les lecteurs d'écran, montré par un point sous l'anneau.
export const SET_UI = F({
  prompt: 'S’entraîner', leave: 'Se lever', choose: 'Choisir la charge',
  force: F({ hold: 'Maintiens', release: 'Relâche' }), cardio: F({ hold: 'Maintiens, inspire', release: 'Relâche, souffle' }), assist: 'Maintiens',
  verdict: F({ juste: 'Juste', presque: 'Presque', rate: 'Trop tôt ou trop tard' }), heard: '{verdict}, {n} sur 8.',
  shout: F({ tight: 'Pile !', half: 'En rythme !', all: 'Sans faute !' }),
  skill: F(['Le rond bouge maintenant : suis-le', 'Le rond bouge plus, la zone rétrécit', 'La zone devient étroite : vise juste', 'Adresse au plus haut : tout se joue au bon moment']),
  whole: 'Série finie', reps: F(['1 répétition faite', '{n} répétitions faites']), clean: 'Série juste', record: 'Nouvelle charge : {charge}', recordFirst: 'Notée : {charge}', seen: 'On t’a vu t’entraîner', step: '{title}', more: '{name} +{n}', next: 'Prochain palier : {title}', most: 'jusqu’à +{n}', gain: '{name} : {value} sur 100',
});
export const REP_UI = F({
  name: 'Réputation', level: 'Réputation {n}', gain: '+{n}', up: 'Niveau {a} → {b}', next: 'Prochains niveaux', wall: 'Peints au mur', tonight: 'Ce soir', quiet: 'Rien de plus ce soir. Elle ne baisse jamais.',
  from: 'D’où elle vient', sources: F({ finies: 'Séances finies', avis: 'Bons avis', propre: 'Salle propre à la clôture', heros: 'Toi, devant les clients' }),
  curious: F(['Le bruit court : 1 curieux vient ce soir.', 'Le bruit court : {n} curieux viennent ce soir.']), curiousMore: 'Le bruit court : un curieux de plus chaque soir, tant qu’il y a de la place.',
  curiousFull: 'Des curieux attendent : il manque une machine pour eux.', curiousSoon: 'Dès demain, un curieux de plus poussera la porte.', curiousNext: 'Au niveau {n}, un curieux de plus chaque soir, tant qu’il y a de la place.',
  learn: 'Entraîne-toi : vise {machine}, touche {key}', learnAt: F({ bench: 'le banc', dumbbell_rack: 'les haltères' }), learnAny: 'une machine libre',
  encore: 'Encore une série ?', encoreText: '{name}, {machine}. {fatigue}', body: 'Tes forces', series: F(['1 série faite', '{n} séries faites']), more: 'et {n} autres', catchUp: 'La salle s’est fait un nom', points: F(['1 point', '{n} points']),
});
// Fiche du héros (ui/statscard.js).
export const STATS_UI = F({
  title: 'Mes stats', start: 'Au tout début', next: 'Prochain palier : {title}', walk: 'Tu marches {n}\u00a0% plus vite.', wide: 'Tu nettoies {n}\u00a0% plus large.', records: 'Records', none: 'Aucun pour l’instant : réussis une série entière.', series: F(['{n} série faite', '{n} séries faites']),
});
