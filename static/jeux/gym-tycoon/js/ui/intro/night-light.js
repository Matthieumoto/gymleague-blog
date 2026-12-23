// Lumière de la rue, la nuit, sur ce qui bouge : les deux garçons et le bonnet. Aucune lampe de la scène n'éclaire la rue : chaque lampadaire est
// calculé ici, avec le ciel, le pavé qui renvoie un peu de lumière, et les vitrines. Repère de la rue (ui/street-shader.js).
import * as THREE from 'three';
import { GLSL } from '../street-shader.js';

export const LAMPS = 5;               // nos trois lampadaires et les deux lanternes d'en face
const FAR_LAMP = new THREE.Vector3(0, 40, 80);
// lamps : [x, y, z] de rue.glb. Un tableau de taille fixe : le programme de rendu ne change jamais.
export const lampUniform = (lamps) => ({ value: Array.from({ length: LAMPS }, (_, i) => (lamps[i] ? new THREE.Vector3(...lamps[i]) : FAR_LAMP.clone())) });

// night( normale, vers l'œil, point, tissu, jour ) : lumière reçue ; jour : part de la lumière diffuse qui arrive là (l'intérieur d'une capuche en a peu).
// relief( … ) : normale retouchée par une image de relief, sans tangentes.
export const NIGHT_GLSL = `
  uniform vec3 uLampsAt[ ${LAMPS} ];
  ${GLSL.COMMON}
  vec3 night( vec3 n, vec3 v, vec3 p, float fuzz, float open ) {
    float low = clamp( p.y / 0.5, 0.35, 1.0 ); vec3 e = uSky * ( 0.75 + 0.55 * n.y ) * low + uShops * 0.075 * ( 0.5 + 0.5 * n.z ) + uLamps * ( 0.048 + 0.10 * max( -n.y, 0.0 ) + 0.03 * n.y ); e *= open;
    float edge = pow( 1.0 - clamp( dot( n, v ), 0.0, 1.0 ), 2.2 );
    for ( int i = 0; i < ${LAMPS}; i ++ ) { vec3 to = uLampsAt[ i ] - p; float d2 = dot( to, to ); vec3 l = to / sqrt( d2 ); float wrap = clamp( ( dot( n, l ) + 0.12 ) / 1.12, 0.0, 1.0 ); float glance = edge * smoothstep( -0.45, 0.45, dot( n, l ) ) * ( 0.35 + 4.2 * smoothstep( 0.0, 0.9, dot( -v, l ) ) ); e += uLamps * ( wrap + fuzz * glance ) * 12.0 / ( 4.0 + d2 ); }
    return e;
  }
  // Repère du relief tiré de l'image elle-même : la géométrie des corps n'a pas de tangentes.
  vec3 relief( vec3 n, vec3 p, vec2 uv, vec2 bump ) {
    vec3 px = dFdx( p ); vec3 py = dFdy( p ); vec2 ux = dFdx( uv ); vec2 uy = dFdy( uv ); vec3 t = cross( py, n ) * ux.x + cross( n, px ) * uy.x; vec3 b = cross( py, n ) * ux.y + cross( n, px ) * uy.y; float k = max( dot( t, t ), dot( b, b ) ); if ( k <= 0.0 ) return n;
    float s = inversesqrt( k ); return normalize( ( t * s ) * bump.x + ( b * s ) * bump.y + n * sqrt( max( 0.05, 1.0 - dot( bump, bump ) ) ) );
  }
`;
export const FINISH_GLSL = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>`;
