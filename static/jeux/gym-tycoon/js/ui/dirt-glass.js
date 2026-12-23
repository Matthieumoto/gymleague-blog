// Vitrine terne : un voile de crasse un centimètre devant la vitre, côté salle, qui s'éclaircit sous le chiffon. Dessous, le blanc de vitrier passé
// à la brosse quand la salle a fermé, jusqu'au-dessus des têtes : de la rue, on ne voit pas dedans. Un seul maillage pour les deux vitrines, un seul masque (une moitié chacune). La crasse diffuse la lumière de la rue le jour, celle des néons le soir ; son dessin
// (coulures, poussière au bas, vieux coups de chiffon) est fait une fois dans un canevas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MASK_SIZE } from '../sim/renov.js';
import { ZONES } from '../data/renov.js';
import { remains, spanOf } from '../fp/dustmask.js';
import { lottery } from './dirt-traces.js';
import { FINISH_SEC } from './dirt-floor.js';

const SPILL = 0.3;                   // m : au bord du rectangle frotté, la crasse suit encore le chiffon
const FRONT = 0.01;                  // m devant la vitre ; les montants, plus épais, restent devant le voile
const TILE = Object.freeze({ w: 3, h: 3.8, px: 512, py: 648 });      // m couverts par le dessin, et ses pixels
const GLASSES = Object.freeze(ZONES.filter((z) => z.kind === 'glass'));
// m : haut du blanc de vitrier, écart entre deux ronds de brosse, rayon d'un rond ; wide, from : son dessin est plus large que celui de la crasse et
// décalé, pour que le raccord en miroir tombe toujours sur un montant.
const WHITE = Object.freeze({ top: 2.1, step: 0.21, swirl: 0.17, wide: 4, from: 1.2 });
const LAMP_X = 1.8;                  // m : le lampadaire du trottoir éclaire surtout les vitres de gauche
const AWAY = -99; const DUSK = 0.2;                    // force du jour en dessous de laquelle le lampadaire compte
const canvasBoard = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Blanc de vitrier : des ronds de brosse qui se chevauchent, un bord du haut irrégulier, quelques coulées. S'ajoute au canal bleu, sans toucher au reste.
function brushWhite(g, rnd) {
  const { top, step, swirl, wide } = WHITE; const m = TILE.px / wide; const ink = (a) => `rgba(0,0,255,${a})`; const low = (y) => TILE.py - y * m; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  g.fillStyle = ink(0.34); g.fillRect(0, low(top - 0.2), TILE.px, TILE.py);
  for (let y = 0; y < top; y += step) for (let x = -step; x < wide + step; x += step) {
    const big = swirl * (0.65 + 0.7 * rnd());
    const [cx, cy, from, way] = [(x + step * (rnd() - 0.5) * 0.7) * m, low(Math.min(top - big * (0.55 + 0.5 * rnd()), y + step * rnd())), rnd() * 6.3, rnd() < 0.5 ? 1 : -1];
    for (let hair = 0; hair < 9; hair += 1) { const r0 = (0.16 + hair * 0.1) * big * m; g.strokeStyle = ink(0.03 + 0.17 * rnd() ** 2); g.lineWidth = (0.01 + 0.012 * rnd()) * m; g.beginPath(); for (let k = 0; k <= 26; k += 1) { const a = from + way * k * 0.29; const r = r0 * (0.75 + 0.012 * k); if (k) g.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); else g.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.stroke(); }
  }
  for (let i = 0; i < 14; i += 1) { const x = rnd() * TILE.px; const y = low(top - 0.2 - rnd() * 1.4); g.strokeStyle = ink(0.16); g.lineWidth = (0.006 + 0.006 * rnd()) * m; g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd() * 3, y + (0.1 + 0.3 * rnd()) * m); g.stroke(); }
  g.globalCompositeOperation = 'source-over';
}

// Rouge : épaisseur de la crasse ; vert : coulures claires ; bleu : blanc de vitrier.
function drawGrime(board) {
  const { px: W, py: H } = TILE; const c = board(W, H); const g = c.getContext('2d'); const rnd = lottery(6421); const blob = (x, y, r, color, a) => { const f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${color},${a})`); f.addColorStop(1, `rgba(${color},0)`); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  g.fillStyle = 'rgb(92,0,0)'; g.fillRect(0, 0, W, H); const low = g.createLinearGradient(0, H * 0.55, 0, H); low.addColorStop(0, 'rgba(255,0,0,0)'); low.addColorStop(1, 'rgba(255,0,0,0.55)'); g.fillStyle = low; g.fillRect(0, 0, W, H); const high = g.createLinearGradient(0, 0, 0, H * 0.22); high.addColorStop(0, 'rgba(255,0,0,0.4)'); high.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = high; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 190; i += 1) blob(rnd() * W, rnd() * H, 14 + 60 * rnd(), rnd() < 0.55 ? '190,0,0' : '30,0,0', 0.1 + 0.16 * rnd());
  // Coulures : la pluie de vieux orages, plus sales à leur bout.
  for (let i = 0; i < 95; i += 1) { let x = rnd() * W; let y = rnd() * H * 0.7; const l = 40 + rnd() ** 2 * 330; const w = 0.8 + 2.2 * rnd(); const dark = rnd() < 0.45; g.lineCap = 'round'; for (let s = 0; s < l; s += 7) { const k = s / l; g.strokeStyle = dark ? `rgba(18,40,0,${0.1 + 0.16 * k})` : `rgba(225,90,0,${0.08 + 0.24 * k})`; g.lineWidth = w * (0.7 + 0.6 * k); g.beginPath(); g.moveTo(x, y); x += (rnd() - 0.5) * 1.7; y += 7; g.lineTo(x, y); g.stroke(); } blob(x, y, 3 + 3 * rnd(), '225,70,0', 0.3); }
  // Vieux coups de chiffon.
  for (let i = 0; i < 16; i += 1) { const [x, y, r, a] = [rnd() * W, H * (0.3 + 0.45 * rnd()), 22 + 42 * rnd(), rnd() * 6.3]; for (let k = 0; k < 7; k += 1) { g.strokeStyle = `rgba(28,0,0,${0.06 + 0.07 * rnd()})`; g.lineWidth = 2 + 4 * rnd(); g.beginPath(); g.arc(x, y, r + k * 3.4, a, a + 1.4 + rnd()); g.stroke(); } }
  for (let i = 0; i < 900; i += 1) { g.fillStyle = `rgba(235,30,0,${0.12 + 0.3 * rnd()})`; g.beginPath(); g.arc(rnd() * W, rnd() * H, 0.4 + 0.9 * rnd() ** 3, 0, 7); g.fill(); }
  brushWhite(g, lottery(2718));
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.MirroredRepeatWrapping; t.anisotropy = 4; return t;
}

const VERTEX = 'attribute vec2 masque; attribute vec2 hors; uniform vec2 uReste; varying float vHors; varying vec2 vMasque; varying vec2 vLieu; varying vec3 vVue; void main() { vHors = hors.x * ( hors.y < 0.5 ? uReste.x : uReste.y ); vMasque = masque; vLieu = position.xy; vec4 v = modelViewMatrix * vec4( position, 1.0 ); vVue = - v.xyz; gl_Position = projectionMatrix * v; }';
// La crasse cache un peu la rue et la voile d'une lumière diffuse. Le bord nettoyé garde quelques traits de chiffon. Le blanc, lui, cache presque
// tout : des formes y passent. La nuit, le lampadaire l'éclaire par-derrière ; vu de la rue, il le frappe en face.
const FRAGMENT = `uniform sampler2D uCrasse; uniform sampler2D uMasque; uniform float uJour; uniform float uCourant; uniform float uNuit; uniform vec2 uGens[ 2 ]; uniform vec2 uEclat; varying float vHors; varying vec2 vMasque; varying vec2 vLieu; varying vec3 vVue;
void main() {
  float reste = max( texture2D( uMasque, vMasque ).r, vHors ); vec4 dessin = texture2D( uCrasse, vec2( vLieu.x / ${TILE.w.toFixed(1)}, vLieu.y / ${TILE.h.toFixed(1)} ) ); float brosse = texture2D( uCrasse, vec2( vLieu.x - ${WHITE.from.toFixed(1)}, vLieu.y * ${(TILE.px / TILE.py).toFixed(4)} ) / ${WHITE.wide.toFixed(1)} ).b;
  float sale = smoothstep( 0.05, 0.95, reste + ( dessin.r - 0.35 ) * 0.9 * reste * ( 1.0 - reste ) ); float biais = 1.0 / max( abs( normalize( vVue ).z ), 0.3 );
  float epais = ( 0.2 + 2.6 * dessin.r * dessin.r + 0.7 * dessin.g ) * sale; float couvre = 1.0 - exp( - epais * 1.5 * biais );
  vec3 jour = vec3( 0.50, 0.44, 0.335 ) * uJour; vec3 neon = vec3( 0.20, 0.185, 0.16 ) * uCourant; vec3 nuit = vec3( 0.022, 0.021, 0.02 );
  vec3 teinte = ( nuit + jour + neon ) * mix( 0.45, 1.25, dessin.r ) + vec3( 0.12, 0.11, 0.09 ) * dessin.g * uJour;
  float onde = ( vLieu.x - uEclat.x ) / 0.35; float eclat = uEclat.y * exp( - onde * onde );
  // Quelqu'un passe tout près : il coupe la lumière de la rue, sa forme se devine sur le blanc.
  float ombre = 0.0; for ( int i = 0; i < 2; i ++ ) { vec2 g = uGens[ i ]; vec2 q = vec2( abs( vLieu.x - g.x ), vLieu.y ); float flou = 0.05 + 0.07 * g.y; float tete = length( ( q - vec2( 0.0, 1.62 ) ) / vec2( 0.115, 0.16 ) ) * 0.115 - 0.115; float corps = length( max( vec2( q.x - mix( 0.09, 0.15, smoothstep( 0.6, 1.2, q.y ) ), abs( q.y - 0.62 ) - 0.70 ), 0.0 ) ) - 0.13; ombre = max( ombre, 1.0 - smoothstep( - flou, flou, min( tete, corps ) ) ); }
  float voile = clamp( couvre * 0.86 + eclat * 0.22, 0.0, 0.95 ); float blanc = 0.95 * smoothstep( 0.0, 0.42, brosse ) * smoothstep( 0.08, 0.72, reste ); float loin = ( vLieu.x - ${LAMP_X.toFixed(1)} ) / 5.5;
  vec3 craie = ( vec3( 0.36, 0.345, 0.31 ) * uCourant + vec3( 0.50, 0.47, 0.41 ) * uJour + vec3( 0.118, 0.094, 0.071 ) * uNuit * ( 1.0 - 0.72 * ombre ) * ( 0.4 + 0.6 * exp( - loin * loin ) ) * ( gl_FrontFacing ? 2.7 : 1.65 ) ) * mix( 1.08, 0.86, dessin.r ) * mix( 0.62, 1.16, brosse );
  float cache = 1.0 - ( 1.0 - voile ) * ( 1.0 - blanc );
  gl_FragColor = vec4( mix( teinte + vec3( 1.0, 0.95, 0.85 ) * eclat, craie, blanc / max( cache, 0.001 ) ), cache );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Un pan de vitre montré sale. masque : place dans l'image des deux masques, ramenée au rectangle frotté ; hors : part de crasse que le
// chiffon n'atteint pas (haut de la vitre, bords), puis numéro de la vitrine.
function panel(zone, area, k) {
  const { a0, a1, b0, b1 } = spanOf(zone); const cuts = (lo, hi, from, to) => [...new Set([lo, ...[from - SPILL, from, to, to + SPILL].filter((v) => v > lo && v < hi), hi])].sort((p, q) => p - q); const [xs, ys] = [cuts(area.x0, area.x1, a0, a1), cuts(area.y0, area.y1, b0, b1)];
  const position = []; const masque = []; const hors = []; const index = []; const n = MASK_SIZE; const unit = (v, lo, hi) => Math.min(1 - 0.5 / n, Math.max(0.5 / n, (v - lo) / (hi - lo)));
  for (const y of ys) for (const x of xs) { const away = Math.max(a0 - x, x - a1, b0 - y, y - b1, 0); position.push(x, y, 0); masque.push((unit(x, a0, a1) + k) / GLASSES.length, unit(y, b0, b1)); hors.push(Math.min(1, away / SPILL), k); }
  for (let j = 0; j < ys.length - 1; j += 1) for (let i = 0; i < xs.length - 1; i += 1) { const a = j * xs.length + i; const c = a + xs.length; index.push(a, a + 1, c + 1, a, c + 1, c); }
  const g = new THREE.BufferGeometry(); for (const [name, list, size] of [['position', position, 3], ['masque', masque, 2], ['hors', hors, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size)); g.setIndex(index); return g;
}

// Renvoie { mesh, paint(zone, masque), finish(zone), update(dt, { day, power }), setView, dispose }.
export function createGlassDirt({ still = () => false, board = canvasBoard } = {}) {
  const n = MASK_SIZE; const W = n * GLASSES.length; const data = new Uint8Array(W * n); const mask = new THREE.DataTexture(data, W, n, THREE.RedFormat); mask.minFilter = THREE.LinearFilter; mask.magFilter = THREE.LinearFilter; mask.unpackAlignment = 1; mask.needsUpdate = true;
  const parts = GLASSES.flatMap((zone, k) => zone.areas.map((a) => panel(zone, a, k))); const geometry = mergeGeometries(parts); parts.forEach((g) => g.dispose());
  const uniforms = { uCrasse: { value: drawGrime(board) }, uMasque: { value: mask }, uJour: { value: 1 }, uCourant: { value: 0 }, uNuit: { value: 0 }, uGens: { value: [new THREE.Vector2(AWAY, 0), new THREE.Vector2(AWAY, 0)] }, uReste: { value: new THREE.Vector2(0, 0) }, uEclat: { value: new THREE.Vector2(0, 0) } };
  const material = new THREE.ShaderMaterial({ name: 'crasse-vitrine', uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide }); const mesh = new THREE.Mesh(geometry, material); mesh.name = 'crasse-vitrine'; mesh.renderOrder = 3; mesh.visible = false; mesh.position.z = -FRONT;
  const fading = new Map(); const dirty = new Set(); let plan = false; let glint = null; const show = () => { mesh.visible = !plan && (dirty.size > 0 || Boolean(glint)); };
  const setRim = (k, v) => { uniforms.uReste.value.setComponent(k, v); }; const clear = (k) => { for (let j = 0; j < n; j += 1) data.fill(0, j * W + k * n, j * W + (k + 1) * n); setRim(k, 0); mask.needsUpdate = true; };
  const indexOf = (id) => GLASSES.findIndex((z) => z.id === id);
  return {
    mesh, uniforms, data,
    paint(id, m) { const k = indexOf(id); if (k < 0 || fading.has(id)) return; const left = remains(m, GLASSES[k]); for (let j = 0; j < n; j += 1) data.set(left.subarray(j * n, (j + 1) * n), j * W + k * n); mask.needsUpdate = true; setRim(k, m.percent < 100 ? 1 : 0); if (m.percent < 100) dirty.add(id); else dirty.delete(id); show(); },
    // Vitrine finie : le haut et les bords s'effacent, un reflet clair la parcourt.
    finish(id, { quiet = false } = {}) {
      const k = indexOf(id); if (k < 0 || !dirty.has(id)) return; if (quiet) { clear(k); dirty.delete(id); show(); return; }
      fading.set(id, { k, t: 0 }); const s = spanOf(GLASSES[k]); if (!still()) glint = { from: s.a0 - 0.8, to: s.a1 + 0.8, t: 0 };
    },
    update(dt, { day = 1, power = 0 } = {}) {
      uniforms.uJour.value = day; uniforms.uCourant.value = power; uniforms.uNuit.value = Math.max(0, 1 - day / DUSK); if (glint) { glint.t += dt / 0.9; const k = Math.min(1, glint.t); uniforms.uEclat.value.set(glint.from + (glint.to - glint.from) * k, 0.9 * Math.sin(Math.PI * k)); if (k >= 1) { glint = null; uniforms.uEclat.value.y = 0; show(); } }
      for (const [id, f] of fading) { f.t += dt / (still() ? FINISH_SEC.still : FINISH_SEC.full); const keep = Math.max(0, 1 - f.t); for (let j = 0; j < n; j += 1) for (let i = f.k * n; i < (f.k + 1) * n; i += 1) data[j * W + i] = Math.min(data[j * W + i], Math.round(255 * keep)); setRim(f.k, keep); if (keep === 0) { fading.delete(id); dirty.delete(id); show(); } mask.needsUpdate = true; }
      return fading.size > 0 || Boolean(glint);
    },
    // Deux personnes au plus sur le trottoir, tout près de la vitre : [{ x, z }] du plan, ou null.
    shade(people) { uniforms.uGens.value.forEach((v, i) => { const p = people?.[i]; v.set(p ? p.x : AWAY, p ? Math.max(0, -p.z) : 0); }); },
    // Vitrines montrées avec d'autres masques, le temps d'une photo. Renvoie de quoi revenir.
    swap(masks) { const kept = Uint8Array.from(data); const [rx, ry] = uniforms.uReste.value.toArray(); const was = [...dirty]; const held = [...fading]; const shine = uniforms.uEclat.value.y; fading.clear(); uniforms.uEclat.value.y = 0; for (const [id, m] of Object.entries(masks)) this.paint(id, m); return () => { data.set(kept); uniforms.uReste.value.set(rx, ry); dirty.clear(); for (const id of was) dirty.add(id); for (const [id, f] of held) fading.set(id, f); uniforms.uEclat.value.y = shine; mask.needsUpdate = true; show(); }; },
    bare() { const was = mesh.visible; mesh.visible = false; return () => { mesh.visible = was; }; },
    setView(v) { plan = v === 'plan'; show(); },
    get visible() { return mesh.visible; },
    dispose() { geometry.dispose(); material.dispose(); uniforms.uCrasse.value.dispose(); mask.dispose(); },
  };
}
