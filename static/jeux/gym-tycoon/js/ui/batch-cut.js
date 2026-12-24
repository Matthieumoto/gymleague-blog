// Découpe d'un objet dessiné par les lots (batch.js), pour l'animation de fabrication : tout ce qui dépasse la hauteur donnée n'est pas
// dessiné, et une bande bleue lumineuse marque la couche en cours. La hauteur voyage dans le quatrième canal de la couleur de chaque
// pièce : aucune matière en plus, aucun programme à compiler pendant la partie, et la machine garde ses vraies finitions.
// Le même canal porte la saleté d'une machine, de 1 (propre) à 0,1 (très sale) : poussière et traces dans la matière elle-même. WIPE : ce
// que le chiffon a déjà nettoyé, un petit volume calé sur chaque machine entamée (dirt-items.js), partagé par toutes les matières.
import * as THREE from 'three';
import { litAnnex } from './annex-light.js';

export const CUT = Object.freeze({ off: 1, base: 10, band: 0.16, dirt: 0.9 });      // off : pièce entière ; base + hauteur (m) : pièce coupée ; dirt : part du canal prise par la saleté
const FAR = new THREE.Matrix4().makeTranslation(-9, -9, -9);
export const WIPE_SLOTS = 4;           // machines entamées montrées à la fois
const each = (f) => Array.from({ length: WIPE_SLOTS }, f);
// uEssuie : volumes empilés ; uEssuieDe : du monde à chaque volume ; uEssuieEclat : reflet de la pièce finie, de 1 (il part) à 0 (rien).
export const WIPE = Object.freeze({ uEssuie: { value: null }, uEssuieDe: { value: each(() => FAR.clone()) }, uEssuieEclat: { value: each(() => 0) } });
export function clearWipe(k) { WIPE.uEssuieDe.value[k].copy(FAR); }
{ const none = new THREE.Data3DTexture(new Uint8Array(2), 1, 1, 1); none.format = THREE.RGFormat; none.unpackAlignment = 1; none.needsUpdate = true; WIPE.uEssuie.value = none; }
const BLUE = 'vec3( 0.07, 0.26, 1.0 )';

// Three.js ne définit USE_BATCHING_COLOR que dans le programme des points : la hauteur et la coupe passent donc toujours, à 1 hors des lots.
const VERTEX = `
  vLieu = transformed; vCoupe = vec2( 0.0, ${CUT.off.toFixed(1)} );
#ifdef USE_BATCHING_COLOR
  vLieu = ( batchingMatrix * vec4( transformed, 1.0 ) ).xyz; vCoupe = vec2( vLieu.y, vColor.a );
#endif`;
const IS_CUT = `vCoupe.y > ${(CUT.base / 2).toFixed(1)}`;
const DISCARD = `
  if ( ${IS_CUT} && vCoupe.x > vCoupe.y - ${CUT.base.toFixed(1)} ) discard;`;
// Bande : fines couches horizontales, comme une impression, plus vives vers le haut.
const GLOW = `
  if ( ${IS_CUT} ) {
    float reste = clamp( 1.0 - ( vCoupe.y - ${CUT.base.toFixed(1)} - vCoupe.x ) / ${CUT.band.toFixed(2)}, 0.0, 1.0 );
    float couche = 0.75 + 0.25 * sin( vCoupe.x * 420.0 );
    diffuseColor.rgb = mix( diffuseColor.rgb, ${BLUE}, 0.85 * smoothstep( 0.0, 0.25, reste ) );
    totalEmissiveRadiance += ${BLUE} * couche * ( 0.55 * smoothstep( 0.0, 0.2, reste ) + 0.9 * reste * reste );
  }`;
// Saleté d'usage : voile gris plus épais sur le dessus, craie en taches et traces de doigts. Rien n'est calculé sur une machine propre.
const DIRT = /* glsl */`
  float eclatPiece = 0.0;
  if ( vCoupe.y < 0.999 ) {
    float sale = ( 1.0 - vCoupe.y ) / ${CUT.dirt.toFixed(1)};
    for ( int i = 0; i < ${WIPE_SLOTS}; i ++ ) {
      vec3 essuie = ( uEssuieDe[ i ] * vec4( vLieu, 1.0 ) ).xyz; if ( any( lessThan( essuie, vec3( 0.0 ) ) ) || any( greaterThan( essuie, vec3( 1.0 ) ) ) ) continue;
      vec2 fait = texture( uEssuie, vec3( essuie.xy, ( float( i ) + clamp( essuie.z, 0.016, 0.984 ) ) / ${WIPE_SLOTS}.0 ) ).rg; sale *= 1.0 - smoothstep( 0.2, 0.75, fait.r );
      // Reflet qui traverse la pièce finie : une bande de lumière, la couleur de la pièce ne change pas.
      float raie = ( dot( essuie, vec3( 0.4, 0.3, 0.3 ) ) - mix( 0.95, 0.05, uEssuieEclat[ i ] ) ) / 0.06; eclatPiece = max( eclatPiece, fait.g * step( 0.001, uEssuieEclat[ i ] ) * exp( - raie * raie ) );
    }
    if ( sale > 0.003 ) {
      vec3 face = abs( normalize( cross( dFdx( vLieu ), dFdy( vLieu ) ) ) ); vec2 plan = face.y > 0.6 ? vLieu.xz : face.x > face.z ? vLieu.zy : vLieu.xy;
      // Une séance se voit déjà : dès 5 % de saleté (data/renov.js DIRT_CLEAN), traces de mains et cernes de sueur séchée, plus que la poussière.
      float usage = smoothstep( 0.02, 0.07, sale ); float sueur = abs( salN( plan * 6.5 + 17.0 ) - 0.52 ); float cerne = usage * ( 1.0 - smoothstep( 0.012, 0.05, sueur ) ) * ( 0.4 + 0.6 * salN( plan * 2.3 ) ); float paume = usage * smoothstep( 0.56, 0.74, salN( plan * vec2( 12.0, 9.0 ) + 7.0 ) ) * ( 0.45 + 0.55 * salN( plan * 90.0 ) ); sale += 0.17 * usage * ( 1.0 - sale );
      float gros = salN( plan * vec2( 5.0, 7.0 ) ) * 0.5 + salN( plan * 19.0 + 5.0 ) * 0.3 + salN( plan * 53.0 ) * 0.2; float fin = salN( plan * 240.0 ); float craie = smoothstep( 0.6, 0.85, salN( plan * 9.0 + 31.0 ) * 0.65 + salN( plan * 37.0 ) * 0.35 );
      float k = smoothstep( 0.12, 0.95, sale * ( 0.36 + 0.42 * face.y + 0.72 * gros ) ) * ( 0.17 + 0.33 * face.y + 0.1 * fin ) + 0.2 * craie * sale * ( 0.35 + 0.65 * face.y ) + ( 0.17 * cerne + 0.15 * paume ) * ( 0.45 + 0.55 * face.y );
      k = clamp( k, 0.0, 0.7 ); diffuseColor.rgb = mix( diffuseColor.rgb, mix( vec3( 0.27, 0.25, 0.218 ), vec3( 0.40, 0.385, 0.36 ), craie ) * ( 0.86 + 0.28 * fin ), k ); roughnessFactor = mix( roughnessFactor, 0.95, min( 1.0, k * 1.8 ) ); metalnessFactor *= 1.0 - k;
    }
  }
#include <normal_fragment_begin>`;
const NOISE = /* glsl */`
float salH( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p *= 17.0; return fract( p.x * p.y * ( p.x + p.y ) ); }
float salN( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( salH( i ), salH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( salH( i + vec2( 0.0, 1.0 ) ), salH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
const PARS = '#include <common>\nvarying vec2 vCoupe; varying vec3 vLieu;';
const READ = `${PARS} uniform sampler3D uEssuie; uniform mat4 uEssuieDe[ ${WIPE_SLOTS} ]; uniform float uEssuieEclat[ ${WIPE_SLOTS} ];${NOISE}`;

// Prépare la matière d'un lot. Une matière qui a déjà son propre réglage (usure, salle) le garde : celui-ci passe après.
export function cuttable(material) {
  if (material.userData.coupe) return material; material.userData.coupe = true;
  const before = material.onBeforeCompile; const key = material.customProgramCacheKey();
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    before.call(this, shader, renderer); litAnnex(shader); if (shader.uniforms) Object.assign(shader.uniforms, WIPE);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', PARS).replace('#include <project_vertex>', `#include <project_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', READ).replace('#include <normal_fragment_begin>', DIRT).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${DISCARD}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${GLOW}\n  totalEmissiveRadiance += vec3( 1.0, 0.93, 0.78 ) * eclatPiece * 0.5;`);
  };
  material.customProgramCacheKey = () => `${key}|coupe`; material.needsUpdate = true;
  return material;
}
