// Notre côté de la rue : les immeubles qui manquent autour de la salle, vus seulement quand on est dehors. Aucun fichier de plus : ce sont les
// façades d'en face (mêmes sommets, même lumière précalculée), tournées d'un demi-tour et posées à côté de la salle. Un maillage par tranche.
// Repère de la rue : x vers la droite, z vers en face. Servira aussi au camion (J3b-3).
import * as THREE from 'three';

const FACADE = 11.96;                // m : plan des façades d'en face
const HALF = 6;                      // m : demi-largeur de la salle
const DEEP = 19;                     // m : au-delà, ce sont les rues du fond
// from : tranche reprise en face [x0, x1] ; at : son bord gauche une fois posée ; wide : largeur voulue ; y0 : coupée en dessous ; up : relevée de.
const PIECES = Object.freeze([
  { from: [-27.95, -10.3], at: HALF },                                         // à droite de la salle : gris, puis rose à store
  { from: [4.5, 20.42], at: -HALF - 15.92 },                                   // à gauche : brique, puis jaune à volets bleus
  { from: [-44, -27.95], at: -HALF - 15.92 - 16.05 },                          // plus loin à gauche
  { from: [-18.3, -10.3], at: HALF + 17.65 },                                  // plus loin à droite
  { from: [-27.95, -18.3], at: -HALF, wide: 2 * HALF, y0: 3.3, up: 0.56 },     // l'immeuble au-dessus de la salle
].map(Object.freeze));
const SOURCES = Object.freeze([['rue-fixe', 'solid', 10.95], ['rue-decoupes', 'leaves', 11.2]]);      // maillage, matière, début des façades (m)

// Triangles dont le centre est dans la tranche, au-dessus du sol et derrière le trottoir d'en face.
export function slice(geometry, { from: [x0, x1], y0 = -0.5 }, near) {
  const p = geometry.attributes.position; const ix = geometry.index.array; const out = []; const mid = (f, a, b, c) => (f.call(p, a) + f.call(p, b) + f.call(p, c)) / 3;
  for (let i = 0; i < ix.length; i += 3) {
    const [a, b, c] = [ix[i], ix[i + 1], ix[i + 2]]; const x = mid(p.getX, a, b, c); if (x < x0 || x > x1) continue; const z = mid(p.getZ, a, b, c); if (z < near || z > DEEP) continue;
    if (Math.min(p.getY(a), p.getY(b), p.getY(c)) < y0 || (z < 11.7 && mid(p.getY, a, b, c) < 0.6)) continue; out.push(a, b, c);
  }
  return out;
}

// parts : { group, track, solid, leaves } de street.js. Renvoie { group, triangles, dispose }.
export function createOurSide(parts) {
  const group = new THREE.Group(); group.name = 'notre-cote'; group.visible = false; parts.group.add(group); let triangles = 0; const own = [];
  for (const [name, material, near] of SOURCES) {
    const source = parts.group.getObjectByName(name)?.geometry; if (!source) continue;
    for (const piece of PIECES) {
      const list = slice(source, piece, near); if (!list.length) continue; const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(source.attributes)) g.setAttribute(k, a); g.setIndex(list); own.push(g); triangles += list.length / 3;
      const [x0, x1] = piece.from; const k = (piece.wide ?? x1 - x0) / (x1 - x0); const mesh = parts.track(new THREE.Mesh(g, parts[material])); mesh.name = `notre-${name}`; mesh.frustumCulled = false;
      mesh.rotation.y = Math.PI; mesh.scale.x = k; mesh.position.set(piece.at + x1 * k, piece.up ?? -0.012, FACADE + 0.02); group.add(mesh);      // x' = at + (x1 - x)·k ; z' = FACADE - z
    }
  }
  return { group, triangles, dispose() { group.removeFromParent(); own.forEach((g) => g.dispose()); } };
}
