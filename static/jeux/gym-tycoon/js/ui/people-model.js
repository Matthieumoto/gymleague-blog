// Personnages réalistes : chargement à la demande, copies légères qui partagent géométrie et images, animations communes,
// clignement, regard, version allégée au loin. Corps et visages : Microsoft Rocketbox (MIT), voir assets/people/LICENCE-ROCKETBOX.txt.
// Repère local : pieds à y = 0, l'avant regarde vers -z, comme les machines.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { bodyMaterial, hairMaterial, loadMap, roundNormals } from './people-material.js';
import { lidsOf } from './people-lids.js';
import { createGaze } from './people-gaze.js';
import { BEARING_BONES, createBearing, createStance } from './people-stance.js';
import { createHeroBody } from './people-hero.js';
import { createWardrobe } from './people-outfits.js';
import { createMoves } from './people-moves.js';
import { withStand } from './people-stand.js';
import { FAR, FITTED, FREE, HERO, MAP_WIDTH, PEOPLE, moveName } from './people-data.js';
import { fetchOk, insist } from './insist.js';

export const PEOPLE_BASE = new URL('../../assets/people/', import.meta.url).href;
const FADE = 0.3;                    // s : fondu entre deux animations
const BLINK = Object.freeze({ min: 2.2, max: 6, close: 0.07, open: 0.12 });

// Place et sens du bassin à l'instant t d'une animation, dans le repère du corps. Objets réemployés : à copier.
const hipTracks = new WeakMap(); const [hipAt, hipTurn] = [new THREE.Vector3(), new THREE.Quaternion()];
function hipsAt(clip, t) {
  if (!hipTracks.has(clip)) { const [p, q] = ['Pelvis.position', 'Pelvis.quaternion'].map((n) => clip.tracks.find((x) => x.name === n)?.createInterpolant() ?? null); hipTracks.set(clip, p && q ? { p, q } : null); }
  const read = hipTracks.get(clip); if (!read) return null; const at = clip.duration > 0 ? t % clip.duration : 0; return { p: hipAt.fromArray(read.p.evaluate(at)), q: hipTurn.fromArray(read.q.evaluate(at)) };
}

const LATE_RETRY = 20000;            // ms
const frame = () => new Promise((ok) => { requestAnimationFrame(() => ok()); });

// quality : 'haut', 'moyen' ou 'bas', choisie à la création (taille des images). renderer : envoie chaque image à la carte dès qu'elle est
// lue, une par image affichée ; sans lui, tout part au premier dessin et l'écran se fige un instant.
export function createPeople({ base = PEOPLE_BASE, quality = 'haut', anisotropy = 4, renderer = null, onError = () => {} } = {}) {
  const width = MAP_WIDTH[quality] ?? MAP_WIDTH.moyen; let bytes = 0;
  const loader = new GLTFLoader(); const models = new Map(); let moves = null; let late = null; const persons = new Set();
  const read = (url) => insist(() => loader.loadAsync(url)); let sending = Promise.resolve();
  // Une image par affichage, l'une après l'autre, même quand plusieurs personnes arrivent ensemble.
  function send(maps) { for (const t of Object.values(maps)) if (t && renderer) sending = sending.then(() => { renderer.initTexture(t); return document.hidden ? undefined : frame(); }); return sending; }

  const wardrobe = createWardrobe({ base, read, send, width, anisotropy, onError });

  // Second repère d'image des paupières, tiré de la forme « clin » du modèle.
  function addLids(mesh, above) {
    const { geometry } = mesh; const drop = geometry.morphAttributes.position?.[mesh.morphTargetDictionary?.clin]; const { uv, position } = geometry.attributes; if (!drop || !uv) return;
    geometry.setAttribute('paupiere', new THREE.BufferAttribute(lidsOf(position.count, (i) => -drop.getY(i), (i) => uv.getX(i), (i) => uv.getY(i), above), 4));
  }
  async function fetchModel(id) {
    const folder = `${base}${id}/`; const gltf = await read(`${folder}modele.glb`); const parts = {};
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh) parts[o.name] = o; });
    const [color, normal, orm, hair] = await Promise.all([loadMap(`${folder}color.webp`, { srgb: true, anisotropy, width: width.color }), loadMap(`${folder}normal.webp`, { flat: true, anisotropy, width: width.normal }), loadMap(`${folder}orm.webp`, { width: width.orm }), parts.cheveux ? loadMap(`${folder}cheveux.webp`, { srgb: true, anisotropy, width: width.hair }) : null]);
    const info = gltf.asset.extras ?? {}; const maps = { color, normal, orm, hair }; for (const t of Object.values(maps)) bytes += t?.userData.bytes ?? 0;
    const { meches = null } = PEOPLE[id]; if (hair) parts.cheveux.material = hairMaterial(hair, meches); if (hair && meches) roundNormals(parts.cheveux.geometry); addLids(parts.corps, info.paupiere); await send(maps);
    return { id, scene: gltf.scene, parts, maps, info };
  }
  function load(id) {
    if (!Object.hasOwn(PEOPLE, id)) return Promise.reject(new Error(`personnage inconnu : ${id}`));
    if (!models.has(id)) models.set(id, fetchModel(id).catch((error) => { models.delete(id); onError(`Personnage illisible : ${id}`, error); throw error; }));
    return models.get(id);
  }
  function loadMoves() {
    moves ??= Promise.all([read(`${base}animations.glb`), fetchOk(`${base}mouvements.json`).then((r) => r.json())])
      .then(([g, raw]) => { const { clips, data } = withStand(new Map(g.animations.map((c) => [c.name, c])), raw); return { clips, table: createMoves(data) }; }).catch((error) => { moves = null; onError('Animations illisibles', error); throw error; });
    return moves;
  }

  // Gestes des machines du lot 1 : un second fichier, demandé dès l'achat d'une de ces machines (items.js) et jamais au départ. Peut s'appeler à chaque
  // image : un seul envoi à la fois, et un échec attend LATE_RETRY ms avant d'être retenté. En attendant, le client patiente debout.
  function loadLate() {
    late ??= Promise.all([loadMoves(), read(`${base}animations-lot1.glb`), fetchOk(`${base}mouvements-lot1.json`).then((r) => r.json())])
      .then(([{ clips, table }, g, raw]) => { for (const c of g.animations) clips.set(c.name, c); table.add(raw.mouvements); return true; })
      .catch((error) => { onError('Animations des machines illisibles', error); setTimeout(() => { late = null; }, LATE_RETRY); return false; });
    return late;
  }

  // look : { haut, bas : couleurs ou null ; cheveux, peau : facteurs [r, v, b] ; taille : 0,95 à 1,05 ; carrure : -0,6 à 1 ; sourire : 0 à 2 ;
  // corps : silhouette, tenue et coupe du héros (Game.body().look) }.
  async function create(id, look = {}) {
    const [model, { clips, table }] = await Promise.all([load(id), loadMoves()]); const group = new THREE.Group(); group.name = id;
    const body = clone(model.scene); group.add(body); const parts = {}; body.traverse((o) => { if (o.isSkinnedMesh) parts[o.name] = o; });
    const skeleton = parts.corps.skeleton; const bones = Object.fromEntries(skeleton.bones.map((b) => [b.name, b]));
    const skin = bodyMaterial(model.maps, model.info.clartes ?? [0.1, 0.1]); parts.corps.material = skin; parts['corps-leger'].material = skin; const locks = parts.cheveux ? hairMaterial(model.maps.hair, PEOPLE[id].meches) : null; if (locks) parts.cheveux.material = locks;
    for (const p of Object.values(parts)) { if (p.skeleton !== skeleton) p.bind(skeleton, p.bindMatrix); p.castShadow = true; p.receiveShadow = true; p.frustumCulled = true; }
    const far = parts['corps-leger']; const hero = id === HERO ? createHeroBody({ parts, skeleton, info: model.info, wardrobe, skin }) : null;
    const shape = (name, v) => { for (const m of [parts.corps, parts['corps-leger'], parts.cheveux]) { const i = m?.morphTargetDictionary?.[name]; if (i !== undefined) m.morphTargetInfluences[i] = v; } if (name === 'clin') skin.userData.blink(v); };
    const mixer = new THREE.AnimationMixer(body); const gaze = createGaze(bones, group); const stance = createStance(bones, group); const bearing = hero && createBearing(bones, group); const sex = PEOPLE[id].sexe; let action = null; let current = null; let wait = BLINK.min + Math.random() * BLINK.max; let lid = 0; let wide = hero?.wide ?? null; let open = 1; let size = 1;
    // Os retouchés après l'animation : leur pose d'origine est rendue avant l'image suivante (l'animation n'écrit que ce qui change).
    const layered = ['Neck', 'Head', 'LEye', 'REye', ...(hero ? BEARING_BONES.filter((n) => !['Neck', 'Head'].includes(n)) : []), ...['L', 'R'].flatMap((c) => ['UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot'].map((n) => c + n))].map((n) => bones[n]).filter(Boolean); const plain = layered.map((b) => b.quaternion.clone());

    function dress({ haut, bas, taille, carrure, corps, cheveux, peau, sourire } = {}) {
      skin.userData.nuance({ cheveux, peau }); locks?.userData.nuance({ cheveux }); if (sourire !== undefined) shape('sourire', sourire);
      if (haut !== undefined) skin.userData.tint('haut', haut); if (bas !== undefined) skin.userData.tint('bas', bas);
      if (taille !== undefined) size = taille;
      if (carrure !== undefined) shape('carrure', carrure);
      if (corps && hero) { const worn = hero.wear(corps); wide = hero.wide; return worn; } return undefined;
    }
    // Change d'animation avec un fondu. `at` : instant de départ (s) ; `speed` : vitesse de lecture.
    function play(name, { fade = FADE, speed = 1, at = 0 } = {}) {
      const clip = clips.get(moveName(name, sex)); if (!clip) { onError(`Animation inconnue : ${name}`); return null; }
      if (current !== name) { const next = mixer.clipAction(clip); next.reset(); if (!table.info(name, sex)?.boucle) { next.setLoop(THREE.LoopOnce); next.clampWhenFinished = true; } next.time = at % clip.duration; next.play(); if (action && fade > 0) next.crossFadeFrom(action, fade, false); else action?.stop(); action = next; current = name; }
      action.timeScale = speed; if (fade <= 0) { open = FREE.includes(name) ? 1 : 0; body.scale.setScalar(FITTED.includes(name) ? 1 : size); }
      return action;
    }
    function blink(dt) {
      wait -= dt; if (wait < -(BLINK.close + BLINK.open)) wait = BLINK.min + Math.random() * (BLINK.max - BLINK.min);
      const t = -wait; const v = t <= 0 ? 0 : t < BLINK.close ? t / BLINK.close : Math.max(0, 1 - (t - BLINK.close) / BLINK.open);
      if (v !== lid) { lid = v; shape('clin', v); }
    }
    // Objet tenu : sa poignée (axe x, centre `at`) vient dans la paume ; une charge qui pend est vers le bas de l'objet.
    function hold(side, object, at = [0, 0, 0]) {
      const grip = table.grip(sex, side); const socket = new THREE.Group(); socket.name = `prise-${side}`; socket.position.fromArray(grip.centre); socket.quaternion.fromArray(grip.tour); object.position.set(-at[0], -at[1], -at[2]); socket.add(object); bones[`${side}Hand`].add(socket);
      return socket;
    }
    const person = {
      group, body, bones, parts, hero, mixer, id, sex, info: model.info, dress, play, shape, hold, moves: table,
      part: (name) => table.part(current, sex, name, action?.time ?? 0),
      get move() { return current; }, get action() { return action; },
      hips(name, t = 0) { const clip = clips.get(moveName(name, sex)); return clip ? hipsAt(clip, t) : null; },
      lookAt: (point) => gaze.aim(point),
      // Efface la personne en pointillé, de 0 (entière) à 1 (invisible) : trop près de l'œil.
      veil(v) { skin.userData.veil(v); locks?.userData.veil(v); },
      // distance : du regard du joueur à la personne ; au-delà de FAR mètres, version légère sans clignement ni regard.
      update(dt, distance = 0) {
        layered.forEach((b, i) => b.quaternion.copy(plain[i])); mixer.update(dt); layered.forEach((b, i) => plain[i].copy(b.quaternion));
        const aim = FITTED.includes(current) ? 1 : size; const s = body.scale.x; if (s !== aim) body.scale.setScalar(Math.abs(aim - s) < 1e-4 ? aim : s + (aim - s) * Math.min(1, dt / FADE));
        if (wide) { open += ((FREE.includes(current) ? 1 : 0) - open) * Math.min(1, dt / FADE); stance.apply(wide, open); bearing.apply(hero.look.posture * open); } const light = !hero && distance > FAR; if (!hero) { parts.corps.visible = !light; far.visible = light; }
        if (light) return;
        blink(dt); gaze.update(dt);
      },
      dispose() { mixer.stopAllAction(); mixer.uncacheRoot(body); hero?.dispose(); skin.dispose(); locks?.dispose(); skeleton.dispose(); group.removeFromParent(); persons.delete(person); },
    };
    far.visible = false;
    dress({ taille: 1, sourire: PEOPLE[id].sourire, ...look }); body.scale.setScalar(size); persons.add(person);
    return person;
  }

  return { load, loadMoves, loadLate, create, count: () => persons.size, memory: () => bytes + wardrobe.bytes, wardrobe,
    async dispose() {
      for (const p of [...persons]) p.dispose();
      for (const pending of models.values()) { const m = await pending.catch(() => null); if (!m) continue; m.parts.cheveux?.material.dispose(); for (const t of Object.values(m.maps)) t?.dispose(); for (const p of Object.values(m.parts)) p.geometry.dispose(); }
      models.clear(); moves = null; late = null; bytes = 0; await wardrobe.dispose();
    } };
}
