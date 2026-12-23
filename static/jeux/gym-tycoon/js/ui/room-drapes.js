// Draps de la salle abandonnée : comptoir, borne et grand miroir. Tissu simulé (ui/cloth/), une étoffe et un nuage de poussière partagés.
// Seuls les draps encore en place sont créés, pendant le chargement. Tombé, le tas est ramassé une fois hors de la vue du joueur, et de son
// reflet dans le miroir. Aucune règle ici : la commande du jeu décide quand un drap est retiré.
import * as THREE from 'three';
import { DRAPE_HOLD_SEC } from '../sim/renov.js';
import { ZONE_BY_ID } from '../data/renov.js';
import { P } from './materials.js';
import { createDrape } from './cloth/drape.js';
import { createClothImages } from './cloth/fabric.js';
import { boxShape } from './cloth/shapes.js';

const LENGTH = 2.32;                 // m : côté de l'étoffe partagée
const UNSEEN_SEC = 1;                // s hors de la vue avant de ramasser le tas
const NEAR = 6;                      // m : plus loin, un drap immobile a moins de triangles
const FALLEN = 1;                    // m : rayon du tas, au moins
const lump = (x, y, z, hx, hy, hz) => boxShape({ x, y, z, hx, hy, hz, margin: 0.03, friction: 0.5 });
// Repère de chaque drap : son objet au milieu, x vers la droite, z vers la façade. Épaisseur du tissu : toujours plus que 0,71 × maille,
// sinon un point passe à travers les couches.
const DRAPES = Object.freeze({
  // Comptoir, puis ce qui est posé dessus : caisse, imprimante et son ticket, terminal, plante.
  sheet_counter: (b) => ({ at: { x: 3.6, z: 2.2 }, size: { w: 0.6, d: 2, h: 1.05 }, top: 1.46, sheet: { w: 2.5, d: 3.9 }, tiles: [1, 2], yaw: 0.03, bounds: b, shapes: [lump(0, 0.525, 0, 0.3, 0.525, 1), lump(-0.04, 1.24, -0.64, 0.2, 0.19, 0.2), lump(-0.115, 1.15, -0.352, 0.1, 0.1, 0.075), lump(0.13, 1.09, 0.14, 0.05, 0.05, 0.1), lump(-0.1, 1.27, 0.83, 0.06, 0.22, 0.06)], tune: { spacing: 0.06, thickness: 0.043 } }),
  sheet_kiosk: (b) => ({ at: { x: 7.5, z: 0.9 }, size: { w: 0.3, d: 0.3, h: 1.24 }, sheet: { w: 2.1, d: 2.1 }, tiles: [1, 1], yaw: 0.3, bounds: b, shapes: [lump(0, 0.61, 0, 0.12, 0.61, 0.1), lump(0, 1.12, 0, 0.1, 0.1, 0.1)], tune: { spacing: 0.055, thickness: 0.04 } }),
  sheet_mirror: (b, { room }) => ({ at: { x: 7.596, z: room.d }, size: { w: 6.6, d: 0.1, h: 2.45 }, sheet: { w: 6.95, d: 2.5 }, tiles: [3, 1], bounds: b, hang: { top: 2.52 }, clear: 0.6, tune: { spacing: 0.07, thickness: 0.05 } }),
});
const frame = () => new Promise((ok) => { (globalThis.requestAnimationFrame ?? setTimeout)(() => ok()); });

// tools : { camera, dust (nuage partagé), coverMirror(caché), still(), hidden (draps de la photo : jamais dans l'image du jeu) }.
export function createRoomDrapes(world, plan, { camera, dust, coverMirror = () => {}, still = () => false, hidden = false }) {
  const all = new Map(); let images = null; const eye = new THREE.Vector3(); const frustum = new THREE.Frustum(); const m4 = new THREE.Matrix4(); const ball = new THREE.Sphere();
  function make(id) {
    images ??= createClothImages(LENGTH, LENGTH); const { room } = plan; const spec = DRAPES[id](null, plan); const { at, ...rest } = spec; const root = new THREE.Group(); root.name = id; root.visible = !hidden; root.position.copy(P(at.x, at.z)); world.add(root);
    const drape = createDrape(root, { ...rest, bounds: { x0: -at.x, x1: room.w - at.x, z0: at.z - room.d, z1: at.z }, images, dust, reduced: still });
    return { id, root, drape, fallen: false, unseen: 0, glass: id === 'sheet_mirror' };
  }
  function drop(e) { e.drape.dispose(); e.root.removeFromParent(); all.delete(e.id); if (e.glass) coverMirror(false); if (!all.size) { images?.dispose(); images = null; } }
  // Le tas se voit-il encore, en vrai ou dans la glace ?
  function seen(e) {
    camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const g = e.drape.mesh.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    ball.copy(g.boundingSphere).applyMatrix4(e.root.matrixWorld); ball.radius = Math.max(FALLEN, ball.radius); if (frustum.intersectsSphere(ball)) return true; ball.center.z = -2 * plan.room.d - ball.center.z; return frustum.intersectsSphere(ball);
  }
  return {
    has: (id) => all.has(id), get size() { return all.size; }, ids: () => [...all.keys()],
    // Crée les draps demandés, l'un après l'autre : la barre de chargement continue d'avancer.
    async create(ids) { for (const id of ids) { if (all.has(id) || !Object.hasOwn(DRAPES, id) || ZONE_BY_ID[id]?.kind !== 'sheet') continue; const e = make(id); all.set(id, e); if (e.glass) coverMirror(true); await frame(); } },
    // Prise d'un drap, pour les gestes (ui/cleanctl.js), ou null s'il n'y est plus.
    handle(id) {
      const e = all.get(id); if (!e) return null; const { drape } = e;
      return Object.freeze({
        grab() { for (const o of all.values()) if (o !== e) o.drape.freeze(); if (e.glass && !still()) coverMirror(false); return drape.grab(camera); }, pull: (k) => drape.pull(k), drop: () => drape.drop(),
        finish() { e.fallen = true; if (e.glass) coverMirror(false); drape.finish(DRAPE_HOLD_SEC, camera); }, get holding() { return drape.holding; }, get bare() { return drape.bare; }, get moving() { return drape.moving; }, get clothSpeed() { return drape.speed; },
        // Où la main serre l'étoffe, repère du plan.
        get grip() { const g = drape.grip; return g && { x: g.x + e.root.position.x, y: g.y, z: -(g.z + e.root.position.z) }; },
      });
    },
    update(dt) {
      for (const e of [...all.values()]) {
        const { drape } = e; drape.update(dt, camera); if (!drape.moving && !drape.holding) { drape.setDetail(camera.getWorldPosition(eye).distanceTo(e.root.position) < NEAR); if (e.glass && !e.fallen && drape.hung) coverMirror(true); } else drape.setDetail(true);
        if (!e.fallen || drape.moving) continue; e.unseen = seen(e) ? 0 : e.unseen + dt; if (e.unseen >= UNSEEN_SEC) drop(e);
      }
    },
    // Le lendemain, plus aucun tas : à appeler sous un noir. Un drap encore en place y reste.
    clear() { for (const e of [...all.values()]) if (e.fallen) drop(e); },
    // Photo avant / après : les draps en place, ou cachés avec leurs tas.
    show(on) { const was = [...all.values()].map((e) => [e.root, e.root.visible]); for (const [o] of was) o.visible = on; return () => { for (const [o, v] of was) o.visible = v; }; },
    dispose() { for (const e of [...all.values()]) drop(e); },
  };
}
