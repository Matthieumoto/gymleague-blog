// Matières des personnages : peau satinée, tissu mat reteintable, mèches de cheveux découpées nettes.
// orm.webp : rouge = tissu du haut, vert = rugosité, bleu = tissu du bas. La tête occupe la moitié gauche de l'image, le corps la droite.
import * as THREE from 'three';

const CUT = 0.34;                    // seuil de découpe des mèches
const RELIEF = 0.9;
const TINT = /* glsl */`
uniform vec4 teinteHaut; uniform vec4 teinteBas; uniform vec2 clartes; uniform float clin; varying vec4 vPaupiere;
// Les plis restent ; sur un tissu clair ils sont adoucis, et rien ne dépasse le blanc d'un vrai tissu.
vec3 reteindre( vec3 tissu, vec4 teinte, float clarte, float part ) {
  float clair = dot( teinte.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); float plis = pow( max( dot( tissu, vec3( 0.2126, 0.7152, 0.0722 ) ) / clarte, 0.0 ), mix( 1.0, 0.35, smoothstep( 0.02, 0.45, clair ) ) );
  vec3 neuf = teinte.rgb * plis; float haut = max( neuf.r, max( neuf.g, neuf.b ) ); neuf *= min( 1.0, ( 0.6 + ( haut - 0.6 ) * 0.25 ) / max( haut, 1e-3 ) );
  return mix( tissu, neuf, part * teinte.a );
}
`;
// Peau : un peu de lumière traverse, la limite de l'ombre rougit au lieu de virer au gris.
const SKIN = /* glsl */`
#include <lights_fragment_end>
{
  float chair = ( 1.0 - smoothstep( 0.60, 0.68, roughnessFactor ) ) * ( 1.0 - max( zones.r, zones.b ) ) * step( 0.2, roughnessFactor );
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 0.085, 0.022, 0.012 ) * chair * ( 0.4 + 0.6 * dot( reflectedLight.indirectDiffuse, vec3( 0.333 ) ) );
  reflectedLight.indirectSpecular *= mix( 0.5, 1.0, step( roughnessFactor, 0.2 ) );   // le corps se cache une partie de la pièce ; l'œil garde son éclat
}
`;

// clartes : clarté moyenne d'origine des deux tissus (mesurée à la conversion), pour garder les plis en changeant la couleur.
export function bodyMaterial(maps, clartes) {
  const m = new THREE.MeshStandardMaterial({ name: 'gens-corps', map: maps.color, normalMap: maps.normal, roughnessMap: maps.orm, roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, normalScale: new THREE.Vector2(RELIEF, RELIEF) });
  const uniforms = { teinteHaut: { value: new THREE.Vector4(1, 1, 1, 0) }, teinteBas: { value: new THREE.Vector4(1, 1, 1, 0) }, clartes: { value: new THREE.Vector2(...clartes) }, clin: { value: 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paupiere; varying vec4 vPaupiere;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaupiere = paupiere;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${TINT}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Œil fermé : peau prise au-dessus du pli (people-lids.js), ligne de cils au bord.
        float ferme = clin * smoothstep( 0.03, 0.25, vPaupiere.z ); diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( map, vPaupiere.xy, 2.0 ).rgb * mix( 1.0, 0.28, smoothstep( 0.72, 0.98, vPaupiere.w ) ), ferme );
        vec3 zones = texture2D( roughnessMap, vRoughnessMapUv ).rgb;
        diffuseColor.rgb = reteindre( diffuseColor.rgb, teinteHaut, clartes.x, zones.r );
        diffuseColor.rgb = reteindre( diffuseColor.rgb, teinteBas, clartes.y, zones.b );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.55, ferme );')
      // Tissu, cheveux ras et peau mate : peu de reflet rasant, sinon le dessus du crâne et les épaules virent au gris.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = mix( 1.0, 0.35, smoothstep( 0.66, 0.8, roughnessFactor ) );')
      .replace('#include <lights_fragment_end>', SKIN);
  };
  m.customProgramCacheKey = () => 'gl-gens'; m.userData.blink = (v) => { uniforms.clin.value = v; };
  m.userData.tint = (part, color) => { const u = part === 'bas' ? uniforms.teinteBas : uniforms.teinteHaut; if (color === null || color === undefined) { u.value.w = 0; return; } const c = new THREE.Color(color); u.value.set(c.r, c.g, c.b, 1); };
  return m;
}

// Mèches : bords adoucis par les échantillons de l'antialiasing, reflets discrets, même éclairage des deux côtés d'une carte.
// Le mélange garde l'opacité de l'image à 1 : sans lui, la page se verrait à travers le bord des mèches.
export function hairMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ name: 'gens-cheveux', map, roughness: 0.62, metalness: 0, alphaTest: CUT, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
        { vec2 pas = fwidth( vMapUv ) * 1024.0; diffuseColor.a = min( 1.0, diffuseColor.a * ( 1.0 + 0.22 * max( 0.0, log2( max( pas.x, pas.y ) ) ) ) ); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal ); nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = 0.05; material.specularColor *= 0.5;')   // pas de reflet rasant : une carte vue par la tranche virait au gris
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.45; reflectedLight.indirectSpecular *= 0.35;');
  };
  m.customProgramCacheKey = () => 'gl-gens-cheveux';
  return m;
}

// Réduit une image pour les qualités moyenne et basse.
function shrink(img, width) {
  if (!width || img.naturalWidth <= width) return img;
  const c = document.createElement('canvas'); c.width = width; c.height = Math.round((img.naturalHeight * width) / img.naturalWidth);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

// width : largeur maximale ; flat : relief sur deux canaux (Three.js retrouve le troisième), moitié moins de mémoire.
export async function loadMap(url, { srgb = false, flat = false, width = 0, anisotropy = 4 } = {}) {
  const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); const image = shrink(img, width);
  const t = new THREE.Texture(image); t.flipY = false; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (flat) t.format = THREE.RGFormat; t.needsUpdate = true;
  t.userData.bytes = Math.round(image.width * image.height * (flat ? 2 : 4) * 4 / 3);
  return t;
}
