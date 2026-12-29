// Bibliothèque de matières réalistes : nom → matière Three.js partagée, à l'échelle réelle.
// get() répond tout de suite (couleur unie moyenne) et la matière s'habille quand ses images arrivent : le code qui construit les
// machines reste synchrone. load() attend la fin du chargement. Un fichier absent laisse la couleur unie et prévient une seule fois ;
// il est redemandé au prochain load(), ou au prochain get() après quelques secondes.
// Convention d'UV : 1 unité = 1 carreau (pbr-uv.js), comme dans les fichiers .glb. Table et calculs purs : pbr-data.js.
import * as THREE from 'three';
import { SURFACES, mapsFor, mapUrl, memoryOf, parseName, qualityOf, surfaceOf, tintOf, turnsAround, variantUse } from './pbr-data.js';
import { projectUv } from './pbr-uv.js';
import { addWear } from './pbr-wear.js';
import { fetchImage } from './insist.js';

export * from './pbr-data.js';

export const ASSETS_BASE = new URL('../../assets/', import.meta.url).href;
const GLASS = 'verre';                       // seule matière sans texture : transparente, reflets nets
const GLASS_OPACITY = 0.07;                  // part de lumière arrêtée par le verre, vu de face
const RETRY_MS = 5000;                       // après un échec, get() ne redemande pas les images avant ce délai

// Réduit une image pour la qualité basse.
function shrink(img, px) {
  if (img.naturalWidth <= px) return img;
  const c = document.createElement('canvas'); c.width = px; c.height = px;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, px, px);
  return c;
}

// Verre : presque invisible de face, reflets francs de biais. L'opacité suit le reflet (Fresnel et éclat des lampes) : sinon une
// vitre à 7 % d'opacité ne refléterait que 7 % des néons. Seul l'environnement se reflète : une lampe ponctuelle ferait un point blanc.
function makeGlass() {
  const m = new THREE.MeshPhysicalMaterial({ name: GLASS, color: 0x9fb8b4, roughness: 0.03, metalness: 0, ior: 1.52, opacity: GLASS_OPACITY, transparent: true, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 mirrored = reflectedLight.indirectSpecular;
      float fresnel = 0.043 + 0.957 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 5.0 );
      float shine = saturate( 0.8 * dot( mirrored, vec3( 0.2126, 0.7152, 0.0722 ) ) );
      float cover = 1.0 - ( 1.0 - opacity ) * ( 1.0 - fresnel ) * ( 1.0 - shine );
      gl_FragColor = vec4( ( totalDiffuse * opacity + mirrored ) / cover, cover );`);
  };
  m.customProgramCacheKey = () => 'gl-verre';
  return m;
}

export function createPbr(renderer, { quality = 'moyen', base = ASSETS_BASE, onError = () => {} } = {}) {
  let q = qualityOf(quality); let round = 0;
  const sets = new Map();        // surface → { round, maps, ready, failedAt }
  const materials = new Map();   // clé → matière partagée
  const owned = new Set();       // copies rendues par own(), à réhabiller comme les autres
  const states = new WeakMap();  // matière → { name, surface, use, textures propres } ; hors de userData, que Three recopie en JSON
  const reported = new Set();
  const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

  function report(url, error) { if (reported.has(url)) return; reported.add(url); onError(`Texture illisible : ${url}`, error); }

  function toTexture(image, map, channels) {
    const t = new THREE.Texture(image); if (channels === 2) t.format = THREE.RGFormat;   // moitié moins de mémoire, sans perte visible
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(q.anisotropy, maxAnisotropy);
    if (map === 'color') t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; renderer.initTexture(t);   // envoi à la carte graphique ici, pas au premier regard
    return t;
  }

  async function fetchMaps(surface) {
    const found = await Promise.all(mapsFor(surface, q.id).map(async ({ map, px, channels }) => {
      const url = mapUrl(base, surface, map);
      try { const t = toTexture(shrink(await fetchImage(url), px), map, channels); reported.delete(url); return [map, t]; } catch (error) { report(url, error); return [map, null]; }
    }));
    return Object.fromEntries(found);
  }

  // Une texture propre à la matière si son motif est répété, tourné ou décalé ; sinon la texture partagée.
  function place(texture, use) {
    if (!texture) return null;
    if (!use.repeat && !use.turn && !use.offset) return texture;
    const t = texture.clone(); if (use.repeat) t.repeat.set(...use.repeat); if (use.offset) t.offset.set(...use.offset);
    if (use.turn) t.rotation = Math.PI / 2;
    return t;
  }

  function dress(material) {
    const state = states.get(material); const { surface, use } = state; const s = SURFACES[surface]; const maps = sets.get(surface)?.maps ?? {};
    for (const t of state.textures) t.dispose();
    const placed = { color: place(maps.color, use), normal: place(maps.normal, use), orm: place(maps.orm, use) };
    state.textures = Object.entries(placed).filter(([k, t]) => t && t !== maps[k]).map(([, t]) => t);
    material.map = placed.color; material.normalMap = placed.normal; material.aoMap = placed.orm; material.roughnessMap = placed.orm;
    material.metalnessMap = placed.orm && s.metal > 0 && use.metal === undefined ? placed.orm : null;
    material.color.set(use.color).multiplyScalar(use.gain); if (!placed.color) material.color.multiply(new THREE.Color(s.color));
    material.roughness = (placed.orm ? 1 : s.rough) * use.rough; material.metalness = use.metal ?? (placed.orm && s.metal > 0 ? 1 : s.metal || (s.flake ?? 0) * (use.wear ? 1 : 0));
    material.needsUpdate = true;
  }
  const everyMaterial = () => [...materials.values(), ...owned];
  const dressAll = (surface) => { for (const m of everyMaterial()) if (states.get(m)?.surface === surface) dress(m); };

  // Charge (ou recharge) une surface ; une seule promesse par surface et par qualité. Un échec n'est pas gardé : retry le redemande
  // tout de suite, sinon après RETRY_MS.
  function ensure(surface, retry = false) {
    const known = sets.get(surface);
    if (known && known.round === round && !(known.failedAt && (retry || performance.now() - known.failedAt > RETRY_MS))) return known.ready;
    const entry = { round, maps: known?.maps ?? {}, ready: null, failedAt: 0 }; sets.set(surface, entry);
    entry.ready = fetchMaps(surface).then((maps) => {
      const stale = sets.get(surface) !== entry; const old = stale ? maps : entry.maps;
      if (!stale) { entry.maps = maps; entry.failedAt = Object.values(maps).includes(null) ? performance.now() : 0; dressAll(surface); }
      for (const t of Object.values(old)) t?.dispose();
    });
    return entry.ready;
  }

  function make(name, surface, use) {
    if (surface === GLASS) return makeGlass();
    const s = SURFACES[surface]; const relief = use.relief ?? s.relief;
    const m = new THREE.MeshStandardMaterial({ name, vertexColors: Boolean(use.shade), side: use.side ?? (s.doubleSided ? THREE.DoubleSide : THREE.FrontSide), normalScale: new THREE.Vector2(relief, relief) });
    if (s.wear && use.wear) addWear(m, s.wear, s.tile);
    states.set(m, { name, surface, use, textures: [] }); dress(m);
    return m;
  }

  // name : « cuir-noir », « metal-peint.bleu », « verre ». options : { color, repeat: [u, v], offset, turn, side, relief, shade }.
  // shade : la géométrie porte une ombre par sommet (attribut color, voir panel.js).
  // apart : matière à part, même à réglages égaux (le bandeau blanc n'est pas le mur : le joueur peint l'un sans l'autre).
  // Sans repeat ni offset, tous les objets partagent la même matière. Une surface libérée par release() est rechargée.
  function get(name, options = {}) {
    if (name === GLASS) { if (!materials.has(GLASS)) materials.set(GLASS, make(name, GLASS)); return materials.get(GLASS); }
    surfaceOf(name); const { surface } = parseName(name); const { rough = 1, relief, wear = true, metal, gain = 1 } = variantUse(name);
    const use = { color: new THREE.Color(options.color ?? tintOf(name)).getHex(), repeat: options.repeat, offset: options.offset, turn: options.turn, side: options.side, relief: options.relief ?? relief, shade: options.shade, apart: options.apart, rough, wear, metal, gain };
    const key = JSON.stringify([surface, use]);
    if (!materials.has(key)) materials.set(key, make(name, surface, use));
    ensure(surface);
    return materials.get(key);
  }

  // Copie d'une matière, pour rendre UN objet transparent ou le découper. Une copie d'une matière de la bibliothèque est suivie :
  // elle s'habille quand les images arrivent et au changement de qualité. Renvoie { material, release } ; release() la libère.
  function own(shared) {
    const state = states.get(shared); const glass = shared === materials.get(GLASS);
    if (!state && !glass) { const material = shared.clone(); return { material, release: () => material.dispose() }; }
    const material = glass ? makeGlass() : make(state.name, state.surface, state.use); owned.add(material);
    return { material, release() { if (!owned.delete(material)) return; for (const t of states.get(material)?.textures ?? []) t.dispose(); material.dispose(); } };
  }

  // Même finition, sans sa teinte : { material (blanche), color }. Sert à dessiner d'un coup des pièces de teintes différentes, chacune
  // gardant la sienne (batch.js). Null pour une copie, une matière au motif déplacé ou une matière d'ailleurs.
  function common(material) {
    const state = states.get(material); if (!state || owned.has(material) || state.use.shade || state.use.repeat || state.use.offset || state.use.turn) return null;
    const use = { ...state.use, color: 0xffffff, gain: 1 }; const key = JSON.stringify([state.surface, use]); if (!materials.has(key)) materials.set(key, make(parseName(state.name).surface, state.surface, use));
    return { material: materials.get(key), color: new THREE.Color(state.use.color).multiplyScalar(state.use.gain) };
  }

  return {
    get, own, common,
    load: (names) => Promise.all([...new Set(names.filter((n) => n !== GLASS).map((n) => { surfaceOf(n); return parseName(n).surface; }))].map((s) => ensure(s, true))).then(() => undefined),
    // Tout ce qui a été demandé jusqu'ici.
    ready: () => Promise.all([...sets.values()].map((e) => e.ready)).then(() => undefined),
    get quality() { return q.id; },
    // Change la qualité : les matières gardent leur identité, leurs images sont remplacées quand les nouvelles sont prêtes.
    async setQuality(id) { const next = qualityOf(id); if (next === q) return; q = next; round += 1; await Promise.all([...sets.keys()].map((s) => ensure(s))); },
    // Libère les images d'une surface devenue inutile (mur abîmé après la rénovation). Un nouvel appel à get() ou load() la recharge.
    release(surface) { const e = sets.get(surface); if (!e) return; sets.delete(surface); dressAll(surface); for (const t of Object.values(e.maps)) t?.dispose(); },
    // Octets de mémoire vidéo des textures chargées (calcul, pas mesure).
    memory: () => memoryOf([...sets.keys()], q.id),
    errors: () => [...reported],
    dispose() {
      for (const m of everyMaterial()) { for (const t of states.get(m)?.textures ?? []) t.dispose(); m.dispose(); }
      for (const e of sets.values()) for (const t of Object.values(e.maps)) t?.dispose();
      materials.clear(); owned.clear(); sets.clear();
    },
  };
}

// Remplace les UV d'une géométrie par une projection à l'échelle réelle (boîtes, extrusions). Renvoie une géométrie sans index.
export function tileUv(geometry, name, options) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  g.setAttribute('uv', new THREE.BufferAttribute(projectUv(g.attributes.position.array, surfaceOf(name).tile, options), 2));
  return g;
}

// UV d'un CylinderGeometry (parois) : tours entiers autour, mètres réels le long de l'axe. Les fonds gardent un seul carreau.
export function cylinderUv(geometry, name, radius, length) {
  const turns = turnsAround(name, radius); const along = length / surfaceOf(name).tile; const uv = geometry.attributes.uv; const normal = geometry.attributes.normal;
  for (let i = 0; i < uv.count; i += 1) if (Math.abs(normal.getY(i)) < 0.9) uv.setXY(i, uv.getX(i) * turns, uv.getY(i) * along);
  uv.needsUpdate = true;
  return geometry;
}
