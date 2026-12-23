// Fiches du mobilier et du décor (tools/blender/mobilier_*.py) : pièces animées ou à rhabiller, gardées à part de la fusion.
// Écrans : UV0 de 0 à 1, à habiller avec une texture dont flipY = false. Pivots et amplitudes : en-tête de chaque script Blender.
// Objets posés : origine au centre de l'emprise, y = 0 dessous. breaker et clock : origine au centre du dos, mur en z = 0.

const furniture = (...moving) => Object.freeze({ moving: Object.freeze(moving), merge: true });

export const FURNITURE_MODELS = Object.freeze({
  lockers: furniture('porte_01', 'porte_02', 'porte_03', 'porte_04'),
  wc: furniture('porte', 'voyant_porte', 'abattant', 'levier_robinet', 'miroir'),
  water_fountain: furniture('bouton'),
  counter: furniture(),
  till: furniture('tiroir', 'ecran', 'ecran_client', 'ticket'),
  terminal: furniture('ecran'),
  bell: furniture('bouton'),
  kiosk: furniture('ecran', 'voyant'),
  desk: furniture('tiroir_1', 'tiroir_2', 'tiroir_3'),
  office_chair: furniture('assise'),
  computer: furniture('ecran'),
  phone: furniture('combine', 'cordon', 'ecran'),
  shelf: furniture(),
  carton: furniture('rabat_avant', 'rabat_arriere', 'rabat_g', 'rabat_d', 'scotch'),
  breaker: furniture('porte', 'manette'),
  valve: furniture('volant'),
  extinguisher: furniture('goupille', 'support'),
  plant: furniture(),
  clock: furniture('aiguille_heures', 'aiguille_minutes', 'aiguille_secondes'),
});
