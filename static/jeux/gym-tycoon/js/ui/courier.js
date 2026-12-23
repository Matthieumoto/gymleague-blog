// Le livreur, son diable et ses cartons, et la camionnette dehors (street-van.js). Rendu seulement : fp/delivery.js dit où il en est, la partie a déjà
// ses articles. Le diable et les cartons sont créés avant l'ouverture et partent dans les lots ; le corps vient de la bibliothèque des clients.
import * as THREE from 'three';
import { P, block, rod } from './shapes.js';
import { reachHand } from './people-reach.js';
import { createStreetVan } from './street-van.js';
import { CARTON } from '../sim/storage.js';
import { BODIES } from '../data/bodies.js';

const WHO = Object.freeze({ id: 'livreur', name: 'Le livreur', model: BODIES.livreur });
const LOAD = 3;                      // cartons montrés sur le diable, même s'il en livre davantage
// Diable, debout, repère de l'axe des roues : x à droite, y vers le haut, z vers celui qui pousse.
const CART = Object.freeze({ half: 0.13, top: 1.03, axle: 0.1, wheel: 0.1, r: 0.0125, grip: 0.13, plate: 0.02 });
const LEAN = Object.freeze({ walk: 0.66, rest: 0.13, rate: 5, ahead: 0.3 });      // rad ; vitesse de bascule ; m entre le corps et les poignées
const STEADY = 1.2;                  // rad/s : au-delà, il tourne, diable redressé
const POLE = Object.freeze({ side: 0.5, down: 1 });
const [grip, pole, ahead] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

function buildCart(pbr) {
  const g = new THREE.Group(); g.name = 'diable'; const lean = new THREE.Group(); lean.position.y = CART.axle; g.add(lean); const blue = 'metal-peint.stratifie-bleu'; const { half, top, r } = CART; const y0 = CART.plate - CART.axle;
  const bar = (name, a, b, radius = r) => lean.add(rod(pbr, name, new THREE.Vector3(...a), new THREE.Vector3(...b), radius));
  for (const s of [-1, 1]) {
    bar(blue, [s * half, y0, -0.03], [s * half, top, -0.03]); bar(blue, [s * half, top - 0.01, -0.03], [s * half, top + 0.02, CART.grip - 0.03]); bar('metal-peint.gomme', [s * half, top + 0.008, CART.grip * 0.25], [s * half, top + 0.022, CART.grip], 0.0165);
    bar('metal-peint.gomme', [s * (half + 0.045), 0, 0.03], [s * (half + 0.085), 0, 0.03], CART.wheel); bar('acier-brosse', [s * (half + 0.043), 0, 0.03], [s * (half + 0.088), 0, 0.03], 0.034);
  }
  for (const y of [0.24, 0.55, 0.86]) bar(blue, [-half, y, -0.03], [half, y, -0.03], 0.009); bar('acier-brosse', [-half - 0.05, 0, 0.03], [half + 0.05, 0, 0.03], 0.008);
  lean.add(block(pbr, 'acier-brosse', -0.19, 0.19, 0.035, 0.25, y0 - 0.006, y0)); return { group: g, lean };
}

// stage : objets partagés (stage.js) ; room : la rue et la porte (room.js). Renvoie { set(vue), update(dt), near(x, z, portée), at, dispose }.
export function createCourier(world, { stage, room, onError = () => {} }) {
  const { people3d, batch, assets, pbr } = stage; const { group: cart, lean } = buildCart(pbr); cart.visible = false; world.add(cart); batch.add(cart); const real = assets.has('carton');
  const boxes = Array.from({ length: real ? LOAD : 0 }, (_, i) => { const o = assets.create('carton'); o.position.set(0, CART.plate - CART.axle + i * CARTON.h, -0.05 - CARTON.d / 2); o.rotation.y = (i % 2 ? 1 : -1) * 0.02; o.visible = false; lean.add(o); batch.add(o); return o; });
  let van = null; let man = null; let view = null; let tilt = LEAN.rest; let yaw = 0; let turning = 0;
  function leave() { if (man) people3d.disposePerson(man); man = null; cart.visible = false; }
  function handle(side, x) { grip.set(x, CART.top + 0.015, CART.grip * 0.7); lean.localToWorld(grip); const face = man.rotation.y; pole.set(Math.cos(face) * POLE.side * side, -POLE.down, -Math.sin(face) * POLE.side * side); reachHand(man.userData.person.bones, side > 0 ? 'R' : 'L', grip, pole); }

  function walk(p, dt) {
    if (!man) { man = people3d.createPerson(WHO.id, { name: WHO.name, model: WHO.model }); world.add(man); yaw = Math.atan2(-p.ux, p.uz); tilt = LEAN.rest; turning = 0; }
    people3d.updatePerson(man, { x: p.x, z: p.z, heading: null, holding: true, state: 'walk' }, dt); const { person } = man.userData; cart.visible = Boolean(person); if (!person) return;
    man.position.y = p.y; const face = man.rotation.y; const spin = Math.abs(Math.atan2(Math.sin(face - yaw), Math.cos(face - yaw))) / Math.max(dt, 1e-3); yaw = face; turning += (spin - turning) * Math.min(1, dt * 12);
    // En marche il le couche vers lui ; arrêté, ou dans un demi-tour, il le tient debout : rien ne balaie les murs.
    const wanted = view.moving && turning < STEADY ? LEAN.walk : LEAN.rest; tilt += (wanted - tilt) * (1 - Math.exp(-LEAN.rate * dt)); lean.rotation.x = tilt;
    const reach = LEAN.ahead + CART.top * Math.sin(tilt) + CART.grip * Math.cos(tilt); ahead.set(-Math.sin(face), 0, -Math.cos(face)); cart.position.copy(man.position).addScaledVector(ahead, reach); cart.rotation.y = face; cart.updateMatrixWorld(true); man.updateMatrixWorld(true);
    handle(1, CART.half); handle(-1, -CART.half);
  }
  return {
    // La rue est là : la camionnette se charge, une fois la partie ouverte.
    load() { if (!van && room.streetOk) van = createStreetVan(room.street, { onError }); return van?.ready ?? Promise.resolve(false); },
    // v : { van: null ou { x, d, run }, walker: null ou { x, z, ux, uz, y }, moving, cargo } (ui/deliveryctl.js), ou null.
    set(v) { view = v; },
    update(dt) { van?.place(view?.van ?? null); room.street?.traffic?.hold(Boolean(view)); if (!view?.walker) { if (man) leave(); } else walk(view.walker, dt); const n = view?.walker ? Math.min(LOAD, view.cargo) : 0; boxes.forEach((o, i) => { o.visible = i < n; }); },
    near: (x, z, reach) => Boolean(man) && Math.hypot(man.position.x - x, -man.position.z - z) < reach,
    // Où est le livreur (m, repère du jeu), pour les sons et les captures.
    get at() { return man ? { x: man.position.x, z: -man.position.z } : null; }, get man() { return man; }, get cart() { return cart; },
    dispose() { leave(); for (const o of [cart, ...boxes]) batch.remove(o); cart.removeFromParent(); van?.dispose(); },
  };
}
