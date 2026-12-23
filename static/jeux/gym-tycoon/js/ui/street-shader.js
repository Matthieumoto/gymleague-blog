// Programme de rendu de la rue. Aucune lampe de la scène : quatre éclairages précalculés (ciel, soleil, lampadaires, vitrines), pesés
// par l'heure. Une seule matière pour toute la rue ; les reflets des vitres et des carrosseries sont calculés sur un couloir de façades.
// Repère de la rue : z vers les façades d'en face, y = 0 au niveau du sol de la salle. Genres : tools/blender/rue_commun.py.

import { GLASS_GLSL } from './street-glass.js';

export const STREET_WIDTH = 12;

// Décodages, hasard, ciel et couloir de façades vus dans un reflet. p, r : point et direction dans le repère de la rue.
const COMMON = `
  uniform vec3 uSky; uniform vec3 uSun; uniform vec3 uLamps; uniform vec3 uShops; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uHaze; uniform vec3 uGain; uniform float uDensity; uniform float uLit; uniform float uGlow; uniform float uDusk; uniform vec3 uEye;
  float hash( float n ) { return fract( sin( n * 91.345 + 47.853 ) * 47453.5453 ); }
  float hash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
  vec3 skyOf( vec3 r ) { float h = max( r.y, 0.0 ); return mix( uHorizon, uZenith, pow( h, 0.55 ) ) * ( 1.0 + 0.5 * max( 0.0, r.x ) * ( 1.0 - h ) ); }
  vec3 corridor( vec3 p, vec3 r, float blur ) {
    if ( r.y < -0.015 ) { float t = max( p.y + 0.15, 0.05 ) / -r.y; vec3 q = p + r * t; float walk = step( q.z, 3.2 ) + step( 9.4, q.z ); return ( uSky * 0.42 + uLamps * 0.10 + uShops * 0.06 ) * mix( 0.10, 0.26, walk ); }
    float ahead = r.z > 0.0 ? ( ${STREET_WIDTH.toFixed(1)} - p.z ) / max( r.z, 1e-3 ) : max( p.z, 0.05 ) / max( -r.z, 1e-3 );
    float h = p.y + r.y * ahead; float x = p.x + r.x * ahead; float lot = floor( x / 8.5 ) + ( r.z > 0.0 ? 0.0 : 40.0 ); float roof = 8.2 + 3.6 * hash( lot );
    vec3 wall = mix( vec3( 0.46, 0.40, 0.32 ), vec3( 0.42, 0.38, 0.35 ), hash( lot + 3.0 ) ) * ( 0.55 + 0.6 * hash( lot + 7.0 ) );
    float lit = r.z > 0.0 ? smoothstep( 1.0, 3.5, h ) * 0.50 : 0.02; vec3 light = uSky * ( 0.24 + 0.03 * h ) + uSun * lit + uLamps * 0.16 / ( 1.0 + 0.10 * h * h ) + uShops * 0.05;
    vec2 cell = vec2( x / 2.55, h / 2.95 ); vec2 f = abs( fract( cell ) - 0.5 ); float soft = 0.03 + blur * 0.25; float pane = ( 1.0 - smoothstep( 0.20, 0.20 + soft, f.x ) ) * ( 1.0 - smoothstep( 0.30, 0.30 + soft, f.y ) );
    vec3 inside = vec3( 0.035 ) * uSky + step( hash2( floor( cell ) + lot ), uLit * 0.6 ) * vec3( 1.0, 0.66, 0.36 ) * 0.42;
    vec3 face = mix( wall * light, inside, pane * ( 1.0 - blur * 0.6 ) );
    return mix( face, skyOf( r ), smoothstep( roof - 0.12 - blur * 1.6, roof + 0.12 + blur * 1.6, h ) ) + uHaze * ( 1.0 - exp( -uDensity * ahead ) ) * 0.3;
  }
  // Tonalité Neutral de Three.js : elle retranche à chaque couleur une part de son canal le plus faible, ce qui noircit et sature les
  // teintes sombres. On rend d'avance une part de ce qu'elle retirera (uGuard), pour que la nuit garde ses gris.
  uniform float uGuard; vec3 guard( vec3 c ) { float x = max( min( c.r, min( c.g, c.b ) ), 0.0 ); return c + uGuard * ( x < 0.04 ? sqrt( x / 6.25 ) - x : 0.04 ); }
  vec3 haze( vec3 c, vec3 p ) { float d = distance( p, uEye ); return mix( c, uHaze, 1.0 - exp( -uDensity * max( 0.0, d - 6.0 ) ) ); }
  ${GLASS_GLSL}
`;

const VERTEX = `
  attribute vec2 uv1; attribute vec3 teinte; attribute vec4 lumiere; attribute vec4 mat; uniform float uUv; uniform mat3 uTurn; uniform mat4 uPlace; uniform float uTime; uniform float uWind;
  varying vec2 vUv; varying vec2 vLight; varying vec3 vTint; varying vec4 vLum; varying vec3 vAt; varying vec3 vNormal; flat varying vec4 vMat;
  #ifdef WALKER
    attribute float membre; attribute vec4 pace; attribute vec3 top; attribute vec3 low;
    vec3 swing( vec3 p, float y, float a ) { float c = cos( a ); float s = sin( a ); p.y -= y; return vec3( c * p.x + s * p.y, -s * p.x + c * p.y + y, p.z ); }
    vec3 bones( vec3 p, float keep ) {
      float t = uTime * pace.x + pace.y; float left = membre < 0.5 ? 0.0 : ( membre < 2.5 || ( membre > 4.5 && membre < 6.5 ) ? 1.0 : -1.0 ); float s = sin( t ) * left;
      if ( membre > 0.5 && membre < 4.5 ) { bool shin = mod( membre, 2.0 ) < 0.5; if ( shin ) p = swing( p, 0.50 * keep, -( 0.10 + 0.62 * max( 0.0, cos( t ) * left ) ) ); p = swing( p, 0.93 * keep, 0.42 * s ); }
      else if ( membre > 4.5 ) { bool fore = mod( membre, 2.0 ) < 0.5; if ( fore ) p = swing( p, 1.13 * keep, 0.30 + 0.12 * s ); p = swing( p, 1.42 * keep, -0.38 * s ); }
      return p + vec3( 0.0, 0.018 * cos( t * 2.0 ) * keep, 0.0 );
    }
  #endif
  void main() {
    vUv = uv * uUv; vLight = uv1; vTint = teinte * teinte; vLum = lumiere * lumiere; vMat = vec4( mat.xy, mat.zw / 255.0 ); vec3 p = position; vec3 n = normal;
    #ifdef WALKER
      float part = floor( vMat.w * 8.0 + 0.5 ); if ( part > 4.5 && p.y < 1.40 && pace.z < 0.5 ) p = vec3( 0.0, 1.2, 0.0 ); p = bones( p, 1.0 ); n = bones( n, 0.0 );
      vTint = part < 0.5 ? vec3( 0.42, 0.25, 0.17 ) * pace.w : part < 1.5 ? top : part < 2.5 ? low : part < 3.5 ? vec3( 0.035, 0.028, 0.024 ) : part < 4.5 ? vec3( 0.06, 0.038, 0.022 ) * pace.w : mix( top, low, 0.5 ).bgr * 0.8;
      vMat.w = 0.5; p = ( instanceMatrix * vec4( p, 1.0 ) ).xyz; n = mat3( instanceMatrix ) * n;
    #endif
    #ifdef CUT
      // Feuilles : un souffle lent sur toute la couronne, un frémissement par rameau.
      float wind = vMat.z * uWind; if ( wind > 0.01 ) { float s = sin( uTime * 0.7 + p.x * 0.35 ); p += wind * vec3( 0.022 * s + 0.010 * sin( uTime * 2.3 + vMat.w * 40.0 ), 0.008 * sin( uTime * 1.9 + vMat.w * 31.0 ), 0.016 * sin( uTime * 0.9 + p.z + vMat.w * 9.0 ) ); }
    #endif
    vAt = ( uPlace * vec4( p, 1.0 ) ).xyz; vNormal = uTurn * n; gl_Position = projectionMatrix * modelViewMatrix * vec4( p, 1.0 );
  }`;

// Vitres d'appartement et devantures : un intérieur en creux, avec sa propre parallaxe, puis le reflet de la rue.
const PANES = `
  vec3 apartment( vec2 uv, vec3 view, float id ) {
    vec2 size = vec2( 1.1, 1.9 ); vec2 c = uv * size + view.xy / max( view.z, 0.18 ) * 0.10; vec2 deep = uv * size + view.xy / max( view.z, 0.18 ) * 2.4;
    float kind = hash( id * 17.0 ); float on = smoothstep( -0.02, 0.02, uLit - id ); vec3 warm = mix( vec3( 1.0, 0.58, 0.26 ), vec3( 1.0, 0.76, 0.48 ), hash( id * 7.0 ) ) * ( 0.75 + 0.75 * hash( id * 29.0 ) );
    float own = max( 0.0, uLit - 1.0 ); on *= 1.0 + 4.5 * own; warm = mix( warm, vec3( 1.15, 0.70, 0.30 ), min( 1.0, own ) );      // au-delà de 1 : une fenêtre qui doit se remarquer (story-props.js)
    float ceiling = smoothstep( 0.6, 2.4, deep.y ); vec3 room = uSky * ( 0.018 + 0.02 * ceiling ) + on * warm * ( 0.20 + 0.55 * ceiling ) * ( 0.75 + 0.25 * smoothstep( 1.4, 0.0, abs( deep.x - size.x * ( 0.2 + 0.6 * hash( id * 5.0 ) ) ) ) );
    float open = kind < 0.22 ? 0.0 : kind < 0.72 ? 0.20 + 0.22 * hash( id * 3.0 ) : 0.52; float x = c.x / size.x; float side = min( x, 1.0 - x ); float edge = open * ( 0.82 + 0.18 * smoothstep( 0.2, 1.0, uv.y ) );
    float veil = 1.0 - smoothstep( edge - 0.012, edge + 0.012, side ); float folds = 0.80 + 0.20 * sin( c.x * 46.0 + 3.0 * sin( c.x * 9.0 + id * 20.0 ) ); vec3 cloth = mix( vec3( 0.62, 0.60, 0.55 ), vec3( 0.55, 0.50, 0.42 ), hash( id * 11.0 ) ) * folds;
    vec3 front = cloth * ( uSky * 0.20 + on * warm * 0.50 ); return mix( room, front, veil * 0.86 );
  }
  // Devantures : un intérieur en trois plans qui glissent l'un devant l'autre : étal contre la vitre, comptoir, mur du fond. Trois commerces,
  // sans enseigne ni mot : boulangerie, fleuriste, librairie. on : boutique encore allumée.
  float slab2( vec2 p, vec2 c, vec2 half2, float soft ) { vec2 q = abs( p - c ) - half2; return 1.0 - smoothstep( -soft, soft, max( q.x, q.y ) ); }
  float blob( vec2 p, vec2 c, vec2 half2 ) { vec2 q = ( p - c ) / half2; return 1.0 - smoothstep( 0.75, 1.05, dot( q, q ) ); }
  vec3 bakery( vec2 far2, vec2 mid, vec2 near2, float id ) {
    float row = floor( far2.y / 0.42 ); vec2 cell = vec2( far2.x / 0.34, far2.y / 0.42 ); float h = hash2( floor( cell ) + id ); vec3 c = vec3( 0.50, 0.41, 0.31 ) * ( 0.75 + 0.25 * smoothstep( 0.0, 2.2, far2.y ) );
    vec2 f = fract( cell ) - vec2( 0.5, 0.0 ); float loaf = row > 1.5 && row < 4.5 ? blob( f, vec2( 0.0, 0.30 ), vec2( 0.36 + 0.10 * h, 0.21 + 0.06 * h ) ) : 0.0; c = mix( c, vec3( 0.46, 0.25, 0.10 ) * ( 0.7 + 0.5 * h ) * ( 0.7 + 0.6 * f.y ), loaf ); c *= 1.0 - 0.55 * step( 0.90, fract( cell.y ) );
    float rack = step( 0.9, mod( far2.x + id * 3.0, 3.4 ) / 3.4 * 1.35 ) * step( far2.y, 2.0 ) * step( 0.7, far2.y ); c = mix( c, vec3( 0.42, 0.24, 0.11 ) * ( 0.55 + 0.45 * abs( sin( far2.x * 52.0 ) ) ), rack );      // baguettes debout
    float desk = step( mid.y, 0.98 ); c = mix( c, vec3( 0.34, 0.22, 0.13 ) * ( 0.8 + 0.2 * step( 0.04, abs( fract( mid.x / 0.7 ) - 0.5 ) ) ), desk ); c = mix( c, vec3( 0.70, 0.66, 0.58 ), step( abs( mid.y - 1.0 ), 0.03 ) );
    float cake = blob( vec2( fract( near2.x / 0.30 ) - 0.5, near2.y ), vec2( 0.0, 0.30 ), vec2( 0.34, 0.075 ) ); float tone = hash( floor( near2.x / 0.30 ) + id * 5.0 ); c = mix( c, mix( vec3( 0.52, 0.27, 0.10 ), vec3( 0.60, 0.40, 0.32 ), step( 0.6, tone ) ) * ( 0.7 + 2.0 * ( near2.y - 0.22 ) ), cake ); return mix( c, vec3( 0.62, 0.60, 0.55 ), step( near2.y, 0.235 ) );
  }
  vec3 florist( vec2 far2, vec2 mid, vec2 near2, float id ) {
    vec3 c = vec3( 0.34, 0.38, 0.33 ) * ( 0.7 + 0.3 * smoothstep( 0.0, 2.2, far2.y ) ); for ( int k = 0; k < 3; k ++ ) { vec2 g = mat2( 0.80, 0.60, -0.60, 0.80 ) * far2 / ( 0.15 + 0.05 * float( k ) ) + float( k ) * 7.3; vec2 cell = floor( g ); float h = hash2( cell + id ); vec2 at = fract( g ) - 0.5 - ( vec2( h, hash2( cell + 3.0 ) ) - 0.5 ) * 0.4; float leaf = 1.0 - smoothstep( 0.30, 0.42, length( at * vec2( 1.0 + h, 1.6 - h ) ) ); c = mix( c, vec3( 0.06, 0.15, 0.05 ) * ( 0.5 + 1.1 * h ) * ( 0.8 + 0.5 * at.y ), leaf * step( 0.30, h ) * smoothstep( 0.80, 1.10, far2.y + 0.2 * h ) * ( 1.0 - smoothstep( 1.60, 2.10, far2.y + 0.3 * h ) ) ); }
    for ( int k = 0; k < 2; k ++ ) {
      vec2 p = k == 0 ? mid : near2; float w = k == 0 ? 0.36 : 0.44; float n = floor( p.x / w ) + float( k ) * 31.0 + floor( id * 50.0 ); vec2 q = vec2( ( fract( p.x / w ) - 0.5 ) * w, p.y - ( k == 0 ? 0.35 : 0.0 ) ); float high = 0.62 + 0.24 * hash( n );
      vec3 petal = hash( n + 9.0 ) < 0.30 ? vec3( 0.62, 0.10, 0.13 ) : hash( n + 9.0 ) < 0.55 ? vec3( 0.72, 0.62, 0.55 ) : hash( n + 9.0 ) < 0.80 ? vec3( 0.70, 0.40, 0.07 ) : vec3( 0.42, 0.20, 0.42 );
      float mass = blob( q, vec2( 0.0, high - 0.16 ), vec2( w * 0.56, 0.24 ) ); vec2 g = mat2( 0.86, 0.5, -0.5, 0.86 ) * q / 0.075 + n * 3.1; vec2 cell = floor( g ); vec2 dotAt = fract( g ) - 0.5 - ( vec2( hash2( cell + 1.0 ), hash2( cell + 2.0 ) ) - 0.5 ) * 0.45; float bloom = step( 0.32, hash2( cell ) ) * ( 1.0 - smoothstep( 0.22, 0.42, length( dotAt ) / ( 0.75 + 0.5 * hash2( cell + 5.0 ) ) ) );
      c = mix( c, mix( vec3( 0.08, 0.17, 0.05 ) * ( 0.6 + 0.8 * hash2( cell + 4.0 ) ), petal * ( 0.65 + 0.5 * hash2( cell + 7.0 ) ), bloom ), mass ); float pot = slab2( q, vec2( 0.0, 0.17 ), vec2( w * 0.30 + 0.05 * q.y, 0.15 ), 0.006 ); c = mix( c, mix( vec3( 0.36, 0.37, 0.37 ), vec3( 0.40, 0.21, 0.13 ), step( 0.5, hash( n + 2.0 ) ) ) * ( 0.65 + 0.35 * cos( q.x / w * 5.0 ) ), pot );
    } return c;
  }
  vec3 books( vec2 far2, vec2 mid, vec2 near2, float id ) {
    float shelf = fract( far2.y / 0.34 ); float n = floor( far2.y / 0.34 ); float s = far2.x / 0.045 + n * 7.3; float h = hash2( vec2( floor( s ), n ) + id ); vec3 spine = h < 0.25 ? vec3( 0.34, 0.09, 0.08 ) : h < 0.45 ? vec3( 0.10, 0.16, 0.26 ) : h < 0.62 ? vec3( 0.13, 0.22, 0.16 ) : h < 0.82 ? vec3( 0.50, 0.44, 0.33 ) : vec3( 0.24, 0.16, 0.10 );
    float tall = 0.62 + 0.25 * hash2( vec2( floor( s ), n ) + 5.0 ); vec3 c = mix( vec3( 0.10, 0.065, 0.04 ), spine * ( 0.72 + 0.28 * sin( fract( s ) * 3.14 ) ), step( shelf, tall ) * step( 0.06, hash2( vec2( floor( s / 9.0 ), n ) + 2.0 ) ) ); c = mix( c, vec3( 0.30, 0.19, 0.11 ), step( 0.93, shelf ) ); c = mix( c, vec3( 0.28, 0.18, 0.10 ), step( 0.965, fract( far2.x / 1.15 ) ) );
    c = mix( c, vec3( 0.32, 0.20, 0.11 ) * ( 0.8 + 0.2 * mid.y ), step( mid.y, 0.76 ) * step( abs( fract( mid.x / 2.3 ) - 0.5 ), 0.34 ) ); float pile = step( abs( fract( mid.x / 0.38 ) - 0.5 ), 0.30 ) * step( 0.76, mid.y ) * step( mid.y, 0.80 + 0.13 * hash( floor( mid.x / 0.38 ) + id ) ) * step( abs( fract( mid.x / 2.3 ) - 0.5 ), 0.34 ); c = mix( c, mix( vec3( 0.46, 0.40, 0.31 ), vec3( 0.17, 0.22, 0.32 ), step( 0.5, hash( floor( mid.y / 0.028 ) + floor( mid.x / 0.38 ) ) ) ), pile );
    vec2 q = vec2( fract( near2.x / 0.33 ) - 0.5, near2.y ); float cover = slab2( q, vec2( 0.0, 0.37 ), vec2( 0.27, 0.135 ), 0.02 ); float t = hash( floor( near2.x / 0.33 ) + id * 3.0 ); c = mix( c, mix( mix( vec3( 0.48, 0.17, 0.11 ), vec3( 0.62, 0.56, 0.44 ), step( 0.4, t ) ), vec3( 0.13, 0.28, 0.33 ), step( 0.72, t ) ) * ( 0.85 + 0.3 * step( 0.40, q.y ) ), cover ); return mix( c, vec3( 0.34, 0.23, 0.14 ), step( near2.y, 0.235 ) );
  }
  vec3 shopfront( vec2 uv, vec3 view, float id, float on ) {
    vec2 size = vec2( 3.4, 2.2 ); vec2 slope = view.xy / max( view.z, 0.2 ); vec2 near2 = uv * size + slope * 0.35; vec2 mid = uv * size + slope * 1.25; vec2 deep = uv * size + slope * 2.7; float kind = id;      // le tiers où tombe le hasard de la vitre : tools/blender/rue_baies.py, commerce_de
    vec3 back = kind < 0.34 ? bakery( deep, mid, near2, id ) : kind < 0.67 ? florist( deep, mid, near2, id ) : books( deep, mid, near2, id );
    // Lumière : suspensions au plafond, coin sombre au sol et derrière le comptoir, plafond clair au-dessus des étagères.
    float roof = smoothstep( 2.35, 2.55, deep.y ); back = mix( back, vec3( 0.58, 0.56, 0.52 ), roof ); float low = smoothstep( 0.0, 0.9, deep.y ); float lamp = exp( -5.0 * abs( mid.y - 1.95 ) ) * exp( -14.0 * pow( fract( mid.x / 1.1 ) - 0.5, 2.0 ) ); float shade = ( 0.45 + 0.55 * low ) * ( 0.72 + 0.28 * smoothstep( 0.0, 0.5, uv.y ) );
    on *= mix( 1.0, 0.16 + 0.84 * step( 0.55, hash( id * 13.0 ) ), uDusk * smoothstep( 0.52, 0.64, uLit ) );      // après 19 h, une boutique sur deux ne garde qu'une veilleuse
    vec3 light = uSky * 0.11 * low + on * uShops * vec3( 1.0, 0.90, 0.76 ) * ( 0.62 * shade + 0.7 * lamp ); float bulb = blob( vec2( fract( mid.x / 1.1 ) - 0.5, mid.y ), vec2( 0.0, 1.98 ), vec2( 0.075, 0.07 ) );
    return back * light + on * uShops * ( 0.03 + vec3( 1.0, 0.86, 0.66 ) * bulb * 1.3 );
  }
  // Vitres d'une voiture : on devine les sièges, et la rue à travers les vitres d'en face. uv : place dans la voiture (tools/blender/rue_finitions.py).
  vec3 cabin( vec2 uv, vec3 view, bool side ) {
    vec2 slope = view.xy / max( view.z, 0.22 ); float x = side ? uv.x * 6.0 - 3.0 : uv.x * 6.0 - 1.2; float y = uv.y * 2.0; vec2 seat = vec2( x, y ) + slope * ( side ? 0.42 : 1.0 ); vec2 far2 = vec2( x, y ) + slope * ( side ? 1.30 : 2.3 );
    float open = side ? slab2( far2, vec2( -0.62, 1.22 ), vec2( 1.12, 0.20 ), 0.05 ) * ( 1.0 - slab2( far2, vec2( -0.12, 1.2 ), vec2( 0.05, 0.4 ), 0.02 ) ) * ( 1.0 - slab2( far2, vec2( -1.12, 1.2 ), vec2( 0.05, 0.4 ), 0.02 ) ) : slab2( far2, vec2( 0.0, 1.22 ), vec2( 0.52, 0.18 ), 0.06 );
    float shape = 0.0; for ( int k = 0; k < 2; k ++ ) { float at = side ? ( k == 0 ? 0.02 : -0.92 ) : ( k == 0 ? 0.34 : -0.34 ); float wide = side ? 0.075 : 0.13; float lean = side ? ( seat.y - 1.0 ) * -0.28 : 0.0; shape = max( shape, slab2( seat, vec2( at + lean, 1.185 ), vec2( wide * 0.92, 0.062 ), 0.035 ) ); shape = max( shape, slab2( seat, vec2( at + lean, 0.86 ), vec2( wide * 1.5, 0.255 ), 0.045 ) ); }
    vec3 street = ( uSky * 0.13 + uSun * 0.05 + uLamps * 0.05 + uShops * 0.05 ) * mix( 0.45, 1.0, smoothstep( 1.02, 1.42, far2.y ) ) * ( 0.72 + 0.28 * step( 0.35, fract( far2.x * 0.55 + 0.2 ) ) ); return mix( mix( uSky * 0.012, street * vec3( 0.80, 0.90, 0.88 ), open * 0.58 ), uSky * 0.013, shape * 0.94 );
  }
`;

// SHEEN : part de lumière que toute matière renvoie sans la teindre (Fresnel à plat).
const FRAGMENT = `
  #define SHEEN 0.018
  precision highp sampler2DArray; uniform sampler2DArray uLayers; uniform sampler2D uLight; uniform sampler2D uCut; uniform vec4 uFull; uniform vec3 uPaint; uniform float uBeam; uniform float uWheel; uniform float uFar;
  varying vec2 vUv; varying vec2 vLight; varying vec3 vTint; varying vec4 vLum; varying vec3 vAt; varying vec3 vNormal; flat varying vec4 vMat;
  ${COMMON}
  ${PANES}
  void main() {
    vec3 n = normalize( vNormal ); vec3 v = normalize( uEye - vAt ); vec4 l = vLum;
    #ifdef CUT
      vec4 cut = texture2D( uCut, vUv ); float a = ( cut.a - 0.42 ) / max( fwidth( cut.a ), 0.08 ) + 0.5; if ( a < 0.02 ) discard; bool leaf = vMat.z > 0.01;
      if ( leaf ) { float side = abs( dot( normalize( cross( dFdx( vAt ), dFdy( vAt ) ) ), v ) ); a *= smoothstep( 0.10, 0.34, side ); if ( a < 0.02 ) discard; }      // un rameau vu par la tranche s'efface
      if ( ! gl_FrontFacing && ! leaf ) n = -n;
      vec3 light = uSky * l.x * uFull.x + uSun * l.y * uFull.y + uLamps * l.z * uFull.z + uShops * l.w * uFull.w; vec3 tint = vTint * cut.rgb / 0.45;
      // À contre-jour, une feuille laisse passer un vert plus jaune.
      if ( leaf ) { float back = clamp( 0.5 - 0.5 * dot( n, v ), 0.0, 1.0 ); tint = mix( tint, tint * vec3( 1.30, 1.22, 0.62 ), back * 0.5 ); }
      gl_FragColor = vec4( guard( glass( haze( tint * light + SHEEN * light, vAt ) * uGain, vAt ) ), clamp( a, 0.0, 1.0 ) );
    #else
      if ( vLight.x >= 0.0 ) { l = texture2D( uLight, vLight ); l *= l; }
      vec3 light = uSky * l.x * uFull.x + uSun * l.y * uFull.y + uLamps * l.z * uFull.z + uShops * l.w * uFull.w; int kind = int( vMat.y + 0.5 ); float gloss = vMat.z; vec2 uv = vUv; vec3 tint = vTint;
      #ifdef PAINTED
        // Voiture qui passe : la jante tourne autour du centre de sa case.
        vec2 hub = vec2( 0.625, 0.375 ); vec2 arm = uv - hub; if ( vMat.x > 8.5 && max( abs( arm.x ), abs( arm.y ) ) < 0.125 ) { float c = cos( uWheel ); float s = sin( uWheel ); uv = hub + vec2( c * arm.x - s * arm.y, s * arm.x + c * arm.y ); }
        if ( kind == 4 ) tint *= uPaint;
      #endif
      float dist = distance( vAt, uEye ); vec3 photo = texture( uLayers, vec3( uv, floor( vMat.x + 0.5 ) ), uFar * smoothstep( 22.0, 60.0, dist ) ).rgb; photo = pow( photo, vec3( 2.2 ) ) / 0.45; vec3 base = tint * photo; vec3 color = base * light + SHEEN * light; float facing = clamp( dot( n, v ), 0.0, 1.0 ); float rim = pow( 1.0 - facing, 5.0 );
      if ( kind == 1 || kind == 2 ) {
        vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), n ) ); vec3 view = vec3( dot( -v, right ), -v.y, max( dot( v, n ), 0.02 ) ); color = kind == 1 ? apartment( vUv, view, vMat.w ) : shopfront( vUv, view, vMat.w, step( 0.01, vTint.r ) );
        // Vitrage ancien : chaque carreau penche un peu et ondule.
        vec2 tilt = ( vec2( hash( vMat.w * 71.0 + floor( vUv.x * 2.0 ) ), hash( vMat.w * 37.0 + floor( vUv.x * 2.0 ) + 5.0 ) ) - 0.5 ) * 0.035 + 0.006 * vec2( sin( vUv.y * 9.0 + vMat.w * 50.0 ), sin( vUv.x * 7.0 + vMat.w * 80.0 ) );
        vec3 m = normalize( n + right * tilt.x + vec3( 0.0, tilt.y, 0.0 ) ); float f = 0.085 + 0.915 * rim; color = mix( color, corridor( vAt, reflect( -v, m ), 0.06 ), f );
      } else if ( kind == 3 ) { color = base * light * 0.5 + uGlow * vec3( 1.0, 0.70, 0.36 ) * ( 0.55 + 0.75 * facing ); }
      else if ( kind == 4 ) { vec3 r = reflect( -v, n ); float f = 0.045 + 0.955 * rim; color = base * light * 0.85 + mix( corridor( vAt, r, 0.12 ) * f, base * corridor( vAt, r, 0.9 ), 0.22 ); }
      else if ( kind == 5 ) {
        // Sens de la voiture par rapport au regard : la place lue dans vUv croît ou décroît vers la droite.
        vec3 right = normalize( cross( vec3( 0.0, 1.0, 0.0 ), n ) ); float along = dot( vAt, right ); float way = sign( dFdx( vUv.x ) * dFdx( along ) + dFdy( vUv.x ) * dFdy( along ) + 1e-9 ); vec3 view = vec3( dot( -v, right ) * way, -v.y, max( dot( v, n ), 0.02 ) );
        color = vMat.w > 0.7 ? vec3( 0.014 ) * light : cabin( vUv, view, vMat.w > 0.4 ); color = mix( color, corridor( vAt, reflect( -v, n ), 0.10 ), 0.07 + 0.93 * rim );
      }
      else if ( gloss > 0.02 ) { vec3 r = reflect( -v, n ); color += corridor( vAt, r, 1.0 - 0.6 * gloss ) * gloss * ( 0.05 + 0.95 * rim ) * clamp( light.g * 2.2 + 0.1, 0.0, 1.0 ); }
      #ifdef PAINTED
        if ( kind == 6 ) color += uBeam * vec3( 1.5, 1.4, 1.2 ) * smoothstep( 0.6, 1.7, photo.g ); if ( kind == 7 ) color += uBeam * vec3( 0.75, 0.03, 0.02 ) * smoothstep( 0.05, 0.5, photo.r - photo.b );
      #endif
      gl_FragColor = vec4( guard( glass( haze( color, vAt ) * uGain, vAt ) ), 1.0 );
    #endif
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <dithering_fragment>
  }`;

// Ciel : deux photos panoramiques, 17 h et crépuscule, mêlées selon l'heure ; toujours derrière tout le reste.
const SKY_VERTEX = `
  uniform mat4 uPlace; varying vec3 vRay; uniform vec3 uEye;
  void main() { vRay = position; vec4 p = projectionMatrix * viewMatrix * vec4( cameraPosition + mat3( modelMatrix ) * position, 1.0 ); gl_Position = vec4( p.xy, p.w * 0.999999, p.w ); }`;
const SKY_FRAGMENT = `
  uniform sampler2D uSkies; uniform vec3 uSkyGain; varying vec3 vRay;
  ${COMMON}
  void main() {
    vec3 r = normalize( vRay ); float az = degrees( atan( -r.x, r.z ) ); if ( abs( az ) > 90.0 ) az = sign( az ) * ( 180.0 - abs( az ) );      // derrière la salle, la photo se retourne : aucune couture
    float el = degrees( asin( clamp( r.y, -1.0, 1.0 ) ) ); vec2 uv = vec2( clamp( az / 200.0 + 0.5, 0.001, 0.999 ), clamp( el / 70.0, 0.004, 0.996 ) );
    vec3 day = texture2D( uSkies, vec2( uv.x, 0.5 + uv.y * 0.5 ) ).rgb; vec3 dusk = texture2D( uSkies, vec2( uv.x, uv.y * 0.5 ) ).rgb; vec3 c = mix( day, dusk, uDusk ) * uSkyGain;
    c = mix( uHaze, c, smoothstep( -2.0, 16.0, el ) * 0.75 + 0.25 ); c += ( hash2( gl_FragCoord.xy ) - 0.5 ) / 255.0 * 0.6;
    gl_FragColor = vec4( guard( glass( c * uGain, uEye + r * 200.0 ) ), 1.0 );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// Halos des lanternes : un point lumineux par lampe, plus large quand la brume du soir monte.
const HALO_VERTEX = `uniform float uScale; varying float vFade; void main() { vec4 p = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * p; gl_PointSize = clamp( uScale * 1.5 / -p.z, 2.0, 400.0 ); vFade = smoothstep( 60.0, 8.0, -p.z ); }`;
const HALO_FRAGMENT = `uniform float uGlow; varying float vFade; void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; float a = exp( -d * d * 7.0 ) * 0.34 + exp( -d * 2.6 ) * 0.10; a *= smoothstep( 1.0, 0.7, d ) * uGlow * ( 0.5 + 0.5 * vFade ); gl_FragColor = vec4( vec3( 1.0, 0.68, 0.36 ) * a, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Sol sous la voiture qui passe : ombre de contact, et nappe des phares le soir.
const TRAIL_VERTEX = `varying vec2 vAtCar; void main() { vAtCar = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`;
const TRAIL_FRAGMENT = `uniform float uBeam; uniform vec3 uSky; varying vec2 vAtCar;
  void main() { vec2 q = abs( vAtCar ) - vec2( 1.75, 0.62 ); float d = length( max( q, 0.0 ) ); float shade = 0.62 * exp( -d * d * 9.0 ); float ahead = -vAtCar.x - 2.0; float pool = ahead > 0.0 ? exp( -pow( ( ahead - 3.2 ) / 3.0, 2.0 ) ) * exp( -pow( vAtCar.y / ( 0.7 + ahead * 0.28 ), 2.0 ) ) * smoothstep( 0.0, 1.0, ahead ) : 0.0;
    vec3 c = vec3( 0.050, 0.044, 0.035 ) * pool * uBeam; gl_FragColor = vec4( c, clamp( shade, 0.0, 1.0 ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export const GLSL = Object.freeze({ COMMON, VERTEX, FRAGMENT, SKY_VERTEX, SKY_FRAGMENT, HALO_VERTEX, HALO_FRAGMENT, TRAIL_VERTEX, TRAIL_FRAGMENT });
