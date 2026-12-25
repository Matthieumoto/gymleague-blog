// Pièces mobiles des machines et du mobilier, partie pure : ce qui bouge, sur quel axe et jusqu'où. Cotes : en-têtes des scripts
// tools/blender/. Une course va de 0 (position du fichier .glb, au repos) à 1 (fin de course) ; moves : [nœud, propriété, axe, valeur
// ajoutée à la fin de course]. free : pièce qui tourne sans fin, la valeur est alors un angle en radians (rate : rapport du nœud).

const part = (...moves) => Object.freeze({ moves: Object.freeze(moves.map((m) => Object.freeze(m))) });
const free = (...moves) => Object.freeze({ free: true, moves: Object.freeze(moves.map((m) => Object.freeze(m))) });
const turn = (node, axis, angle) => [node, 'rotation', axis, angle];
const slide = (node, axis, metres) => [node, 'position', axis, metres];
const rig = (o) => Object.freeze(o);

// Bande du tapis : distance → décalage du motif (carreaux par mètre) et tour du rouleau (rayon en mètres).
export const BELT = Object.freeze({ node: 'bande', roller: 'rouleau', perMetre: 1.11, radius: 0.043 });

export const RIGS = Object.freeze({
  treadmill: rig({ belt: BELT, arret: part(slide('bouton_arret', 'y', -0.0039), slide('bouton_arret', 'z', -0.001)) }),
  bench: rig({ barre: part(slide('barre', 'y', 0.13)) }),
  bike_upright: rig({ pedalier: free(turn('pedalier', 'x', 1), turn('pedale_d', 'x', -1), turn('pedale_g', 'x', -1), turn('volant', 'x', 3.4)) }),
  // Pec deck : la pile monte de 30 cm quand les bras se ferment, le câble raccourcit d'autant (1,225 m au repos).
  pec_fly: rig({ bras: part(turn('bras_d', 'y', 1.25), turn('bras_g', 'y', -1.25), slide('pile_mobile', 'y', 0.3), ['cable', 'scale', 'y', -0.3 / 1.225]) }),
  lat_pulldown: rig({ bras: part(turn('bras_d', 'x', -0.7), turn('bras_g', 'x', -0.7)), bras_d: part(turn('bras_d', 'x', -0.7)), bras_g: part(turn('bras_g', 'x', -0.7)) }),
  // Poulie : la barre descend vers le client ; câbles et pile suivent d'eux-mêmes (tieParts, people-machines.js).
  cable_station: rig({ barre: part(slide('barre', 'y', -0.85), slide('barre', 'z', 0.45), slide('pile_mobile', 'y', 0.46), turn('cable_avant', 'x', 0), turn('cable', 'x', 0)) }),
  // Rameur : le siège glisse, la poignée part en arrière et la chaîne la suit (tieParts), le volant tourne.
  rower: rig({ siege: part(slide('siege', 'z', 0.39)), poignee: part(slide('poignee', 'y', 0.065), slide('poignee', 'z', 0.98), turn('chaine', 'x', 0)), volant: free(turn('volant', 'x', 1)) }),
  incline_bench: rig({ barre: part(slide('barre', 'y', 0.13)) }),
  leg_curl: rig({ bras: part(turn('bras', 'x', -1.6)), maintien: part(turn('maintien', 'x', 0.9)) }),
  lockers: rig(Object.fromEntries(['01', '02', '03', '04'].map((n) => [`porte_${n}`, part(turn(`porte_${n}`, 'y', n === '01' ? -1.55 : -1.9))]))),      // la première est au bord : plus ouverte, elle entrerait chez la voisine
  wc: rig({ porte: part(turn('porte', 'y', -1.45)), abattant: part(turn('abattant', 'x', 1.75)), robinet: part(turn('levier_robinet', 'x', 0.45)) }),
  water_fountain: rig({ bouton: part(slide('bouton', 'z', 0.006)) }),
  // Ticket : à 1, il n'est pas encore sorti de l'imprimante (il s'allonge depuis la fente).
  till: rig({ tiroir: part(slide('tiroir', 'z', -0.27)), ticket: part(['ticket', 'scale', 'y', -0.94], ['ticket', 'scale', 'z', -0.94]) }),
  bell: rig({ bouton: part(slide('bouton', 'y', -0.007)) }),
  desk: rig(Object.fromEntries([1, 2, 3].map((n) => [`tiroir_${n}`, part(slide(`tiroir_${n}`, 'z', -0.38))]))),
  office_chair: rig({ assise: free(turn('assise', 'y', 1)) }),
  phone: rig({ combine: part(slide('combine', 'y', 0.3), slide('combine', 'z', -0.05)) }),
  carton: rig({ devant: part(turn('rabat_avant', 'x', 2.3), turn('rabat_arriere', 'x', -2.3)), cotes: part(turn('rabat_g', 'z', -2.3), turn('rabat_d', 'z', 2.3)) }),
  breaker: rig({ porte: part(turn('porte', 'y', -1.9)), manette: part(turn('manette', 'x', -1)) }),
  valve: rig({ volant: free(turn('volant', 'z', 1)) }),
  clock: rig({ heures: free(turn('aiguille_heures', 'z', 1)), minutes: free(turn('aiguille_minutes', 'z', 1)), secondes: free(turn('aiguille_secondes', 'z', 1)) }),
});
export const rigOf = (name) => (typeof name === 'string' && Object.hasOwn(RIGS, name) ? RIGS[name] : null);
export const partsOf = (name) => Object.keys(rigOf(name) ?? {}).filter((k) => k !== 'belt');

// Aiguilles d'une horloge à l'heure décimale h : angles en radians, sens horaire vu de l'avant.
export function clockHands(h) {
  const TAU = Math.PI * 2; const hour = Number.isFinite(h) ? ((h % 12) + 12) % 12 : 0; const minutes = (hour % 1) * 60;
  return Object.freeze({ heures: (hour / 12) * TAU, minutes: (minutes / 60) * TAU, secondes: (minutes % 1) * TAU });
}
