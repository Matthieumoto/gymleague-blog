// Toiles d'araignée : six voiles accrochés aux coins du plafond et sous deux luminaires, réunis en un seul appel de dessin. Chaque toile est
// faite de deux nappes courbes et de fils qui pendent ; le dessin des fils vient d'un canevas. Elles tremblent à peine ; prise au balai, une
// toile s'enroule sur elle-même, tombe et disparaît.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ZONES } from '../data/renov.js';
import { lottery } from './dirt-traces.js';
import { P } from './materials.js';

const WEBS = Object.freeze(ZONES.filter((z) => z.kind === 'web'));
const PX = 1024; const GRID = 10; const FALL_SEC = Object.freeze({ full: 0.55, still: 0.2 });
const GLOW = Object.freeze({ off: 0.09, on: 0.42 });
const canvasBoard = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

// Quart de toile : les fils partent du coin haut gauche, les liens s'affaissent entre eux. Quelques trous, de la poussière prise dedans.
// Bande du bas de l'image : fils poussiéreux qui pendent.
function drawWeb(board) {
  const c = board(PX, PX); const g = c.getContext('2d'); const rnd = lottery(2203); g.clearRect(0, 0, PX, PX); g.lineCap = 'round'; const R = PX * 0.74;
  const thread = (a, w, from, to, bend = 0) => { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(...from); g.quadraticCurveTo((from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2 + Math.abs(bend) * 0.8, ...to); g.stroke(); };
  const spokes = Array.from({ length: 12 }, (_, i) => { const a = 0.02 + (Math.PI / 2 - 0.04) * ((i + (i % 11 ? (rnd() - 0.5) * 0.5 : 0)) / 11); const l = R * (0.78 + 0.22 * rnd()) * (i % 11 ? 0.93 : 1); return { a, l, at: (r) => [Math.cos(a) * r, Math.sin(a) * r] }; });
  g.save(); g.shadowColor = 'rgba(255,255,255,0.55)'; g.shadowBlur = 5; for (const s of spokes) thread(0.6 + 0.3 * rnd(), 3 + 2.6 * rnd(), [0, 0], s.at(s.l), (rnd() - 0.5) * 12);
  for (let r = 26; r < R * 0.95; r += 13 + 15 * rnd() + r * 0.03) for (let i = 0; i < spokes.length - 1; i += 1) { if (rnd() < 0.1 + r / R * 0.16) continue; const [p, q] = [spokes[i], spokes[i + 1]]; const [ra, rb] = [r * (0.97 + 0.06 * rnd()), r * (0.97 + 0.06 * rnd())]; if (ra > p.l || rb > q.l) continue; const [a, b] = [p.at(ra), q.at(rb)]; const m = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); const pull = 1 - (0.07 + 0.05 * rnd()); g.strokeStyle = `rgba(255,255,255,${0.45 + 0.45 * rnd()})`; g.lineWidth = 1.8 + 2.4 * rnd(); g.beginPath(); g.moveTo(...a); g.quadraticCurveTo(((a[0] + b[0]) / 2) * pull, ((a[1] + b[1]) / 2) * pull + m * 0.02, ...b); g.stroke(); }
  g.restore();
  // Voile fin et poussière : la toile est vieille, elle a tout attrapé.
  const haze = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.8); haze.addColorStop(0, 'rgba(255,255,255,0.75)'); haze.addColorStop(0.3, 'rgba(255,255,255,0.34)'); haze.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = haze; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R * 0.8, 0, Math.PI / 2); g.fill();
  for (let i = 0; i < 260; i += 1) { const [a, r] = [rnd() * Math.PI / 2, R * 0.86 * Math.sqrt(rnd())]; const s = 1.6 + 7 * rnd() ** 4; const f = g.createRadialGradient(Math.cos(a) * r, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(a) * r, s * 1.6); f.addColorStop(0, `rgba(255,255,255,${0.4 + 0.5 * rnd()})`); f.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = f; g.fillRect(Math.cos(a) * r - 14, Math.sin(a) * r - 14, 28, 28); }
  // Fils pendants, dans la bande libre du bas.
  const y0 = PX * 0.8; for (let i = 0; i < 26; i += 1) { const y = y0 + 8 + (PX * 0.19 - 16) * ((i + 0.5) / 26); const l = PX * (0.25 + 0.7 * rnd()); let x = 4; let yy = y; const w = 2.6 + 3.4 * rnd(); while (x < l) { const k = x / l; g.strokeStyle = `rgba(255,255,255,${(0.75 - 0.5 * k) * (0.6 + 0.4 * rnd())})`; g.lineWidth = w * (1.15 - 0.6 * k) * (rnd() < 0.12 ? 2.1 : 1); const nx = x + 16; const ny = yy + (rnd() - 0.5) * 2.2; g.beginPath(); g.moveTo(x, yy); g.lineTo(nx, ny); g.stroke(); x = nx; yy = ny; } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t;
}

// Nappe courbe entre le coin o et ses deux bras a et b (vecteurs) : le milieu s'affaisse de sag mètres. u le long de a, v le long de b.
function sheet({ o, a, b, sag }, k, hub) {
  const position = []; const normal = []; const uv = []; const fil = []; const index = []; const n = new THREE.Vector3().crossVectors(a, b).normalize(); const p = new THREE.Vector3();
  for (let j = 0; j <= GRID; j += 1) for (let i = 0; i <= GRID; i += 1) { const [u, v] = [i / GRID, j / GRID]; const free = 4 * u * v * Math.max(0, 1.35 - u - v); p.copy(o).addScaledVector(a, u).addScaledVector(b, v); p.y -= sag * free * 1.9; position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(u * 0.76, v * 0.76); fil.push(k, Math.min(1, free * 1.6)); }
  for (let j = 0; j < GRID; j += 1) for (let i = 0; i < GRID - j; i += 1) { const q = j * (GRID + 1) + i; const r = q + GRID + 1; index.push(q, r, q + 1); if (i < GRID - j - 1) index.push(q + 1, r, r + 1); }
  return geometryOf(position, normal, uv, fil, index, hub);
}
// Fils qui pendent d'un point : bande étroite et souple, tournée vers la salle.
function strands(o, along, length, k, hub, row) {
  const position = []; const normal = []; const uv = []; const fil = []; const index = []; const n = new THREE.Vector3(along.z, 0, -along.x).normalize(); const p = new THREE.Vector3();
  for (let j = 0; j <= GRID; j += 1) for (const side of [0, 1]) { const t = j / GRID; p.copy(o).addScaledVector(along, side); p.y -= length * t; p.addScaledVector(n, 0.03 * Math.sin(t * 5 + row)); position.push(p.x, p.y, p.z); normal.push(n.x, n.y, n.z); uv.push(t * 0.97, 0.8 + 0.19 * side); fil.push(k, t); }
  for (let j = 0; j < GRID; j += 1) { const q = j * 2; index.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } return geometryOf(position, normal, uv, fil, index, hub);
}
function geometryOf(position, normal, uv, fil, index, hub) {
  const g = new THREE.BufferGeometry(); const moyeu = []; for (let i = 0; i < position.length / 3; i += 1) moyeu.push(hub.x, hub.y, hub.z); for (const [name, list, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['fil', fil, 2], ['moyeu', moyeu, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size)); g.setIndex(index); return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Coin de deux murs sous le plafond : une nappe presque à plat, une autre contre l'arête, des fils. sx, sz : sens vers la salle.
function corner(zone, k, room, rnd) {
  const { point } = zone; const sx = point.x < room.w / 2 ? 1 : -1; const back = point.z > room.d / 2; const x = sx > 0 ? 0.012 : room.w - 0.012; const wall = zone.id === 'web_3' ? 4.312 : back ? room.d - 0.012 : 0.02; const sz = zone.id === 'web_3' || !back ? 1 : -1; const y = room.h - 0.03; const o = P(x, wall, y); const [ax, az] = [V(sx, 0, 0), V(0, 0, -sz)]; const hub = P(point.x, point.z, point.y);
  const size = 1.12 + 0.2 * rnd(); return [sheet({ o: o.clone(), a: ax.clone().multiplyScalar(size), b: az.clone().multiplyScalar(size * 0.92).add(V(0, -0.16, 0)), sag: 0.15 }, k, hub), sheet({ o: o.clone().add(V(0, -0.05, 0)), a: ax.clone().multiplyScalar(size * 0.62).add(az.clone().multiplyScalar(0.05)), b: V(0, -size * 0.86, 0).add(az.clone().multiplyScalar(0.16)), sag: 0.05 }, k, hub),
    sheet({ o: o.clone().add(V(0, -0.02, 0)), a: az.clone().multiplyScalar(size * 0.7).add(ax.clone().multiplyScalar(0.04)), b: V(0, -size * 0.7, 0).add(ax.clone().multiplyScalar(0.13)), sag: 0.05 }, k, hub),
    strands(o.clone().addScaledVector(ax, 0.16).addScaledVector(az, 0.4).add(V(0, -0.1, 0)), ax.clone().multiplyScalar(0.13).add(az.clone().multiplyScalar(-0.06)), 0.85, k, hub, 1), strands(o.clone().addScaledVector(ax, 0.42).addScaledVector(az, 0.12).add(V(0, -0.07, 0)), az.clone().multiplyScalar(0.12), 0.55, k, hub, 3)];
}
// Bout d'un luminaire : la toile va de la réglette au plafond, et des fils en pendent.
function fixture(zone, k, room) {
  const { point } = zone; const y = room.h; const hub = P(point.x, point.z, point.y); const s = zone.id === 'web_5' ? -1 : 1; const o = P(point.x, point.z, y - 0.01); const x = V(s, 0, 0); const z = V(0, 0, 1);
  return [sheet({ o: o.clone().addScaledVector(x, 0.02), a: x.clone().multiplyScalar(0.95), b: V(0, -0.5, 0).addScaledVector(x, -0.12), sag: 0.03 }, k, hub), sheet({ o: o.clone().addScaledVector(z, 0.05), a: z.clone().multiplyScalar(0.9).addScaledVector(x, 0.1), b: V(0, -0.46, 0).addScaledVector(z, -0.05), sag: 0.03 }, k, hub), sheet({ o: o.clone().addScaledVector(z, -0.05), a: z.clone().multiplyScalar(-0.8).addScaledVector(x, -0.2), b: V(0, -0.44, 0).addScaledVector(z, 0.05), sag: 0.03 }, k, hub),
    strands(o.clone().add(V(s * 0.1, -0.09, -0.07)), V(0.03, 0, 0.15), 0.95, k, hub, 2), strands(o.clone().add(V(-s * 0.22, -0.09, 0.02)), V(0.14, 0, 0.04), 0.6, k, hub, 5)];
}

// L'animation vit dans le programme : fil = (numéro, souplesse), moyeu = point pris par le balai. uParti : avancement de la chute.
function animate(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 fil; attribute vec3 moyeu; uniform float uParti[ ${WEBS.length} ]; uniform float uTemps; uniform float uSouffle; varying float vReste;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      float parti = uParti[ int( fil.x + 0.5 ) ]; vReste = 1.0 - smoothstep( 0.55, 1.0, parti );
      transformed += uSouffle * fil.y * vec3( sin( uTemps * 0.9 + position.y * 5.0 + fil.x ), 0.4 * sin( uTemps * 1.3 + position.x * 4.0 ), cos( uTemps * 0.7 + position.y * 4.0 + fil.x * 2.0 ) ) * 0.012;
      if ( parti > 0.0 ) { float e = smoothstep( 0.0, 0.62, parti ); vec3 bras = transformed - moyeu; float tour = e * 5.5; float c = cos( tour ); float s = sin( tour ); bras.xz = mat2( c, s, - s, c ) * bras.xz; transformed = moyeu + bras * ( 1.0 - 0.9 * e ); transformed.y -= 1.5 * parti * parti; }
      if ( parti >= 1.0 ) transformed = moyeu;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vReste;').replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n  diffuseColor.a *= vReste; if ( diffuseColor.a < 0.004 ) discard;')
      // Des fils, pas une plaque : la lumière les prend de tous les côtés.
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  normal = normalize( mix( normal, normalize( vViewPosition ), 0.55 ) );');
  };
  material.customProgramCacheKey = () => 'gl-toiles'; return material;
}

// Renvoie { mesh, set(zone, là), finish(zone), update(dt), setView, dispose }.
export function createWebs(plan, { still = () => false, board = canvasBoard } = {}) {
  const rnd = lottery(977); const parts = WEBS.flatMap((z, k) => (['web_5', 'web_6'].includes(z.id) ? fixture(z, k, plan.room) : corner(z, k, plan.room, rnd))); const geometry = mergeGeometries(parts); parts.forEach((g) => g.dispose());
  const uniforms = { uParti: { value: WEBS.map(() => 1) }, uTemps: { value: 0 }, uSouffle: { value: 1 } }; const map = drawWeb(board);
  const material = animate(new THREE.MeshStandardMaterial({ name: 'toiles', map, color: 0xc2bcb0, roughness: 1, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, emissive: 0x8a857a, emissiveMap: map, emissiveIntensity: GLOW.off }), uniforms);
  const mesh = new THREE.Mesh(geometry, material); mesh.name = 'toiles'; mesh.receiveShadow = false; mesh.castShadow = false; mesh.renderOrder = 4; mesh.frustumCulled = false; const falling = new Map(); let plan3d = false; const gone = uniforms.uParti.value; const show = () => { mesh.visible = !plan3d && gone.some((v) => v < 1); }; show();
  const indexOf = (id) => WEBS.findIndex((z) => z.id === id);
  return {
    mesh, uniforms,
    set(id, there) { const k = indexOf(id); if (k < 0) return; falling.delete(k); gone[k] = there ? 0 : 1; show(); },
    finish(id, { quiet = false } = {}) { const k = indexOf(id); if (k < 0 || gone[k] >= 1) return; if (quiet) { this.set(id, false); return; } falling.set(k, 0); },
    has: (id) => gone[indexOf(id)] < 1 && !falling.has(indexOf(id)),
    // power : néons allumés, de 0 à 1 ; la lumière qui rebondit au plafond éclaircit les fils.
    update(dt, { power = 0 } = {}) {
      if (!mesh.visible) return false; material.emissiveIntensity = GLOW.off + (GLOW.on - GLOW.off) * power; const calm = still(); uniforms.uSouffle.value = calm ? 0 : 1; if (!calm) uniforms.uTemps.value += dt; if (!falling.size) return false;
      for (const [k, t] of falling) { const next = t + dt / (calm ? FALL_SEC.still : FALL_SEC.full); if (next >= 1) { falling.delete(k); gone[k] = 1; } else { falling.set(k, next); gone[k] = next; } } show(); return true;
    },
    // Toutes là, ou toutes parties, le temps d'une photo. Renvoie de quoi revenir.
    swap(there) { const kept = [...gone]; gone.fill(there ? 0 : 1); show(); return () => { kept.forEach((v, k) => { gone[k] = v; }); show(); }; },
    setView(v) { plan3d = v === 'plan'; show(); },
    dispose() { geometry.dispose(); material.dispose(); map.dispose(); },
  };
}
