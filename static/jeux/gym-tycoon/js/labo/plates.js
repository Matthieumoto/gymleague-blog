// Vieux disque en fonte : profil tourné, partie pure (testée sous Node). Points [rayon, hauteur] en mètres.
// Sens : le contour monte par l'extérieur et redescend par le trou. Dans l'autre sens, la pièce est à l'envers : on voit le fond à
// travers le bord.
const T = 0.036; const HOLE = 0.026;
export const oldPlateProfile = (radius) => [[HOLE, 0], [radius - 0.006, 0], [radius, 0.006], [radius, T - 0.006], [radius - 0.006, T], [radius - 0.036, T], [radius - 0.045, T * 0.62], [0.066, T * 0.62], [0.06, T], [HOLE, T], [HOLE, 0]];
