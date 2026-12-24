// Lumière des machines et des gens dans une parcelle : les lampes de la salle n'y arrivent presque pas, et leur nombre ne change jamais. Leur matière reçoit donc
// un gain, nul dans la salle d'origine. Réglage partagé, posé par ui/room.js ; le programme est le même avec ou sans parcelle.
export const ANNEX = Object.freeze({ uAnnexe: { value: 0 } });
export const ANNEX_GAIN = 0.75;
export function litAnnex(shader) {
  if (shader.uniforms) Object.assign(shader.uniforms, ANNEX);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAnnexe;').replace('#include <aomap_fragment>', `{
    vec3 lieuA = cameraPosition - vViewPosition * mat3( viewMatrix ); float gainA = 1.0 + uAnnexe * max( smoothstep( 12.0, 16.0, lieuA.x ), smoothstep( 10.0, 12.0, - lieuA.z ) );
    reflectedLight.directDiffuse *= gainA; reflectedLight.indirectDiffuse *= gainA; }
#include <aomap_fragment>`);
}
