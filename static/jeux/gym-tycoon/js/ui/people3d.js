// Clients et héros en 3D réaliste, avec les mêmes appels que people.js : createPerson(identifiant), puis à chaque image
// updatePerson(objet, visiteur, dt, T, poste). L'objet est à la place du client dès le premier appel ; le personnage arrive quand ses
// fichiers sont chargés. S'ils tardent ou manquent, l'ancienne silhouette le remplace. L'apparence vient de l'identifiant (people-look.js).
// Une fois par image, après tous les updatePerson : settle(dt). Ajouter shade.mesh à la scène.
// Au départ d'un client : disposePerson(objet), qui rend sa mémoire. Un objet seulement retiré de la scène est libéré par settle, après 2 s.
// visiteur : { x, z } en mètres du jeu, heading (cap, facultatif), state ('use' avec un poste), pose ('badge', 'comptoir', 'salut',
// facultative), again (change quand un geste doit recommencer), from et rate (départ en s et vitesse du geste), skipped (le temps du jeu a sauté), gaze (point à regarder), holding (mains fermées sur un outil). poste : { group, defId, rig } ; rig (rigs.js) fait bouger la machine.
import * as THREE from 'three';
import { DEFS } from '../data/catalog.js';
import { createPeople } from './people-model.js';
import { FAR, HERO, PEOPLE } from './people-data.js';
import { MOVE_OF, syncMachine } from './people-machines.js';
import { lookOf } from './people-look.js';
import { CARRY, bodyAt, carryAt, nearest, spread, stepBody, turnTo } from './people-path.js';
import { createTrip, rideHips } from './people-trip.js';
import { atMost } from './stage-load.js';
import { STAND } from './people-stand.js';
import { createProps } from './people-props.js';
import { createGlasses } from './people-glasses.js';
import { createPeopleShade } from './people-shade.js';
import { createPerson as simplePerson, updatePerson as updateSimple } from './people.js';

const ON_MACHINE = Object.freeze(['developpe', 'course', 'velo', 'pecs', 'tirage', 'legcurl']);   // la machine fixe la place du corps
const POSES = Object.freeze(['badge', 'comptoir', 'salut', 'attente', 'attente2']);
const FADE = 0.35;                   // s : fondu entre deux mouvements
const SIT_FADE = 0.6;                // s : et pendant l'installation sur une machine
const RUN = 2.5;                     // m/s : au-delà, on court
const LOOK = Object.freeze({ near: 2.6, eyes: 1.6 });               // m : distance à laquelle on regarde le joueur
const GREET = Object.freeze({ glance: 0.35, desk: 0.9, max: 1.8, speed: 2.5 });      // sourire en plus quand le joueur approche ; à l'accueil, franchement
const VEIL = Object.freeze({ start: 0.6, full: 0.33 });             // m de l'œil à l'axe du corps : la personne s'efface
const LANE = 0.009;                  // m : épaisseur du gazon du couloir de portage
const ANKLE = 0.055;                 // m : la cheville ne descend pas plus bas, sinon la semelle entre dans le sol
const SKIP = 11;                     // m : au-delà, une image sur deux suffit
const SLOW = 1.5;                    // s de chargement avant de montrer la silhouette simple (réglable : slow)
const ORPHAN = 2;                    // s hors de la scène avant de libérer
const ASIDE = 0.9;                   // m/s : vitesse à laquelle on s'écarte d'une personne posée au même endroit

// Formes d'un visage et d'un corps de client (clin, sourire, carrure) : le héros en a une de plus, donc d'autres programmes de rendu.
const CLIENT_SHAPES = Object.freeze({ corps: 3, 'corps-leger': 1, cheveux: 3 });
function likeClient({ parts }) {
  for (const [name, count] of Object.entries(CLIENT_SHAPES)) {
    const mesh = parts[name]; const from = mesh?.geometry; const shapes = from?.morphAttributes.position; if (!shapes || shapes.length <= count) continue; const g = new THREE.BufferGeometry(); g.setIndex(from.index); for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a);
    for (const [k, list] of Object.entries(from.morphAttributes)) g.morphAttributes[k] = list.slice(0, count); g.morphTargetsRelative = from.morphTargetsRelative; g.boundingSphere = from.boundingSphere; mesh.geometry = g; mesh.morphTargetInfluences = mesh.morphTargetInfluences.slice(0, count);
  }
}

const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

export function createPeople3d({ assets = null, batch = null, renderer = null, quality = 'moyen', anisotropy = 4, slow = SLOW, onError = () => {}, max = 48, people = createPeople({ quality, anisotropy, renderer, onError }) } = {}) {
  const everyone = new Set(); const resting = new Set(); const chosen = new Map(); const shade = createPeopleShade(max); const eye = new THREE.Vector3(0, 1.6, 0); const [spot, face] = [new THREE.Vector3(), new THREE.Vector3()]; let frame = 0; let spare = null;
  const taken = () => { const n = {}; for (const m of everyone) { const { id } = m.userData.look; n[id] = (n[id] ?? 0) + 1; } return n; };
  const onLayer = (object, layer) => { if (layer !== undefined) object.traverse((o) => o.layers.set(layer)); };

  // options : { name } prénom du client ; { model } corps imposé (celui gardé dans la partie, ou le héros avec stade) ; layer : couche de
  // dessin (reflet du miroir) ; shadow : false sans ombre. Sans model, un corps absent de la salle est préféré, puis gardé pour ce client.
  function createPerson(personId, options = {}) {
    const look = lookOf(personId, { ...options, model: options.model ?? chosen.get(personId), taken: taken() }); chosen.set(personId, look.id); const group = new THREE.Group(); group.name = `personne:${personId}`; let settled; const ready = new Promise((ok) => { settled = ok; });
    const s = { personId, look, person: null, props: null, glasses: null, simple: null, failed: false, ready, gone: false, body: null, yaw: 0, job: null, station: null, trip: null, hip: null, floor: 0, carry: 0, side: 1, goal: null, aside: { x: 0, z: 0 }, smile: PEOPLE[look.id].sourire, again: undefined, layer: options.layer, shadow: options.shadow !== false, debt: 0, age: 0, orphan: 0, seen: false, turnDt: everyone.size % 2 };
    s.trip = createTrip(s); group.userData = s; everyone.add(group); const dress = look.id === HERO ? { stade: options.stade ?? 1 } : { haut: look.haut, bas: look.bas, cheveux: look.cheveux, peau: look.peau, taille: look.taille, carrure: look.carrure };
    people.create(look.id, dress).then((p) => {
      if (s.gone) { p.dispose(); return; } s.person = p; s.props = createProps(p, look.loads, { assets, batch }); if (look.lunettes && look.id !== HERO) { s.glasses = createGlasses(p); batch?.add(s.glasses.object); } forget(s); group.add(p.group); onLayer(p.group, s.layer);
      for (const o of Object.values(p.parts)) { o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.95, 0), 1.35); o.boundingBox = null; }
    }).catch(() => { s.failed = true; if (!s.gone) stopgap(group); }).finally(() => settled(group));
    return group;
  }
  // Silhouette simple, sous le même objet : en attendant des fichiers lents, ou à leur place s'ils manquent.
  function stopgap(group) { const s = group.userData; if (s.simple) return; s.simple = simplePerson(s.personId); group.add(s.simple); onLayer(s.simple, s.layer); }
  function forget(s) { s.simple?.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); s.simple?.removeFromParent(); s.simple = null; }

  // Tant que le corps manque : l'objet est quand même à la place du client, pour la visée et les pastilles de nom.
  function wait(m, v, dt, T, station) {
    const s = m.userData; s.age += dt; if (!s.simple && s.age > slow) stopgap(m); if (!s.simple) { m.position.set(v.x, 0, -v.z); return; }
    updateSimple(s.simple, v, dt, T, station); m.position.copy(s.simple.position); m.rotation.y = s.simple.rotation.y; s.simple.position.set(0, 0, 0); s.simple.rotation.y = 0;
  }

  // Place et cap voulus au couloir de portage : la simulation laisse le client sur place, l'aller-retour se fait ici.
  function carryJob(s, v, station, dt) {
    const half = DEFS.carry_lane.d / 2 - CARRY.margin; if (s.job?.move !== 'portage') { spot.set(v.x, 0, -v.z); station.group.worldToLocal(spot); s.carry = 0; s.side = spot.z < 0 ? -1 : 1; } s.carry += dt; const at = carryAt(s.carry, half, s.side);
    station.group.updateWorldMatrix(true, false); spot.set(0, 0, at.z).applyMatrix4(station.group.matrixWorld); return { move: 'portage', fixed: false, x: spot.x, y: LANE, z: spot.z, yaw: station.group.rotation.y + at.yaw, floor: LANE, loaded: true };
  }
  // Ce que fait la personne : mouvement, place imposée ou libre, orientation voulue.
  function jobOf(s, v, station, dt) {
    const { person } = s; const move = v.state === 'use' && station ? MOVE_OF[station.defId] ?? null : null;
    if (move && ON_MACHINE.includes(move)) {
      const [x, y, z, yaw] = person.moves.place(move, person.sex); station.group.updateWorldMatrix(true, false); spot.set(x, y, z).applyMatrix4(station.group.matrixWorld);
      return { move, fixed: true, x: spot.x, y: spot.y, z: spot.z, yaw: station.group.rotation.y + yaw, floor: move === 'course' ? spot.y : 0 };
    }
    if (move === 'portage') return carryJob(s, v, station, dt);
    const free = { fixed: false, x: v.x, y: 0, z: -v.z, open: !move && !['badge', 'comptoir'].includes(v.pose), yaw: Number.isFinite(v.heading) ? -v.heading : null, floor: 0 };
    // Haltères et kettlebells : face au râtelier. Le cap de la simulation est celui du dernier pas de marche, il n'en dit rien.
    if (move) { station.group.getWorldPosition(spot); return { ...free, move, yaw: Math.atan2(-(spot.x - v.x), -(spot.z + v.z)) }; }
    return { ...free, holding: Boolean(v.holding), move: POSES.includes(v.pose) ? v.pose : s.look.idle };
  }

  // Le joueur dans le miroir : exactement sous la caméra, tourné comme elle ; il peut marcher de côté ou à reculons.
  function mirrored(s, job, dt) {
    const was = s.body ?? bodyAt(job.x, job.z, job.yaw ?? 0); const [dx, dz] = [job.x - was.x, job.z - was.z]; const dist = Math.hypot(dx, dz); const jumped = s.body === null || dist > 0.7; const speed = jumped || !(dt > 0) ? 0 : was.speed + (dist / dt - was.speed) * (1 - Math.exp(-10 * dt));
    const back = dx * -Math.sin(job.yaw) + dz * -Math.cos(job.yaw) < -0.2 * dist; return { ...was, x: job.x, z: job.z, yaw: turnTo(was.yaw, job.yaw ?? was.yaw, dt, 1e6), speed, steps: speed * (back ? -1 : 1), walking: was.walking ? speed > 0.1 : speed > 0.22, turning: false, jumped };
  }

  // Pendant le fondu entre deux mouvements, un pied peut passer sous le sol : le corps est relevé d'autant.
  function stand(s) {
    const { bones, body } = s.person; if (s.job.fixed) { body.position.y = 0; return; } let low = Infinity;
    for (const side of ['L', 'R']) low = Math.min(low, bones[`${side}Toe0`].matrixWorld.elements[13], bones[`${side}Foot`].matrixWorld.elements[13] - ANKLE);
    body.position.y = Math.max(0, s.floor - (low - body.position.y));
  }

  // Un poste qu'on quitte revient au repos tout seul (settle).
  function leave(s) { if (s.station?.rig) resting.add(s.station.rig); s.station = null; }

  // Mouvement joué : la marche tant que le corps avance ou pivote, sinon ce que demande le travail.
  function moveOf(s, job, { walking, turning, steps }) {
    if (job.fixed) return job.move; if (job.loaded || job.holding) return walking || turning ? 'portage' : STAND;
    if (job.move === 'badge' && !walking) return 'badge';      // il tend la carte en finissant de se tourner
    return walking || turning ? (Math.abs(steps) > RUN ? 'course' : 'marche') : job.move;
  }

  // v.gaze : point imposé (le héros face au miroir) ; les autres suivent le joueur quand il est proche.
  function regard(s, m, v, dt, fixed) {
    const flat = Math.hypot(m.position.x - eye.x, m.position.z - eye.z); const far = m.position.distanceTo(eye); const seen = !fixed && far < LOOK.near + LOOK.eyes && flat > 0.4 && flat < LOOK.near; const { person } = s; person.lookAt(v.gaze ?? (seen ? face.copy(eye) : null));
    if (s.look.id !== HERO) { person.veil(fixed ? 0 : 1 - smooth((flat - VEIL.full) / (VEIL.start - VEIL.full))); const calm = PEOPLE[s.look.id].sourire; const want = seen ? Math.min(GREET.max, calm + (['comptoir', 'salut'].includes(s.job.move) ? GREET.desk : GREET.glance)) : calm; if (Math.abs(want - s.smile) > 0.01) { s.smile += (want - s.smile) * Math.min(1, dt * GREET.speed); person.shape('sourire', s.smile); } }
    return far;
  }

  function updatePerson(m, v, dt, T = 0, station = null) {
    const s = m.userData; if (!s.person) { wait(m, v, dt, T, station); return; }
    const { person, trip } = s; const first = s.job === null; const hero = s.look.id === HERO; const plan = jobOf(s, v, station, dt); const wish = plan.open && !hero ? { ...plan, x: plan.x + s.aside.x, z: plan.z + s.aside.z } : plan;
    // Machine : il en fait le tour à pied, s'installe, et redescend de l'autre côté (people-trip.js), au lieu de passer à travers.
    const job = hero ? wish : trip.step(wish, plan.fixed ? { x: v.x, z: -v.z } : wish, station, dt, m, Boolean(v.skipped)); s.goal = trip.busy ? { x: job.x, z: job.z, still: true } : { x: plan.x, z: plan.z, still: !plan.open || hero };
    const used = job.fixed ? job.station : null; if (s.station !== used) { leave(s); s.station = used; if (used?.rig) resting.delete(used.rig); }
    if (job.fixed) s.body = null; else { s.body ??= hero ? null : bodyAt(job.x, job.z, job.yaw ?? s.yaw); s.body = hero ? mirrored(s, job, dt) : stepBody(s.body, job, dt, { heading: job.yaw, loaded: job.loaded }); s.yaw = s.body.yaw; }
    const jumped = first || Boolean(s.body?.jumped); const { k } = trip; if (job.fixed) s.yaw = k < 1 ? trip.from.yaw + nearest(trip.from.yaw, job.yaw) * k : job.yaw;
    const to = job.fixed ? job : { x: s.body.x, y: job.y, z: s.body.z }; m.position.set(to.x, to.y, to.z); if (job.fixed && k < 1) m.position.lerpVectors(trip.from.root, m.position, k); m.rotation.set(0, s.yaw, 0); s.floor = job.floor;

    const move = job.fixed ? job.move : moveOf(s, job, s.body); const onFoot = ['marche', 'portage'].includes(move) || (move === 'course' && !job.fixed); const pace = onFoot ? person.moves.pace(move, person.sex, s.body.steps, hero ? 1 : s.look.taille) : POSES.includes(move) || move === STAND ? v.rate ?? 1 : s.look.tempo;
    const fresh = person.move !== move; const clip = person.moves.info(move, person.sex); person.play(move, { fade: jumped ? 0 : job.fixed ? SIT_FADE : FADE, speed: pace, at: fresh && clip?.boucle ? s.look.phase * clip.duree : v.pose === move ? v.from ?? 0 : 0 });
    if (!fresh && v.again !== s.again && !clip?.boucle) person.action.reset().play(); s.again = v.again; s.job = job; s.props.use(job.holding || (move === 'marche' && ['curl', 'swing'].includes(job.move)) ? null : job.loaded ? 'portage' : move);

    const far = regard(s, m, v, dt, job.fixed); if (s.glasses) s.glasses.object.visible = far <= FAR; s.debt += dt; s.hip = null; const place = () => { if (job.fixed && !first) s.hip = (k < 1 ? rideHips(m, person, trip.from, job, k) : null) ?? { x: person.bones.Pelvis.matrixWorld.elements[12], z: person.bones.Pelvis.matrixWorld.elements[14] }; }; if (far > SKIP && (frame + s.turnDt) % 2) { place(); return; }
    person.update(s.debt, far); if (far <= FAR) stand(s); place(); if (used) { if (used.rig) used.rig.follow(person, s.debt, k); else syncMachine(person.move, used.group, person.part); } s.debt = 0;
  }

  // Deux personnes au même endroit s'écartent, chacune un peu ; qui se sert d'une machine ne bouge pas. Calculé sur les places de la simulation.
  function makeRoom(dt) {
    const here = [...everyone].map((m) => m.userData).filter((s) => s.goal && s.person && s.look.id !== HERO); const wanted = spread(here.map((s) => s.goal));
    here.forEach((s, i) => { const [x, z] = [wanted[i].x - s.aside.x, wanted[i].z - s.aside.z]; const far = Math.hypot(x, z); const k = far > 1e-6 ? Math.min(1, (ASIDE * dt) / far) : 0; s.aside = { x: s.aside.x + x * k, z: s.aside.z + z * k }; });
  }

  function disposePerson(m) { const s = m.userData; if (!everyone.delete(m)) return; s.gone = true; leave(s); s.props?.dispose(); if (s.glasses) { batch?.remove(s.glasses.object); s.glasses.dispose(); } s.person?.dispose(); forget(s); m.removeFromParent(); }

  return {
    createPerson, updatePerson, disposePerson, shade, people,
    // Point d'où l'on regarde : choisit la version légère au loin, le regard des gens proches et l'effacement de qui touche l'œil.
    setEye(p) { eye.copy(p); },
    // À appeler une fois par image : ombres sous les pieds, machines quittées qui reviennent au repos, clients partis libérés.
    settle(dt) {
      frame += 1; makeRoom(dt); for (const rig of resting) if (!rig.relax(dt)) resting.delete(rig);
      shade.begin(); for (const m of everyone) { const s = m.userData; if (m.parent) { s.seen = true; s.orphan = 0; } else if (s.seen && (s.orphan += dt) > ORPHAN) { disposePerson(m); continue; } if (s.shadow && s.person && m.visible && m.parent) shade.add(s.person.bones, s.floor); } shade.end();
    },
    // Corps gardé pour un client : à ranger dans la partie, et à redonner en { model } au prochain chargement.
    bodyOf: (personId) => chosen.get(personId) ?? null,
    // Attend l'arrivée de toutes les personnes créées jusqu'ici.
    ready: () => Promise.all([...everyone].map((m) => m.userData.ready)).then(() => undefined),
    // Charge d'avance les fichiers de ces clients (écran de chargement) : [{ personId, name, model }].
    preload: (list) => { const n = {}; const ids = list.map(({ personId, ...o }) => { const { id } = lookOf(personId, { ...o, model: o.model ?? chosen.get(personId), taken: n }); chosen.set(personId, id); n[id] = (n[id] ?? 0) + 1; return id; }); return Promise.all([people.loadMoves(), ...[...new Set(ids)].map((id) => people.load(id))]).then(() => undefined, () => undefined); },
    // Pendant l'écran de chargement, une fois la scène prête : dessine une personne une seule fois, puis la range hors de la scène. Programmes
    // de rendu (peau, cheveux, version légère, lunettes, ombres) et fichiers sont prêts : le premier client n'arrête pas l'image. Elle est gardée,
    // car Three.js jette un programme dès que plus personne ne s'en sert. client : { personId, name, model }, un client attendu de préférence.
    // { model: 'heros' } : le héros, déjà chargé pour le miroir, joue le client ; aucun fichier de plus. compile(camera) : stage.js.
    // patience : secondes d'attente au plus. Si les fichiers tardent, renvoie false tout de suite, et la préparation se fait à leur arrivée,
    // partie ouverte, sans rien montrer.
    async warm({ scene, camera, client = {}, compile = (c) => renderer.compileAsync(scene, c), patience = Infinity }) {
      if (spare || !renderer) return true; const { id } = lookOf(client.personId ?? 'prechauffe', { ...client, model: client.model ?? chosen.get(client.personId) ?? (client.personId ? undefined : 'femme-tshirt') }); spare = createPerson('prechauffe', { model: id, shadow: false }); chosen.delete('prechauffe'); const m = spare; const s = m.userData; everyone.delete(m);
      async function rehearse(hidden) {
        const { person } = s; if (!person || s.gone) return false; if (s.look.id === HERO) likeClient(person); s.glasses ??= createGlasses(person); batch?.add(s.glasses.object); s.props.use('badge');      // sa carte est la seule pièce tenue qui n'est pas dans les lots
        m.visible = !hidden; m.position.set(0, 0, -2).applyMatrix4(camera.matrixWorld); scene.add(m); for (const p of Object.values(person.parts)) { p.visible = true; p.frustumCulled = false; } scene.updateMatrixWorld(); batch?.update(); await compile(camera);
        if (!hidden) { scene.traverse((l) => { if (l.isLight && l.castShadow) l.shadow.needsUpdate = true; }); batch?.update(); renderer.render(scene, camera); } batch?.remove(s.glasses.object); batch?.update(); m.removeFromParent(); return true;
      }
      if (await atMost(s.ready, patience)) return rehearse(false); s.ready.then(() => rehearse(true)).catch(() => {}); return false;
    },
    // Cache ou montre tout le monde d'un coup (prise de vue de la salle vide). Renvoie de quoi rétablir.
    hide() { const list = [...everyone].map((m) => [m, m.visible]); const under = shade.mesh.visible; for (const [m] of list) m.visible = false; shade.mesh.visible = false; return () => { for (const [m, on] of list) m.visible = on; shade.mesh.visible = under; }; },
    get count() { return everyone.size; }, get far() { return [...everyone].filter((m) => m.position.distanceTo(eye) > FAR).length; }, memory: () => people.memory(),
    async dispose() { if (spare) { everyone.add(spare); spare = null; } for (const m of [...everyone]) disposePerson(m); shade.dispose(); await people.dispose(); },
  };
}
