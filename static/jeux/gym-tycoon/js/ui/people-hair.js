// Coupes du héros : « courte » et « dégradé » (assets/people/heros-tenues/, faites par tools/blender/gens_coupes.py). Le volume des cheveux
// rentre vers le crâne, l'image du crâne est repeinte par-dessus celle d'origine, et les mèches en relief s'effacent, toutes ou sur les côtés.
import * as THREE from 'three';

// above : hauteur (m) à partir de laquelle une mèche reste (Infinity : aucune) ; behind : elle ne va pas plus loin vers l'arrière (m) ; drop : elle se couche (m).
const CUTS = Object.freeze({ courte: Object.freeze({ above: Infinity }), degrade: Object.freeze({ above: 1.745, behind: 0.045, drop: 0.004 }) });
export const HAIR = Object.freeze(Object.keys(CUTS));

// Mèches gardées par une coupe : index des triangles dont tous les points sont assez hauts.
export function keptLocks(index, position, id) {
  const { above, behind = Infinity } = CUTS[id] ?? { above: -Infinity }; const out = []; for (let i = 0; i < index.length; i += 3) if ([0, 1, 2].every((k) => position[index[i + k] * 3 + 1] > above && position[index[i + k] * 3 + 2] < behind)) out.push(index[i], index[i + 1], index[i + 2]); return out;
}

export const dropOf = (id) => CUTS[id]?.drop ?? 0;

async function picture(url) { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; }
// La tête occupe la moitié gauche de l'image du héros ; le reste n'est pas touché.
function repaint(base, over) {
  const { width, height } = base.image; const c = document.createElement('canvas'); c.width = width; c.height = height; const g = c.getContext('2d'); g.drawImage(base.image, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(over, 0, 0, width / 2, height);
  const t = new THREE.Texture(c); t.flipY = false; t.anisotropy = base.anisotropy; t.colorSpace = base.colorSpace; t.needsUpdate = true; t.userData.bytes = base.userData.bytes; return t;
}

// folder : dossier des tenues ; send(maps) : envoi d'une image à la carte.
export function createBarber({ folder, send, onError }) {
  const made = new Map();
  return {
    // Image et déplacements d'une coupe, faits une fois. base : image de couleur d'origine ; cuts : déplacements lus dans le fichier des tenues, { id: { rank, delta } }.
    cut(id, base, cuts) {
      if (!made.has(id)) made.set(id, picture(`${folder}coupe-${id}.webp`).then(async (over) => { const map = repaint(base, over); await send({ map }); return { map, move: cuts[id] }; }).catch((error) => { made.delete(id); onError(`Coupe illisible : ${id}`, error); throw error; }));
      return made.get(id);
    },
    async dispose() { for (const p of made.values()) (await p.catch(() => null))?.map.dispose(); made.clear(); },
  };
}
