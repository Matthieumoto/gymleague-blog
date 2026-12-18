// Bonus à achat unique (petites tuiles) : poussée, coach et tout, séparément. Remis à zéro par le Rebirth. Pur.
const COSTS = Object.freeze([500, 2e4, 1e6, 5e7, 3e9, 2e11, 2e13, 1e15]);

const FAMILIES = Object.freeze([
  Object.freeze({ kind: 'click', per: 0.02, icon: '☝', label: 'poussées à la main', costFactor: 1, names: ['Index renforcé', 'Prise marteau', 'Gants cousus', 'Poignets serrés', 'Coudes rentrés', 'Dos arqué', 'Drive des jambes', 'Main de fonte'] }),
  Object.freeze({ kind: 'auto', per: 0.02, icon: '⏱', label: 'reps du coach', costFactor: 2.5, names: ['Sifflet neuf', 'Chronomètre', 'Carnet de séances', 'Playlist du coach', 'Double café', 'Planning affiché', 'Caméra ralentie', 'Coach en chef'] }),
  Object.freeze({ kind: 'all', per: 0.02, icon: '✦', label: 'tous les gains', costFactor: 6, names: ['Gourde pleine', 'Serviette propre', 'Banc stable', 'Barre graissée', 'Miroir géant', 'Sol neuf', 'Néons orange', 'Salle légendaire'] }),
]);

export const PERKS = Object.freeze(FAMILIES.flatMap((f) => f.names.map((name, tier) => Object.freeze({
  id: `${f.kind}-${tier + 1}`, kind: f.kind, tier, name, icon: f.icon, per: f.per, cost: COSTS[tier] * f.costFactor,
  description: `+${Math.round(f.per * 100)} % sur ${f.label}`,
}))));
export const PERK_IDS = Object.freeze(PERKS.map((p) => p.id));
const BY_ID = new Map(PERKS.map((p) => [p.id, p]));

export const perkCount = (state) => Object.keys(state.perks ?? {}).length;
export const perkMult = (state, kind) => PERKS.reduce((m, p) => (p.kind === kind && state.perks?.[p.id] ? m + p.per : m), 1);
// Le prochain bonus de chaque famille (dans l'ordre), ceux qu'on peut acheter maintenant si les kg suffisent.
export const nextPerks = (state) => FAMILIES.map((f) => PERKS.find((p) => p.kind === f.kind && !state.perks?.[p.id])).filter(Boolean);

export function buyPerk(state, id) {
  const perk = BY_ID.get(id);
  if (!perk || !nextPerks(state).includes(perk) || !(state.kg >= perk.cost)) return state;
  return Object.freeze({ ...state, kg: state.kg - perk.cost, perks: Object.freeze({ ...state.perks, [id]: true }) });
}
