// Debout, pieds joints, charges en main : le corps attend, les bras gardent la prise du portage. Animation tirée des deux autres au
// chargement, aucun fichier de plus.
import * as THREE from 'three';

export const STAND = 'portage-arret';
const ARMS = /^[LR](Clavicle|UpperArm|Forearm|Hand|Finger\d+)\./;

// clips : animations par nom ; data : table des mouvements. Renvoie les deux, complétées.
export function withStand(clips, data) {
  const all = data.mouvements; if (!all?.attente || !all.portage) return { clips, data }; const more = new Map(clips);
  for (const sex of ['h', 'f']) {
    const calm = clips.get(`attente.${sex}`); const carry = clips.get(`portage.${sex}`); if (!calm || !carry) continue;
    // Bras figés à l'instant où ils pendent : le début du cycle de marche.
    const arms = carry.tracks.filter((t) => ARMS.test(t.name)).map((t) => { const size = t.getValueSize(); return new t.constructor(t.name, [0], Array.from(t.values.slice(0, size))); });
    more.set(`${STAND}.${sex}`, new THREE.AnimationClip(`${STAND}.${sex}`, calm.duration, [...calm.tracks.filter((t) => !ARMS.test(t.name)).map((t) => t.clone()), ...arms]));
  }
  return { clips: more, data: { ...data, mouvements: { ...all, [STAND]: all.attente } } };
}
