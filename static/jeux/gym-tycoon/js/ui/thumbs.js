// Images rendues à partir des modèles du jeu : tête d'un personnage (HUD, appel, comptoir, avis) et machine (pose, catalogue).
// Avec le moteur du jeu (stage), ce sont les vrais modèles (portraits.js) ; sinon, ou si un fichier manque, les formes simples et
// un seul moteur secondaire pour toute la page, une image au plus par appel de pump() (une par trame), cache par identifiant.
// face() et machine() rendent tout de suite un élément à poser dans la page ; l'image y est copiée quand elle est prête.
// Aucune donnée de jeu, aucune règle. Le PC (catalogue, stock, avis) utilise le même objet. Les machines restent en mémoire (onze
// images) ; les visages sont bornés, les plus anciens sont libérés : de nouvelles personnes arrivent chaque jour.
import * as THREE from 'three';
import { h } from './dom.js';
import { plainFace } from '../fp/face.js';
import { DEFS } from '../data/catalog.js';
import { buildMachine } from './machines.js';
import { createPerson } from './people.js';
import { createPortraits } from './portraits.js';
import { atMost } from './stage-load.js';
import { touch, overflow } from './recent.js';
import { PURGE } from '../sim/purge.js';

export const FACE_SIZE = Object.freeze({ w: 200, h: 200 });
export const MACHINE_SIZE = Object.freeze({ w: 600, h: 440 });
export const MAX_FACES = PURGE.reviews + 12;                // visages gardés en mémoire (160 Ko chacun) : un par avis gardé, plus la salle
const LOOKS = Object.freeze({ marc: 'marc232' });           // graine d'apparence d'un personnage qu'on n'entend qu'au téléphone
const FILL = 0.86;                                          // part du cadre remplie par la machine
const SHOT_SEC = 15;                                        // au-delà, le fichier d'un portrait ne répond pas : formes simples, et au suivant
const FRAMING_PASSES = 40;
const MACHINE_FOV = 20;
const MAX_POINTS = 160;                                     // points lus par morceau : assez pour cadrer un modèle détaillé
// Angle de vue de chaque machine (x à droite, y en haut, z vers l'arrière) : la face qui la fait reconnaître, du côté par où l'on arrive (data/facing.js).
const VIEW = Object.freeze({ bench: [-1, 0.42, 0.8], bike_upright: [-1, 0.36, 0.55], lockers: [-0.55, 0.32, -1], wc: [0.75, 0.55, -1], carry_lane: [-0.9, 0.75, -0.8], treadmill: [-1, 0.42, 0.72], lat_pulldown: [-0.9, 0.35, -1], leg_curl: [-1, 0.4, -0.85], pec_fly: [-0.8, 0.3, -1], cable_station: [-0.75, 0.3, 1], rower: [-1, 0.45, 0.6], pullup_bar: [-0.75, 0.25, 1], incline_bench: [-1, 0.42, 0.8] });
const DEFAULT_VIEW = [-0.85, 0.42, -1];

function studio(renderer) {
  const room = new THREE.Scene();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 10), new THREE.MeshBasicMaterial({ color: 0xb9bcc2, side: THREE.BackSide })); room.add(wall);
  for (const [x, y, z, w, ht, d] of [[0, 2.9, 0, 7, 0.1, 4], [-4.9, 1.5, 0, 0.1, 3, 6], [4.9, 1.8, 2, 0.1, 2, 4], [0, 1.6, 4.9, 6, 2.4, 0.1]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, ht, d), new THREE.MeshBasicMaterial({ color: 0xffffff })); l.position.set(x, y, z); room.add(l);
  }
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(room, 0.04).texture; pm.dispose();
  return env;
}
function lightScene(env, intensity) {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = intensity;
  const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(-3, 6, -4.5); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0005; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(5, 3, -2);
  s.add(sun, fill);
  return s;
}
// Formes, matières et lumières : une lumière qui porte une ombre garde sinon sa carte de 1024 × 1024 dans le moteur.
export function release(root) { root.traverse((o) => { o.geometry?.dispose?.(); if (o.isLight) o.dispose?.(); for (const m of [o.material].flat()) m?.dispose?.(); }); }

// Recule la caméra jusqu'à ce que la machine remplisse le cadre, puis la recentre.
function frameMachine(model, dir) {
  const cam = new THREE.PerspectiveCamera(MACHINE_FOV, MACHINE_SIZE.w / MACHINE_SIZE.h, 0.1, 60); const v = new THREE.Vector3(); const pts = [];
  model.updateMatrixWorld(true);
  model.traverse((o) => {
    const p = o.isMesh ? o.geometry.attributes.position : null; if (!p) return;
    if (o.isInstancedMesh) { o.computeBoundingBox(); const { min, max } = o.boundingBox; for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) pts.push(new THREE.Vector3(x, y, z).applyMatrix4(o.matrixWorld)); return; }
    for (let i = 0; i < p.count; i += Math.max(3, Math.ceil(p.count / MAX_POINTS))) pts.push(v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).clone());
  });
  const target = new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()); let dist = 3;
  for (let k = 0; k < FRAMING_PASSES; k += 1) {
    cam.position.copy(target).addScaledVector(dir, dist); cam.lookAt(target); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const b = { x0: 9, x1: -9, y0: 9, y1: -9 };
    for (const q of pts) { v.copy(q).project(cam); b.x0 = Math.min(b.x0, v.x); b.x1 = Math.max(b.x1, v.x); b.y0 = Math.min(b.y0, v.y); b.y1 = Math.max(b.y1, v.y); }
    const half = Math.tan((MACHINE_FOV / 2) * (Math.PI / 180)) * dist; const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0); const up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    target.addScaledVector(right, ((b.x0 + b.x1) / 2) * half * cam.aspect).addScaledVector(up, ((b.y0 + b.y1) / 2) * half);
    dist *= 1 + (Math.max(b.x1 - b.x0, b.y1 - b.y0) / 2 / FILL - 1) * 0.8;
  }
  return cam;
}

const viewOf = (id) => new THREE.Vector3(...(VIEW[id] ?? DEFAULT_VIEW)).normalize();

// stage : objets partagés du rendu (stage.js), facultatif. shotSec : patience pour un portrait.
export function createThumbs({ stage = null, shotSec = SHOT_SEC } = {}) {
  const cache = new Map();        // clé → { source (canvas) | null, waiting: [élément] }
  let queue = []; let engine = null; let broken = false; let busy = false;
  const portraits = stage ? createPortraits(stage, { frame: (model, id) => frameMachine(model, viewOf(id)) }) : null;

  // Moteur secondaire, créé au premier besoin. Refusé par le navigateur : les cadres gardent leur initiale ou leur fond.
  function start() {
    try {
      const canvas = document.createElement('canvas'); const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
      r.setPixelRatio(1); r.setClearColor(0xffffff, 0); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
      engine = { canvas, r, env: studio(r) };
    } catch { broken = true; }
  }
  function shoot(kind, id) {
    const { r, env, canvas } = engine; const size = kind === 'face' ? FACE_SIZE : MACHINE_SIZE; const model = kind === 'face' ? createPerson(LOOKS[id] ?? id) : buildMachine(id);
    const s = lightScene(env, kind === 'face' ? 0.8 : 0.95); let cam;
    if (kind === 'face') { cam = new THREE.PerspectiveCamera(12.6, 1, 0.1, 20); cam.position.set(-0.7, 2.2, -1.95); cam.lookAt(0, 1.6, 0); } else {
      model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.16 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
      cam = frameMachine(model, viewOf(id));
    }
    s.add(model); r.setSize(size.w, size.h, false); r.render(s, cam); release(s);
    const out = document.createElement('canvas'); out.width = size.w; out.height = size.h; out.getContext('2d').drawImage(canvas, 0, 0);
    return out;
  }
  function deliver(el, source) {
    const c = h('canvas', { width: source.width, height: source.height, 'aria-hidden': 'true' }); c.getContext('2d')?.drawImage(source, 0, 0);
    el.append(c); el.dataset.ready = 'true';
  }
  const free = (source) => { source.width = 0; source.height = 0; };
  // Un visage revu repasse en fin de file ; au-delà de la borne, le moins récent est libéré.
  function served(key) {
    touch(cache, key);
    for (const k of overflow(cache, MAX_FACES, (name, e) => name.startsWith('face:') && Boolean(e.source))) { free(cache.get(k).source); cache.delete(k); }
  }
  function request(kind, id, el, name) {
    const key = `${kind}:${id}`; const known = cache.get(key);
    if (known?.source) { deliver(el, known.source); served(key); return el; }
    if (known) known.waiting.push(el); else { cache.set(key, { source: null, waiting: [el] }); queue = [...queue, { key, kind, id, name }]; }
    return el;
  }

  // Image en formes simples, avec le moteur secondaire. null : le navigateur l'a refusé.
  function simple(job) { if (!engine && !broken) start(); try { return engine ? shoot(job.kind, job.id) : null; } catch { return null; } }
  function finish(job, source) { const entry = cache.get(job.key); if (!entry || !source) return; entry.source = source; entry.waiting.forEach((el) => deliver(el, source)); entry.waiting = []; served(job.key); }

  return {
    // Visage rond (initiale en attendant). id : personne de la simulation, ou l'appelant (« marc »).
    face(id, name) { const el = plainFace(id, name); return id ? request('face', String(id), el, name) : el; },
    // Vignette d'une machine du catalogue (fond clair en attendant) ; référence inconnue : cadre vide.
    machine(def) { const el = h('span', { class: 'thumb', 'aria-hidden': 'true' }); return Object.hasOwn(DEFS, def ?? '') ? request('machine', def, el) : el; },
    // Prépare des images sans les afficher (pendant le voile de départ).
    warm(faces = [], machines = []) { faces.forEach((id) => request('face', id, h('span', {}))); machines.forEach((d) => request('machine', d, h('span', {}))); },
    // À appeler une fois par trame : rend au plus une image. Renvoie true s'il en reste.
    pump() {
      if (busy) return true;
      if (portraits && queue.length) {
        const [job, ...rest] = queue; queue = rest; busy = true;
        const order = { cancelled: false }; const shot = portraits.shoot(job.kind, job.id, job.name, job.kind === 'face' ? FACE_SIZE : MACHINE_SIZE, order).catch(() => null);
        atMost(shot, shotSec).then(async (done) => { order.cancelled = !done; finish(job, (done ? await shot : null) ?? simple(job)); }).finally(() => { busy = false; });
        return true;
      }
      if (!queue.length || broken) return false;
      if (!engine) { start(); return !broken; }
      const [job, ...rest] = queue; queue = rest; const entry = cache.get(job.key);
      try { entry.source = shoot(job.kind, job.id); } catch { return queue.length > 0; }
      entry.waiting.forEach((el) => deliver(el, entry.source)); entry.waiting = []; served(job.key);
      return queue.length > 0;
    },
    get pending() { return queue.length; },
    // Page quittée : images et moteur secondaire rendus au navigateur.
    dispose() {
      cache.forEach((e) => { if (e.source) free(e.source); }); cache.clear(); queue = [];
      if (engine) { engine.env.dispose(); engine.r.dispose(); engine.r.forceContextLoss(); engine = null; }
    },
  };
}
