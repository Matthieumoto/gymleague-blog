// Usure des matières peintes : la peinture saute sur les arêtes, la fonte se polit là où on la touche. Rien n'est dessiné d'avance :
// la courbure est lue sur la géométrie, pixel par pixel, et un bruit à l'échelle réelle casse le trait. Tout objet aux arêtes
// arrondies en profite sans réglage ; une boîte à arêtes vives reste neuve.
// Attribut facultatif « usure » (0 à 1 par sommet) : zone polie par les mains, par exemple le dessus d'une anse. Absent, il vaut 0.
import * as THREE from 'three';

const BARE_ROUGH = 0.36;

const NOISE = `
  varying float vUsure;
  float wearHash( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p *= 17.0; return fract( p.x * p.y * ( p.x + p.y ) ); }
  float wearNoise( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
    return mix( mix( wearHash( i ), wearHash( i + vec2( 1.0, 0.0 ) ), f.x ), mix( wearHash( i + vec2( 0.0, 1.0 ) ), wearHash( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  void main() {`;

// Courbure moyenne (positive sur une arête saillante) = variation de la normale par mètre, d'après les écarts entre pixels voisins.
const fragment = ({ from, to, cover, soft, bare }, tile) => `#include <metalnessmap_fragment>
  {
    vec3 n0 = normalize( vNormal ); vec3 px = - dFdx( vViewPosition ); vec3 py = - dFdy( vViewPosition ); vec3 nx = dFdx( n0 ); vec3 ny = dFdy( n0 );
    float e = dot( px, px ); float f = dot( px, py ); float g = dot( py, py );
    float bend = ( dot( nx, px ) * g - ( dot( nx, py ) + dot( ny, px ) ) * f + dot( ny, py ) * e ) / max( e * g - f * f, 1e-20 );
    float edge = max( smoothstep( ${from.toFixed(1)}, ${to.toFixed(1)}, bend ), vUsure );
    #ifdef USE_MAP
      vec2 at = vMapUv * ${tile.toFixed(3)};
      float patchy = 0.45 * wearNoise( at * 17.0 ) + 0.35 * wearNoise( at * 95.0 + 7.3 ) + 0.2 * wearNoise( at * 420.0 );
    #else
      float patchy = 0.5;
    #endif
    float blur = ${(soft * 0.5 + 0.02).toFixed(3)} + min( sqrt( max( e, g ) ) * 30.0, 0.3 );   // de loin, les éclats se fondent
    float worn = edge * smoothstep( ${(1 - cover).toFixed(3)} - blur, ${(1 - cover).toFixed(3)} + blur, patchy );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( ${new THREE.Color(bare).toArray().map((v) => v.toFixed(4)).join(', ')} ), worn );
    roughnessFactor = mix( roughnessFactor, ${BARE_ROUGH.toFixed(2)}, worn ); metalnessFactor = mix( metalnessFactor, 1.0, worn );
  }`;

// settings : fiche wear de la surface ; tile : mètres par carreau.
export function addWear(material, settings, tile) {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float usure; varying float vUsure;\nvoid main() {\n  vUsure = usure;');
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', NOISE).replace('#include <metalnessmap_fragment>', fragment(settings, tile));
  };
  const key = `gl-usure-${Object.values(settings).join('-')}-${tile}`; material.customProgramCacheKey = () => key;
  return material;
}
