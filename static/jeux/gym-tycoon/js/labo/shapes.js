// Petites formes du labo : tout est posé en coordonnées du jeu, avec des UV à l'échelle réelle.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { tileUv, cylinderUv } from '../ui/pbr.js';

// Repère du jeu → scène (même convention que ui/materials.js).
export const P = (x, z, y = 0) => new THREE.Vector3(x, y, -z);

const cast = (o) => { o.castShadow = true; o.receiveShadow = true; return o; };

// Boîte de w × h × d mètres centrée en (x, y, z).
export function box(pbr, name, [w, h, d], [x, y, z], options = {}) {
  const o = cast(new THREE.Mesh(tileUv(new THREE.BoxGeometry(w, h, d), name, options.uv), pbr.get(name, options.use)));
  o.position.copy(P(x, z, y));
  return o;
}
// Boîte aux arêtes arrondies (coussin, caisse) : rayon r. Normales lissées, pour que le satiné accroche la lumière.
export function softBox(w, h, d, r, segments = 5) {
  const a = w / 2 - r; const b = d / 2 - r; const s = new THREE.Shape(); s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * r, bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: segments, curveSegments: segments });
  g.rotateX(-Math.PI / 2); g.translate(0, r, 0); g.deleteAttribute('uv');
  return g;
}
export function soft(pbr, name, size, r, options = {}) { return cast(new THREE.Mesh(tileUv(softBox(...size, r), name, options.uv), pbr.get(name, options.use))); }

// Tube droit de rayon r entre deux points de la scène.
export function rod(pbr, name, from, to, r) {
  const len = from.distanceTo(to); const o = cast(new THREE.Mesh(cylinderUv(new THREE.CylinderGeometry(r, r, len, 24), name, r, len), pbr.get(name)));
  o.position.copy(from).add(to).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
  return o;
}

// Étiquettes imprimées : carton blanc, liseré orange, texte noir. Une image et un seul appel de dessin pour toutes.
// list = [{ text, matrix }], matrix = pose du centre de l'étiquette, face vers +z ; w, h en mètres.
export function labels(list, w, h) {
  const columns = 2; const rows = Math.ceil(list.length / columns); const [cw, ch] = [512, Math.round((512 * h) / w)]; const c = document.createElement('canvas'); c.width = cw * columns; c.height = ch * rows; const g = c.getContext('2d'); g.textBaseline = 'middle'; const geometries = [];
  list.forEach(({ text, matrix }, i) => {
    const [x, y] = [(i % columns) * cw, Math.floor(i / columns) * ch]; g.fillStyle = '#f7f6f2'; g.fillRect(x, y, cw, ch); g.fillStyle = '#ff6a13'; g.fillRect(x, y, 14, ch); g.fillStyle = '#1d1d1f'; g.font = `600 ${Math.round(ch * 0.46)}px -apple-system, "Helvetica Neue", Arial, sans-serif`; g.fillText(text, x + 38, y + ch * 0.53, cw - 60);
    const plane = new THREE.PlaneGeometry(w, h); const uv = plane.attributes.uv; for (let k = 0; k < uv.count; k += 1) uv.setXY(k, (x + uv.getX(k) * cw) / c.width, 1 - (y + (1 - uv.getY(k)) * ch) / c.height); geometries.push(plane.applyMatrix4(matrix));
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const o = new THREE.Mesh(mergeGeometries(geometries), new THREE.MeshStandardMaterial({ name: 'etiquettes', map: t, roughness: 0.75, metalness: 0 })); o.receiveShadow = true;
  return o;
}
