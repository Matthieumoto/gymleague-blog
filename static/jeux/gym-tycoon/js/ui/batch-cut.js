// Découpe d'un objet dessiné par les lots (batch.js), pour l'animation de fabrication : tout ce qui dépasse la hauteur donnée n'est pas
// dessiné, et une bande bleue lumineuse marque la couche en cours. La hauteur voyage dans le quatrième canal de la couleur de chaque
// pièce : aucune matière en plus, aucun programme à compiler pendant la partie, et la machine garde ses vraies finitions.
export const CUT = Object.freeze({ off: 1, base: 10, band: 0.16 });      // off : pièce entière ; base + hauteur (m) : pièce coupée
const BLUE = 'vec3( 0.07, 0.26, 1.0 )';

// Three.js ne définit USE_BATCHING_COLOR que dans le programme des points : la hauteur et la coupe passent donc toujours, à 1 hors des lots.
const VERTEX = `
  vCoupe = vec2( 0.0, ${CUT.off.toFixed(1)} );
#ifdef USE_BATCHING_COLOR
  vCoupe = vec2( ( batchingMatrix * vec4( transformed, 1.0 ) ).y, vColor.a );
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
const PARS = '#include <common>\nvarying vec2 vCoupe;';

// Prépare la matière d'un lot. Une matière qui a déjà son propre réglage (usure, salle) le garde : celui-ci passe après.
export function cuttable(material) {
  if (material.userData.coupe) return material; material.userData.coupe = true;
  const before = material.onBeforeCompile; const key = material.customProgramCacheKey();
  material.onBeforeCompile = function onBeforeCompile(shader, renderer) {
    before.call(this, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', PARS).replace('#include <project_vertex>', `#include <project_vertex>${VERTEX}`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', PARS).replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>${DISCARD}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>${GLOW}`);
  };
  material.customProgramCacheKey = () => `${key}|coupe`; material.needsUpdate = true;
  return material;
}
