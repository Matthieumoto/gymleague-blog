// Emprise au sol d'un modèle .glb, dans son repère : au repos, et pièces mobiles comprises, menées de 0 à 1 par pas (ui/rigs-data.js).
import { S } from '../helpers.mjs';
import { sommets } from './glb-points.mjs';

const PAS = 12;
const bornes = (pts) => pts.reduce((b, [x, , z]) => ({ x0: Math.min(b.x0, x), x1: Math.max(b.x1, x), z0: Math.min(b.z0, z), z1: Math.max(b.z1, z) }), { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity });

// Rend { repos, course } : boîtes au sol (m). Les pièces sans fin (pédales) font un tour complet.
export async function empriseDuModele(def) {
  const { rigOf } = await S('ui/rigs-data.js'); const rig = rigOf(def) ?? {}; const repos = bornes(sommets(def)); let course = repos;
  for (const [nom, part] of Object.entries(rig)) {
    if (nom === 'belt') continue;
    for (let i = 0; i <= PAS; i += 1) { const v = part.free ? (i / PAS) * Math.PI * 2 : i / PAS; const b = bornes(sommets(def, part.moves.map(([n, prop, axe, de]) => [n, prop, axe, de * v]))); course = { x0: Math.min(course.x0, b.x0), x1: Math.max(course.x1, b.x1), z0: Math.min(course.z0, b.z0), z1: Math.max(course.z1, b.z1) }; }
  }
  return { repos, course };
}
