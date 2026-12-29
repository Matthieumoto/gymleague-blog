// Catalogue : références stables. Dimensions en mètres (repères de conception, pas des cotes constructeur).
// Chaque référence : emprise hors tout du modèle (w × d, barre et disques compris : deux machines se collent à cette largeur), profondeur
// utile depuis le dos (use.d : le client se tient devant ; rien n'est réservé sur les côtés), disciplines fournies, capacité, durée d'usage.
// frame : largeur du châssis au sol, quand la machine est plus large que lui.
export const DEFS = Object.freeze({
  bench:        { id: 'bench', name: 'Banc bleu', family: 'Charges libres', w: 1.9, d: 1.32, frame: 1.3, use: { d: 3.0 }, provides: { bench: 1 }, capacity: 1, color: 0x2457c5, resale: 6000 },
  dumbbell_rack:{ id: 'dumbbell_rack', name: 'Support d’haltères', family: 'Charges libres', w: 1.17, d: 0.5, use: { d: 1.6 }, provides: { dumbbells: 1 }, capacity: 1, color: 0x444b57, resale: 3500 },
  bike_upright: { id: 'bike_upright', name: 'Vélo droit', family: 'Cardio', w: 0.585, d: 1.1, use: { d: 1.7 }, provides: { bike: 1, cardio: 1 }, capacity: 1, color: 0x2f9d6a, resale: 3500 },
  kettlebell_rack:{ id: 'kettlebell_rack', name: 'Rack de kettlebells', family: 'Charges libres', w: 1.0, d: 0.5, use: { d: 1.5 }, provides: { kettlebells: 1 }, capacity: 1, color: 0xc2410c, resale: 3000 },
  carry_lane:   { id: 'carry_lane', name: 'Couloir de portage', family: 'Circuit 8', w: 1.0, d: 4.0, use: { d: 4.0 }, provides: { carry: 1 }, capacity: 1, walkable: true, color: 0xe6b422, resale: 2500 },
  treadmill:    { id: 'treadmill', name: 'Tapis de course reconditionné', family: 'Cardio', w: 0.92, d: 2.09, use: { d: 3.0 }, provides: { run: 1, cardio: 1 }, capacity: 1, color: 0x30343b, resale: 9000 },
  lockers:      { id: 'lockers', name: 'Module de quatre casiers', family: 'Services', w: 2.0, d: 0.5, use: { d: 1.2 }, provides: { locker: 4 }, capacity: 4, color: 0x8a9099, resale: 3000 },
  pec_fly:      { id: 'pec_fly', name: 'Pec deck / oiseau à charge guidée', family: 'Machines guidées', w: 1.12, d: 1.35, use: { d: 2.3 }, provides: { chest: 1 }, capacity: 1, color: 0x6b7280, resale: 14000 },
  lat_pulldown: { id: 'lat_pulldown', name: 'Tirage vertical iso-latéral à disques', family: 'Machines à disques', w: 1.5, d: 1.9, use: { d: 2.6 }, provides: { lat: 1 }, capacity: 1, color: 0x1f2a44, resale: 18000 },
  cable_station:{ id: 'cable_station', name: 'Poulie réglable', family: 'Machines guidées', w: 1.1, d: 1.3, use: { d: 2.3 }, provides: { lat: 1 }, capacity: 1, color: 0x5b6470, resale: 13000 },
  rower:        { id: 'rower', name: 'Rameur', family: 'Cardio', w: 0.6, d: 2.2, use: { d: 2.9 }, provides: { rower: 1, cardio: 1 }, capacity: 1, color: 0x5b6470, resale: 9000 },
  pullup_bar: { id: 'pullup_bar', name: 'Barre de traction', family: 'Charges libres', w: 1.2, d: 1.2, use: { d: 2.0 }, provides: { pull: 1 }, capacity: 1, color: 0x5b6470, resale: 5400 },
  incline_bench: { id: 'incline_bench', name: 'Banc incliné', family: 'Charges libres', w: 1.3, d: 1.4, use: { d: 2.4 }, provides: { bench: 1 }, capacity: 1, color: 0x5b6470, resale: 7600 },
  leg_curl:     { id: 'leg_curl', name: 'Leg curl assis à disques', family: 'Machines à disques', w: 0.985, d: 1.9, use: { d: 2.6 }, provides: { legs: 1 }, capacity: 1, color: 0x3b3f46, resale: 12000 },
  wc:           { id: 'wc', name: 'Cabine WC et lavabo', family: 'Services', w: 1.6, d: 1.6, use: { d: 2.4 }, provides: { wc: 1 }, capacity: 1, color: 0xdfe3e8, resale: 2500 },
  // Objets de confort (sim/comfort.js) : aucun exercice, un effet sur toute la salle dès qu'ils sont posés.
  water_fountain: { id: 'water_fountain', name: 'Fontaine à eau', family: 'Confort', w: 0.37, d: 0.37, use: { d: 1.0 }, provides: {}, capacity: 1, comfort: true, color: 0x9fc6d8, resale: 2700 },
  wait_bench:   { id: 'wait_bench', name: 'Banc d’attente', family: 'Confort', w: 1.4, d: 0.45, use: { d: 1.0 }, provides: {}, capacity: 1, comfort: true, color: 0x8a5a33, resale: 2000 },
  bin:          { id: 'bin', name: 'Poubelle', family: 'Confort', w: 0.4, d: 0.4, use: { d: 0.9 }, provides: {}, capacity: 1, comfort: true, color: 0x3f8f5b, resale: 1100 },
  wall_mirror:  { id: 'wall_mirror', name: 'Grand miroir sur pied', family: 'Confort', w: 1.2, d: 0.4, use: { d: 1.0 }, provides: {}, capacity: 1, comfort: true, color: 0x4a4f58, resale: 2500 },
  shower:       { id: 'shower', name: 'Cabine de douche', family: 'Confort', w: 1.0, d: 1.0, use: { d: 1.9 }, provides: {}, capacity: 1, comfort: true, color: 0x4f8fb3, resale: 3800 },
  plant:        { id: 'plant', name: 'Plante verte', family: 'Confort', w: 0.66, d: 0.73, use: { d: 1.2 }, provides: {}, capacity: 1, comfort: true, color: 0x3c7d3f, resale: 900 },
  vending:      { id: 'vending', name: 'Distributeur de boissons et barres', family: 'Confort', w: 0.9, d: 0.8, use: { d: 1.6 }, provides: {}, capacity: 1, comfort: true, color: 0x2a5fb0, resale: 4000 },
});

// Offres : ce que le joueur achète. « delivers » = références livrées. Occasion : livrée tout de suite ; neuf : le lendemain.
// repeat : offre du début qui se rachète ensuite sans limite. hidden : plus en boutique, mais les commandes déjà passées arrivent (prix gardé au serveur).
export const OFFERS = Object.freeze({
  bench_kit:   { id: 'bench_kit', name: 'Kit de remise en service du banc (barre et disques)', priceCents: 18000, delivers: [], note: 'Le châssis stocké devient un banc utilisable.', tutorial: true },
  lot_force:   { id: 'lot_force', name: 'Lot Force : petits haltères et support', priceCents: 8000, delivers: ['dumbbell_rack'], tutorial: true, lot: true },
  lot_cardio:  { id: 'lot_cardio', name: 'Lot Cardio : vélo droit', priceCents: 8000, delivers: ['bike_upright'], tutorial: true, lot: true, repeat: true },
  lot_hybrid:  { id: 'lot_hybrid', name: 'Lot Hybride : kettlebells et marquage de portage', priceCents: 8000, delivers: ['kettlebell_rack', 'carry_lane'], tutorial: true, lot: true, repeat: true },
  lockers_mod: { id: 'lockers_mod', name: 'Module de quatre casiers', priceCents: 6000, delivers: ['lockers'], tutorial: true, repeat: true },
  wc_kit:      { id: 'wc_kit', name: 'Remise en service des WC', priceCents: 4500, delivers: ['wc'], tutorial: true, repeat: true },
  treadmill_refurb: { id: 'treadmill_refurb', name: 'Tapis reconditionné', priceCents: 16000, delivers: ['treadmill'], delay: 0 },
  treadmill_new:    { id: 'treadmill_new', name: 'Tapis neuf (livré demain)', priceCents: 29000, delivers: ['treadmill'], delay: 1, hidden: true },      // le même tapis en plus cher : hors boutique jusqu'aux niveaux de machines
  bench_2:     { id: 'bench_2', name: 'Deuxième banc', priceCents: 15000, delivers: ['bench'], delay: 0 },
  dumbbell_set:{ id: 'dumbbell_set', name: 'Lot d’haltères', priceCents: 11000, delivers: ['dumbbell_rack'], delay: 0 },
  treadmill_demo: { id: 'treadmill_demo', name: 'Démonstration fournisseur : tapis pour une journée', priceCents: 0, delivers: ['treadmill'], delay: 0, demo: true, note: 'Gratuit, un seul essai par partie, repris à la clôture suivante, sans renouvellement.' },
  pec_fly_buy: { id: 'pec_fly_buy', name: 'Pec deck / oiseau à charge guidée', priceCents: 28000, delivers: ['pec_fly'], delay: 0 },
  lat_pulldown_buy: { id: 'lat_pulldown_buy', name: 'Tirage vertical iso-latéral à disques', priceCents: 34000, delivers: ['lat_pulldown'], delay: 0 },
  leg_curl_buy: { id: 'leg_curl_buy', name: 'Leg curl assis à disques', priceCents: 24000, delivers: ['leg_curl'], delay: 0 },
  carry_kit:   { id: 'carry_kit', name: 'Kit de portage', priceCents: 9000, delivers: ['carry_lane'], delay: 0 },
  // Lot 1 (data/lot1.js) : proposés seulement une fois l'interrupteur allumé.
  cable_station_buy:  { id: 'cable_station_buy', name: 'Poulie réglable', priceCents: 26000, delivers: ['cable_station'], delay: 0, lot1: true, note: 'La poulie que les clients demandent, en moins large et moins cher que le tirage.' },
  rower_buy: { id: 'rower_buy', name: 'Rameur', priceCents: 20000, delivers: ['rower'], delay: 0, lot1: true, note: 'Tout le corps travaille, assis. Il est long : garde-lui deux mètres vingt.' },
  pullup_bar_buy: { id: 'pullup_bar_buy', name: 'Barre de traction', priceCents: 12000, delivers: ['pullup_bar'], delay: 0, lot1: true, note: 'Du solide, et rien à régler. Une marche aide à attraper la barre.' },
  incline_bench_buy: { id: 'incline_bench_buy', name: 'Banc incliné', priceCents: 17000, delivers: ['incline_bench'], delay: 0, lot1: true, note: 'Un deuxième poste pour ceux qui attendent le banc, en moins large.' },
  bin_buy:            { id: 'bin_buy', name: 'Poubelle', priceCents: 2500, delivers: ['bin'], delay: 0, lot1: true, note: 'La salle se salit moins vite.' },
  plant_buy:          { id: 'plant_buy', name: 'Plante verte', priceCents: 2000, delivers: ['plant'], delay: 0, lot1: true, note: 'Elle ne sert à rien. Elle est très belle.' },
  wait_bench_buy:     { id: 'wait_bench_buy', name: 'Banc d’attente', priceCents: 4500, delivers: ['wait_bench'], delay: 0, lot1: true, note: 'On patiente plus longtemps au comptoir.' },
  wall_mirror_buy:    { id: 'wall_mirror_buy', name: 'Grand miroir sur pied', priceCents: 5500, delivers: ['wall_mirror'], delay: 0, lot1: true, note: 'Les clients se sentent mieux accueillis.' },
  water_fountain_buy: { id: 'water_fountain_buy', name: 'Fontaine à eau', priceCents: 6000, delivers: ['water_fountain'], delay: 0, lot1: true, note: 'Les clients viennent y boire. Ils attendent plus volontiers et restent un peu plus.' },
  shower_buy:         { id: 'shower_buy', name: 'Cabine de douche', priceCents: 8500, delivers: ['shower'], delay: 0, lot1: true, note: 'À poser dans une pièce fermée, avec des casiers. On s’y douche après la séance, et on repart content.' },
  vending_buy:        { id: 'vending_buy', name: 'Distributeur de boissons et barres', priceCents: 9000, delivers: ['vending'], delay: 0, lot1: true, note: 'Chaque client laisse 0,40\u00a0€, jusqu’à 30 par soir.' },
  // Employés (data/staff.js) : l'embauche se fait dans l'application Équipe, jamais en boutique.
  hire_cleaner: { id: 'hire_cleaner', name: 'Embauche : agent d’entretien', priceCents: 12000, delivers: [], delay: 0, hidden: true, staff: true },
  hire_cashier: { id: 'hire_cashier', name: 'Embauche : caissier', priceCents: 15000, delivers: [], delay: 0, hidden: true, staff: true },
  hire_coach: { id: 'hire_coach', name: 'Embauche : coach', priceCents: 18000, delivers: [], delay: 0, hidden: true, staff: true },
  hire_technician: { id: 'hire_technician', name: 'Embauche : technicien', priceCents: 16000, delivers: [], delay: 0, hidden: true, staff: true },
  // Parcelles (data/terrain.js) : le prix suit le rang de l'achat, pas l'endroit. On choisit sa parcelle dans l'application Agrandir.
  parcel_1: { id: 'parcel_1', name: 'Première parcelle', priceCents: 35000, delivers: [], delay: 0, hidden: true, terrain: true },
  parcel_2: { id: 'parcel_2', name: 'Deuxième parcelle', priceCents: 70000, delivers: [], delay: 0, hidden: true, terrain: true },
  parcel_3: { id: 'parcel_3', name: 'Troisième parcelle', priceCents: 110000, delivers: [], delay: 0, hidden: true, terrain: true },
  parcel_4: { id: 'parcel_4', name: 'Quatrième parcelle', priceCents: 160000, delivers: [], delay: 0, hidden: true, terrain: true },
  parcel_5: { id: 'parcel_5', name: 'Cinquième parcelle', priceCents: 220000, delivers: [], delay: 0, hidden: true, terrain: true },
  parcel_6: { id: 'parcel_6', name: 'Sixième parcelle', priceCents: 290000, delivers: [], delay: 0, hidden: true, terrain: true },
});
// OFFERS[].delivers est copié tel quel par le serveur (GL_TYCOON_OFFER_DELIVERS, contrat etat-v2 §4 règle 12, test de parité).
// Démonstration fournisseur (miroir serveur GL_TYCOON_DEMO_OFFER) : son tapis n'est jamais un exemplaire possédé, il est repris à
// la clôture suivante et ne se revend pas. Un objet est une démonstration s'il est marqué demo OU s'il vient de cette offre.
export const DEMO_OFFER = 'treadmill_demo';
export const isDemo = (o) => o?.demo === true || o?.offer === DEMO_OFFER;
