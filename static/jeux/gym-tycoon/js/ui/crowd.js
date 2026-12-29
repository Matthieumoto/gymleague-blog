// Clients du jeu à l'écran : un corps réaliste par visiteur (people3d.js), choisi d'après son identifiant et son prénom, posé là où la
// simulation le place, avec le geste qui convient (fp/stance.js) : marche, file, mains sur le comptoir, badge, main levée, exercice sur sa
// machine. Aucune règle, rien n'est sauvegardé. Les écrans des machines utilisées suivent la personne.
import * as THREE from 'three';
import { outsideSpot } from '../fp/pavement.js';
import { BADGE, breakSpot, stanceOf, takenFrom } from '../fp/stance.js';
import { nearestHit, rayCapsule } from '../fp/pick.js';
import { CFG } from '../data/config.js';
import { DEFS } from '../data/catalog.js';
import { PERSON } from '../data/hotspots.js';
import { bodyOfClient } from './people-look.js';
import { setAlert, alertSprite } from './people.js';
import { createWaitingOutside } from './waiting-outside.js';

const lerp = (a, b, t) => a + (b - a) * t;
const KMH = 3.6; const POWER = 1.6;  // watts par tour de pédale à la minute, pour l'affichage
const SKIP = 10;                     // s de jeu en une image : au plus 7,5 à la vitesse la plus grande ; au-delà, le temps a sauté
const IDLE = Object.freeze({ speed: 0, distance: 0, time: 0, cadence: 0, power: 0 });      // écran d'une machine libre
const NAME = Object.freeze({ up: 0.24, low: 1.15, ease: 7 });      // m entre l'os de la tête et le nom, coiffure comprise ; hauteur la plus basse ; 1/s : le nom ne saute pas à chaque foulée
const BODY = Object.freeze({ r: PERSON.radius + 0.07, y0: 0, y1: PERSON.height });      // capsule d'un client, un peu large : un clic est vite à côté

// stage : objets partagés (stage.js) ; items : machines (items.js) ; layer : couche des repères du jeu, absente du miroir ; onEnter(personne,
// prénom) : son corps est là, son visage peut être photographié sans fichier de plus.
export function createCrowd(world, plan, { stage, items, layer = 0, onEnter = () => {} }) {
  const { people3d } = stage; const group = new THREE.Group(); group.name = 'clients'; world.add(group); const all = new Map(); let clock = 0; let badged = false; let seen = null; let shown = null; const busy = new Map(); const outside = createWaitingOutside({ people3d, group });
  // Un disque « ! » caché : sa matière est prête avant la première main levée.
  const spare = alertSprite(); spare.visible = false; spare.layers.set(layer); world.add(spare);

  function enter(state, v) {
    const name = state.people[v.personId]?.name; const m = outside.take(v.personId) ?? people3d.createPerson(v.personId, { name, model: bodyOfClient(v.personId, name) });
    Object.assign(m.userData, { vid: v.id, seed: (all.size * 1.7) % 6.28 }); group.add(m); all.set(v.id, m); m.userData.ready?.then(() => { if (all.get(v.id) === m) onEnter(v.personId, name); }); return m;
  }
  // Compteurs du tapis et du vélo : vitesse et cadence de la personne, temps de sa séance.
  function show(station, m, v) {
    const person = m.userData.person; const tempo = person?.action?.timeScale ?? 1;
    if (busy.get(station)?.id !== v.id) busy.set(station, { id: v.id, at: clock });
    const time = Math.floor((clock - busy.get(station).at) * CFG.speeds.normal);
    if (station.defId === 'treadmill') {
      const speed = (person?.moves.info('course', person.sex)?.vitesse ?? 0) * tempo;
      station.screen.set({ speed: Math.round(speed * KMH * 10) / 10, distance: Math.round(speed * time / 10) / 100, time });
    }
    if (station.defId === 'bike_upright') {
      const turns = 60 / (person?.moves.info('velo', person.sex)?.duree ?? 1) * tempo; station.screen.set({ cadence: Math.round(turns), power: Math.round(turns * POWER), time });
    }
  }

  // Place du client à l'écran : entre deux pas de la simulation, plié le long du trottoir s'il est dehors.
  function placeOf(v, poses, k) {
    const p = poses.get(v.id); const at = p ? { ...v, x: lerp(p.px, p.x, k), z: lerp(p.pz, p.z, k), heading: p.heading } : v;
    return outsideSpot(plan, at, v.id);
  }
  // Attitude : geste, place où il tombe juste, cap. Celui qui se change regarde son casier.
  function attitude(v, m, at, first) {
    const u = m.userData; const s = stanceOf({ ...v, x: at.x, z: at.z }, { first, clock, badged: u.badgeAt === undefined ? null : clock - u.badgeAt });
    if (s.pose === 'badge') { u.badgeAt ??= clock; badged ||= clock - u.badgeAt > BADGE.read; }
    const pause = v.state === 'drinking' || v.state === 'showering' ? items.station(v.stationId) : null; if (pause) { const { x, z } = pause.group.position; return breakSpot(v.state, v, { x, z: -z }, DEFS[pause.defId].d); }
    const locker = v.state === 'dressing' ? items.station(v.lockerId)?.group.position : null;
    return { ...s, heading: s.heading ?? (locker ? Math.atan2(locker.x - s.x, -locker.z - s.z) : at.heading) };
  }
  // Machine utilisée : son écran suit la personne, et la charge qu'elle tient quitte son support.
  function serveStation(v, m, station, used, lent) {
    if (station.screen) { show(station, m, v); used.add(station); }
    const taken = takenFrom(station.defId, m.userData.look?.loads); if (taken) { items.lend(v.stationId, taken); lent.add(v.stationId); }
  }
  // Hauteur du nom : la tête d'un coureur est plus haute que celle d'une personne couchée.
  function name(m, dt) {
    const u = m.userData; const head = u.person?.bones?.Head; if (!head) { u.top = undefined; return; } const top = Math.max(NAME.low, head.matrixWorld.elements[13] + NAME.up); if (top === NAME.low && u.top === undefined) return;      // pas encore posé
    u.top = u.top === undefined ? top : u.top + (top - u.top) * Math.min(1, dt * NAME.ease);
  }
  // Le temps du jeu a sauté depuis la dernière image : les places affichées ne valent plus rien.
  const hasSkipped = (state) => seen !== null && (state.day !== seen.day || Math.abs(state.t - seen.t) > SKIP);
  function leave(id, m) {
    m.userData.alert?.material.map?.dispose(); m.userData.alert?.material.dispose(); people3d.disposePerson(m); all.delete(id);
  }

  return {
    group,
    // Une image. poses : Map id → mouvement (Game.visitorPoses) ; k : interpolation entre deux pas ; asked : client à qui le joueur répond ; kept : machine du héros.
    update(state, dt, { poses = new Map(), k = 0, asked = null, kept = null } = {}) {
      const skipped = hasSkipped(state); seen = { t: state.t, day: state.day }; shown = state; clock += dt; badged = false; const live = new Set(); const used = new Set(); const lent = new Set();
      for (const v of Object.values(state.visitors)) {
        if (v.state === 'gone') continue;
        live.add(v.id); const m = all.get(v.id) ?? enter(state, v); const station = v.stationId ? items.station(v.stationId) : null;
        const at = placeOf(v, poses, k); const asking = v.state === 'wait_decision' && Boolean(v.askPlayer) && v.id !== asked;
        people3d.updatePerson(m, { ...v, ...at, ...attitude(v, m, at, state.queue[0] === v.id), askPlayer: asking, skipped }, dt, clock, station);
        setAlert(m, asking && !m.userData.simple, clock, v.timer); m.userData.alert?.layers.set(layer);
        name(m, dt); if (v.state === 'use' && station) serveStation(v, m, station, used, lent);
      }
      for (const [id, m] of all) if (!live.has(id)) leave(id, m);
      for (const station of [...busy.keys()]) if (!used.has(station)) { busy.delete(station); station.screen.set(IDLE); }
      for (const it of state.items) if (!lent.has(it.id) && it.id !== kept) items.lend(it.id, null);
      outside.update(state, dt, clock);
    },
    // Position affichée d'un client (il peut être assis sur une machine) : pastilles de nom, visée, bulles. y : bas de sa pastille, si sa tête est connue.
    anchorOf(vid) { const m = all.get(vid); const v = shown?.visitors[vid]; if (v && hasSkipped(shown)) { const { x, z } = outsideSpot(plan, v, vid); return { x, z }; } const at = m?.userData.hip ?? m?.position; return m ? { x: at.x, z: -at.z, ...(m.userData.top === undefined ? {} : { y: m.userData.top }) } : null; },
    near: (x, z, reach) => [...all.values()].some((m) => Math.hypot(m.position.x - x, -m.position.z - z) < reach),
    // badged : une carte est sur le lecteur, la borne souhaite la bienvenue.
    // Client sous un rayon { o, d } en repère du jeu : identifiant de visite, ou null.
    pick: (o, d) => nearestHit([...all].map(([id, m]) => ({ id, hit: rayCapsule(o, d, { ...BODY, x: m.position.x, z: -m.position.z }) }))),
    get badged() { return badged; }, person: (vid) => all.get(vid)?.userData ?? null, get size() { return all.size; },
    dispose() { outside.dispose(); for (const [id, m] of all) leave(id, m); spare.material.map?.dispose(); spare.material.dispose(); spare.removeFromParent(); group.removeFromParent(); },
  };
}
