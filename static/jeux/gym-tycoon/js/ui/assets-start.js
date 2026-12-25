// Ce qu'il faut charger avant d'ouvrir la partie, et rien de plus : partie pure, testée avec le poids réel des fichiers (15 Mo au plus).
// Les machines achetées ensuite et les corps des clients arrivent à la demande : assets.load(nom), people3d.createPerson.
import { DEFS, OFFERS } from '../data/catalog.js';
import { MODELS } from './assets-data.js';
import { ROOM_SURFACES } from './pbr-data.js';
import { HERO } from './people-data.js';

// Mobilier fixe du local, présent dans toutes les parties.
const FIXED = Object.freeze(['counter', 'till', 'terminal', 'bell', 'kiosk', 'desk', 'office_chair', 'computer', 'phone', 'shelf', 'carton', 'clock', 'breaker', 'valve', 'extinguisher', 'plant']);
// Pièces qui accompagnent un équipement : charges posées dessus ou tenues par les clients.
const WITH = Object.freeze({ bench: Object.freeze(['plate', 'barbell']), dumbbell_rack: Object.freeze(['dumbbell']), kettlebell_rack: Object.freeze(['kettlebell']), carry_lane: Object.freeze(['kettlebell']) });

// Modèles d'un équipement du catalogue : le sien et ses charges.
export const modelsFor = (def) => [def, ...(Object.hasOwn(WITH, def) ? WITH[def] : [])].filter((m) => Object.hasOwn(MODELS, m));

// Équipements du lot 1 (confort, poulie…) et leg curl, le plus lourd des anciens : leur modèle arrive après l'ouverture, dès que la salle les montre.
const LATER = new Set(['leg_curl', ...Object.values(OFFERS).filter((o) => o.lot1).flatMap((o) => o.delivers)]);
// state : partie en cours (items, visitors, people). Avant l'ouverture : models (assets.preload), surfaces (pbr.load), people (people.load, le
// héros du miroir). Juste après, salle affichée : after, les clients déjà présents, pour people3d.preload. Un club complet tient ainsi sous 15 Mo.
export function startFiles(state = {}) {
  const defs = (state.items ?? []).map((it) => it.def).filter((d) => !DEFS[d]?.comfort && !LATER.has(d));
  const models = [...new Set([...FIXED, ...defs.flatMap(modelsFor)])];
  const after = Object.values(state.visitors ?? {}).filter((v) => v.state !== 'gone').map((v) => ({ personId: v.personId, name: state.people?.[v.personId]?.name }));
  return Object.freeze({ models: Object.freeze(models), surfaces: ROOM_SURFACES, people: Object.freeze([HERO]), after: Object.freeze(after) });
}
