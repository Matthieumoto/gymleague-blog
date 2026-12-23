// Tenues du héros : tee-shirt et débardeur, bras nus compris (assets/people/heros-tenues/, chargées à la demande, une seule fois). Le fichier ne
// garde que le bras et la manche de droite : ceux de gauche sont leur image dans un miroir. Partie géométrie pure, puis chargement.
import * as THREE from 'three';
import { loadMap } from './people-material.js';
import { smoothNormals, weldOf } from './people-shape.js';
import { createBarber } from './people-hair.js';

const FOLDER = 'heros-tenues/';
// Pièces de chaque tenue ; both : à droite, puis à gauche par symétrie ; under : le bras s'arrête sous la manche ; cloth : tissu, écarté de la
// peau de `grow` mètres. color : le tee-shirt et le débardeur sont le même tissu neutre, teint.
const PARTS = Object.freeze({
  tshirt: Object.freeze({ color: 0x7d858e, grow: 0.0035, list: Object.freeze([{ name: 'torse', cloth: true }, { name: 'manche', both: true, cloth: true }, { name: 'bras', both: true, under: true }].map(Object.freeze)) }),
  debardeur: Object.freeze({ color: 0x1f2226, grow: 0, list: Object.freeze([{ name: 'torse', cloth: true }, { name: 'epaule', both: true }, { name: 'bras', both: true }].map(Object.freeze)) }),
});
export const colorOf = (id) => PARTS[id].color;
export const OUTFITS = Object.freeze(Object.keys(PARTS));
const KEYS = Object.freeze({ position: 3, normal: 3, uv: 2, skinIndex: 4, skinWeight: 4 });
const other = (name) => (name[0] === 'R' ? `L${name.slice(1)}` : name[0] === 'L' ? `R${name.slice(1)}` : name);

// Attributs d'un maillage du fichier, en nombres simples.
function plain(geometry) {
  const out = { index: Array.from(geometry.index.array) }; for (const [k, size] of Object.entries(KEYS)) { const a = geometry.attributes[k]; const v = new Float32Array(a.count * size); for (let i = 0; i < a.count; i += 1) for (let j = 0; j < size; j += 1) v[i * size + j] = a.getComponent(i, j); out[k] = v; } return out;
}
// Le même, de l'autre côté du corps : x change de signe, les os changent de côté, les triangles tournent dans l'autre sens.
export function mirrorPart(part, names) {
  const swap = names.map((n) => Math.max(0, names.indexOf(other(n)))); const flip = (v) => v.map((x, i) => (i % 3 === 0 ? -x : x)); const index = []; for (let i = 0; i < part.index.length; i += 3) index.push(part.index[i], part.index[i + 2], part.index[i + 1]);
  return { ...part, index, position: flip(part.position), normal: flip(part.normal), skinIndex: part.skinIndex.map((j) => swap[j]) };
}
// Sous la manche, le bras n'est pas dessiné : seulement les triangles au-delà de `from`, part de l'os de l'épaule au coude.
function hidden(part, rest, from) {
  const [a, b] = [rest.RUpperArm, rest.RForearm]; const axis = b.map((v, i) => v - a[i]); const l2 = axis.reduce((s, v) => s + v * v, 0); const s = (i) => axis.reduce((sum, v, k) => sum + (part.position[i * 3 + k] - a[k]) * v, 0) / l2;
  const index = []; for (let i = 0; i < part.index.length; i += 3) { const t = part.index.slice(i, i + 3); if (t.some((v) => s(v) > from)) index.push(...t); } return { ...part, index };
}
// Réunit des pièces en une seule. arms : rang du premier triangle des bras et des manches de droite (vus par les yeux du joueur).
export function joinParts(list) {
  const out = { index: [] }; let base = 0; for (const [k, size] of Object.entries(KEYS)) { out[k] = new Float32Array(list.reduce((s, p) => s + p.position.length / 3, 0) * size); let at = 0; for (const p of list) { out[k].set(p[k], at); at += p[k].length; } }
  for (const p of list) { for (const i of p.index) out.index.push(i + base); base += p.position.length / 3; } return out;
}
// Tissu écarté de la peau, le long de normales soudées : les coutures restent fermées.
function swell(part, by) { if (!by) return part; const n = smoothNormals(part.position, part.index, weldOf(part.position)); return { ...part, position: part.position.map((v, i) => v + n[i] * by) }; }
export function outfitParts(id, pieces, { names, rest, under = 0.5 }) {
  const { grow, list } = PARTS[id]; const both = (p) => [p, mirrorPart(p, names)]; const pick = (cloth) => list.filter((x) => Boolean(x.cloth) === cloth).flatMap((x) => { const p = x.under ? hidden(pieces[x.name], rest, under) : pieces[x.name]; return x.both ? both(p) : [p]; });
  return joinParts([swell(joinParts(pick(true)), grow), ...pick(false)]);
}

// Images d'attente, un point chacune : le programme de rendu est prêt avant l'arrivée des vraies.
const dot = (rgba, { srgb = false, flat = false } = {}) => { const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, flat ? THREE.RGFormat : THREE.RGBAFormat); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
export const blankMaps = () => ({ color: dot([150, 120, 100, 255], { srgb: true }), normal: dot([128, 128], { flat: true }), orm: dot([0, 200, 0, 255]) });

// read(url) : lecture d'un .glb ; send(maps) : envoi des images à la carte, une par image affichée ; width : largeurs selon la qualité.
export function createWardrobe({ base, read, send, width, anisotropy, onError }) {
  const folder = `${base}${FOLDER}`; const barber = createBarber({ folder, send, onError }); let pending = null; let loaded = null;
  async function fetchAll() {
    const gltf = await read(`${folder}tenues.glb`); const pieces = {}; const cuts = {};
    gltf.scene.traverse((o) => { if (!o.isMesh) return; const { position, _rang: rank } = o.geometry.attributes; if (rank) cuts[o.name.slice('coupe-'.length)] = { rank: Array.from({ length: rank.count }, (_, i) => rank.getX(i)), delta: position.array }; else pieces[o.name] = plain(o.geometry); });
    const [color, normal, orm] = await Promise.all([loadMap(`${folder}color.webp`, { srgb: true, anisotropy }), loadMap(`${folder}normal.webp`, { flat: true, anisotropy, width: width.normal }), loadMap(`${folder}orm.webp`, { width: width.orm })]);
    const maps = { color, normal, orm }; await send(maps); loaded = { pieces, cuts, maps, info: gltf.asset.extras ?? {} }; return loaded;
  }
  return {
    // Une panne n'est pas gardée : la tenue sera redemandée au prochain changement.
    load() { pending ??= fetchAll().catch((error) => { pending = null; onError('Tenues illisibles', error); throw error; }); return pending; },
    // Coupe de cheveux : { map, move } (people-hair.js). color : l'image d'origine du héros.
    async cut(id, color) { return barber.cut(id, color, (await this.load()).cuts); },
    get bytes() { return loaded ? Object.values(loaded.maps).reduce((s, t) => s + t.userData.bytes, 0) : 0; },
    async dispose() { await barber.dispose(); const l = await pending?.catch(() => null); if (l) for (const t of Object.values(l.maps)) t.dispose(); pending = null; loaded = null; },
  };
}
