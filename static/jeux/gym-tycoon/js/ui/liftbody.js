// Le corps du héros pendant une série : celui du miroir, installé sur la machine, vu aussi par ses propres yeux. Un seul corps pour les deux
// vues : même geste, mêmes mains sur la barre, mêmes progrès. Le joueur n'en voit pas la tête (la caméra est dedans) : une seconde liste de
// triangles, sans la tête, partage la géométrie, la matière et les os. Aucune règle : fp/herolift.js donne la pose, ui/trainctl.js le temps.
import * as THREE from 'three';
import { heroPose, liftOf } from '../fp/herolift.js';
import { easeInOut, lerpPose } from '../fp/seat.js';
import { accessPoint } from '../sim/geometry.js';
import { DEFS } from '../data/catalog.js';
import { CARRY, carryAt, turnTo } from './people-path.js';
import { takenFrom } from '../fp/stance.js';
import { LATE_MOVES } from './people-data.js';

const HEAD = Object.freeze(['Head', 'Neck', 'LEye', 'REye']);
const HEAD_SHARE = 0.4;              // part d'un point tenue par la tête, à partir de laquelle il n'est pas dessiné
const AHEAD = 0.03;                  // m : la caméra est un peu devant les yeux
const EASE = Object.freeze({ go: 45, eye: 14, still: 1.6, turn: 5 });      // 1/s : l'œil suit le corps ; de haut en bas, en douceur ; animations réduites : presque pas ; demi-tour au bout du couloir
const SWAP = 5;                      // 1/s : vitesse la plus grande d'un bras à l'autre
const LANE = 0.009;                  // m : épaisseur du gazon du couloir de portage
const RETURN = 5;                    // 1/s, retour de la machine au repos (rigs.js)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Même corps, sans les triangles de la tête. under : nombre d'indices avant ceux du sweat et des mains ; ce qu'il en reste est noté dans userData.bare.
function headless(corps, under = Infinity) {
  const from = corps.geometry; const { skinIndex, skinWeight } = from.attributes; const head = corps.skeleton.bones.map((b) => HEAD.includes(b.name)); const n = from.attributes.position.count; const share = new Float32Array(n);
  for (let i = 0; i < n; i += 1) for (let k = 0; k < 4; k += 1) if (head[skinIndex.getComponent(i, k)]) share[i] += skinWeight.getComponent(i, k);
  const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(from.attributes)) g.setAttribute(k, a); for (const [k, list] of Object.entries(from.morphAttributes)) g.morphAttributes[k] = list; g.morphTargetsRelative = from.morphTargetsRelative;
  const ix = from.index.array; const list = []; for (let t = 0; t < ix.length; t += 3) { if ([0, 1, 2].every((c) => share[ix[t + c]] < HEAD_SHARE)) list.push(ix[t], ix[t + 1], ix[t + 2]); if (t < under) g.userData.bare = list.length; } g.setIndex(list); return g;
}

// player : reflet du joueur (mirror-player.js), son corps est player.person ; items : machines (items.js) ; layer : couche vue du joueur seul ;
// still() : animations réduites ; late() : demande les gestes chargés à part (people-model.js loadLate).
export function createLiftBody({ player, items, layer, still = () => false, late = () => {} }) {
  const m = player.person ?? null; const data = m?.userData ?? null; let own = null; let dressed = null; let bare = Infinity; let on = null; let resting = null;      // on : série en cours ; resting : machine quittée qui revient au repos
  const [spot, left, right] = Array.from({ length: 3 }, () => new THREE.Vector3());
  const person = () => data?.person ?? null;

  // Le collègue du miroir peut changer la matière ou les formes du corps en cours de partie : elles sont relues à chaque image.
  function mirrorLook() { const { corps, haut } = person().parts; if (dressed) { dressed.geometry = haut.geometry; dressed.material = haut.material; dressed.visible = own.visible && haut.visible; own.geometry.setDrawRange(0, haut.visible ? bare : Infinity); } own.material = corps.material; own.morphTargetInfluences = corps.morphTargetInfluences; own.morphTargetDictionary = corps.morphTargetDictionary; }
  function build() {
    const { corps } = person().parts; own = new THREE.SkinnedMesh(headless(corps, person().hero?.under), corps.material); own.name = 'corps-joueur'; own.frustumCulled = false; own.receiveShadow = true; own.castShadow = false; own.layers.set(layer);
    // Tee-shirt ou débardeur (people-hero.js) : un second maillage, sans tête ; le sweat et les mains du premier, rangés à la fin, ne sont plus dessinés.
    const { haut } = person().parts; if (haut) { bare = own.geometry.userData.bare; dressed = new THREE.SkinnedMesh(haut.geometry, haut.material); dressed.name = 'haut-joueur'; dressed.frustumCulled = false; dressed.receiveShadow = true; dressed.visible = false; dressed.layers.set(layer); corps.parent.add(dressed); dressed.bind(corps.skeleton, corps.bindMatrix); }
    corps.parent.add(own); own.bind(corps.skeleton, corps.bindMatrix); mirrorLook();
  }

  // Place du corps : fixée par la machine, devant le râtelier, ou le long du couloir.
  function stand(p, dt) {
    const g = m; const { group } = on.station; group.updateWorldMatrix(true, false);
    if (p.on) { const [x, y, z, yaw] = person().moves.place(p.move, person().sex); g.position.copy(spot.set(x, y, z).applyMatrix4(group.matrixWorld)); on.yaw = group.rotation.y + yaw; } else if (on.def === 'carry_lane') {
      const at = carryAt(on.walked, DEFS.carry_lane.d / 2 - CARRY.margin, 1); g.position.copy(spot.set(0, 0, still() ? 0 : at.z).applyMatrix4(group.matrixWorld)); g.position.y = LANE; on.resting = at.resting; const yaw = group.rotation.y + (still() ? 0 : at.yaw); on.yaw = on.yaw === null ? yaw : turnTo(on.yaw, yaw, dt, EASE.turn);
    } else { g.position.set(on.at.x, 0, -on.at.z); on.yaw = Math.atan2(-(group.position.x - on.at.x), -(group.position.z + on.at.z)); }
    g.rotation.set(0, on.yaw, 0);
  }
  // Œil du joueur : entre les deux yeux du corps, repère du plan. La tête bouge avec lui, en plus doux.
  function look(p, dt) {
    const { bones } = person(); left.setFromMatrixPosition(bones.LEye.matrixWorld); right.setFromMatrixPosition(bones.REye.matrixWorld); left.add(right).multiplyScalar(0.5); const yaw = -on.yaw + p.gaze.yaw + on.look.yaw; const pitch = p.gaze.pitch + on.look.pitch;
    const out = AHEAD - p.gaze.back; left.x += Math.sin(yaw) * Math.cos(pitch) * out; left.y += Math.sin(pitch) * out + p.gaze.up; left.z -= Math.cos(yaw) * Math.cos(pitch) * out;
    const near = (rate) => (on.eye ? 1 - Math.exp(-dt * rate) : 1); const k = near(EASE.go); const up = near(still() ? EASE.still : EASE.eye); const was = on.eye ?? { x: left.x, y: left.y, z: -left.z }; on.eye = { x: was.x + (left.x - was.x) * k, y: was.y + (left.y - was.y) * up, z: was.z + (-left.z - was.z) * k }; return { ...on.eye, yaw: wrap(yaw), pitch };
  }
  function relax(dt) { if (resting && (!resting.rig?.relax(dt) || (resting.left -= dt) <= 0)) resting = null; }

  return {
    get active() { return on !== null; }, get itemId() { return on?.itemId ?? null; },
    // Le corps est là : la série se voit. Sinon elle se joue debout, devant la machine.
    get ready() { return Boolean(own); },
    // À attendre avant la préparation des programmes de rendu : le corps du héros est déjà demandé pour le miroir.
    async prepare() { try { await data?.ready; if (person() && !own) build(); } catch { own = null; } if (own) own.visible = false; },
    // Commence : { def, itemId, item } ; from : pose debout du joueur { x, y, z, yaw, pitch }.
    start({ def, itemId, item, from }) {
      const station = items.station(itemId); if (!own || !station || !liftOf(def)) return false; if (LATE_MOVES.includes(liftOf(def).move) && !person().moves.info(liftOf(def).move, person().sex)) { late(); return false; } resting = null; const at = accessPoint(DEFS[def], item.x, item.z, item.rot);
      on = { def, itemId, station, at, from, t: 0, shown: 0, k: 0, rate: 0, walked: 0, yaw: null, eye: null, look: { yaw: 0, pitch: 0 }, view: from, resting: false }; own.visible = true; return true;
    },
    // Ce que l'interface change à chaque image : t (heroPose), k (0 debout, 1 installé), look (regard ajouté), rate (vitesse au cardio).
    set(next) { if (on) Object.assign(on, next); },
    // Une image, après les machines et les clients. Renvoie la pose de la caméra, repère du plan.
    update(dt) {
      relax(dt); if (!on) return null; const who = person(); const gap = on.t - on.shown;
      // Un bras puis l'autre : une descente écourtée finit sa course avant que l'autre bras monte.
      on.shown = liftOf(on.def).halves?.length > 1 ? on.shown + Math.sign(gap) * Math.min(Math.abs(gap), SWAP * dt) : on.t; const p = heroPose(on.def, on.shown);
      if (on.def === 'carry_lane') on.walked += dt * on.rate; stand(p, dt); mirrorLook();
      const move = on.resting ? 'portage-arret' : p.move; who.lookAt(null); who.play(move, { fade: 0, speed: 0 }); if (who.move === move && who.action) who.action.time = p.time % Math.max(1e-3, who.moves.info(move, who.sex)?.duree ?? 1e3); who.update(dt, 0); data.props?.use(p.move); m.updateMatrixWorld(true);
      on.station.rig?.follow(who, 0, easeInOut(on.k)); if (on.def === 'treadmill') on.station.rig?.belt((who.moves.info('course', who.sex)?.vitesse ?? 0) * on.rate * dt);
      on.view = lerpPose(on.from, look(p, dt), easeInOut(on.k)); return on.view;
    },
    // Charge que le héros tient, et qui manque donc à son râtelier : { id, taken } (items.js lend), ou null.
    get borrowed() { return on && takenFrom(on.def, data?.look?.loads) ? { id: on.itemId, taken: takenFrom(on.def, data.look.loads) } : null; },
    get view() { return on?.view ?? null; },
    stop() { if (!on) return; resting = { rig: on.station.rig, left: RETURN }; data.props?.use(null); on = null; own.visible = false; if (dressed) dressed.visible = false; },
    dispose() { on = null; if (own) { own.geometry.dispose(); own.removeFromParent(); own = null; } dressed?.removeFromParent(); dressed = null; },
  };
}
