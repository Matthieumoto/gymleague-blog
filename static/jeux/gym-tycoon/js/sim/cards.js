// Fiches courtes : dans la sauvegarde, une personne n'écrit que ce qui la distingue de son type. La partie en mémoire garde des fiches complètes :
// rien ne change dans le déroulé. Une fiche d'avant, complète, est lue telle quelle.
// MODELS est une copie figée : si les types de clients changent (data/people.js), les fiches déjà écrites se relisent quand même à l'identique.
const F = Object.freeze;
export const CARDS = { on: true };       // écriture de la sauvegarde serrée (sim/pack.js) ; la lecture marche toujours, réglage éteint compris
const CARD = 1;                         // fiches courtes `m: 1`, première forme allégée : encore lues, plus écrites
const step = (need, min, required, alts) => ({ need, min, ...(required ? { required } : {}), ...(alts ? { alts } : {}) });
const MODELS = F({
  runner: [45, 8, true, false, [step('run', 20, true, { bike: 0.75 })]],
  runner_strict: [45, 7, false, false, [step('run', 20, true)]],
  bike: [45, 10, true, false, [step('bike', 20, true, { run: 1 })]],
  upper: [60, 6, false, true, [step('bench', 12, true), step('lat', 8), step('dumbbells', 10, false, { kettlebells: 0.75 })]],
  hybrid: [50, 7, true, true, [step('run', 10, false, { bike: 0.75 }), step('dumbbells', 8, false, { kettlebells: 0.75 }), step('carry', 10, true)]],
  carry: [45, 8, true, false, [step('carry', 15, true, { kettlebells: 0.75, dumbbells: 0.75 })]],
});
export function modelOf(archetype) {
  if (!Object.hasOwn(MODELS, archetype ?? '')) return null;
  const [limitMin, patienceMin, acceptAlt, rotate, steps] = MODELS[archetype];
  return { id: null, name: null, limitMin, patienceMin, refMin: 12, acceptAlt, rotate, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: structuredClone(steps), status: 'prospect', contractId: null,
    memory: 70, causes: [], thoughts: [], visits: [], archetype, motiveOpen: null, fixedVerified: false, freq: 8 };
}
export const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

// Une fiche sans type, ou à qui un champ du modèle manque, reste entière.
function short(p) {
  const model = modelOf(p.archetype); if (!model || Object.keys(model).some((k) => p[k] === undefined)) return p;
  const kept = Object.entries(p).filter(([k, v]) => k === 'archetype' || !(k in model && same(v, model[k])));
  return { m: CARD, ...Object.fromEntries(kept) };
}
// Faux si une fiche vient d'un modèle que ce jeu ne connaît pas : rien ne doit s'ouvrir (sim/migrate.js).
export const knownModel = (archetype) => Object.hasOwn(MODELS, archetype ?? '');
export const knownCards = (people) => Object.entries(people ?? {}).every(([id, p]) => id === 'm' || p?.m === undefined || (p.m === CARD && knownModel(p.archetype)));
export function shortCards(state) {
  return Object.fromEntries(Object.entries(state.people ?? {}).map(([id, p]) => [id, short(p)]));
}
export function fullCards(people) {
  return Object.fromEntries(Object.entries(people ?? {}).map(([id, p]) => { if (p?.m !== CARD) return [id, p]; const { m: _version, ...own } = p; return [id, { ...modelOf(p.archetype), ...own }]; }));
}
