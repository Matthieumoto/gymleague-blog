// Fiches des machines et des charges (tools/blender/) : pièces animées gardées à part de la fusion, disques et leurs tailles.
// Pivots, axes et courses : rigs-data.js. Partie pure, testée sous Node.

const model = (merge, ...moving) => Object.freeze({ moving: Object.freeze(moving), merge });

export const MACHINE_MODELS = Object.freeze({
  treadmill: model(true, 'bande', 'rouleau', 'bouton_arret', 'ecran'),
  bike_upright: model(true, 'pedalier', 'pedale_g', 'pedale_d', 'volant', 'ecran'),
  pec_fly: model(true, 'bras_g', 'bras_d', 'pile_mobile', 'cable'),
  lat_pulldown: model(true, 'bras_d', 'bras_g'),
  leg_curl: model(true, 'maintien', 'bras'),
  cable_station: model(true, 'barre', 'cable_avant', 'pile_mobile', 'cable'),
  rower: model(true, 'poignee', 'chaine', 'siege', 'volant'),
  pullup_bar: model(true),
  incline_bench: model(true, 'barre'),
  kettlebell_rack: model(true),
  carry_lane: model(true),
  plate: model(false),
  barbell: model(true),
});

// Disques de fonte : kg → [diamètre, épaisseur] en mètres. Même fonte, donc épaisseur tirée du volume du disque de 20 kg du modèle.
const PLATE = Object.freeze({ kg: 20, d: 0.45, e: 0.04 });
const DIAMETERS = Object.freeze({ 25: 0.45, 20: 0.45, 15: 0.4, 10: 0.325, 5: 0.23, 2.5: 0.19, 1.25: 0.16 });
export const PLATE_KG = Object.freeze(Object.keys(DIAMETERS).map(Number).sort((a, b) => b - a));

// Taille d'un disque et échelle à donner au modèle (axe selon x). Un poids inconnu prend la taille du disque le plus proche.
export function plateSize(kg) {
  const known = PLATE_KG.reduce((best, k) => (Math.abs(k - kg) < Math.abs(best - kg) ? k : best), PLATE.kg);
  const d = DIAMETERS[known]; const e = PLATE.e * (known / PLATE.kg) / (d / PLATE.d) ** 2;
  return Object.freeze({ kg: known, d, e, scale: Object.freeze([e / PLATE.e, d / PLATE.d, d / PLATE.d]) });
}
// Place des disques sur un manchon, du plus près de la bague vers le bout : distance de leur centre à la bague.
export function stackPlates(list, gap = 0.001) {
  let at = 0; return list.map((kg) => { const s = plateSize(kg); const x = at + s.e / 2; at += s.e + gap; return Object.freeze({ ...s, x }); });
}
