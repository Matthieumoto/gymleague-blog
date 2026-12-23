// Finitions du mobilier (casiers, sanitaires, accueil, bureau, réserve) : variantes d'une surface déjà livrée, aucune image en plus.
// Les noms sont ceux des matières des .glb faits par tools/blender/mobilier_*.py ; les teintes sont les mêmes que TEINTES dans
// mobilier_commun.py. rough et relief multiplient la carte de la surface ; wear: false = jamais de métal nu sur les arêtes ;
// metal: 1 = métal uni et propre (chrome, inox, miroir), sans les taches de la carte d'acier brossé.

export const FURNITURE_TINTS = Object.freeze({
  'metal-peint': Object.freeze({
    clair: 0xc4c9ce, rouge: 0xb5121b, jaune: 0xf2b71b, ceramique: 0xf4f4f1, carreau: 0xa9aeb2, stratifie: 0xd5d9dd, 'stratifie-bleu': 0x2f5d8c,
    plastique: 0x2b2d31, 'plastique-clair': 0xd9dad7, 'plastique-gris': 0x7c8086, ecran: 0x0c1016, voyant: 0x31c46c, encre: 0x24262a,
    papier: 0xf6f4ee, feuille: 0x3f7038, tige: 0x6b5136, chrome: 0xd5d8da, inox: 0xc3c6c8, miroir: 0xeef1f0, laiton: 0xdcae4e, cuivre: 0xd8946c, 'feuille-jeune': 0x6d9a45,
    'plastique-mat': 0x4a4d52, 'billet-5': 0x7f8b7c, 'billet-10': 0xa95f50, 'billet-20': 0x4f7597, 'billet-50': 0xb87a35,
  }),
  'mur-peint': Object.freeze({ carton: 0xc79a63, scotch: 0xb98a4e }),
  caoutchouc: Object.freeze({ terreau: 0x9a7452 }),
  drap: Object.freeze({ assise: 0x4a525e }),
  beton: Object.freeze({ pot: 0xf2efe9 }),
});

export const FURNITURE_USE = Object.freeze({
  'metal-peint.ceramique': Object.freeze({ rough: 0.4, relief: 0.1, wear: false }),
  'metal-peint.carreau': Object.freeze({ rough: 1.1, relief: 0.4, wear: false }),
  'metal-peint.stratifie': Object.freeze({ rough: 1.3, relief: 0.4, wear: false }),
  'metal-peint.stratifie-bleu': Object.freeze({ rough: 1.3, relief: 0.4, wear: false }),
  'metal-peint.plastique': Object.freeze({ rough: 1.5, relief: 0.5, wear: false }),
  'metal-peint.plastique-clair': Object.freeze({ rough: 1.3, relief: 0.4, wear: false }),
  'metal-peint.plastique-gris': Object.freeze({ rough: 1.5, relief: 0.5, wear: false }),
  'metal-peint.plastique-mat': Object.freeze({ rough: 1.5, relief: 0.5, wear: false }),
  'metal-peint.ecran': Object.freeze({ rough: 0.35, relief: 0, wear: false }),
  'metal-peint.voyant': Object.freeze({ rough: 0.6, relief: 0, wear: false }),
  'metal-peint.encre': Object.freeze({ rough: 1.8, relief: 0.3, wear: false }),
  'metal-peint.papier': Object.freeze({ rough: 2.7, relief: 0.2, wear: false }),
  'metal-peint.billet-5': Object.freeze({ rough: 2.7, relief: 0.2, wear: false }),
  'metal-peint.billet-10': Object.freeze({ rough: 2.7, relief: 0.2, wear: false }),
  'metal-peint.billet-20': Object.freeze({ rough: 2.7, relief: 0.2, wear: false }),
  'metal-peint.billet-50': Object.freeze({ rough: 2.7, relief: 0.2, wear: false }),
  'metal-peint.feuille': Object.freeze({ rough: 1.4, relief: 0.6, wear: false }),
  'metal-peint.feuille-jeune': Object.freeze({ rough: 1.4, relief: 0.6, wear: false }),
  'metal-peint.tige': Object.freeze({ rough: 2.4, relief: 1.2, wear: false }),
  'mur-peint.carton': Object.freeze({ rough: 1.15, relief: 0.35 }),
  'mur-peint.scotch': Object.freeze({ rough: 0.4, relief: 0.15 }),
  'metal-peint.chrome': Object.freeze({ rough: 0.3, relief: 0, wear: false, metal: 1 }),
  'metal-peint.inox': Object.freeze({ rough: 1.05, relief: 0.5, wear: false, metal: 1 }),
  'metal-peint.miroir': Object.freeze({ rough: 0.12, relief: 0, wear: false, metal: 0.62 }),
  'metal-peint.laiton': Object.freeze({ rough: 0.55, relief: 0.15, wear: false, metal: 1 }),
  'metal-peint.cuivre': Object.freeze({ rough: 0.95, relief: 0.4, wear: false, metal: 1 }),
});
