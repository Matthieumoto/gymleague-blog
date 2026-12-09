// Table des 10 lieux (pure, sans three.js) : matériaux, lumières et options. Les accessoires sont dans scene-props-*.js.
// Direction artistique : clair et sobre, lumière studio neutre ou légèrement chaude, aucune couleur saturée.
// La montée en gamme passe par la taille de la salle, les matières et la qualité de la lumière.
const ROOM = Object.freeze({ left: -3.1, back: -2.6, height: 4.2 });
const HALL = Object.freeze({ left: -4.6, back: -3.8, height: 9 });
const ARENA = Object.freeze({ left: -6.2, back: -5.2, height: 14 });

const light = (o) => Object.freeze({
  hemi: 0.8, exposure: 1, env: 0.5, rim: { color: '#eef1f6', i: 0.5 }, accents: [], ...o,
});

export const VENUES = Object.freeze([
  {
    id: 0, key: 'garage', name: 'Garage', props: 'garage', room: ROOM, poster: true, platform: 0,
    floor: { kind: 'concrete', color: '#a3a29e', tile: 2.4 },
    wall: { kind: 'block', color: '#c3c5c9', tile: 2.4 },
    trim: { base: '#4a4a4d', band: null },
    background: '#2a2825',
    light: light({
      sky: '#fff1dc', ground: '#6e6a62', hemi: 0.72, key: { color: '#ffeccf', i: 2.5, pos: [1.4, 4.6, 2.6] }, env: 0.4, exposure: 1,
      rim: { color: '#ffe9cc', i: 0.5 }, accents: [{ color: '#ffe0b0', i: 9, pos: [-0.3, 3.0, -0.9], dist: 8 }],
    }),
  },
  {
    id: 1, key: 'quartier', name: 'Salle de quartier', props: 'quartier', room: ROOM, poster: true, platform: 0,
    floor: { kind: 'tiles', color: '#38393d', tile: 1 },
    wall: { kind: 'paint', color: '#ecebe8', tile: 4 },
    trim: { base: '#55565b', band: '#ff6a13' },
    background: '#e4e4e7',
    light: light({
      sky: '#ffffff', ground: '#8d8d91', hemi: 0.9, key: { color: '#fff6ea', i: 2.5, pos: [1.2, 4.6, 2.8] },
    }),
  },
  {
    id: 2, key: 'club', name: 'Club municipal', props: 'club', room: ROOM, poster: true, platform: 0,
    floor: { kind: 'parquet', color: '#c9ab82', tile: 2.2 },
    wall: { kind: 'paint', color: '#efeae0', tile: 4 },
    trim: { base: '#8a6a46', band: null },
    background: '#e6e1d8',
    light: light({
      sky: '#fffaf0', ground: '#a08a68', hemi: 0.95, key: { color: '#fff3df', i: 2.6, pos: [1.2, 4.8, 2.8] },
    }),
  },
  {
    id: 3, key: 'premium', name: 'Salle premium', props: 'premium', room: ROOM, poster: true, platform: 0,
    floor: { kind: 'tiles', color: '#222326', tile: 1, rough: 0.55 },
    wall: { kind: 'paint', color: '#8f9094', tile: 4 },
    trim: { base: '#2c2d30', band: null },
    background: '#3a3a3d',
    light: light({
      sky: '#f3f4f8', ground: '#55565a', hemi: 0.85, key: { color: '#fff4e6', i: 2.6, pos: [1.2, 4.8, 2.8] }, env: 0.8, exposure: 1.05,
      accents: [{ color: '#ffe9cf', i: 5, pos: [-1.6, 2.6, -1.4], dist: 7 }],
    }),
  },
  {
    id: 4, key: 'performance', name: 'Centre de performance', props: 'performance', room: ROOM, poster: true, platform: 0.04,
    floor: { kind: 'tiles', color: '#47484d', tile: 1 },
    wall: { kind: 'paint', color: '#f6f6f7', tile: 4 },
    trim: { base: '#6e6e73', band: '#ff6a13' },
    background: '#ececef',
    light: light({
      sky: '#ffffff', ground: '#a5a6aa', hemi: 1.0, key: { color: '#f8f8fb', i: 2.6, pos: [1.2, 4.8, 2.8] }, env: 0.7,
    }),
  },
  {
    id: 5, key: 'regional', name: 'Compétition régionale', props: 'regional', room: HALL, judges: true, platform: 0.12,
    floor: { kind: 'tiles', color: '#4b4c51', tile: 1 },
    wall: { kind: 'paint', color: '#e9e9ec', tile: 6 },
    trim: { base: '#6e6e73', band: '#ff6a13' },
    background: '#d9d9de',
    light: light({
      sky: '#ffffff', ground: '#96969b', hemi: 0.85, key: { color: '#fff6ea', i: 2.7, pos: [1.2, 5.2, 2.8] }, env: 0.7,
    }),
  },
  {
    id: 6, key: 'national', name: 'Championnat national', props: 'national', room: HALL, judges: true, platform: 0.14,
    floor: { kind: 'tiles', color: '#35363a', tile: 1, rough: 0.5 },
    wall: { kind: 'paint', color: '#b9bac0', tile: 6 },
    trim: { base: '#3a3b3f', band: '#ff6a13' },
    background: '#85868b',
    light: light({
      sky: '#f6f7fa', ground: '#6c6d72', hemi: 0.75, key: { color: '#fff4e6', i: 2.8, pos: [1.2, 5.2, 2.8] }, env: 0.8,
      accents: [{ color: '#fff0de', i: 8, pos: [0, 4.2, -1.5], dist: 9 }],
    }),
  },
  {
    id: 7, key: 'europe', name: "Championnat d'Europe", props: 'europe', room: ARENA, judges: true, arena: true, platform: 0.16,
    floor: { kind: 'tiles', color: '#2a2b2f', tile: 1, rough: 0.4 },
    wall: { kind: 'matte', color: '#4b4c51', tile: 8 },
    trim: { base: '#2a2b2e', band: '#ff6a13' },
    background: '#2c2c30',
    light: light({
      sky: '#eef0f5', ground: '#4a4b50', hemi: 0.7, key: { color: '#fff4e8', i: 3.0, pos: [1.2, 5.4, 2.8] }, env: 0.9, exposure: 1.02,
      accents: [{ color: '#fff0e0', i: 12, pos: [0.5, 4.4, -1.4], dist: 10 }],
    }),
  },
  {
    id: 8, key: 'monde', name: 'Championnat du monde', props: 'monde', room: ARENA, judges: true, arena: true, platform: 0.18,
    floor: { kind: 'tiles', color: '#232326', tile: 1, rough: 0.35 },
    wall: { kind: 'matte', color: '#3a3a3e', tile: 8 },
    trim: { base: '#1d1d20', band: '#c9a24a' },
    background: '#222225',
    light: light({
      sky: '#fff4de', ground: '#4a4439', hemi: 0.7, key: { color: '#ffecd0', i: 3.0, pos: [1.2, 5.4, 2.8] }, env: 1, exposure: 1.02,
      accents: [{ color: '#ffe6bd', i: 12, pos: [-0.8, 4.6, -1.5], dist: 10 }],
    }),
  },
  {
    id: 9, key: 'pantheon', name: 'Panthéon', props: 'pantheon', room: HALL, platform: 0.12,
    floor: { kind: 'marble', color: '#dedad2', tile: 2.4, rough: 0.2 },
    wall: { kind: 'marble', color: '#e8e4dc', tile: 3 },
    trim: { base: '#b79a52', band: null },
    background: '#d8d1c3',
    light: light({
      sky: '#fff6e2', ground: '#b4a888', hemi: 0.5, key: { color: '#fff2da', i: 2.0, pos: [1.2, 5.4, 2.8] }, env: 0.6, exposure: 0.86,
      accents: [{ color: '#ffe9c4', i: 4, pos: [-1.2, 4.6, -1.5], dist: 10 }],
    }),
  },
]);

export const VENUE_COUNT = VENUES.length;
export const clampStage = (i) => Math.min(VENUE_COUNT - 1, Math.max(0, Math.round(Number.isFinite(i) ? i : 0)));
export const venueName = (i) => VENUES[clampStage(i)].name;
