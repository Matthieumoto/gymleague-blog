// Identifiants des entités : tirés des compteurs sauvegardés (state.seq), jamais de la longueur d'un tableau (une purge créerait des doublons).
export const ID_PREFIX = Object.freeze({ visit: 'v', person: 'p', review: 'r', promise: 'pr', call: 'call', contract: 'c' });

const numberOf = (id, prefix) => {
  const m = new RegExp(`^${prefix}(\\d+)$`).exec(String(id));
  return m ? Number(m[1]) : 0;
};
const maxNumber = (ids, prefix) => ids.reduce((max, id) => Math.max(max, numberOf(id, prefix)), 0);

// Identifiants déjà employés dans l'état, y compris ceux encore cités ailleurs (avis, rappels, retours, pensées).
function usedIds(state) {
  const visits = Object.values(state.visits ?? {});
  const people = Object.values(state.people ?? {});
  return {
    visit: [...Object.keys(state.visits ?? {}), ...(state.reviews ?? []).map((r) => r.visitId), ...(state.callbacks ?? []).map((c) => c.retryOf),
      ...visits.map((v) => v.retryOf), ...(state.thoughts ?? []).map((t) => t.visitId), ...people.flatMap((p) => p.visits ?? [])],
    person: [...Object.keys(state.people ?? {}), ...Object.values(state.contracts ?? {}).map((c) => c.personId)],
    review: (state.reviews ?? []).map((r) => r.id),
    promise: [...Object.keys(state.promises ?? {}), ...visits.map((v) => v.promiseId)],
    call: (state.calls ?? []).map((c) => c.id),
    contract: [...Object.keys(state.contracts ?? {}), ...people.map((p) => p.contractId)],
  };
}

// Compteurs repris d'un état existant : chacun part du plus grand numéro trouvé + 1 (migration v1 → v2).
export function seqFromState(state) {
  const used = usedIds(state);
  return Object.fromEntries(Object.entries(ID_PREFIX).map(([kind, prefix]) => [kind, maxNumber(used[kind].filter(Boolean), prefix) + 1]));
}

export function nextId(state, kind) {
  if (!ID_PREFIX[kind]) throw new RangeError(`Type d’identifiant inconnu : ${kind}.`);
  state.seq ??= seqFromState(state);
  const n = state.seq[kind] ?? seqFromState(state)[kind];
  state.seq[kind] = n + 1;
  return `${ID_PREFIX[kind]}${n}`;
}
