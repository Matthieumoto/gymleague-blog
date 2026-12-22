// Clients et héros en 3D réaliste, avec les mêmes appels que people.js : createPerson(identifiant), puis à chaque image
// updatePerson(objet, visiteur, dt, T, poste). Le personnage arrive quand ses fichiers sont chargés ; s'ils manquent, l'ancienne
// silhouette le remplace. L'apparence vient de l'identifiant (people-look.js) : un client garde son corps et ses couleurs.
// Une fois par image, après tous les updatePerson : settle(dt). Ajouter shade.mesh à la scène.
// visiteur : { x, z } en mètres du jeu, heading (cap, facultatif), state ('use' avec un poste), pose ('badge', 'comptoir', 'salut',
// facultative) et again (change quand un geste doit recommencer). poste : { group, defId, rig } ; rig (rigs.js) fait bouger la machine.
import * as THREE from 'three';
import { createPeople } from './people-model.js';
import { FAR, HERO } from './people-data.js';
import { MOVE_OF, syncMachine } from './people-machines.js';
import { lookOf } from './people-look.js';
import { createProps } from './people-props.js';
import { createPeopleShade } from './people-shade.js';
import { createPerson as simplePerson, updatePerson as updateSimple } from './people.js';

const ON_MACHINE = Object.freeze(['developpe', 'course', 'velo', 'pecs', 'tirage', 'legcurl']);   // la machine fixe la place du corps
const POSES = Object.freeze(['badge', 'comptoir', 'salut', 'attente', 'attente2']);
const SETTLE = 0.45;                 // s : temps pour s'installer sur une machine ou en descendre
const FADE = 0.35;                   // s : fondu entre deux mouvements
const TURN = 9;                      // 1/s : vitesse à laquelle on se tourne
const PACE = 10;                     // 1/s : lissage de la vitesse mesurée
const WALK = Object.freeze({ start: 0.22, stop: 0.1, run: 2.5 });   // m/s : seuils de marche et de course
const JUMP = 0.7;                    // m en une image : téléportation, pas un pas
const LOOK = Object.freeze({ near: 2.6, eyes: 1.6 });               // m : distance à laquelle on regarde le joueur
const LANE = 0.009;                  // m : épaisseur du gazon du couloir de portage
const ANKLE = 0.055;                 // m : la cheville ne descend pas plus bas, sinon la semelle entre dans le sol
const SKIP = 11;                     // m : au-delà, une image sur deux suffit

const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const nearest = (from, to) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const ease = (dt, rate) => 1 - Math.exp(-rate * dt);

export function createPeople3d({ assets = null, batch = null, quality = 'moyen', anisotropy = 4, onError = () => {}, max = 48, people = createPeople({ quality, anisotropy, onError }) } = {}) {
  const everyone = new Set(); const resting = new Set(); const shade = createPeopleShade(max); const eye = new THREE.Vector3(0, 1.6, 0); const [spot, face] = [new THREE.Vector3(), new THREE.Vector3()]; let frame = 0;

  // options : { name } prénom du client ; { model, stade } pour le héros ; layer : couche de dessin (reflet du miroir) ; shadow : false sans ombre.
  function createPerson(personId, options = {}) {
    const look = lookOf(personId, options); const group = new THREE.Group(); group.name = `personne:${personId}`; let settled; const ready = new Promise((ok) => { settled = ok; });
    const s = { personId, look, person: null, props: null, simple: null, ready, gone: false, x: null, z: null, yaw: 0, speed: 0, walking: false, job: null, station: null, from: null, blend: 1, floor: 0, again: undefined, shadow: options.shadow !== false, debt: 0, turnDt: everyone.size % 2 };
    group.userData = s; everyone.add(group); const dress = look.id === HERO ? { stade: options.stade ?? 1 } : { haut: look.haut, bas: look.bas, taille: look.taille, carrure: look.carrure };
    people.create(look.id, dress).then((p) => {
      if (s.gone) { p.dispose(); return; } s.person = p; s.props = createProps(p, look.loads, { assets, batch }); group.add(p.group);
      if (options.layer !== undefined) p.group.traverse((o) => o.layers.set(options.layer)); for (const o of Object.values(p.parts)) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); o.boundingBox = null; }
    }).catch(() => { if (s.gone) return; s.simple = simplePerson(personId); group.add(s.simple); }).finally(() => settled(group));
    return group;
  }

  // Ce que fait la personne : mouvement, place imposée ou libre, orientation voulue.
  function jobOf(s, v, station) {
    const { person } = s; const move = v.state === 'use' && station ? MOVE_OF[station.defId] ?? null : null;
    if (move && ON_MACHINE.includes(move)) {
      const [x, y, z, yaw] = person.moves.place(move, person.sex); station.group.updateWorldMatrix(true, false); spot.set(x, y, z).applyMatrix4(station.group.matrixWorld);
      return { move, fixed: true, x: spot.x, y: spot.y, z: spot.z, yaw: station.group.rotation.y + yaw, floor: move === 'course' ? spot.y : 0 };
    }
    const free = { fixed: false, x: v.x, y: 0, z: -v.z, yaw: Number.isFinite(v.heading) ? -v.heading : null, floor: 0 };
    if (move === 'portage') return { ...free, move, y: LANE, floor: LANE };
    if (move) { if (free.yaw === null) { station.group.getWorldPosition(spot); free.yaw = Math.atan2(-(spot.x - v.x), -(spot.z + v.z)); } return { ...free, move }; }
    if (POSES.includes(v.pose)) return { ...free, move: v.pose };
    return { ...free, move: s.walking ? (s.speed > WALK.run ? 'course' : 'marche') : s.look.idle };
  }

  function track(s, x, z, dt) {
    const dx = s.x === null ? 0 : x - s.x; const dz = s.z === null ? 0 : z - s.z; const dist = Math.hypot(dx, dz); s.x = x; s.z = z; if (!(dt > 0) || dist > JUMP) { if (dist > JUMP) s.speed = 0; return { jump: dist > JUMP, dx: 0, dz: 0 }; }
    s.speed += (dist / dt - s.speed) * ease(dt, PACE); s.walking = s.walking ? s.speed > WALK.stop : s.speed > WALK.start;
    return { jump: false, dx, dz };
  }

  // Pendant le fondu entre deux mouvements, un pied peut passer sous le sol : le corps est relevé d'autant.
  function stand(s) {
    const { bones, body } = s.person; if (s.job.fixed) { body.position.y = 0; return; } let low = Infinity;
    for (const side of ['L', 'R']) low = Math.min(low, bones[`${side}Toe0`].matrixWorld.elements[13], bones[`${side}Foot`].matrixWorld.elements[13] - ANKLE);
    body.position.y = Math.max(0, s.floor - (low - body.position.y));
  }

  // Un poste qu'on quitte revient au repos tout seul (settle).
  function leave(s) { if (s.station?.rig) resting.add(s.station.rig); s.station = null; }

  function updatePerson(m, v, dt, T = 0, station = null) {
    const s = m.userData; if (s.simple) { updateSimple(s.simple, v, dt, T, station); return; }
    const step = track(s, v.x, -v.z, dt); if (!s.person) return; const { person } = s;
    const first = s.job === null; const job = jobOf(s, v, station); if (step.jump) { s.blend = 1; s.job = null; }
    if (s.station !== (job.fixed ? station : null)) { leave(s); if (job.fixed) { s.station = station; if (station.rig) resting.delete(station.rig); } }
    // Changement d'activité : on glisse de l'ancienne place à la nouvelle au lieu d'y sauter.
    if (s.job && (s.job.fixed !== job.fixed || (job.fixed && s.job.move !== job.move))) { s.from = { x: m.position.x, y: m.position.y, z: m.position.z }; s.blend = 0; }
    s.blend = Math.min(1, s.blend + dt / SETTLE); const k = smooth(s.blend); const a = k < 1 ? s.from : job;
    m.position.set(a.x + (job.x - a.x) * k, a.y + (job.y - a.y) * k, a.z + (job.z - a.z) * k); s.floor = job.floor;
    const back = job.yaw !== null && !job.fixed && s.walking && step.dx * -Math.sin(job.yaw) + step.dz * -Math.cos(job.yaw) < -0.2 * Math.hypot(step.dx, step.dz);
    const yaw = job.yaw ?? (s.walking && Math.hypot(step.dx, step.dz) > 1e-4 ? Math.atan2(-step.dx, -step.dz) : s.yaw); s.yaw += nearest(s.yaw, yaw) * (first || step.jump ? 1 : ease(dt, TURN)); m.rotation.y = s.yaw;

    const pace = job.move === 'marche' || job.move === 'portage' || (job.move === 'course' && !job.fixed) ? person.moves.pace(job.move, person.sex, s.speed, s.look.id === HERO ? 1 : s.look.taille) * (back ? -1 : 1) : POSES.includes(job.move) ? 1 : s.look.tempo;
    const fresh = person.move !== job.move; const clip = person.moves.info(job.move, person.sex); person.play(job.move, { fade: first || step.jump ? 0 : FADE, speed: pace, at: fresh && clip?.boucle ? s.look.phase * clip.duree : 0 });
    if (!fresh && v.again !== s.again && !clip?.boucle) person.action.reset().play(); s.again = v.again; s.job = job; s.props.use(job.move);

    const far = m.position.distanceTo(eye); person.lookAt(!job.fixed && far < LOOK.near + LOOK.eyes && Math.hypot(m.position.x - eye.x, m.position.z - eye.z) > 0.4 && Math.hypot(m.position.x - eye.x, m.position.z - eye.z) < LOOK.near ? face.copy(eye) : null);
    s.debt += dt; if (far > SKIP && (frame + s.turnDt) % 2) { return; }
    person.update(s.debt, far); if (far <= FAR) stand(s); if (job.fixed) { if (station.rig) station.rig.follow(person, s.debt, k); else syncMachine(person.move, station.group, person.part); } s.debt = 0;
  }

  return {
    createPerson, updatePerson, shade, people,
    // Point d'où l'on regarde : choisit la version légère au loin, et le regard des gens proches.
    setEye(p) { eye.copy(p); },
    // À appeler une fois par image : ombres sous les pieds, machines quittées qui reviennent au repos.
    settle(dt) {
      frame += 1; for (const rig of resting) if (!rig.relax(dt)) resting.delete(rig);
      shade.begin(); for (const m of everyone) { const s = m.userData; if (s.shadow && s.person && m.visible && m.parent) shade.add(s.person.bones, s.floor); } shade.end();
    },
    disposePerson(m) { const s = m.userData; if (!everyone.delete(m)) return; s.gone = true; leave(s); s.props?.dispose(); s.person?.dispose(); s.simple?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); m.removeFromParent(); },
    // Attend l'arrivée de toutes les personnes créées jusqu'ici.
    ready: () => Promise.all([...everyone].map((m) => m.userData.ready)).then(() => undefined),
    // Charge d'avance les fichiers de ces clients (écran de chargement) : [{ personId, name }].
    preload: (list) => Promise.all([people.loadMoves(), ...new Set(list.map(({ personId, ...o }) => lookOf(personId, o).id))].map((x) => (typeof x === 'string' ? people.load(x) : x))).then(() => undefined, () => undefined),
    get count() { return everyone.size; }, get far() { return [...everyone].filter((m) => m.position.distanceTo(eye) > FAR).length; }, memory: () => people.memory(),
    async dispose() { for (const m of [...everyone]) this.disposePerson(m); shade.dispose(); await people.dispose(); },
  };
}
