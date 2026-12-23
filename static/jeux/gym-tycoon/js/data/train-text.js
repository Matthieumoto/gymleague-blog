// Mots de l'écran pendant une série, et de la réputation affichée. Courts : le geste se comprend avant de se lire. Règles : sim/training.js, sim/reputation.js.
const F = Object.freeze;

// cue : ce que la touche demande, à la force puis au cardio ; verdict : lu par les lecteurs d'écran, montré par un point sous l'anneau.
export const SET_UI = F({
  prompt: 'S’entraîner', leave: 'Se lever', choose: 'Choisir la charge',
  force: F({ hold: 'Maintiens', release: 'Relâche' }), cardio: F({ hold: 'Maintiens, inspire', release: 'Relâche, souffle' }), assist: 'Maintiens',
  verdict: F({ juste: 'Juste', presque: 'Presque', rate: 'Trop tôt ou trop tard' }), heard: '{verdict}, {n} sur 8.',
  whole: 'Série finie', reps: F(['1 répétition faite', '{n} répétitions faites']), clean: 'Série juste', record: 'Nouvelle charge : {charge}', recordFirst: 'Notée : {charge}', seen: 'On t’a vu t’entraîner', step: '{title}', more: '{name} +{n}', gain: '{name} : {value} sur 100',
});
export const REP_UI = F({
  name: 'Réputation', level: 'Réputation {n}', gain: '+{n}', up: 'Niveau {a} → {b}', next: 'Prochains niveaux', wall: 'Peints au mur', tonight: 'Ce soir', quiet: 'Rien de plus ce soir. Elle ne baisse jamais.',
  from: 'D’où elle vient', sources: F({ finies: 'Séances finies', avis: 'Bons avis', propre: 'Salle propre à la clôture', heros: 'Toi, devant les clients' }),
  curious: F(['Le bruit court : 1 curieux de plus par soir.', 'Le bruit court : {n} curieux de plus par soir.']), curiousMore: 'Le bruit court : un curieux de plus poussera la porte chaque soir.', curiousNext: 'Au niveau {n}, un curieux de plus poussera la porte chaque soir.',
  encore: 'Encore une série ?', encoreText: '{name}, {machine}. {fatigue}', body: 'Tes forces', series: F(['1 série faite', '{n} séries faites']), more: 'et {n} autres', catchUp: 'La salle s’est fait un nom', points: F(['1 point', '{n} points']),
});
