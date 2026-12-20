// Catalogue : références stables. Dimensions en mètres (repères de conception, pas des cotes constructeur).
// Chaque référence : emprise (w × d), zone d'usage devant la machine, disciplines fournies, capacité, durée d'usage.
export const DEFS = Object.freeze({
  bench:        { id: 'bench', name: 'Banc bleu', family: 'Charges libres', w: 1.3, d: 1.32, use: { w: 1.9, d: 3.0 }, provides: { bench: 1 }, capacity: 1, color: 0x2457c5, resale: 6000 },
  dumbbell_rack:{ id: 'dumbbell_rack', name: 'Support d’haltères', family: 'Charges libres', w: 1.2, d: 0.5, use: { w: 1.6, d: 1.6 }, provides: { dumbbells: 1 }, capacity: 1, color: 0x444b57, resale: 3500 },
  bike_upright: { id: 'bike_upright', name: 'Vélo droit', family: 'Cardio', w: 0.6, d: 1.1, use: { w: 1.1, d: 1.7 }, provides: { bike: 1, cardio: 1 }, capacity: 1, color: 0x2f9d6a, resale: 3500 },
  kettlebell_rack:{ id: 'kettlebell_rack', name: 'Rack de kettlebells', family: 'Charges libres', w: 1.0, d: 0.5, use: { w: 1.4, d: 1.5 }, provides: { kettlebells: 1 }, capacity: 1, color: 0xc2410c, resale: 3000 },
  carry_lane:   { id: 'carry_lane', name: 'Couloir de portage', family: 'Circuit 8', w: 1.0, d: 4.0, use: { w: 1.0, d: 4.0 }, provides: { carry: 1 }, capacity: 1, walkable: true, color: 0xe6b422, resale: 2500 },
  treadmill:    { id: 'treadmill', name: 'Tapis de course reconditionné', family: 'Cardio', w: 0.92, d: 2.09, use: { w: 1.4, d: 3.0 }, provides: { run: 1, cardio: 1 }, capacity: 1, color: 0x30343b, resale: 9000 },
  lockers:      { id: 'lockers', name: 'Module de quatre casiers', family: 'Services', w: 2.0, d: 0.5, use: { w: 2.0, d: 1.2 }, provides: { locker: 4 }, capacity: 4, color: 0x8a9099, resale: 3000 },
  wc:           { id: 'wc', name: 'Cabine WC et lavabo', family: 'Services', w: 1.6, d: 1.6, use: { w: 1.6, d: 2.4 }, provides: { wc: 1 }, capacity: 1, color: 0xdfe3e8, resale: 2500 },
});

// Offres : ce que le joueur achète. « delivers » = références livrées. Occasion : livrée tout de suite ; neuf : le lendemain.
export const OFFERS = Object.freeze({
  bench_kit:   { id: 'bench_kit', name: 'Kit de remise en service du banc (barre et disques)', priceCents: 18000, delivers: [], note: 'Le châssis stocké devient un banc utilisable.', tutorial: true },
  lot_force:   { id: 'lot_force', name: 'Lot Force : petits haltères et support', priceCents: 8000, delivers: ['dumbbell_rack'], tutorial: true, lot: true },
  lot_cardio:  { id: 'lot_cardio', name: 'Lot Cardio : vélo droit', priceCents: 8000, delivers: ['bike_upright'], tutorial: true, lot: true },
  lot_hybrid:  { id: 'lot_hybrid', name: 'Lot Hybride : kettlebells et marquage de portage', priceCents: 8000, delivers: ['kettlebell_rack', 'carry_lane'], tutorial: true, lot: true },
  lockers_mod: { id: 'lockers_mod', name: 'Module de quatre casiers', priceCents: 6000, delivers: ['lockers'], tutorial: true },
  wc_kit:      { id: 'wc_kit', name: 'Remise en service des WC', priceCents: 4500, delivers: ['wc'], tutorial: true },
  treadmill_refurb: { id: 'treadmill_refurb', name: 'Tapis reconditionné', priceCents: 16000, delivers: ['treadmill'], delay: 0 },
  treadmill_new:    { id: 'treadmill_new', name: 'Tapis neuf (livré demain)', priceCents: 29000, delivers: ['treadmill'], delay: 1 },
  bench_2:     { id: 'bench_2', name: 'Deuxième banc', priceCents: 15000, delivers: ['bench'], delay: 0 },
  dumbbell_set:{ id: 'dumbbell_set', name: 'Lot d’haltères', priceCents: 11000, delivers: ['dumbbell_rack'], delay: 0 },
  treadmill_demo: { id: 'treadmill_demo', name: 'Démonstration fournisseur : tapis pour une journée', priceCents: 0, delivers: ['treadmill'], delay: 0, demo: true, note: 'Gratuit, un seul essai par partie, repris à la clôture suivante, sans renouvellement.' },
  carry_kit:   { id: 'carry_kit', name: 'Kit de portage', priceCents: 9000, delivers: ['carry_lane'], delay: 0 },
});
export const FIRST_ORDERS = Object.freeze(['treadmill_refurb', 'bench_2', 'dumbbell_set', 'carry_kit']);
export const offerPrice = (id) => OFFERS[id]?.priceCents ?? null;
