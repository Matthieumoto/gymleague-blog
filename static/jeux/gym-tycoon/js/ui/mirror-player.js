// Le joueur dans le miroir : un personnage du jeu placé sous la caméra, visible seulement dans le reflet (mirror.js, setViewer).
// Avec people3d, c'est le héros réaliste, avec sa silhouette, sa tenue et sa coupe du jour (wear) ; sans lui, l'ancienne silhouette simple.
import * as THREE from 'three';
import { createPerson, updatePerson } from './people.js';
import { makeContact } from './contact.js';
import { createPeopleShade } from './people-shade.js';
import { VIEWER_LAYER } from './mirror.js';
import { HERO } from './people-data.js';
import { mirrorGaze } from '../fp/mirror-gaze.js';
import { createMirrorTool } from './mirror-tool.js';
import { createHeroShadow } from './hero-shadow.js';
import { CFG } from '../data/config.js';

const BACK = 0.1;                    // m : le corps est un peu derrière les yeux
const SHADOW = 0.8;
const EYE = CFG.player.eyeHeight; const JUMP_TOP = 0.46;      // m : hauteur du plus grand saut (fp/leap.js)
const JUMP = 0.5;                    // m : au-delà en une image, c'est une téléportation, pas un pas
const behind = ({ x, z, yaw }) => ({ x: x - Math.sin(yaw) * BACK, z: z - Math.cos(yaw) * BACK });

// Héros réaliste. Ajouter group à la scène ; la couche du reflet est donnée à la création, le personnage arrive quand il est chargé.
function realistic(people3d, corps, glass, pbr) {
  // Face à la glace, son regard croise celui du joueur ; ailleurs, il suit son animation.
  const image = new THREE.Vector3(); const gazeOf = (pose) => { const p = mirrorGaze(pose, glass); return p && image.set(p.x, p.y, -p.z); };
  let look = corps; const group = new THREE.Group(); group.name = 'joueur-reflet'; const person = people3d.createPerson('joueur', { model: HERO, corps: look, layer: VIEWER_LAYER, shadow: false }); const cast = createHeroShadow(person);
  // Son ombre de pieds, à part de celles des clients : sinon le joueur voit deux taches sans pieds sur le sol devant lui.
  const shade = createPeopleShade(1); shade.mesh.layers.set(VIEWER_LAYER); const air = new THREE.Group(); air.add(person); group.add(air, shade.mesh);
  const tool = pbr ? createMirrorTool(pbr) : null; if (tool) group.add(tool.group);
  return {
    group, person,
    // held : outil en main (tool.js pose), ou null. Mains fermées comme en portant une charge, bras droit tendu vers le manche.
    // Il saute : tout son corps quitte le sol, dans la glace comme en ombre. L'intro, elle, lève parfois la caméra seule.
    update(pose, dt, held = null) {
      const rise = pose.y - EYE; air.position.y = rise > 0 && rise <= JUMP_TOP ? rise : 0;
      people3d.updatePerson(person, { ...behind(pose), heading: pose.yaw, state: 'walk', gaze: gazeOf(pose), holding: Boolean(tool && held) }, dt); const { bones } = person.userData.person ?? {};
      if (tool) tool.update(held, bones, -pose.yaw, dt); cast.update(Boolean(held), pose.y); shade.begin(); if (bones) shade.add(bones); shade.end();
    },
    // Silhouette, tenue et coupe du héros (Game.body().look). Demandées avant l'arrivée du corps, elles sont gardées : les dernières comptent.
    wear(next) { look = next; return person.userData.ready.then(() => person.userData.person?.dress({ corps: look })); },
    dispose() { cast.dispose(); people3d.disposePerson(person); tool?.dispose(); shade.mesh.removeFromParent(); shade.dispose(); },
  };
}

// personId : apparence tirée de ce nom, comme pour les clients. Ajouter group à la scène, puis mirror.setViewer(group). glass : la glace dans
// le plan du local (room.js mirrorGlass) ; pbr : matières de son balai. update(pose) : { x, y (œil), z, yaw } du joueur.
export function createPlayerReflection(renderer, { personId = 'gerant', people3d = null, corps = undefined, glass = null, pbr = null } = {}) {
  if (people3d) return realistic(people3d, corps, glass, pbr);
  const person = createPerson(personId); const group = new THREE.Group(); group.name = 'joueur-reflet';
  person.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  const contact = makeContact(renderer, person, { strength: SHADOW }); const shade = contact.create(); group.add(person, shade); let clock = 0;
  return {
    group,
    // pose : { x, z, yaw } du joueur dans le repère du jeu, à chaque image.
    update({ x, z, yaw }, dt) {
      clock += dt; const at = behind({ x, z, yaw });
      if (Math.hypot(at.x - person.position.x, at.z + person.position.z) > JUMP) person.userData.px = null;
      updatePerson(person, { ...at, heading: yaw, state: 'walk' }, dt, clock, null);
      person.rotation.y = -yaw; person.userData.heading = -yaw; shade.position.set(at.x, 0, -at.z); shade.rotation.y = -yaw;
    },
    wear() { return Promise.resolve(); },
    dispose() { contact.dispose(); person.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
}
