// Étoffe du drap : coton écru dessiné dans des canvas (aucun fichier externe). Endroit poussiéreux (la poussière suit le
// tissu, point par point), envers propre, ourlet cousu, marques de pliage d'un drap resté longtemps rangé.
import * as THREE from 'three';

const PX = 1024;                    // pixels sur la largeur du drap
const HEM = 0.022;                  // m : largeur de l'ourlet cousu
const COTTON = Object.freeze([240, 235, 224]);
const DUST = Object.freeze([0.7, 0.67, 0.615]);      // teinte multipliée là où la poussière s'est posée
const SHADE = 0.5;                  // part de lumière perdue au fond d'un pli
const TINT = 0xf8f5ee;              // même coton à l'endroit et à l'envers
const WHITE = 0xeef0f5;             // draps de la salle : blanchis, à peine écrus
const NUDGE = -1500;               // le tissu gagne quelques millimètres vers l'œil : une arête vive de l'objet ne le perce pas
const FOLDS = Object.freeze([0.25, 0.5, 0.75]);

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };
function hash(x, y) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// Bruit de valeur lissé : taches, poussière en plaques.
export function patches(x, y) {
  const x0 = Math.floor(x); const y0 = Math.floor(y); const fx = smooth(0, 1, x - x0); const fy = smooth(0, 1, y - y0);
  const a = hash(x0, y0); const b = hash(x0 + 1, y0); const c = hash(x0, y0 + 1); const d = hash(x0 + 1, y0 + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c, srgb) { const t = new THREE.CanvasTexture(c); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }

// Relief et couleur d'un drap de width × depth mètres : fils, ourlet surpiqué, plis de rangement.
function paint(width, depth) {
  const W = PX; const H = Math.round((PX * depth) / width); const m = width / W;
  const [cc, cg] = canvas(W, H); const [bc, bg] = canvas(W, H); const col = cg.createImageData(W, H); const bmp = bg.createImageData(W, H);
  const warp = Float32Array.from({ length: W }, (_, x) => hash(x, 7)); const weft = Float32Array.from({ length: H }, (_, y) => hash(11, y));
  for (let y = 0, o = 0; y < H; y += 1) for (let x = 0; x < W; x += 1, o += 4) {
    const edge = Math.min(x, W - 1 - x, y, H - 1 - y) * m;
    const thread = warp[x] * 0.5 + weft[y] * 0.5; const grain = hash(x, y);
    const age = patches(x * m * 3.1, y * m * 3.1) * 0.6 + patches(x * m * 9, y * m * 9 + 40) * 0.4;
    let crease = 0; for (const f of FOLDS) crease = Math.max(crease, 1 - Math.min(1, Math.abs(x / W - f) * width / 0.005), 1 - Math.min(1, Math.abs(y / H - f) * depth / 0.005));
    const inHem = edge < HEM; const seam = Math.abs(edge - HEM) < 0.0022; const stitch = seam && Math.floor((x + y) * m / 0.0035) % 2 === 0;
    const light = 0.965 + thread * 0.03 + grain * 0.012 - age * 0.05 - crease * 0.02 - (seam ? 0.06 : 0) + (stitch ? 0.05 : 0);
    col.data[o] = COTTON[0] * light; col.data[o + 1] = COTTON[1] * (light - age * 0.008); col.data[o + 2] = COTTON[2] * (light - age * 0.03); col.data[o + 3] = 255;
    const h = 120 + thread * 26 + grain * 16 + (inHem ? 45 : 0) - (seam ? 60 : 0) + (stitch ? 45 : 0) + crease * 40;
    bmp.data[o] = h; bmp.data[o + 1] = h; bmp.data[o + 2] = h; bmp.data[o + 3] = 255;
  }
  cg.putImageData(col, 0, 0); bg.putImageData(bmp, 0, 0);
  return { map: texture(cc, true), bump: texture(bc, false) };
}

// Le fond des plis reçoit moins de lumière (attribut cavity de la surface, de signe inverse vu de l'envers). dust : part de la
// poussière posée (couleur par point, endroit seulement) encore là, de 1 à 0. fade : part du drap encore visible, de 1 à 0 (animations réduites) ;
// il s'efface par points, dans le même programme : une matière rendue transparente se recompilerait en pleine partie.
const GRAIN = 'fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) )';
function shadeFolds(material, dust, fade) {
  material.userData.dust = dust; material.userData.fade = fade;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.drapDust = dust; shader.uniforms.drapReste = fade;
    shader.vertexShader = `attribute float cavity;\nvarying float vCavity;\n${shader.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCavity = cavity;');
    shader.fragmentShader = `varying float vCavity;\nuniform float drapDust;\nuniform float drapReste;\n${shader.fragmentShader}`.replace('#include <color_fragment>', `if (drapReste < 1.0 && ${GRAIN} >= drapReste) discard;
diffuseColor.rgb *= mix(vec3(1.0), vColor.rgb, gl_FrontFacing ? drapDust : 0.0);
diffuseColor.rgb *= 1.0 - ${SHADE.toFixed(2)} * smoothstep(0.0, 1.0, gl_FrontFacing ? vCavity : -vCavity);`);
  };
  material.customProgramCacheKey = () => 'drap';
  return material;
}

// Images d'étoffe partagées par plusieurs draps : répétées en miroir, leurs bords cousus passent pour des lés assemblés.
export function createClothImages(width, depth) {
  const images = paint(width, depth); for (const t of Object.values(images)) { t.wrapS = THREE.MirroredRepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; }
  return { ...images, dispose() { images.map.dispose(); images.bump.dispose(); } };
}

// Une seule matière pour les deux faces (un seul programme à compiler). setDust(k) : poussière restante sur l'endroit. images : étoffe
// partagée (createClothImages), que ce drap ne rend pas à la carte graphique.
export function createFabric(width, depth, images = null) {
  const { map, bump } = images ?? paint(width, depth); const dust = { value: 1 }; const fade = { value: 1 };
  const material = shadeFolds(new THREE.MeshStandardMaterial({ map, color: images ? WHITE : TINT, bumpMap: bump, bumpScale: images ? 0.55 : 0.9, roughness: 0.97, metalness: 0, vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: NUDGE }), dust, fade);
  return {
    material,
    setDust(k) { dust.value = k; },
    setOpacity(a) { fade.value = a; },
    dispose() { material.dispose(); if (!images) { map.dispose(); bump.dispose(); } },
  };
}

// Poussière posée sur le drapé de départ : ce qui regarde le plafond en a pris, par plaques. Écrit une couleur par point.
export function dustColors(surface, width, depth, out = new Float32Array(surface.count * 3)) {
  for (let i = 0; i < surface.count; i += 1) {
    const u = surface.uv[i * 2] * width; const v = surface.uv[i * 2 + 1] * depth;
    const up = smooth(0.35, 0.95, surface.normal[i * 3 + 1]);
    const k = up * (0.45 + 0.55 * patches(u * 7, v * 7)) * (0.75 + 0.25 * patches(u * 31, v * 31)) + 0.06 * patches(u * 13 + 9, v * 13);
    for (let c = 0; c < 3; c += 1) out[i * 3 + c] = 1 - (1 - DUST[c]) * clamp01(k);
  }
  return out;
}
