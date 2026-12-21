// Le joueur dans le miroir : un personnage du jeu placé sous la caméra, visible seulement dans le reflet (mirror.js, setViewer).
import * as THREE from 'three';
import { createPerson, updatePerson } from './people.js';
import { makeContact } from './contact.js';

const BACK = 0.1;                    // m : le corps est un peu derrière les yeux
const SHADOW = 0.8;
const JUMP = 0.5;                    // m : au-delà en une image, c'est une téléportation, pas un pas

// personId : apparence tirée de ce nom, comme pour les clients. Ajouter group à la scène, puis mirror.setViewer(group).
export function createPlayerReflection(renderer, { personId = 'gerant' } = {}) {
  const person = createPerson(personId); const group = new THREE.Group(); group.name = 'joueur-reflet';
  person.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
  const contact = makeContact(renderer, person, { strength: SHADOW }); const shade = contact.create(); group.add(person, shade); let clock = 0;
  return {
    group,
    // pose : { x, z, yaw } du joueur dans le repère du jeu, à chaque image.
    update({ x, z, yaw }, dt) {
      clock += dt; const at = { x: x - Math.sin(yaw) * BACK, z: z - Math.cos(yaw) * BACK };
      if (Math.hypot(at.x - person.position.x, at.z + person.position.z) > JUMP) person.userData.px = null;
      updatePerson(person, { ...at, heading: yaw, state: 'walk' }, dt, clock, null);
      person.rotation.y = -yaw; person.userData.heading = -yaw; shade.position.set(at.x, 0, -at.z); shade.rotation.y = -yaw;
    },
    dispose() { contact.dispose(); person.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
}
