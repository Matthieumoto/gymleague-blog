// Maillage affiché d'un drap simulé : surface affinée (surface.js), couleurs de poussière et deux finesses dans un seul tampon d'indices.
import * as THREE from 'three';
import { createSurface } from './surface.js';
import { dustColors } from './fabric.js';

const REFINE = 2;                          // points affichés par maille simulée

// tiles : fois que l'étoffe se répète sur la largeur et la profondeur (images partagées).
export function createSheetMesh(cloth, material, { width, depth, tiles = null }) {
  const surface = createSurface(cloth.nx, cloth.nz, REFINE); surface.update(cloth.pos); const geo = new THREE.BufferGeometry();
  const moving = [['position', surface.position, 3], ['normal', surface.normal, 3], ['cavity', surface.cavity, 1]].map(([name, list, size]) => { const a = new THREE.BufferAttribute(list, size).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; });
  geo.setAttribute('uv', new THREE.BufferAttribute(tiles ? surface.uv.map((v, i) => v * tiles[i % 2]) : surface.uv, 2)); geo.setAttribute('color', new THREE.BufferAttribute(dustColors(surface, width, depth), 3));
  // Un seul tampon d'indices : la surface entière, puis sa version légère (vue de loin).
  const { index, coarse } = surface; const both = new index.constructor(index.length + coarse.length); both.set(index); both.set(coarse, index.length); geo.setIndex(new THREE.BufferAttribute(both, 1)); geo.setDrawRange(0, index.length);
  const mesh = new THREE.Mesh(geo, material); mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; let drawn = false; mesh.onAfterRender = () => { drawn = true; };
  return {
    mesh, surface,
    // Recopie les points simulés.
    show() { surface.update(cloth.pos); for (const a of moving) a.needsUpdate = true; },
    // Endormi, le drap ne change plus de place : hors du champ, il n'est plus dessiné. Il l'est toujours une première fois (matière
    // compilée au chargement, pas quand le joueur tourne la tête vers lui).
    settle(awake) { const still = drawn && !awake; if (mesh.frustumCulled === still) return; if (still) geo.computeBoundingSphere(); mesh.frustumCulled = still; },
    // Vu de loin, une maille simulée par carreau suffit (quatre fois moins de triangles).
    setDetail(full) { geo.setDrawRange(full ? 0 : index.length, full ? index.length : coarse.length); },
    dispose() { geo.dispose(); },
  };
}
