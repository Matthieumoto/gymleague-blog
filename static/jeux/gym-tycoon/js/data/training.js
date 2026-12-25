// S'entraîner sur ses propres machines, en données : un exercice par machine, ses charges, son rythme, et la fatigue du jour. Règles : sim/training.js.
// Aucun chiffre du corps, nulle part : on montre des charges, des vitesses et des gestes.
const F = Object.freeze;

export const STATS = F(['force', 'endurance', 'mobilite']);
export const STAT_LABEL = F({ force: 'Force', endurance: 'Endurance', mobilite: 'Mobilité' });
export const STAT_START = 5;
export const STAT_MAX = 100;

export const REPS = 8;                                  // répétitions d'une série ; au cardio, huit temps d'un même effort
export const GAIN = F({ base: 0.95, ceiling: 120 });    // gain d'une série = 0,95 × justesse × (1 − stat / 120) à la charge conseillée

// Fatigue, comptée en répétitions : trois séries à plein effet par jour de jeu, trois à moitié, six qui ne comptent presque plus, puis rien.
// Une série interrompue ne coûte que ce qui a été fait. Le serveur borne les gains avec la même table (GL_TYCOON_BODY_DOSE).
export const DOSE = F([{ id: 'full', reps: 3 * REPS, effect: 1 }, { id: 'half', reps: 3 * REPS, effect: 0.5 }, { id: 'little', reps: 6 * REPS, effect: 0.1 }].map(F));

// Justesse d'une répétition, de 0 à 1. juste, presque : seuils du verdict ; floor : une répétition faite compte toujours un peu (rater ne punit
// pas) ; assist : série « sans rythme », touche maintenue ; clean : justesse à partir de laquelle une série entière est une série juste.
export const JUDGE = F({ juste: 0.85, presque: 0.5, floor: 0.25, assist: 0.85, clean: 0.75 });
// Fenêtres autour du bon moment, en secondes (à ×1) ; la charge les élargit ou les resserre. gain : ce que la charge
// ajoute ou retire au gain ; plus lourd demande plus de précision et rapporte plus (borne serveur : GL_TYCOON_LOAD_GAIN).
export const WINDOW = F({ juste: 0.18, presque: 0.4 });
export const LOADS = F([{ id: 'light', name: 'Plus léger', step: -1, wide: 1.25, gain: 0.85 }, { id: 'advised', name: 'Conseillé', step: 0, wide: 1, gain: 1 }, { id: 'heavy', name: 'Plus lourd', step: 1, wide: 0.8, gain: 1.15 }].map(F));
// Adresse : paliers d'après les séries faites en tout (from). sway : débattement de la zone, en part de la descente ; small, large : tailles extrêmes, en
// part de la fenêtre de la charge. near : ce qui reste de la seconde fenêtre, le « presque ». roam : le rond entier change aussi de place et de taille à l'écran. Une série pour apprendre le geste, puis tout bouge. Règles : sim/aims.js.
export const SKILL = F([
  { from: 0, sway: 0, small: 1, large: 1, near: 1, roam: 0 }, { from: 1, sway: 0.24, small: 0.85, large: 1.25, near: 0.9, roam: 0.6 }, { from: 5, sway: 0.34, small: 0.7, large: 1.2, near: 0.8, roam: 0.75 },
  { from: 14, sway: 0.42, small: 0.6, large: 1.15, near: 0.72, roam: 0.9 }, { from: 35, sway: 0.5, small: 0.5, large: 1.1, near: 0.65, roam: 1 },
].map(F));
// start : part du palier dès la première répétition ; juste : demi-fenêtre minimale (s) ; around, early, rest : marges autour de la zone (s) ; TIGHT : étroite en deçà.
export const AIM = F({ start: 0.55, juste: 0.09, around: 0.12, early: 0.32, rest: 0.2 });
export const TIGHT = 0.8;
export const RING_SIZE = F([0.76, 1.2]);                // taille du rond, la plus petite et la plus grande
// Justes d'affilée qui ajoutent un instrument à la musique : basse, batterie, mélodie, accord.
export const LAYERS = F([2, 4, 6, 8]);

// kind : 'force' (huit répétitions) ou 'cardio' (un effort continu, huit temps). gains : part de chaque force, somme 1. load : charge conseillée
// = at + per × stat (of), arrondie au pas, jamais sous min ; text : {n} la charge. down, up : secondes pour descendre, puis pousser.
const exercise = (def, name, verb, kind, gains, load, [down, up]) => F({ def, name, verb, kind, gains: F(gains), load: F(load), tempo: F({ down, up }) });
export const EXERCISES = F({
  bench: exercise('bench', 'Développé couché', 'pousse', 'force', { force: 1 }, { of: 'force', at: 14.4, per: 0.7, step: 2.5, min: 12.5, text: '{n} kg' }, [1.5, 1]),
  dumbbell_rack: exercise('dumbbell_rack', 'Haltères', 'lève', 'force', { force: 0.7, mobilite: 0.3 }, { of: 'force', at: 5, per: 0.2, step: 2, min: 2, text: '2 × {n} kg' }, [1.4, 1]),
  kettlebell_rack: exercise('kettlebell_rack', 'Kettlebell', 'balance', 'force', { mobilite: 0.6, force: 0.4 }, { of: 'mobilite', at: 7, per: 0.25, step: 4, min: 4, text: '{n} kg' }, [1.2, 1]),
  carry_lane: exercise('carry_lane', 'Portage', 'avance', 'cardio', { force: 0.4, endurance: 0.4, mobilite: 0.2 }, { of: 'force', at: 7, per: 0.3, step: 4, min: 4, text: '2 × {n} kg' }, [1.3, 1.2]),
  treadmill: exercise('treadmill', 'Course', 'cours', 'cardio', { endurance: 1 }, { of: 'endurance', at: 6, per: 0.09, step: 0.5, min: 4, text: '{n} km/h' }, [1.3, 1.2]),
  bike_upright: exercise('bike_upright', 'Vélo', 'pédale', 'cardio', { endurance: 0.8, mobilite: 0.2 }, { of: 'endurance', at: 3, per: 0.15, step: 1, min: 1, text: 'niveau {n}' }, [1.3, 1.2]),
  pec_fly: exercise('pec_fly', 'Écarté à la machine', 'referme', 'force', { force: 0.7, mobilite: 0.3 }, { of: 'force', at: 15, per: 0.6, step: 5, min: 5, text: '{n} kg' }, [1.5, 1]),
  lat_pulldown: exercise('lat_pulldown', 'Tirage vertical', 'tire', 'force', { force: 0.8, mobilite: 0.2 }, { of: 'force', at: 20, per: 0.7, step: 5, min: 10, text: '{n} kg' }, [1.5, 1]),
  cable_station: exercise('cable_station', 'Tirage à la poulie', 'tire', 'force', { force: 0.7, mobilite: 0.3 }, { of: 'force', at: 10, per: 0.4, step: 5, min: 5, text: '{n} kg' }, [1.5, 1]),
  rower: exercise('rower', 'Rameur', 'rame', 'cardio', { endurance: 0.6, force: 0.3, mobilite: 0.1 }, { of: 'endurance', at: 3, per: 0.15, step: 1, min: 1, text: 'niveau {n}' }, [1.3, 1.2]),
  pullup_bar: exercise('pullup_bar', 'Tractions', 'monte', 'force', { force: 0.8, mobilite: 0.2 }, { of: 'force', at: 3, per: 0.15, step: 1, min: 1, text: 'niveau {n}' }, [1.4, 1]),
  incline_bench: exercise('incline_bench', 'Développé incliné', 'pousse', 'force', { force: 0.9, mobilite: 0.1 }, { of: 'force', at: 10, per: 0.55, step: 2.5, min: 7.5, text: '{n} kg' }, [1.5, 1]),
  leg_curl: exercise('leg_curl', 'Leg curl', 'ramène', 'force', { force: 0.7, mobilite: 0.3 }, { of: 'force', at: 15, per: 0.55, step: 5, min: 5, text: '{n} kg' }, [1.5, 1]),
});

export const TRAIN_TEXT = F({
  unknown: 'Rien pour s’entraîner ici.', no_kit: 'Il manque encore la barre et les disques.', broken: 'Cette machine est en panne.', held: 'Pose d’abord cette machine.',
  busy: 'Quelqu’un s’en sert. Il passe avant toi.', claimed: 'Quelqu’un arrive pour s’en servir. Il passe avant toi.', reserved: 'Elle est réservée ce soir.',
  called: 'Quelqu’un t’attend. Va le voir d’abord.', already: 'Finis d’abord ta série.', none: 'Aucune série en cours.', wrong_load: 'Cette charge n’est pas proposée.',
  wanted: 'Un client en a besoin : tu lui laisses la place.', gone: 'La machine n’est plus là.', left: 'Tu t’arrêtes là. Ce qui est fait est fait.', whole: 'Série finie.',
});
// Fatigue, dite avant de commencer. {n} : séries qui restent à plein effet.
export const DOSE_TEXT = F({
  full: 'Encore {n} séries à plein effet aujourd’hui.', fullOne: 'Dernière série à plein effet aujourd’hui.', half: 'Tu as déjà bien travaillé : cette série compte pour moitié.',
  little: 'Ton corps a presque tout pris pour aujourd’hui : cette série ne compte presque plus.', none: 'C’est tout pour aujourd’hui : une série de plus ne change rien. La nuit fait le reste.',
});
