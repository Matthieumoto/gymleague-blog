// Machines du quotidien, pièce par pièce : ce que le joueur frotte, dans l'ordre conseillé. Une pièce finie retire sa part de it.dirt
// (sim/cleaning.js) : ses secondes sur le total de la machine. Boîtes en mètres dans le repère du modèle .glb : x vers la gauche de qui lui
// fait face, y vertical, avant = −z. Ce qu'aucune boîte ne couvre (longerons, dos) devient propre avec la dernière pièce.
const F = Object.freeze;
const box = ([x0, x1, y0, y1, z0, z1]) => F({ x0, x1, y0, y1, z0, z1 });
const piece = (id, name, sec, ...boxes) => F({ id, name, sec, boxes: F(boxes.map(box)) });
const both = ([x0, x1, ...rest]) => [[x0, x1, ...rest], [-x1, -x0, ...rest]];      // pièce présente des deux côtés
const machine = (tool, ...pieces) => F({ tool, pieces: F(pieces) });

const LOCKER_W = 0.5; const LOCKER_GAP = 0.01;                                      // une porte de casier, et le jour autour
const lockerDoor = (n) => { const x0 = 1 - n * LOCKER_W; return piece(`door_${n}`, `la porte ${n}`, 1.5, [x0 + LOCKER_GAP, x0 + LOCKER_W - LOCKER_GAP, 0.1, 1.9, -0.27, -0.2]); };

export const PIECES = F({
  bench: machine('cloth',
    piece('seat', 'l’assise', 2.5, [-0.17, 0.17, 0.37, 0.5, -0.61, 0.65]),
    piece('bar', 'la barre', 2, [-0.54, 0.54, 0.92, 1.04, -0.44, -0.31]),
    piece('plates', 'les disques', 2, ...both([0.65, 0.96, 0.73, 1.22, -0.62, -0.13])),
    piece('posts', 'les montants', 2, ...both([0.545, 0.645, 0, 1.1, -0.66, -0.03]))),
  dumbbell_rack: machine('cloth',
    piece('top', 'les haltères du haut', 2.5, [-0.56, 0.56, 0.6, 0.87, -0.1, 0.26]),
    piece('low', 'les haltères du bas', 2.5, [-0.56, 0.56, 0.22, 0.5, -0.24, 0.14]),
    piece('frame', 'les montants', 1.5, ...both([0.56, 0.61, 0, 0.87, -0.26, 0.26]))),
  kettlebell_rack: machine('cloth',
    piece('top', 'les kettlebells du haut', 2.5, [-0.43, 0.43, 0.54, 0.86, -0.22, 0.23]),
    piece('low', 'les kettlebells du bas', 2.5, [-0.43, 0.43, 0.12, 0.52, -0.23, 0.2]),
    piece('frame', 'les montants', 1.5, ...both([0.435, 0.51, 0, 0.73, -0.26, 0.26]))),
  carry_lane: machine('broom',
    piece('start', 'le début du couloir', 2, [-0.5, 0.5, 0, 0.03, -2, -0.67]),
    piece('middle', 'le milieu du couloir', 2, [-0.5, 0.5, 0, 0.03, -0.67, 0.67]),
    piece('end', 'le fond du couloir', 2, [-0.5, 0.5, 0, 0.03, 0.67, 2])),
  treadmill: machine('cloth',
    piece('console', 'la console', 2, [-0.47, 0.47, 1.13, 1.5, -0.78, -0.44]),
    piece('rails', 'les mains courantes', 1.5, ...both([0.32, 0.47, 0.88, 1.12, -0.44, 0.06])),
    piece('belt', 'la bande', 3, [-0.41, 0.41, 0.15, 0.31, -0.72, 1.06]),
    piece('hood', 'le capot', 1.5, [-0.45, 0.45, 0, 0.45, -1.06, -0.73])),
  bike_upright: machine('cloth',
    piece('saddle', 'la selle', 2, [-0.13, 0.13, 0.86, 1, 0.16, 0.51]),
    piece('bars', 'le guidon', 1.5, [-0.28, 0.28, 1.04, 1.2, -0.43, -0.04]),
    piece('console', 'la console', 1.5, [-0.14, 0.14, 1.2, 1.37, -0.5, -0.32]),
    piece('frame', 'le cadre et les pédales', 2.5, [-0.3, 0.3, 0, 0.84, -0.56, 0.56])),
  pec_fly: machine('cloth',
    piece('seat', 'l’assise et le dossier', 2.5, [-0.2, 0.2, 0.4, 1.38, -0.48, 0.07]),
    piece('arms', 'les bras', 2.5, ...both([0.21, 0.57, 0.93, 1.84, -0.36, -0.03])),
    piece('stack', 'la pile de poids', 2, [-0.36, 0.36, 0.1, 1.95, 0.38, 0.68]),
    piece('base', 'le pied', 1.5, [-0.36, 0.36, 0, 0.38, -0.68, 0.36])),
  lat_pulldown: machine('cloth',
    piece('seat', 'l’assise', 2, [-0.2, 0.2, 0.4, 0.52, -0.36, 0.1]),
    piece('pads', 'le cale-cuisses', 1.5, [-0.32, 0.32, 0.64, 0.8, -0.52, -0.35]),
    piece('handles', 'les poignées', 2, ...both([0.29, 0.76, 1.24, 1.93, -0.43, 0.33])),
    piece('plates', 'les disques', 2, ...both([0.55, 0.78, 1.07, 1.53, 0.34, 0.78]))),
  cable_station: machine('cloth',
    piece('bar', 'la barre', 2, [-0.31, 0.31, 1.62, 1.82, -0.375, -0.29]),
    piece('rail', 'le rail et le chariot', 1.5, [-0.08, 0.09, 0.1, 2.08, -0.49, -0.38]),
    piece('stack', 'la pile de poids', 2.5, [-0.27, 0.27, 0.1, 2.15, -0.65, -0.49]),
    piece('feet', 'les longerons', 1.5, ...both([0.46, 0.55, 0, 0.09, -0.65, 0.65]))),
  rower: machine('cloth',
    piece('handle', 'la poignée', 2, [-0.26, 0.26, 0.71, 0.76, -0.68, -0.62]),
    piece('seat', 'le siège', 2, [-0.16, 0.16, 0.34, 0.42, 0.02, 0.3]),
    piece('rail', 'le rail', 1.5, [-0.04, 0.04, 0.24, 0.33, 0.3, 1.05]),
    piece('fan', 'la cage du volant', 2, [-0.13, 0.13, 0.1, 0.64, -1.07, -0.53])),
  leg_curl: machine('cloth',
    piece('seat', 'l’assise', 2, [-0.22, 0.22, 0.48, 0.63, 0.08, 0.39]),
    piece('back', 'le dossier', 2, [-0.21, 0.21, 0.65, 1.29, 0.4, 0.66]),
    piece('pads', 'les rouleaux', 1.5, [-0.24, 0.25, 0.47, 0.64, -0.62, -0.45], [-0.24, 0.24, 0.74, 0.96, -0.1, 0.07]),
    piece('arm', 'le bras et le disque', 2, [0.26, 0.5, 0.13, 0.72, -0.57, 0.18])),
  lockers: machine('cloth', ...[1, 2, 3, 4].map(lockerDoor)),
  wc: machine('cloth',
    piece('door', 'la porte', 2.5, [-0.71, 0.01, 0.13, 2, -0.82, -0.7]),
    piece('sink', 'le lavabo', 2, [0.18, 0.74, 0.5, 1, 0.32, 0.77]),
    piece('mirror', 'le miroir', 1.5, [0.21, 0.71, 1.1, 1.82, 0.71, 0.79]),
    piece('tiles', 'le carrelage', 2, [0.02, 0.8, 0, 0.06, -0.8, 0.8])),
});
