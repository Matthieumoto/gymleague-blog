// Ombres de contact de la salle du jeu : une planche unique, une case par genre de meuble ou de machine, et un seul appel de dessin pour
// toute la salle. Chaque modèle est photographié une fois par-dessous (même calcul que contact.js), à son arrivée ; le déplacer, le
// vendre ou en poser un second ne refait aucune image. Les matières du calcul sont gardées : rien n'est compilé pendant la partie.
import * as THREE from 'three';
import { LIFT, MARGIN, PASSES, TOP, blurMaterial, depthMaterial, sumMaterial } from './contact.js';

const CELL = 256;                    // pixels : côté d'une case
const COLUMNS = 6;                   // cases par ligne de la planche
const MAX = 200;                     // meubles et machines posés en même temps
const TAPS = 4;                      // pas du flou, comme dans contact.js

// Case n° i de la planche, en repère d'image (0 à 1).
export const cellOf = (i, columns = COLUMNS) => { const [x, y] = [i % columns, Math.floor(i / columns)]; return Object.freeze({ x, y, u0: x / columns, u1: (x + 1) / columns, v0: y / columns, v1: (y + 1) / columns }); };

export function createFloorShade(renderer) {
  const side = CELL * COLUMNS; const plain = { generateMipmaps: false, depthBuffer: false };
  const atlas = new THREE.WebGLRenderTarget(side, side, plain); let clean = false; const cells = new Map(); const full = [];
  const [shot, half] = [new THREE.WebGLRenderTarget(CELL, CELL, { generateMipmaps: false }), new THREE.WebGLRenderTarget(CELL, CELL, plain)];
  const depths = PASSES.map((p) => depthMaterial(p.dark)); const blur = blurMaterial(); const sum = sumMaterial();
  const studio = new THREE.Scene(); const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); const sheet = new THREE.Scene().add(quad); const flat = new THREE.Camera(); const color = new THREE.Color();

  const geometry = new THREE.BufferGeometry(); const position = new THREE.BufferAttribute(new Float32Array(MAX * 12), 3).setUsage(THREE.DynamicDrawUsage); const uv = new THREE.BufferAttribute(new Float32Array(MAX * 8), 2).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position); geometry.setAttribute('uv', uv); geometry.setIndex(Array.from({ length: MAX }, (_, i) => [0, 1, 2, 0, 2, 3].map((k) => i * 4 + k)).flat()); geometry.setDrawRange(0, 0);
  const material = new THREE.MeshBasicMaterial({ name: 'ombre-contact', map: atlas.texture, transparent: true, depthWrite: false }); const mesh = new THREE.Mesh(geometry, material); mesh.name = 'ombre-contact'; mesh.renderOrder = 1; mesh.frustumCulled = false;

  const draw = (with_, target) => { quad.material = with_; renderer.setRenderTarget(target); renderer.render(sheet, flat); };
  // object : copie du modèle, hors de la scène et hors des lots, posée à l'origine. Une case pleine sert à toutes ses copies.
  // top : posé sur un meuble, l'ombre est courte et reste sur le plateau.
  function imprint(name, object, { top = false } = {}) { if (cells.has(name) || full.length >= COLUMNS * COLUMNS || !object) return cells.has(name); full.push({ name, top }); cells.set(name, photograph(cellOf(full.length - 1), object, top)); return true; }
  // Carte graphique rendue par le système : toutes les cases sont vides. create(nom) : une copie du modèle, ou null.
  function renew(create) { clean = false; full.forEach(({ name, top }, i) => { const o = create(name); if (o) cells.set(name, photograph(cellOf(i), o, top)); }); }
  function photograph(cell, object, top) {
    const margin = top ? TOP.margin : MARGIN;
    object.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(object); const [w, d] = [box.max.x - box.min.x + margin * 2, box.max.z - box.min.z + margin * 2]; const [cx, cz] = [(box.min.x + box.max.x) / 2, (box.min.z + box.max.z) / 2];
    const before = { target: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), color: renderer.getClearColor(color).clone(), auto: renderer.shadowMap.autoUpdate, tone: renderer.toneMapping, clear: renderer.autoClear };
    renderer.setClearColor(0x000000, 0); renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.NoToneMapping; studio.add(object);
    if (!clean) { clean = true; renderer.setRenderTarget(atlas); renderer.clear(); }
    PASSES.forEach(({ height, blur: wide }, i) => {
      if (top && i === 0) return; const soft = top ? TOP.blur : wide;      // la passe large déborderait dans le vide
      // Vue de dessous, sol vers le haut : x vers la droite, profondeur vers le bas de l'image.
      const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0, height); cam.position.set(cx, 0, cz); cam.up.set(0, 0, 1); cam.lookAt(cx, 1, cz);
      studio.overrideMaterial = depths[i]; renderer.setRenderTarget(shot); renderer.clear(); renderer.render(studio, cam);
      blur.uniforms.map.value = shot.texture; blur.uniforms.step.value.set(soft / w / TAPS, 0); draw(blur, half);
      blur.uniforms.map.value = half.texture; blur.uniforms.step.value.set(0, soft / d / TAPS); draw(blur, shot);
      renderer.autoClear = false; atlas.viewport.set(cell.x * CELL, cell.y * CELL, CELL, CELL); sum.uniforms.map.value = shot.texture; draw(sum, atlas); renderer.autoClear = before.clear;
    });
    atlas.viewport.set(0, 0, side, side); studio.remove(object); renderer.setRenderTarget(before.target); renderer.setClearColor(before.color, before.alpha); renderer.shadowMap.autoUpdate = before.auto; renderer.toneMapping = before.tone;
    return { ...cell, w, d, cx, cz };
  }

  // list : [{ name, matrix }], matrix = place de l'objet dans la scène. Les noms sans case sont passés.
  const p = new THREE.Vector3();
  function set(list) {
    let n = 0; for (const { name, matrix } of list) {
      const c = cells.get(name); if (!c || n >= MAX) continue;
      // L'image est prise par-dessous : sa profondeur est retournée.
      [[-1, 1, c.u0, c.v1], [1, 1, c.u1, c.v1], [1, -1, c.u1, c.v0], [-1, -1, c.u0, c.v0]].forEach(([sx, sz, u, v], k) => { p.set(c.cx + sx * c.w / 2, LIFT, c.cz + sz * c.d / 2).applyMatrix4(matrix); position.setXYZ(n * 4 + k, p.x, p.y, p.z); uv.setXY(n * 4 + k, u, v); });
      n += 1;
    }
    geometry.setDrawRange(0, n * 6); position.needsUpdate = true; uv.needsUpdate = true; return n;
  }
  return {
    mesh, imprint, renew, set, has: (name) => cells.has(name),
    get memory() { return (side * side + 2 * CELL * CELL) * 4; },
    dispose() { for (const x of [atlas, shot, half, ...depths, blur, sum, quad.geometry, geometry, material]) x.dispose(); cells.clear(); },
  };
}
