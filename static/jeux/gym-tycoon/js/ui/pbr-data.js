// Matières réalistes, partie pure : table des surfaces, échelle réelle en mètres, niveaux de qualité, mémoire vidéo, décodage de
// l'environnement. Aucun Three.js, aucun DOM : testé sous Node. Les matières elles-mêmes sont faites dans pbr.js.
// Fichiers : assets/textures/<surface>/{color,normal,orm}.webp. orm : R = occlusion, V = rugosité, B = métal.

import { FURNITURE_TINTS, FURNITURE_USE } from './pbr-mobilier.js';

export const MAPS = Object.freeze(['color', 'normal', 'orm']);
const WHITE = 0xffffff;

// tile : mètres couverts par un carreau. px : côté de chaque carte. color, rough, metal : valeurs moyennes, utilisées tant que
// (ou si) la texture n'est pas là. flake : part métallique d'une peinture, sans carte (la peinture reflète alors la salle). family sert au classement des échantillons.
const surface = (label, family, tile, px, color, rough, metal, more = {}) => Object.freeze({
  label, family, tile, px: Object.freeze({ color: px[0], normal: px[1], orm: px[2] }), color, rough, metal, relief: 1, ...more,
});

// Usure des arêtes (pbr-wear.js) : le métal nu apparaît là où la surface se courbe, entre from et to (courbure en 1/m : 100 = rayon
// de 1 cm). cover : part de l'arête usée. soft : 0 = éclats nets (peinture), 1 = poli progressif (fonte frottée). bare : teinte du métal nu.
const wear = (from, to, cover, soft, bare) => Object.freeze({ from, to, cover, soft, bare });

export const SURFACES = Object.freeze({
  'cuir-noir': surface('Cuir noir', 'souple', 0.3, [512, 512, 512], 0x2e2e2e, 0.42, 0),
  'cuir-use': surface('Cuir usé', 'souple', 0.5, [1024, 512, 512], 0x363534, 0.61, 0),
  caoutchouc: surface('Sol caoutchouc', 'souple', 1, [1024, 1024, 512], 0x353535, 0.8, 0),
  'mousse-grip': surface('Mousse grip', 'souple', 0.25, [512, 512, 512], 0x2d2d2d, 0.88, 0),
  drap: surface('Drap de coton', 'souple', 0.7, [512, 512, 512], 0xbeb9af, 0.92, 0, { doubleSided: true, relief: 0.9 }),
  'tapis-entree': surface('Tapis d’entrée', 'souple', 0.5, [512, 512, 512], 0x3b3d40, 0.95, 0),
  'acier-brosse': surface('Acier brossé', 'metal', 0.2, [512, 512, 512], 0xbcbcbd, 0.37, 1),
  'chrome-molete': surface('Chrome moleté', 'metal', 0.024, [512, 512, 512], 0xc0c1c0, 0.3, 0.9),
  fonte: surface('Fonte', 'metal', 0.15, [512, 512, 512], 0x414140, 0.43, 0.38, { wear: wear(70, 260, 0.52, 0.24, 0x9b9893) }),
  'metal-peint': surface('Métal peint', 'metal', 0.08, [512, 512, 512], 0xf4f4f4, 0.31, 0, { flake: 0.28, wear: wear(60, 150, 0.27, 0.05, 0xa9a7a3) }),
  'metal-use': surface('Métal usé', 'metal', 0.6, [1024, 512, 512], 0x878889, 0.5, 0.77),
  'mur-peint': surface('Mur peint', 'batiment', 1.4, [512, 1024, 512], 0xdbdad8, 0.74, 0),
  'mur-abime': surface('Mur abîmé', 'batiment', 3.6, [1024, 1024, 512], 0xc9c7c0, 0.84, 0),
  beton: surface('Béton lissé', 'batiment', 3, [1024, 512, 512], 0x8e8e8c, 0.54, 0),
  parquet: surface('Parquet chêne', 'batiment', 1.7, [1024, 512, 512], 0xa78867, 0.38, 0),
  'dalle-plafond': surface('Dalle de plafond', 'batiment', 1.8, [512, 512, 512], 0xe2e2e2, 0.71, 0, { relief: 0.6 }),
  'bois-comptoir': surface('Bois de comptoir', 'batiment', 1.83, [1024, 512, 512], 0xac875f, 0.53, 0),
  brique: surface('Brique', 'batiment', 1.6, [512, 512, 512], 0xa97d69, 0.63, 0),
});

// Teintes d'une même surface : « metal-peint.bleu ». Les noms sont ceux des matières des fichiers .glb.
export const VARIANTS = Object.freeze({
  ...FURNITURE_TINTS,
  'metal-peint': Object.freeze({ ...FURNITURE_TINTS['metal-peint'], bleu: 0x1f468f, noir: 0x1c1e21, orange: 0xff6a13, fil: 0x6f7278, blanc: 0xe9eaec, anthracite: 0x444b57, gris: 0x55575b, vert: 0x2f9d6a, gomme: 0x1f2022 }),
  'mur-peint': Object.freeze({ ...FURNITURE_TINTS['mur-peint'], orange: 0xff7a2b }),
  'cuir-noir': Object.freeze({ bleu: 0x4b7ffa }),      // le banc de Louise, recousu en bleu (data/notebook.js)
});

// Réglages propres à une variante. gain : teinte au-delà de 1, pour colorer une image presque noire (le cuir). « gomme » : plastique ou gomme noire moulée (bouchons de tube, berceaux), mate et sans éclat de métal.
const VARIANT_USE = Object.freeze({ ...FURNITURE_USE, 'metal-peint.gomme': Object.freeze({ rough: 1.9, relief: 0.6, wear: false }), 'metal-peint.fil': Object.freeze({ rough: 2.2, wear: false }), 'cuir-noir.bleu': Object.freeze({ gain: 4.6 }) });
export const variantUse = (name) => (Object.hasOwn(VARIANT_USE, name) ? VARIANT_USE[name] : Object.freeze({}));

// Surfaces chargées avant d'ouvrir la partie. Les autres (salle abandonnée, brique, drap) arrivent au premier get() ou load().
export const ROOM_SURFACES = Object.freeze(['cuir-noir', 'caoutchouc', 'mousse-grip', 'tapis-entree', 'acier-brosse', 'chrome-molete', 'fonte', 'metal-peint',
  'mur-peint', 'parquet', 'dalle-plafond', 'bois-comptoir', 'beton']);

// scale : part de la taille d'origine. mirror : part de la définition de l'écran rendue dans le miroir (0 = glace sans second rendu).
// mirrorEvery : le reflet est recalculé une image sur n.
export const QUALITIES = Object.freeze({
  bas: Object.freeze({ id: 'bas', label: 'Basse', scale: 0.5, normal: false, anisotropy: 2, mirror: 0.4, mirrorSamples: 4, mirrorEvery: 2, shadow: 1024, pixelRatio: 1 }),
  moyen: Object.freeze({ id: 'moyen', label: 'Moyenne', scale: 1, normal: true, anisotropy: 4, mirror: 0.5, mirrorSamples: 4, mirrorEvery: 1, shadow: 1024, pixelRatio: 1.5 }),
  haut: Object.freeze({ id: 'haut', label: 'Haute', scale: 1, normal: true, anisotropy: 8, mirror: 1, mirrorSamples: 4, mirrorEvery: 1, shadow: 2048, pixelRatio: 2 }),
});
export const qualityOf = (id) => (Object.hasOwn(QUALITIES, id) ? QUALITIES[id] : QUALITIES.moyen);

// « surface.variante » → { surface, variant }.
export function parseName(name) {
  const [first, ...rest] = String(name ?? '').split('.');
  return Object.freeze({ surface: first, variant: rest.join('.') });
}
export const isKnown = (name) => typeof name === 'string' && Object.hasOwn(SURFACES, parseName(name).surface);

export function surfaceOf(name) {
  if (!isKnown(name)) throw new Error(`Matière inconnue : ${name}`);
  return SURFACES[parseName(name).surface];
}

export function tintOf(name) {
  const { surface: id, variant } = parseName(name);
  const tints = Object.hasOwn(VARIANTS, id) ? VARIANTS[id] : null;
  return tints && Object.hasOwn(tints, variant) ? tints[variant] : WHITE;
}

function checkSize(...sizes) {
  if (sizes.some((v) => !(typeof v === 'number' && Number.isFinite(v) && v > 0))) throw new Error('Matière : dimension en mètres invalide');
}

// Répétition d'une texture sur un rectangle de w × h mètres dont les UV vont de 0 à 1.
export function repeatFor(name, w, h) {
  checkSize(w, h); const { tile } = surfaceOf(name);
  return Object.freeze([w / tile, h / tile]);
}
// Tours autour d'un cylindre de rayon r : entier, sinon une couture se voit.
export function turnsAround(name, radius) {
  checkSize(radius);
  return Math.max(1, Math.round((2 * Math.PI * radius) / surfaceOf(name).tile));
}
// UV faits pour une surface, habillés d'une autre (cuir neuf → cuir usé) : facteur de répétition.
export const retile = (from, to) => surfaceOf(from).tile / surfaceOf(to).tile;

export const mapUrl = (base, name, map) => `${base}textures/${parseName(name).surface}/${map}.webp`;

// Canaux gardés en mémoire vidéo : deux suffisent au relief (le troisième se recalcule) et à l'orm d'une matière sans métal.
const channelsOf = (map, metal) => (map === 'normal' || (map === 'orm' && metal === 0) ? 2 : 4);

// Cartes à charger pour une surface à cette qualité : [{ map, px, channels }].
export function mapsFor(name, quality) {
  const q = qualityOf(quality); const { px, metal } = surfaceOf(name);
  return MAPS.filter((m) => m !== 'normal' || q.normal).map((map) => Object.freeze({ map, px: Math.round(px[map] * q.scale), channels: channelsOf(map, metal) }));
}

// Mémoire vidéo d'une texture carrée non compressée (un octet par canal), mipmaps compris : un tiers de plus.
const MIPMAPS = 4 / 3;
export const textureBytes = (px, channels = 4) => px * px * channels * MIPMAPS;
// Mémoire d'une liste de matières : une surface partagée par plusieurs teintes n'est comptée qu'une fois.
export function memoryOf(names, quality) {
  const unique = [...new Set(names.filter(isKnown).map((n) => parseName(n).surface))];
  return unique.reduce((sum, n) => sum + mapsFor(n, quality).reduce((s, m) => s + textureBytes(m.px, m.channels), 0), 0);
}

// Environnement lumineux : chaque octet code t = x / (1 + x) en sRGB, plafonné à 254. Renvoie la luminance linéaire x.
const ENV_MAX_BYTE = 254;
export function decodeEnvByte(byte) {
  const v = Math.min(byte, ENV_MAX_BYTE) / 255;
  const t = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  return t / (1 - t);
}
