// Murs et plafond de la salle abandonnée : auréoles d'une vieille fuite au plafond, coulures sous le plafond, voile gris plus épais au pied des
// murs, rectangles clairs là où pendaient des affiches. Dans la matière des pans elle-même (room-surfaces.js) : aucun objet, aucune image, aucun
// appel de dessin. Rien à nettoyer ici : tout pâlit à mesure que la salle se nettoie, et disparaît avec la dernière zone. Bureau et réserve restent
// tels quels. uCrasse = 0 : rien n'est calculé.
import * as THREE from 'three';

const EDGE = 0.03;                   // m : du côté salle de la cloison
const LEAST = 0.4;                   // ce qui reste tant qu'une zone est sale : la dernière se voit
const RATE = 1.4; const STILL_RATE = 30; const NEAR = 0.004;      // 1/s ; en dessous, la valeur est atteinte
// Affiches décrochées, sur le mur de droite : [z du bord, largeur, bas, hauteur] (m).
const POSTERS = Object.freeze([[5.35, 0.62, 1.3, 0.88], [6.2, 0.44, 1.42, 0.62], [2.5, 0.84, 1.25, 1.19]]);
const n = (v) => v.toFixed(3);

const PARS = /* glsl */`
varying vec3 vPan; varying vec3 vFace; uniform float uCrasse; uniform vec4 uPans;
float crH( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p *= 17.0; return fract( p.x * p.y * ( p.x + p.y ) ); }
float crN( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( crH( i ), crH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( crH( i + vec2( 0.0, 1.0 ) ), crH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
// Plafond : dalles ternies une à une, puis l'eau d'une fuite, séchée en plusieurs fois (deux cernes bruns).
vec3 crassePlafond( vec2 p ) {
  float dalle = crH( floor( p / 0.6 ) * 1.7 + 3.0 ); vec3 c = vec3( 1.0 - 0.05 - 0.17 * smoothstep( 0.5, 1.0, dalle ) );
  vec2 q = p / 2.3; vec2 case2 = floor( q ); float la = crH( case2 + 7.3 );
  if ( la > 0.42 ) {
    vec2 o = vec2( 0.36 + 0.28 * crH( case2 + 1.9 ), 0.36 + 0.28 * crH( case2 + 4.1 ) ); float d = length( q - case2 - o ) / ( 0.13 + 0.14 * crH( case2 + 9.7 ) );
    d += ( crN( p * 3.1 ) - 0.5 ) * 0.55 + ( crN( p * 10.0 ) - 0.5 ) * 0.2; float cerne = ( d - 0.95 ) / 0.075; float vieux = ( d - 0.6 ) / 0.06;
    float tache = 0.34 * ( 1.0 - smoothstep( 0.8, 1.02, d ) ) + 0.62 * exp( - cerne * cerne ) + 0.34 * exp( - vieux * vieux ); c *= mix( vec3( 1.0 ), vec3( 0.66, 0.47, 0.25 ), min( 1.0, tache ) );
  }
  return c;
}
// Mur : s le long du mur, y la hauteur.
vec3 crasseMur( float s, float y, float affiche ) {
  float filet = crN( vec2( s * 6.5, y * 0.21 + 11.0 ) ) * 0.62 + crN( vec2( s * 24.0, y * 0.5 ) ) * 0.38; float long2 = 0.5 + 2.4 * crN( vec2( s * 1.3, 5.0 ) );
  float coule = smoothstep( 0.47, 0.8, filet ) * smoothstep( uPans.z - long2, uPans.z, y ); float nuage = crN( vec2( s, y ) * 0.7 + 3.0 ) * 0.6 + crN( vec2( s, y ) * 2.9 ) * 0.4;
  float pied = exp( - y / 0.42 ) * ( 0.45 + 0.55 * crN( vec2( s * 4.0, y * 7.0 ) ) ); float voile = ( 0.16 + 0.3 * nuage * nuage + 0.4 * pied ) * ( 1.0 - 0.85 * affiche );
  return mix( vec3( 1.0 ), vec3( 0.56, 0.51, 0.42 ), min( 0.9, voile + 0.6 * coule * ( 1.0 - 0.6 * affiche ) ) );
}`;
const POSTER = POSTERS.map(([z, w, y, h]) => `affiche = max( affiche, step( ${n(z)}, lieuPan.y ) * step( lieuPan.y, ${n(z + w)} ) * step( ${n(y)}, vPan.y ) * step( vPan.y, ${n(y + h)} ) );`).join(' ');
// Un point à 5 cm devant la face dit de quel côté de la cloison on est. uPans : largeur et profondeur de l'aile fermée, hauteur, largeur de la salle.
const GRIME = /* glsl */`#include <color_fragment>
if ( uCrasse > 0.0 ) {
  vec2 lieuPan = vec2( vPan.x + vFace.x * 0.05, - vPan.z - vFace.z * 0.05 );
  if ( lieuPan.x > uPans.x || lieuPan.y > uPans.y ) {
    float affiche = 0.0; if ( vFace.x < -0.5 && vPan.x > uPans.w - 0.1 ) { ${POSTER} }
    vec3 terni = abs( vFace.y ) > 0.5 ? crassePlafond( lieuPan ) : crasseMur( abs( vFace.x ) > 0.5 ? lieuPan.y : lieuPan.x, vPan.y, affiche ); diffuseColor.rgb *= mix( vec3( 1.0 ), terni, uCrasse );
  }
}`;

// plan : plan du local ; still() : animations réduites. Renvoie { dress(shader), aim(part), update(dt), hold(valeur) }.
export function createWallGrime(plan, { still = () => false } = {}) {
  const shut = plan.rooms.find((r) => r.id === 'reserve'); let goal = 0;
  const uniforms = { uCrasse: { value: 0 }, uPans: { value: new THREE.Vector4(shut.x1 + EDGE, shut.z1 + EDGE, plan.room.h, plan.room.w) } };
  return {
    uniforms,
    // Branche la crasse dans la matière d'un mur ou du plafond : même programme pour tous.
    dress(shader) {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPan; varying vec3 vFace;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPan = position; vFace = normal;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${PARS}`).replace('#include <color_fragment>', GRIME);
    },
    // left : part des zones qui restent à nettoyer, de 0 à 1. now : sans fondu (chargement).
    aim(left, { now = false } = {}) { goal = left > 0 ? LEAST + (1 - LEAST) * Math.min(1, left) : 0; if (now) uniforms.uCrasse.value = goal; },
    update(dt) { const u = uniforms.uCrasse; if (u.value === goal) return; u.value += (goal - u.value) * Math.min(1, dt * (still() ? STILL_RATE : RATE)); if (Math.abs(goal - u.value) < NEAR) u.value = goal; },
    // Montre une valeur le temps d'une photo ; renvoie de quoi revenir.
    hold(value) { const was = uniforms.uCrasse.value; uniforms.uCrasse.value = value; return () => { uniforms.uCrasse.value = was; }; },
  };
}
