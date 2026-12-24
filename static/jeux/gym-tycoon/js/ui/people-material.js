// Matières des personnages : peau satinée, tissu mat reteintable, mèches de cheveux découpées nettes.
// orm.webp : rouge = tissu du haut, vert = rugosité, bleu = tissu du bas. La tête occupe la moitié gauche de l'image, le corps la droite.
import * as THREE from 'three';
import { fetchImage } from './insist.js';
import { litAnnex } from './annex-light.js';

const CUT = 0.34;                    // seuil de découpe des mèches
const RELIEF = 0.9;
// Changement de couleur d'un tissu : partagé avec les passants de la rue (street-people.js).
export const RECOLOR = /* glsl */`
uniform vec4 teinteHaut; uniform vec4 teinteBas; uniform vec2 clartes;
// Les plis restent ; sur un tissu clair ils sont adoucis, et rien ne dépasse le blanc d'un vrai tissu.
vec3 reteindre( vec3 tissu, vec4 teinte, float clarte, float part ) {
  float clair = dot( teinte.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ); float plis = pow( max( dot( tissu, vec3( 0.2126, 0.7152, 0.0722 ) ) / clarte, 0.0 ), mix( 1.0, 0.35, smoothstep( 0.02, 0.45, clair ) ) );
  vec3 neuf = teinte.rgb * plis; float haut = max( neuf.r, max( neuf.g, neuf.b ) ); neuf *= min( 1.0, ( 0.6 + ( haut - 0.6 ) * 0.25 ) / max( haut, 1e-3 ) );
  return mix( tissu, neuf, part * teinte.a );
}
`;
const TINT = /* glsl */`
uniform float clin; uniform float muscle; uniform vec3 teintCheveux; uniform vec3 teintPeau; varying vec4 vPaupiere;
${RECOLOR}`;
// Personne collée à l'œil : elle s'efface en pointillé (voile 0 à 1), au lieu de remplir l'écran d'une nuque ou d'une épaule.
const VEIL = /* glsl */`
uniform float voile;
void effacer() { if ( voile > 0.0 && fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) < voile ) discard; }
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

// Relief de la peau : muscle le dose (héros, people-hero.js) ; les plis des vêtements gardent le leur.
const RELIEFS = THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * mix( muscle, 1.0, max( zones.r, zones.b ) );');

// Nuances d'une personne : facteurs [rouge, vert, bleu] pour les cheveux et la peau.
const nuancer = (uniforms) => ({ cheveux, peau } = {}) => { if (cheveux) uniforms.teintCheveux.value.set(...cheveux); if (peau) uniforms.teintPeau.value.set(...peau); };

// clartes : clarté moyenne d'origine des deux tissus (mesurée à la conversion), pour garder les plis en changeant la couleur.
export function bodyMaterial(maps, clartes) {
  const m = new THREE.MeshStandardMaterial({ name: 'gens-corps', map: maps.color, normalMap: maps.normal, roughnessMap: maps.orm, roughness: 1, metalness: 0, side: THREE.DoubleSide, shadowSide: THREE.FrontSide, normalScale: new THREE.Vector2(RELIEF, RELIEF) });
  const uniforms = { teinteHaut: { value: new THREE.Vector4(1, 1, 1, 0) }, teinteBas: { value: new THREE.Vector4(1, 1, 1, 0) }, clartes: { value: new THREE.Vector2(...clartes) }, clin: { value: 0 }, teintCheveux: { value: new THREE.Vector3(1, 1, 1) }, teintPeau: { value: new THREE.Vector3(1, 1, 1) }, voile: { value: 0 }, muscle: { value: 1 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paupiere; varying vec4 vPaupiere;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaupiere = paupiere;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${TINT}${VEIL}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n effacer();')
      .replace('#include <map_fragment>', `#include <map_fragment>
        // Œil fermé : peau prise au-dessus du pli (people-lids.js), ligne de cils au bord.
        float ferme = clin * smoothstep( 0.03, 0.25, vPaupiere.z ); diffuseColor.rgb = mix( diffuseColor.rgb, texture2D( map, vPaupiere.xy, 2.0 ).rgb * mix( 1.0, 0.28, smoothstep( 0.72, 0.98, vPaupiere.w ) ), ferme );
        vec3 zones = texture2D( roughnessMap, vRoughnessMapUv ).rgb;
        { // Tête : cheveux, barbe et sourcils sont mats, la peau est satinée. Chacun sa nuance, d'une personne à l'autre.
          float tete = step( vMapUv.x, 0.5 ); float poil = tete * smoothstep( 0.72, 0.79, zones.g ) * ( 1.0 - ferme ); float nu = ( 1.0 - smoothstep( 0.60, 0.68, zones.g ) ) * ( 1.0 - max( zones.r, zones.b ) ) * step( 0.2, zones.g );
          diffuseColor.rgb *= mix( vec3( 1.0 ), teintCheveux, poil ) * mix( vec3( 1.0 ), teintPeau, nu ); }
        diffuseColor.rgb = reteindre( diffuseColor.rgb, teinteHaut, clartes.x, zones.r );
        diffuseColor.rgb = reteindre( diffuseColor.rgb, teinteBas, clartes.y, zones.b );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix( roughnessFactor, 0.55, ferme );')
      .replace('#include <normal_fragment_maps>', RELIEFS)
      // Tissu, cheveux ras et peau mate : peu de reflet rasant, sinon le dessus du crâne et les épaules virent au gris.
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = mix( 1.0, 0.35, smoothstep( 0.66, 0.8, roughnessFactor ) );')
      .replace('#include <lights_fragment_end>', SKIN); litAnnex(shader);
  };
  m.customProgramCacheKey = () => 'gl-gens'; m.userData.uniforms = uniforms; m.userData.blink = (v) => { uniforms.clin.value = v; }; m.userData.nuance = nuancer(uniforms); m.userData.veil = (v) => { uniforms.voile.value = v; }; m.userData.muscle = (v) => { uniforms.muscle.value = v; }; m.userData.cloth = (v) => { uniforms.clartes.value.x = v; };
  m.userData.tint = (part, color) => { const u = part === 'bas' ? uniforms.teinteBas : uniforms.teinteHaut; if (color === null || color === undefined) { u.value.w = 0; return; } const c = new THREE.Color(color); u.value.set(c.r, c.g, c.b, 1); };
  return m;
}

// Mèches : bords adoucis par les échantillons de l'antialiasing, reflets discrets, même éclairage des deux côtés d'une carte.
// Le mélange garde l'opacité de l'image à 1 : sans lui, la page se verrait à travers le bord des mèches.
// boule : { retrait, clarte }, chevelure en boule (people-data.js) ; ces réglages ne changent pas le programme de rendu.
export function hairMaterial(map, boule = null) {
  const m = new THREE.MeshStandardMaterial({ name: 'gens-cheveux', map, roughness: 0.62, metalness: 0, alphaTest: CUT, side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
  const uniforms = { teintCheveux: { value: new THREE.Vector3(1, 1, 1) }, teintPeau: { value: new THREE.Vector3(1, 1, 1) }, voile: { value: 0 } };
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 teintCheveux;${VEIL}`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n effacer();').replace('#include <map_fragment>', `#include <map_fragment>
        diffuseColor.rgb *= teintCheveux;
        { vec2 pas = fwidth( vMapUv ) * 1024.0; diffuseColor.a = min( 1.0, diffuseColor.a * ( 1.0 + 0.22 * max( 0.0, log2( max( pas.x, pas.y ) ) ) ) ); }`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize( vNormal ); nonPerturbedNormal = normal;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n material.specularF90 = 0.05; material.specularColor *= 0.5;')   // pas de reflet rasant : une carte vue par la tranche virait au gris
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n reflectedLight.directSpecular *= 0.45; reflectedLight.indirectSpecular *= 0.35;'); litAnnex(shader);
  };
  if (boule) { Object.assign(m, { polygonOffset: true, polygonOffsetUnits: boule.retrait, roughness: 1 }); m.color.setScalar(boule.clarte); }
  m.customProgramCacheKey = () => 'gl-gens-cheveux'; m.userData.nuance = nuancer(uniforms); m.userData.veil = (v) => { uniforms.voile.value = v; };
  return m;
}

// Chevelure en boule : chaque mèche prend la lumière comme le crâne à cet endroit, pas comme une bande posée à plat.
export function roundNormals(geometry) {
  geometry.computeBoundingBox(); const middle = geometry.boundingBox.getCenter(new THREE.Vector3()); const { position } = geometry.attributes; const out = new Float32Array(position.count * 3); const v = new THREE.Vector3();
  middle.y = geometry.boundingBox.min.y - 0.02; for (let i = 0; i < position.count; i += 1) v.fromBufferAttribute(position, i).sub(middle).normalize().toArray(out, i * 3); geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3));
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
  const img = await fetchImage(url); const image = shrink(img, width);
  const t = new THREE.Texture(image); t.flipY = false; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (flat) t.format = THREE.RGFormat; t.needsUpdate = true;
  t.userData.bytes = Math.round(image.width * image.height * (flat ? 2 : 4) * 4 / 3);
  return t;
}
