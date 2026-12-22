// Poussière au sol de la salle abandonnée, posée dans la matière des sols elle-même : aucun objet, aucun appel de dessin en plus. Deux
// images : la planche (5 cm par point, ce qui reste de poussière, renvoyée à chaque trait de balai) et le dessin des traces (dirt-traces.js,
// fait une fois, jeté quand le sol est propre). Créé avant la salle : room-surfaces.js y prend le réglage de sa matière.
import * as THREE from 'three';
import { MASK_SIZE } from '../sim/renov.js';
import { ZONES } from '../data/renov.js';
import { remains, spanOf } from '../fp/dustmask.js';
import { SHEET, drawTraces } from './dirt-traces.js';
import { createWallGrime } from './dirt-walls.js';

export const BOARD = Object.freeze({ w: 240, h: 200 });
export const DUSTY_FLOORS = Object.freeze(['caoutchouc', 'parquet', 'beton']);
export const FINISH_SEC = Object.freeze({ full: 0.6, still: 0.2 });
const SPILL = 0.42;                  // m : au-delà du rectangle frotté, le bord suit le balai ; plus loin, il attend la fin de la zone
const GLINT_SEC = 1.1;               // s : vague claire qui parcourt le sol fini
const FLOORS = Object.freeze(ZONES.filter((z) => z.kind === 'floor'));
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const PARS = /* glsl */`
varying vec2 vSol; uniform sampler2D uSale; uniform sampler2D uTraces; uniform vec4 uSol; uniform vec4 uEclat;
float gpH( vec2 p ) { p = fract( p * vec2( 0.3183099, 0.3678794 ) + 0.1 ); p *= 17.0; return fract( p.x * p.y * ( p.x + p.y ) ); }
float gpN( vec2 p ) { vec2 i = floor( p ); vec2 f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gpH( i ), gpH( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gpH( i + vec2( 0.0, 1.0 ) ), gpH( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }`;
// uSol : largeur et profondeur de la salle, marche (0 ou 1). La couche a une épaisseur : vue de biais, elle couvre davantage. Le bord d'un
// passage de balai garde un bourrelet de poussière poussée et des stries. uEclat : centre, rayon et force de la vague de fin.
const DUST = /* glsl */`#include <normal_fragment_maps>
if ( uSol.z > 0.0 ) {
  // Lectures et pentes hors de la condition : à cheval sur le bord propre, la carte graphique les calculerait de travers.
  vec2 lieu = vSol / uSol.xy; float sale = texture2D( uSale, lieu ).r; vec4 trace = texture2D( uTraces, lieu ); vec2 pente = vec2( dFdx( trace.g ), dFdy( trace.g ) ); vec3 px = dFdx( - vViewPosition ); vec3 py = dFdy( - vViewPosition );
  if ( sale > 0.004 ) {
    float loin = clamp( length( vViewPosition ) * 0.11, 0.0, 1.0 ); float biais = max( abs( dot( normalize( vViewPosition ), nonPerturbedNormal ) ), 0.16 );
    float nuage = gpN( vSol * 0.9 ) * 0.55 + gpN( vSol * 3.7 + 3.0 ) * 0.45; float moyen = gpN( vSol * 23.0 ) * 0.6 + gpN( vSol * 61.0 ) * 0.4; float fin = mix( gpN( vSol * 330.0 ), 0.5, loin );
    vec2 pas = 0.075 / uSol.xy; float flou = 0.3 * sale + 0.175 * ( texture2D( uSale, lieu + vec2( pas.x, 0.0 ) ).r + texture2D( uSale, lieu - vec2( pas.x, 0.0 ) ).r + texture2D( uSale, lieu + vec2( 0.0, pas.y ) ).r + texture2D( uSale, lieu - vec2( 0.0, pas.y ) ).r );
    float frange = ( moyen - 0.5 ) * 0.34 + ( gpN( vSol * 8.0 + 11.0 ) - 0.5 ) * 0.22; float bord = smoothstep( 0.1, 0.9, flou + frange * ( 1.0 - flou ) * 2.0 ) * smoothstep( 0.0, 0.1, sale ); float bourrelet = smoothstep( 0.2, 0.55, flou ) * ( 1.0 - smoothstep( 0.6, 0.97, flou ) );
    float epais = trace.r * 2.0 * ( 0.30 + 0.62 * nuage * nuage + 0.22 * moyen ) * ( 0.72 + 0.56 * fin ); epais = epais * bord + bourrelet * moyen * moyen * 0.34;
    float mouton = trace.g * bord * ( 0.55 + 0.6 * moyen );
    float voile = 1.0 - exp( - ( epais * 1.5 + mouton * 2.1 ) / biais ); float miette = trace.b * bord * ( 1.0 - 0.7 * loin );
    vec3 gris = mix( vec3( 0.235, 0.212, 0.178 ), vec3( 0.30, 0.282, 0.254 ), clamp( mouton * 1.3 + bourrelet * 0.12, 0.0, 1.0 ) ) * ( 0.84 + 0.2 * nuage + 0.16 * fin );
    diffuseColor.rgb = mix( diffuseColor.rgb, gris, voile ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.045, 0.034, 0.024 ), miette * 0.85 );
    // Prospectus glissés sous la porte : par-dessus la poussière, un peu jaunis.
    float papier = trace.a * smoothstep( 0.25, 0.75, bord ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.60, 0.555, 0.455 ) * ( 0.9 + 0.12 * nuage ), papier * 0.94 );
    roughnessFactor = mix( roughnessFactor, 1.0, voile ); metalnessFactor *= 1.0 - voile; normal = normalize( mix( normal, nonPerturbedNormal, voile * 0.85 ) );
    // Relief de la couche : les moutons accrochent la lumière rasante.
    vec3 r1 = cross( py, normal ); vec3 r2 = cross( normal, px ); float det = dot( px, r1 ); vec2 bosse = pente * 0.012 * bord * ( 1.0 - loin );
    normal = normalize( abs( det ) * normal - sign( det ) * ( bosse.x * r1 + bosse.y * r2 ) );
  }
  if ( uEclat.w > 0.0 ) { float onde = ( distance( vSol, uEclat.xy ) - uEclat.z ) / 0.55; diffuseColor.rgb += vec3( 0.115, 0.107, 0.09 ) * uEclat.w * exp( - onde * onde ); }
}`;

const blank = () => { const t = new THREE.DataTexture(new Uint8Array([128, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; };
const canvasBoard = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// plan : plan du local. still() : animations réduites. Renvoie { uniforms, dress(shader), paint(zone, masque), finish(zone), ... }.
export function createFloorDust(plan, { still = () => false, board = canvasBoard } = {}) {
  const { w: W, h: H } = BOARD; const { room } = plan; const data = new Uint8Array(W * H); const sheet = new THREE.DataTexture(data, W, H, THREE.RedFormat); sheet.minFilter = THREE.LinearFilter; sheet.magFilter = THREE.LinearFilter; sheet.unpackAlignment = 1; sheet.needsUpdate = true;
  const uniforms = { uSale: { value: sheet }, uTraces: { value: blank() }, uSol: { value: new THREE.Vector4(room.w, room.d, 0, 0) }, uEclat: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const cellX = (i) => ((i + 0.5) * room.w) / W; const cellZ = (j) => ((j + 0.5) * room.d) / H; const fading = new Map(); let drawn = false; let glint = null; let dirty = false;      // dirty : il reste de la poussière ; relu à chaque changement de la planche, pas à chaque image
  const zoneOf = (z) => (typeof z === 'string' ? FLOORS.find((f) => f.id === z) : z);
  // Cases de la planche montrées sales par une zone : [indice, x, z].
  function cells(zone, visit) { for (const a of zone.areas) for (let j = Math.max(0, Math.floor((a.z0 * H) / room.d)); j < Math.min(H, Math.ceil((a.z1 * H) / room.d)); j += 1) for (let i = Math.max(0, Math.floor((a.x0 * W) / room.w)); i < Math.min(W, Math.ceil((a.x1 * W) / room.w)); i += 1) { const [x, z] = [cellX(i), cellZ(j)]; if (x > a.x0 && x < a.x1 && z > a.z0 && z < a.z1) visit(j * W + i, x, z); } }
  // Traces dessinées à la première poussière, rendues à la carte graphique quand il n'y en a plus.
  function traces(on) {
    if (on === drawn) return; drawn = on; uniforms.uTraces.value.dispose(); if (!on) { uniforms.uTraces.value = blank(); return; }
    const t = new THREE.DataTexture(drawTraces(board, room, [plan.counter, ...plan.furniture.filter((f) => f.room === 'hall')]), SHEET.w, SHEET.h); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; uniforms.uTraces.value = t;
  }
  function wake() { dirty = data.some((v) => v > 0); uniforms.uSol.value.z = dirty || glint ? 1 : 0; if (dirty) traces(true); return dirty; }
  return {
    uniforms, floors: DUSTY_FLOORS, board: data, walls: createWallGrime(plan, { still }),
    // Branche la poussière dans la matière d'un sol (room-surfaces.js) : même programme pour tous les sols.
    dress(shader) {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSol;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vSol = vec2( position.x, - position.z );');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>${PARS}`).replace('#include <normal_fragment_maps>', DUST);
    },
    // Recopie le masque d'une zone (fp/dustmask.js) sur la planche. Hors du rectangle frotté, jusqu'aux murs : le bord le plus proche.
    paint(id, mask) {
      const zone = zoneOf(id); if (!zone || fading.has(zone.id)) return; const { a0, a1, b0, b1 } = spanOf(zone); const n = MASK_SIZE; const raw = createReader(remains(mask, zone), n);
      cells(zone, (k, x, z) => { const [a, b] = [clamp(x, a0, a1), clamp(z, b0, b1)]; const v = raw(((a - a0) / (a1 - a0)) * n - 0.5, ((b - b0) / (b1 - b0)) * n - 0.5); data[k] = Math.hypot(x - a, z - b) > SPILL ? 255 : v; }); sheet.needsUpdate = true; wake();
    },
    // Zone finie : ce qui reste se dissout du milieu vers les murs, et une vague claire passe.
    finish(id, { quiet = false } = {}) {
      const zone = zoneOf(id); if (!zone) return; const { a0, a1, b0, b1 } = spanOf(zone); const [cx, cz] = [(a0 + a1) / 2, (b0 + b1) / 2];
      if (quiet) { fading.delete(zone.id); cells(zone, (k) => { data[k] = 0; }); sheet.needsUpdate = true; if (!wake()) traces(false); return; }
      fading.set(zone.id, { zone, cx, cz, far: Math.hypot(a1 - a0, b1 - b0) / 2 + 0.6, t: 0 }); if (!still()) { glint = { x: cx, z: cz, far: Math.hypot(a1 - a0, b1 - b0) / 2 + 1, t: 0 }; wake(); }
    },
    // Vague claire depuis (x, z), jusqu'à far mètres.
    wave(x, z, far) { glint = { x, z, far, t: 0 }; wake(); },
    // Une image : fonte de la poussière et vague. Renvoie true tant que quelque chose bouge.
    update(dt) {
      if (glint) { glint.t += dt / GLINT_SEC; const k = Math.min(1, glint.t); uniforms.uEclat.value.set(glint.x, glint.z, glint.far * k, Math.sin(Math.PI * k)); if (k >= 1) { glint = null; uniforms.uEclat.value.w = 0; wake(); } }
      if (!fading.size) return Boolean(glint);
      for (const [id, f] of fading) {
        f.t += dt / (still() ? FINISH_SEC.still : FINISH_SEC.full); const front = f.t * 1.6;
        cells(f.zone, (k, x, z) => { if (!data[k]) return; const reach = Math.hypot(x - f.cx, z - f.cz) / f.far; data[k] = Math.min(data[k], Math.round(255 * clamp((reach - front) / 0.6 + 1, 0, 1))); }); if (front >= 1.6) { cells(f.zone, (k) => { data[k] = 0; }); fading.delete(id); }
      }
      sheet.needsUpdate = true; if (!wake()) traces(false); return true;
    },
    // Salle entière montrée sale puis rendue telle quelle (photo avant / après). masks : { zone: masque neuf }.
    swap(masks) { const kept = Uint8Array.from(data); const was = uniforms.uSol.value.z; const held = [...fading]; const shine = uniforms.uEclat.value.w; fading.clear(); uniforms.uEclat.value.w = 0; for (const [id, m] of Object.entries(masks)) this.paint(id, m); return () => { data.set(kept); for (const [id, f] of held) fading.set(id, f); uniforms.uEclat.value.w = shine; sheet.needsUpdate = true; uniforms.uSol.value.z = was; if (!wake()) traces(false); }; },
    // Sol montré propre, sans vague, le temps d'une photo. Renvoie de quoi revenir.
    bare() { const { z } = uniforms.uSol.value; uniforms.uSol.value.z = 0; return () => { uniforms.uSol.value.z = z; }; },
    get dirty() { return dirty; }, get memory() { return W * H + (drawn ? (SHEET.w * SHEET.h * 16) / 3 : 4); },
    dispose() { sheet.dispose(); uniforms.uTraces.value.dispose(); },
  };
}
// Lecture adoucie d'un masque n × n (interpolation des quatre cases voisines).
function createReader(src, n) {
  const at = (i, j) => src[clamp(j, 0, n - 1) * n + clamp(i, 0, n - 1)];
  return (u, v) => { const [i, j] = [Math.floor(u), Math.floor(v)]; const [f, g] = [u - i, v - j]; return Math.round((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g); };
}
