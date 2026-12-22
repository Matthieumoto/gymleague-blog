// Vitre de la vitrine. Elle n'a pas de maillage : chaque point de la rue calcule où son rayon traverse la vitre et y ajoute, en lumière
// linéaire, le reflet de la salle, la teinte du double vitrage, la poussière et le film dépoli. Le jour, la rue domine ; le soir, elle
// s'éteint et la salle apparaît dans la vitre, sans aucun réglage. Vu de dehors (z > 0), rien n'est ajouté.
// Reflet : une image cubique de la salle, prise une fois, recalée sur les murs (la parallaxe reste juste en marchant).
import * as THREE from 'three';

const FACE = Object.freeze({ bas: 96, moyen: 192, haut: 192 });      // pixels par face
const CLIP = Object.freeze({ near: 0.05, far: 60 });

export const GLASS_GLSL = `
  uniform samplerCube uRoom; uniform vec3 uRoomMin; uniform vec3 uRoomMax; uniform vec3 uRoomEye; uniform float uMirror; uniform float uFilm; uniform vec3 uOpen;
  float grain( vec2 p ) { return fract( sin( dot( p, vec2( 41.3, 289.1 ) ) ) * 24634.6345 ); }
  float cloud( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( grain( i ), grain( i + vec2( 1.0, 0.0 ) ), f.x ), mix( grain( i + vec2( 0.0, 1.0 ) ), grain( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
  vec3 glass( vec3 c, vec3 p ) {
    if ( uEye.z > -0.02 ) return c; vec3 d = p - uEye; vec3 g = uEye + d * ( -uEye.z / max( d.z, 1e-4 ) ); if ( abs( g.x - uOpen.x ) < uOpen.y && g.y < uOpen.z ) return c;      // porte ouverte : rien entre l'œil et la rue
    vec3 v = normalize( d ); float f = 0.085 + 0.915 * pow( 1.0 - clamp( v.z, 0.0, 1.0 ), 5.0 );
    // Rayon réfléchi vers la salle, prolongé jusqu'au mur qu'il touche.
    vec3 r = vec3( v.xy, -v.z ); vec3 k = ( mix( uRoomMin, uRoomMax, step( vec3( 0.0 ), r ) ) - g ) / ( r + vec3( 1e-5 ) ); vec3 hit = g + r * min( min( k.x, k.y ), k.z ) - uRoomEye;
    vec3 seen = min( textureCube( uRoom, hit ).rgb, vec3( 5.0 ) ) * 0.68 + min( textureCube( uRoom, hit + vec3( 0.035, 0.022, 0.0 ) ).rgb, vec3( 5.0 ) ) * 0.32;      // double vitrage : reflet dédoublé
    seen = mix( vec3( dot( seen, vec3( 0.2126, 0.7152, 0.0722 ) ) ), seen, 0.62 );
    // Poussière et passages de raclette : visibles surtout en biais et en bas.
    float wipe = cloud( g.xy * vec2( 1.3, 0.55 ) + cloud( g.xy * 2.1 ) * 0.8 ); float streak = cloud( vec2( g.x * 26.0, g.y * 0.8 + wipe * 2.0 ) ); float low = exp( -max( g.y - 0.1, 0.0 ) * 3.2 );
    float dust = ( 0.006 + 0.012 * smoothstep( 0.45, 0.9, wipe ) * streak + 0.030 * low * ( 0.5 + 0.5 * cloud( g.xy * vec2( 7.0, 3.0 ) ) ) ) * uMirror; vec3 air = uSky * 0.55 + uSun * 0.10 + uLamps * 0.10 + uShops * 0.25;
    vec3 out3 = c * ( 1.0 - f * uMirror ) * vec3( 0.925, 0.955, 0.94 ) * ( 1.0 - dust ) + seen * f * uMirror + air * dust;
    // Bandes de vigilance dépolies à 1,10 m : petits carrés, comme dans les vraies vitrines.
    if ( uFilm > 0.0 ) { vec2 q = vec2( fract( g.x / 0.10 ) - 0.5, ( g.y - 1.10 ) / 0.10 ); float e = max( abs( q.x ), abs( q.y ) ); float w = max( fwidth( g.x ) / 0.10, 0.01 ); float film = ( 1.0 - smoothstep( 0.25 - w, 0.25 + w, e ) ) * uFilm; vec3 frost = air * 0.42 + c * 0.30 + textureCube( uRoom, vec3( 0.0, 0.2, -1.0 ) ).rgb * 0.10; out3 = mix( out3, frost, film * 0.62 ); }
    return out3;
  }
`;

// Prises de vue de la salle pour le reflet. hide : objets à masquer pendant la prise (la rue elle-même).
export function createRoomView(renderer, shared, hide) {
  const empty = new THREE.CubeTexture(); shared.uRoom.value = empty; let target = null; let view = null; let stale = false; let side = 0;
  function shoot() {
    const { scene, eye, box, origin, prepare } = view; const restore = prepare?.(); const camera = new THREE.CubeCamera(CLIP.near, CLIP.far, target); camera.position.copy(eye); camera.updateMatrixWorld();
    const { autoUpdate } = renderer.shadowMap; const tone = renderer.toneMapping; const seen = hide.map((o) => o.visible); for (const o of hide) o.visible = false; renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.autoUpdate = false;
    camera.update(renderer, scene); renderer.toneMapping = tone; renderer.shadowMap.autoUpdate = autoUpdate; hide.forEach((o, i) => { o.visible = seen[i]; });
    restore?.(); shared.uRoom.value = target.texture; shared.uRoomEye.value.copy(eye).sub(origin); shared.uRoomMin.value.copy(box.min).sub(origin); shared.uRoomMax.value.copy(box.max).sub(origin); shared.uMirror.value = shared.uReflect.value;
  }
  return {
    // scene : la scène ; box : murs de la salle ; eye : d'où la salle est photographiée (son centre, à hauteur des yeux) ; prepare : appelé
    // avant la prise, renvoie de quoi rétablir (cacher les gens : figés dans la vitre, ils feraient des fantômes).
    setRoom(next) { view = next; stale = true; },
    renew() { stale = Boolean(view); },
    setQuality(id) { const size = FACE[id] ?? FACE.moyen; if (size === side) return; side = size; target?.dispose(); target = new THREE.WebGLCubeRenderTarget(size, { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }); shared.uRoom.value = empty; shared.uMirror.value = 0; stale = Boolean(view); },
    // Prise de vue différée : jamais plus d'une par image, et seulement si on l'a demandée.
    update() { if (!stale || !target) return; stale = false; shoot(); },
    get memory() { return target ? side * side * 6 * 4 : 0; },
    dispose() { target?.dispose(); empty.dispose(); },
  };
}
