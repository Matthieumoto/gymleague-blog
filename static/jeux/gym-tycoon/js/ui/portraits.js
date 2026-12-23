// Portraits et vignettes pris avec le moteur du jeu : mêmes modèles, mêmes corps, mêmes matières que dans la salle. La prise de vue se
// fait dans une image à part, avec autant de lampes que la salle : les programmes de rendu déjà prêts servent, rien n'est compilé, et aucun
// second moteur ne garde une deuxième copie des textures. Employé par thumbs.js, une image à la fois.
import * as THREE from 'three';
import { createBatch } from './batch.js';
import { createDarkroom } from './darkroom.js';
import { bodyOfClient } from './people-look.js';
import { HERO } from './people-data.js';

const FACE = Object.freeze({ fov: 14, eye: Object.freeze([-0.52, 0.16, -1.72]), look: Object.freeze([-0.02, 0.004, 0]), back: 0xdfe4e8 });      // m autour du milieu des yeux
const BODY = Object.freeze({ fov: 20, eye: Object.freeze([-1.75, 1.35, -6.3]), look: Object.freeze([0, 0.86, 0]), pose: 'attente', at: 0.4 });      // en pied, un peu de biais
const KEY = Object.freeze({ color: 0xfffaf3, power: 2.5, at: Object.freeze([-3, 6, -4.5]) }); const FILL = Object.freeze({ color: 0xffffff, power: 1.3, at: Object.freeze([5, 3, -2]) });
const AMBIENT = 0.95; const REACH = 2.4; const GAZE_STEPS = 24;

// frame(model, id) : caméra qui cadre une machine (thumbs.js).
export function createPortraits(stage, { frame }) {
  const { renderer, scene, assets, pbr, people3d } = stage; let studio = null;

  // Autant de lampes, de chaque genre, que la salle : sinon toutes les matières seraient à recompiler.
  function open() {
    const s = new THREE.Scene(); s.environment = scene.environment; s.environmentIntensity = AMBIENT; s.environmentRotation.copy(scene.environmentRotation); const main = [];
    scene.traverse((o) => {
      if (!o.isLight) return; const l = new o.constructor(0xffffff); l.intensity = 0; l.castShadow = o.castShadow; s.add(l); if (l.target) s.add(l.target); if (!l.castShadow) return;
      l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow, { bias: -0.0006, normalBias: 0.015, radius: 5 }); Object.assign(l.shadow.camera, { left: -REACH, right: REACH, top: REACH, bottom: -REACH }); main.push(l);
    });
    [KEY, FILL].forEach((k, i) => { const l = main[i]; if (!l) return; l.color.set(k.color); l.intensity = k.power; l.position.set(...k.at); });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.ShadowMaterial({ opacity: 0.16 })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    const batch = createBatch(pbr); s.add(batch.group);
    return { s, ground, darkroom: createDarkroom(renderer), batch, lights: main };
  }

  async function develop(cam, size, back) {
    const { s, darkroom } = studio; s.environment = scene.environment; const image = await darkroom.shoot(s, cam, size, { back });
    const c = document.createElement('canvas'); c.width = size.w; c.height = size.h; c.getContext('2d').putImageData(image, 0, 0); return c;
  }

  async function machine(id, size, order) {
    if (!await assets.load(id)) return null; for (const more of { dumbbell_rack: ['dumbbell'], kettlebell_rack: ['kettlebell'] }[id] ?? []) await assets.load(more); if (order.cancelled) return null; const o = assets.create(id); if (id === 'dumbbell_rack') assets.stockRack(o); if (id === 'kettlebell_rack') assets.stockKettlebells(o);
    const { s, ground, batch } = studio; const cam = frame(o, id); ground.visible = true; s.add(o); batch.add(o); s.updateMatrixWorld(true); batch.update();
    try { return await develop(cam, size); } finally { batch.remove(o); batch.update(); s.remove(o); if (id === 'dumbbell_rack') assets.clearStock(o); }
  }
  async function face(id, name, size, order) {
    const m = people3d.createPerson(id, { name, model: bodyOfClient(id, name), shadow: false }); await m.userData.ready; const { person, glasses } = m.userData;
    if (!person || order.cancelled) { people3d.disposePerson(m); return null; }
    const { s, ground, batch } = studio; ground.visible = false; s.add(m); people3d.updatePerson(m, { x: 0, z: 0, heading: 0 }, 0); if (glasses) { glasses.object.visible = true; batch.add(glasses.object); }
    person.update(0); s.updateMatrixWorld(true); const { LEye, REye } = person.bones; const [eyes, v] = [new THREE.Vector3(), new THREE.Vector3()]; LEye.getWorldPosition(eyes).add(REye.getWorldPosition(v)).multiplyScalar(0.5);
    const cam = new THREE.PerspectiveCamera(FACE.fov, size.w / size.h, 0.1, 12); cam.position.copy(eyes).add(v.set(...FACE.eye)); cam.lookAt(eyes.add(v.set(...FACE.look))); cam.updateMatrixWorld();
    // Quelques images pour rien : le regard et la tête viennent vers l'objectif.
    person.lookAt(cam.position); for (let i = 0; i < GAZE_STEPS; i += 1) person.update(1 / 30); s.updateMatrixWorld(true); batch.update();
    try { return await develop(cam, size, FACE.back); } finally { if (glasses) { batch.remove(glasses.object); batch.update(); } people3d.disposePerson(m); }
  }

  // Le héros en pied. look : Game.body().look, ou celui du départ.
  async function hero(look, size) {
    const m = people3d.createPerson('photo-heros', { model: HERO, corps: look, shadow: false }); await m.userData.ready; const { person } = m.userData; if (!person) { people3d.disposePerson(m); return null; }
    try {
      await person.dress({ corps: look }); const { s, ground, batch } = studio; ground.visible = true; s.add(m); const cam = new THREE.PerspectiveCamera(BODY.fov, size.w / size.h, 0.1, 20); cam.position.set(...BODY.eye); cam.lookAt(...BODY.look); cam.updateMatrixWorld();
      person.play(BODY.pose, { fade: 0, at: BODY.at }); person.action.time = BODY.at; person.lookAt(cam.position); for (let i = 0; i < GAZE_STEPS; i += 1) person.update(0.001); person.shape('clin', 0); s.updateMatrixWorld(true); batch.update(); return await develop(cam, size);
    } finally { people3d.disposePerson(m); }
  }

  return {
    // kind : 'face', 'machine', ou 'hero' (id : sa silhouette) ; size : { w, h }. Renvoie un canevas, ou null si le modèle manque (l'appelant a son repli). order.cancelled :
    // l'appelant n'attend plus ; un fichier arrivé trop tard ne vient pas se mêler à la prise de vue suivante.
    async shoot(kind, id, name, size, order = {}) { studio ??= open(); return kind === 'hero' ? hero(id, size) : kind === 'face' ? face(id, name, size, order) : machine(id, size, order); },
    dispose() { if (!studio) return; const { ground, darkroom, batch, lights } = studio; batch.dispose(); darkroom.dispose(); ground.geometry.dispose(); ground.material.dispose(); for (const l of lights) l.dispose(); studio = null; },
  };
}
