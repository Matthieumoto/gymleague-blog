// Corps du héros : une silhouette continue (people-shape.js) écrite dans sa propre géométrie, la tenue portée (people-outfits.js) et la coupe.
// Rien n'est calculé à chaque image : seulement quand son corps change, en quelques millisecondes. look : Game.body().look.
import * as THREE from 'three';
import { bodyMaterial } from './people-material.js';
import { createShape } from './people-shape.js';
import { HAIR, dropOf, keptLocks } from './people-hair.js';
import { OUTFITS, blankMaps, colorOf, outfitParts } from './people-outfits.js';

export const START = Object.freeze({ forme: 0, posture: 0, ventre: 0, epaules: 0, bras: 0, jambes: 0, visage: 0, palier: 0, tenue: 'sweat', coupe: 'origine' });
const RELIEF = Object.freeze([0.3, 1.15]);           // relief des muscles sur la peau des bras, du départ à l'athlète
const WIDE = Object.freeze({ bras: 3.5, jambes: 0.8 });      // degrés : écart gardé par l'athlète, dont le dos s'est élargi
const PRELOAD = 1;                   // palier à partir duquel les tenues sont chargées d'avance : la première s'ouvre au suivant
const mix = (a, b, k) => a + (b - a) * k;

// Attributs d'un maillage, en nombres simples (le fichier les garde en entiers).
function numbers(geometry) {
  const read = (a, size) => { const v = new Float32Array(a.count * size); for (let i = 0; i < a.count; i += 1) for (let j = 0; j < size; j += 1) v[i * size + j] = a.getComponent(i, j); return v; };
  const { position, normal, skinIndex, skinWeight } = geometry.attributes; return { position: read(position, 3), normal: read(normal, 3), joints: read(skinIndex, 4), weights: read(skinWeight, 4), index: geometry.index.array };
}
// Place de chaque os au repos, d'après les matrices du squelette.
export function restOf(skeleton) { const m = new THREE.Matrix4(); const v = new THREE.Vector3(); return Object.fromEntries(skeleton.bones.map((b, i) => [b.name, v.setFromMatrixPosition(m.copy(skeleton.boneInverses[i]).invert()).toArray()])); }

// Géométrie à soi : positions et normales réécrites, le reste partagé avec le modèle.
function ownGeometry(source) {
  const g = new THREE.BufferGeometry(); g.setIndex(source.index); for (const [k, a] of Object.entries(source.attributes)) g.setAttribute(k, a); Object.assign(g.morphAttributes, source.morphAttributes); g.morphTargetsRelative = source.morphTargetsRelative;
  const n = source.attributes.position.count; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); return g;
}
// Une forme vide, comme la version légère d'un client : le même programme de rendu.
const flatMorph = (g, n) => { for (const k of ['position', 'normal']) g.morphAttributes[k] = [new THREE.BufferAttribute(new Float32Array(n * 3), 3)]; g.morphTargetsRelative = true; return g; };
function blankGeometry() {
  const g = new THREE.BufferGeometry(); for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['skinIndex', 4], ['skinWeight', 4], ['paupiere', 4]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(3 * size), size)); g.setIndex([0, 1, 2]); return flatMorph(g, 3);
}

// parts : maillages du modèle (corps, corps-leger, cheveux) ; wardrobe : people-outfits.js ; skin : matière du corps, à lui seul.
export function createHeroBody({ parts, skeleton, info, wardrobe, skin }) {
  const rest = restOf(skeleton); const names = skeleton.bones.map((b) => b.name); const shapes = new Map(); const watchers = new Set();
  const bases = new Map();
  function own(mesh) { const g = ownGeometry(mesh.geometry); const n = numbers(mesh.geometry); shapes.set(mesh, createShape({ ...n, names, rest })); bases.set(mesh, n); mesh.geometry = g; }
  for (const k of ['corps', 'corps-leger', 'cheveux']) if (parts[k]) own(parts[k]);
  const whole = parts.corps.geometry.index.count; const bare = (info.sans_haut ?? whole / 3) * 3; const blank = blankMaps(); const material = bodyMaterial(blank, [0.33, 0.1]);
  const top = new THREE.SkinnedMesh(blankGeometry(), material); top.name = 'haut'; top.visible = false; top.castShadow = true; top.receiveShadow = true; parts.corps.parent.add(top); top.bind(skeleton, parts.corps.bindMatrix); parts.haut = top;
  let look = START; let worn = null; let asked = null; let gone = false; const built = new Map(); const ownColor = skin.map; let move = null; let cutAsked = null; let low = 0; let sleeve = null;
  const locks = parts.cheveux && { index: Array.from(parts.cheveux.geometry.index.array), position: bases.get(parts.cheveux).position };

  function bake(mesh) { const s = shapes.get(mesh); if (!s) return; const { position, normal } = mesh.geometry.attributes; s.shape(look, position.array, normal.array, mesh === parts.corps ? move : null); if (mesh === parts.cheveux && low) for (let i = 1; i < position.array.length; i += 3) position.array[i] -= low; position.needsUpdate = true; normal.needsUpdate = true; }
  // Géométrie d'une tenue, faite une fois.
  function geometryOf(id, { pieces, info: own2 }) {
    if (built.has(id)) return built.get(id); const p = outfitParts(id, pieces, { names, rest, under: own2.sous }); const g = new THREE.BufferGeometry(); const n = p.position.length / 3; const at = (v, size) => new THREE.BufferAttribute(v, size);
    g.setIndex(p.index); g.setAttribute('position', at(p.position.slice(), 3)); g.setAttribute('normal', at(p.normal.slice(), 3)); g.setAttribute('uv', at(p.uv, 2)); g.setAttribute('skinIndex', at(Uint16Array.from(p.skinIndex), 4)); g.setAttribute('skinWeight', at(p.skinWeight, 4)); g.setAttribute('paupiere', at(new Float32Array(n * 4), 4)); flatMorph(g, n);
    const made = { geometry: g, shape: createShape({ position: p.position, normal: p.normal, joints: p.skinIndex, weights: p.skinWeight, index: p.index, names, rest }) }; built.set(id, made); return made;
  }
  function putOn(id, clothes) {
    if (id) { sleeve = Object.freeze({ clarte: clothes.info.clarte, color: colorOf(id) }); const { geometry, shape } = geometryOf(id, clothes); if (!worn) top.geometry.dispose(); top.geometry = geometry; shapes.set(top, shape); Object.assign(material, { map: clothes.maps.color, normalMap: clothes.maps.normal, roughnessMap: clothes.maps.orm }); material.userData.cloth(clothes.info.clarte); material.userData.tint('haut', colorOf(id)); bake(top); }
    worn = id; top.visible = Boolean(id); parts.corps.geometry.setDrawRange(0, id ? bare : whole);
  }
  const tell = (shaped = false) => { for (const f of watchers) f(shaped); };
  function dressUp(id) {
    const next = OUTFITS.includes(id) ? id : null; asked = next; if (next === worn) return Promise.resolve(); if (!next) { putOn(null); tell(); return Promise.resolve(); }
    return wardrobe.load().then((clothes) => { if (gone || asked !== next) return; putOn(next, clothes); tell(); }, () => {});      // fichiers absents : il garde le sweat
  }
  // Coupe : la tête d'origine d'abord, puis l'image et le volume quand leurs fichiers sont là.
  function trim(id, cut) { move = cut?.move ?? null; skin.map = cut?.map ?? ownColor; if (locks) { const kept = cut ? keptLocks(locks.index, locks.position, id) : locks.index; parts.cheveux.geometry.setIndex(kept); parts.cheveux.visible = kept.length > 0; low = dropOf(cut ? id : null); bake(parts.cheveux); } bake(parts.corps); }
  function cutHair(id) {
    const next = HAIR.includes(id) ? id : null; if (cutAsked === next) return Promise.resolve(); cutAsked = next; if (!next) { trim(null, null); return Promise.resolve(); }
    return wardrobe.cut(next, ownColor).then((cut) => { if (!gone && cutAsked === next) { trim(next, cut); tell(); } }, () => { if (cutAsked === next) cutAsked = null; });
  }
  function wear(next) {
    look = { ...START, ...next }; for (const mesh of shapes.keys()) if (mesh !== top || worn) bake(mesh); material.userData.muscle(mix(RELIEF[0], RELIEF[1], look.bras)); tell(true); if (look.palier >= PRELOAD) wardrobe.load().catch(() => {}); const done = Promise.all([dressUp(look.tenue), cutHair(look.coupe)]); return done;
  }
  wear(START);
  return {
    wear, top, get look() { return look; }, get worn() { return worn; },
    // Tissu et peau de la tenue portée, pour la dessiner ailleurs (tool-arm.js).
    get sleeve() { return { ...sleeve, muscle: mix(RELIEF[0], RELIEF[1], look.bras) }; },
    // Nombre d'indices du corps avant ceux du sweat et des mains : ce qui reste à dessiner sous une autre tenue.
    under: bare,
    // Écart des bras et des jambes (people-stance.js), en degrés.
    get wide() { const e = info.ecart ?? { bras: 0, jambes: 0 }; return { bras: mix(e.bras, WIDE.bras, look.ventre), jambes: mix(e.jambes, WIDE.jambes, look.jambes) }; },
    // Prévient quand la silhouette (f(true)) ou la tenue (f(false)) change. Renvoie de quoi se retirer.
    watch(f) { watchers.add(f); return () => watchers.delete(f); },
    dispose() { gone = true; watchers.clear(); for (const k of ['corps', 'corps-leger', 'cheveux']) parts[k]?.geometry.dispose(); if (!worn) top.geometry.dispose(); for (const { geometry } of built.values()) geometry.dispose(); material.dispose(); for (const t of Object.values(blank)) t.dispose(); },
  };
}
