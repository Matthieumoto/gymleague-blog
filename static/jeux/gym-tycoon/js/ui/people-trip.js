// S'installer sur une machine et en descendre, à l'écran seulement : le client en fait le tour à pied (fp/boarding.js), s'assoit ou se couche en
// une seconde, puis redescend de l'autre côté et rejoint la simulation en suivant ses pas. Pendant l'installation, c'est le bassin qui suit
// un trajet simple, et le reste du corps se place autour : sans cela, le corps plonge à travers la barre.
import * as THREE from 'three';
import { boardingOf } from '../fp/boarding.js';
import { guideAlong, lengthOf } from './people-route.js';
import { bodyAt, nearest } from './people-path.js';

export const SIT_SEC = 0.9;          // s : s'installer, ou se relever
const PACE = Object.freeze({ walk: 1.4, most: 1.4, gain: 0.15, leash: 0.4 });      // m/s, puis part en plus au plus et par mètre de retard, m entre le corps et son guide
const TURNED = 0.4;                  // rad : à peu près dans le bon sens, il s'assoit
const PATIENCE = 7;                  // s : au-delà, il s'installe d'où il est
const CRUMB = 0.3;                   // m entre deux pas retenus de la simulation
const LEAP = Object.freeze({ far: 0.6, gesture: 2 });      // m en une image : la simulation l'a déplacé d'un coup, il est reposé près d'elle ; à la fin d'un geste fait à côté de sa place (badge), il la rejoint à pied
const LAG = Object.freeze({ chase: 1.1, most: 7 });      // m : retard à partir duquel il suit les pas de la simulation ; au-delà du second, il est reposé près d'elle
const UP = new THREE.Vector3(0, 1, 0); const point = new THREE.Vector3(); const [p1, at] = [new THREE.Vector3(), new THREE.Vector3()]; const [turn, q1] = [new THREE.Quaternion(), new THREE.Quaternion()];
const smooth = (t) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Chemin d'une machine posée, dans le repère de la scène. Null pour un poste libre, ou sans côtés connus (page labo) : on s'y installe d'où l'on est.
function pathOf(station, way) {
  const b = station.sides ? boardingOf(station.defId, station.sides[way]) : null; if (!b) return null; station.group.updateWorldMatrix(true, false); const put = (q) => { point.set(q.x, 0, q.z).applyMatrix4(station.group.matrixWorld); return { x: point.x, z: point.z }; };
  return { way: b.way.map(put), at: put(b.at), yaw: station.group.rotation.y + b.yaw };
}

// s : état d'une personne (people3d.js). Phases : null (libre), « aller » (à pied vers la machine), « monter », « assis », « descendre »,
// « suivre » (à pied derrière la simulation).
export function createTrip(s) {
  let phase = null; let route = null; let end = null; let t = 0; let station = null; let last = null; let from = null; let crumb = null; let pace = PACE.walk;
  const start = (points) => { const b = s.body ?? { x: points[0].x, z: points[0].z }; route = { x: b.x, z: b.z, points }; if (s.body) s.body = Object.freeze({ ...s.body, gx: b.x, gz: b.z }); };
  // Le bassin au début de l'installation, dans le repère de la scène.
  function grab(m) { const { Pelvis } = s.person.bones; from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), root: m.position.clone(), yaw: s.yaw, hips: Boolean(station?.sides) }; Pelvis.matrixWorld.decompose(from.p, from.q, point); t = 0; }
  // Le guide avance d'un pas si le corps le suit ; il presse l'allure quand la simulation est loin devant.
  function walk(dt) { if (!s.body || gap(s.body, route) < PACE.leash) route = guideAlong(route, dt * pace * Math.min(PACE.most, 1 + PACE.gain * lengthOf(route))); return { move: s.look.idle, fixed: false, open: false, x: route.x, y: 0, z: route.z, yaw: null, floor: 0 }; }
  function sit(m) { phase = 'monter'; grab(m); }
  function rise(m, sim) { const path = pathOf(station, 'out'); grab(m); end = path ? { ...path, way: [...path.way].reverse() } : { way: [], at: sim, yaw: s.yaw }; phase = 'descendre'; crumb = null; route = null; }
  const seated = (plan) => ({ ...plan, station });

  return {
    get phase() { return phase; }, get busy() { return phase !== null; }, get from() { return from; },
    // Part de l'installation faite : 0 debout, 1 assis (ou relevé).
    get k() { return phase === 'monter' || phase === 'descendre' ? smooth(t / SIT_SEC) : 1; },
    // plan : ce que demande la simulation (people3d.jobOf) ; sim : { x, z } sa place ; used : poste ; skipped : le temps du jeu a sauté.
    // Renvoie ce que le corps doit faire.
    step(plan, sim, used, dt, m, skipped = false) {
      const hop = last === null ? 0 : gap(last, sim); const leap = skipped || hop > (s.job?.move === 'badge' ? LEAP.gesture : LEAP.far); if (last && dt > 0 && hop < LEAP.far) pace = Math.max(PACE.walk, pace + (gap(last, sim) / dt - pace) * Math.min(1, dt * 4)); last = sim; if (leap) { if (skipped || ['descendre', 'monter', 'assis'].includes(phase)) s.body = null; phase = plan.fixed ? 'assis' : null; station = used; }
      if (phase === 'descendre') {
        t += dt; if (!crumb || gap(crumb, sim) > CRUMB) { crumb = sim; end.way = [...end.way, sim]; }
        if (t < SIT_SEC) return { move: s.look.idle, fixed: true, station: null, x: end.at.x, y: 0, z: end.at.z, yaw: end.yaw, floor: 0 };
        s.body = bodyAt(end.at.x, end.at.z, end.yaw); s.yaw = end.yaw; phase = 'suivre'; start([...end.way, sim]);
      }
      if (phase === 'suivre') {
        // Le dernier point est la simulation elle-même ; ses pas s'ajoutent derrière elle, pour passer où elle est passée.
        const trail = route.points.slice(0, -1); if (!crumb || gap(crumb, sim) > CRUMB) { crumb = sim; trail.push(sim); } route = { ...route, points: [...trail, sim] }; if (lengthOf(route) > LAG.most) { phase = null; return plan.fixed ? { move: s.look.idle, fixed: false, open: false, x: sim.x, y: 0, z: sim.z, yaw: null, floor: 0 } : plan; }
        const job = walk(dt); if (route.points.length) return job; phase = null;
      }
      if (plan.fixed) {
        if (phase === null) { station = used; const known = s.job && s.body; const path = known ? pathOf(used, 'in') : null; if (path) { phase = 'aller'; end = path; t = 0; start([...path.way, path.at]); } else if (known) sit(m); else phase = 'assis'; }
        if (phase === 'aller') {
          const job = { ...walk(dt), yaw: route.points.length ? null : end.yaw }; t += dt; const there = !route.points.length && gap(s.body, end.at) < 0.1 && Math.abs(nearest(s.body.yaw, end.yaw)) < TURNED; if (!there && t < PATIENCE) return job; sit(m); return seated(plan);
        }
        if (phase === 'monter' && (t += dt) >= SIT_SEC) phase = 'assis'; if (station !== used) station = used; return seated(plan);
      }
      // Semé (demi-tour, geste de badge, vitesse du jeu) : il marche dans les pas de la simulation au lieu de sauter jusqu'à elle.
      if (phase === null && !leap && s.body && !plan.loaded && (hop > LEAP.far || gap(s.body, sim) > LAG.chase)) { phase = 'suivre'; crumb = sim; start([sim]); return walk(dt); }
      if (phase === 'monter' || phase === 'assis') { rise(m, sim); return { move: s.look.idle, fixed: true, station: null, x: end.at.x, y: 0, z: end.at.z, yaw: end.yaw, floor: 0 }; }
      if (phase === 'aller') { phase = 'suivre'; crumb = sim; start([sim]); return walk(dt); }
      return plan;
    },
  };
}

// Pendant l'installation, après l'animation de l'image : place le corps pour que son bassin soit à la part k du trajet, tourné par le plus court.
// Renvoie la place du bassin { x, z }, ou null si l'animation ne le dit pas.
export function rideHips(m, person, from, job, k) {
  const goal = person.hips?.(job.move, person.action?.time ?? 0); if (!goal || !from?.hips) return null; const { Pelvis } = person.bones; const size = person.body.scale.x;
  turn.setFromAxisAngle(UP, job.yaw); p1.copy(goal.p).multiplyScalar(size).applyQuaternion(turn); p1.x += job.x; p1.y += job.y; p1.z += job.z; q1.copy(turn).multiply(goal.q); p1.lerpVectors(from.p, p1, k); q1.slerp(from.q, 1 - k);
  m.quaternion.copy(q1).multiply(turn.copy(Pelvis.quaternion).invert()); at.copy(Pelvis.position).multiplyScalar(size).add(person.body.position).applyQuaternion(m.quaternion); m.position.copy(p1).sub(at);
  return { x: p1.x, z: p1.z };
}
