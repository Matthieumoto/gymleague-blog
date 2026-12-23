// Outil en main : balai pour le sol et les toiles, chiffon pour les vitres et les machines, avec le bras du héros (tool-arm.js). L'outil
// touche vraiment ce que le joueur vise ; la main reste à portée de bras, et le manche garde sa vraie longueur (fp/broom.js) : il glisse dans la
// main, le bras se tend, puis la brosse s'arrête. Geste fini, l'outil quitte la surface, suit le regard et revient devant soi. Bras et balai : visibles du joueur seulement (couche des repères), le
// miroir montre ceux de son double (mirror-tool.js) ; le chiffon, à la même place pour les deux, se voit aussi dans la glace. Aucune règle : cleanctl.js choisit l'outil et donne le point touché.
import * as THREE from 'three';
import { P } from './materials.js';
import { createArm } from './tool-arm.js';
import { COLLAR, buildBroom, buildRag } from './tool-props.js';
import { SPAN, slideHand } from '../fp/broom.js';
import { VIEWER_LAYER } from './mirror.js';

export const TOOL_NAMES = Object.freeze(['broom', 'cloth', 'hand']);      // hand : la main seule, qui tire un drap
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Repère de l'œil : x à droite, y en haut, −z devant (m).
const GRIP = Object.freeze({ right: V(0.185, -0.235, -0.5), far: V(0.23, -0.4, -1), idle: V(0.36, -0.4, -0.6) });      // main au travail, bras tendu et buste penché, au repos
const REST = Object.freeze({ broom: V(0.42, -0.93, -1.34), cloth: V(0.3, -0.24, -0.52) });                          // outil tenu sans geste
const FIST = Object.freeze({ away: V(0.3, -0.5, -0.4), axis: V(-0.25, 0.9, -0.35).normalize(), roll: 5.2, far: 0.54 });      // poing : sens de l'étoffe serrée ; plus près de l'œil, l'épaule reste hors de l'image
const SHOULDER = V(0.25, -0.4, 0.08); const POLE = V(0.55, -0.95, 0.1);      // épaule, et côté du coude
const GRASP = 5.55;      // radians : tour de la main autour du manche
const HAND = Object.freeze({ near: 0.3, far: 0.66, gap: 0.03, lead: 0.045 });      // chiffon : distance de l'œil à la main, jamais plus loin que la surface ; son bord d'attaque est sous le réticule
const REF_TAN = Math.tan((37.5 * Math.PI) / 180);      // champ de vision de 75°, celui des réglages
const EASE = Object.freeze({ in: 9, out: 5, touch: 20, draw: 6 }); const LOWER = 0.55;      // 1/s ; m dont l'outil descend quand on le range
const SWAY = Object.freeze({ hz: 1.35, wide: 0.17 }); const RUB = Object.freeze({ hz: 2.6, r: 0.022 });      // va-et-vient quand la visée ne bouge pas
const STILL_SPEED = 0.25;            // m/s : au-delà, c'est la souris qui mène le geste
const GLOOM = 0.15;                  // lumière du ciel de nuit sur le bras, à exposition 1
const FOLLOW = 0.35;                 // part de l'écart du va-et-vient quand la souris mène

// stage : { people3d, pbr } ; layer : couche vue du joueur seul ; still() : animations réduites.
export function createTool(world, { stage, layer, still = () => false }) {
  const root = new THREE.Group(); root.name = 'outil'; root.visible = false; world.add(root); const broom = buildBroom(stage.pbr); const rag = buildRag(); root.add(broom.group, rag.group); let arm = null; let alive = true;
  let want = null; let held = null; let up = 0; let work = 0; let time = 0; let speed = 0; let aim = null; let view = 'fp'; let pressed = false; let staged = false; let worn = null; let airy = false;      // airy : brosse en l'air, vers une toile ; worn : silhouette et tenue du héros ; staged : montré en entier le temps de préparer les programmes ; held : outil dessiné, qui descend avant de changer
  // seen : dernier point touché, vu de l'œil : l'outil lâché suit le regard.
  const touch = V(0, 0, -1); const goal = V(0, 0, 0); const last = V(0, 0, 0); const inverse = new THREE.Matrix4(); const bend = new THREE.Vector2();
  const [head, hand, dir, normal, side, tmp, high, seen, long] = Array.from({ length: 9 }, () => new THREE.Vector3()); seen.set(0, -0.3, -1); const frame = new THREE.Matrix4(); const turn = new THREE.Quaternion(); const [gripAt, goalAt] = [V(0, 0, 0), V(0, 0, 0)];
  const solo = () => { root.traverse((o) => { o.layers.set(layer); if (o.isMesh) o.frustumCulled = false; }); rag.group.traverse((o) => o.layers.enable(VIEWER_LAYER)); };
  // Au repos, l'outil reste au même endroit de l'image quel que soit le champ de vision du joueur.
  const rest = (v, camera, out) => { const k = Math.min(1.15, Math.max(0.74, Math.tan((camera.fov * Math.PI) / 360) / REF_TAN)); return out.set(v.x * k, v.y * k, v.z); };
  // Champ de vision large : la main vient plus près, sinon le bout de la manche entrerait dans l'image.
  const reach = (camera) => HAND.far * Math.min(1, Math.max(0.8, (1.15 * REF_TAN) / Math.tan((camera.fov * Math.PI) / 360)));
  const toEye = (v, out) => out.copy(v).applyMatrix4(inverse); const wayToEye = (v, out) => out.copy(v).transformDirection(inverse);
  // Vitesse du point touché, dans la salle : elle fait plier les poils et choisit qui mène le geste.
  function measure(dt) { const v = goal.distanceTo(last) / Math.max(dt, 1e-3); speed += (Math.min(4, v) - speed) * Math.min(1, dt * 12); }

  // Sens du manche (brosse vers main) et sens de la brosse : à plat sur le sol, ou dressée vers la toile.
  const lay = (on) => { dir.subVectors(hand, head).normalize(); if (airy) high.copy(dir); else wayToEye(normal, high).lerp(dir, 1 - on).normalize(); };
  function sweep(camera, dt, on) {
    if (aim) airy = Math.abs(goal.y) > 1; normal.set(aim?.n?.x ?? 0, aim?.n?.y ?? 1, -(aim?.n?.z ?? 0)); if (normal.lengthSq() < 0.5) normal.set(0, 1, 0);
    const free = pressed && !still() ? (speed > STILL_SPEED ? FOLLOW : 1) * Math.sin(time * SWAY.hz * 2 * Math.PI) * SWAY.wide : 0;
    if (aim) { side.setFromMatrixColumn(camera.matrixWorld, 0); if (!airy) side.setY(0).normalize(); tmp.copy(touch).addScaledVector(side, free * on); if (airy) tmp.y += 0.03 * Math.sin(time * 9) * on; toEye(tmp, seen); }
    head.copy(seen).lerp(rest(REST.broom, camera, tmp), 1 - on); rest(GRIP.idle, camera, hand).lerp(GRIP.right, on); long.subVectors(GRIP.far, GRIP.right).multiplyScalar(on).add(hand); hand.y -= LOWER * (1 - up); long.y -= LOWER * (1 - up); head.y -= LOWER * (1 - up); lay(on);
    // Le manche ne s'étire pas : la main avance vers la brosse ; encore trop court, la brosse vient à elle.
    hand.lerp(long, slideHand(hand, long, tmp.copy(high).multiplyScalar(COLLAR).add(head))); lay(on); dir.copy(hand).sub(tmp.copy(high).multiplyScalar(COLLAR).add(head)); const over = dir.length() - SPAN; dir.normalize(); if (over > 0) head.addScaledVector(dir, over);
    // Sa largeur est en travers du manche, qui part du collier vers la main.
    side.crossVectors(high, dir); if (side.lengthSq() < 0.01) side.set(1, 0, 0).addScaledVector(high, -high.x); side.normalize(); frame.makeBasis(side, high, tmp.crossVectors(side, high)); broom.group.position.copy(head); broom.group.quaternion.setFromRotationMatrix(frame);
    tmp.copy(dir).applyQuaternion(turn.copy(broom.group.quaternion).invert()); broom.stick.quaternion.setFromUnitVectors(V(0, 1, 0), tmp);
    const lean = pressed && !still() ? Math.cos(time * SWAY.hz * 2 * Math.PI) * 0.28 * on : 0; bend.x += (lean - bend.x) * Math.min(1, dt * 14); bend.y += ((pressed ? 0.16 : 0.03) - bend.y) * Math.min(1, dt * 10); broom.bend(bend.x, airy ? 0 : bend.y);
    arm?.hold({ at: hand, axis: dir, roll: GRASP, from: SHOULDER, pole: POLE });
  }
  function wipe(camera, dt, on) {
    const round = pressed && !still() ? on : 0; const a = time * RUB.hz * 2 * Math.PI; if (aim) toEye(touch, seen); head.copy(seen); const far = Math.min(reach(camera), Math.max(HAND.near, head.length() - HAND.gap)); head.setLength(far); head.x += Math.cos(a) * RUB.r * round; head.y += Math.sin(a) * RUB.r * 0.8 * round; head.lerp(rest(REST.cloth, camera, tmp), 1 - on); head.y -= LOWER * (1 - up);
    // Face frottée contre la surface, sans jamais tourner le dos au joueur.
    tmp.set(aim?.n?.x ?? 0, aim?.n?.y ?? 0.6, -(aim?.n?.z ?? 0)); if (tmp.lengthSq() < 0.01) tmp.set(0, 0.6, 0); wayToEye(tmp.normalize(), normal); dir.copy(head).normalize().negate(); normal.lerp(dir, 0.28).normalize(); normal.lerp(V(-0.12, 0.62, 0.62), 1 - on).normalize();
    side.set(-0.34, 0.75, -0.62).addScaledVector(normal, -side.dot(normal)).normalize(); head.addScaledVector(side, -HAND.lead); hand.copy(side).negate(); frame.makeBasis(high.crossVectors(normal, hand), normal, hand); rag.group.quaternion.setFromRotationMatrix(frame); rag.group.position.copy(head);
    arm?.press({ at: head.clone().addScaledVector(normal, 0.014), out: normal, fingers: side, from: SHOULDER, pole: POLE });
  }
  // Main fermée sur l'étoffe : sur la ligne du point serré, à portée de bras.
  function pull(on) {
    if (aim) toEye(touch, seen); head.copy(seen).setLength(Math.min(FIST.far, Math.max(HAND.near, head.length() - 0.02))); head.lerp(FIST.away, 1 - on); head.y -= LOWER * (1 - up); arm?.hold({ at: head, axis: FIST.axis, roll: FIST.roll, from: SHOULDER, pole: POLE });
  }
  return {
    group: root, get name() { return want; }, get ready() { return Boolean(arm); }, get shown() { return root.visible; },
    // Outil sorti, dans la salle : { name, grip (main), goal (point touché ou devant soi) }, repère du rendu ; null au repos, et pour la main seule.
    get pose() { if (!root.visible || staged || !held || held === 'hand' || up < 0.5) return null; root.updateMatrixWorld(); gripAt.copy(held === 'cloth' ? rag.group.position : hand).applyMatrix4(root.matrixWorld); goalAt.copy(aim ? touch : tmp.set(0, -1, -1).applyMatrix4(root.matrixWorld)); return { name: held, grip: gripAt, goal: goalAt }; },
    // À attendre avant la préparation des programmes : le corps du héros est déjà demandé pour le miroir.
    async prepare() { try { const made = await createArm(stage.people3d.people); if (!alive) { made.dispose(); return; } arm = made; if (worn) arm.wear(worn); root.add(arm.group); } catch { arm = null; } solo(); staged = true; root.visible = true; broom.group.visible = true; rag.group.visible = true; broom.group.position.set(0, -0.6, -1.4); rag.group.position.set(0.3, 0, -1); },
    // Silhouette et tenue du héros : le bras les suit.
    wear(look) { worn = look; return arm?.wear(look) ?? Promise.resolve(); },
    // Tout est compilé : l'outil attend d'être pris.
    stow() { staged = false; held = null; up = 0; root.visible = false; },
    set(name) { const next = TOOL_NAMES.includes(name) ? name : null; if (next === want) return; want = next; if (!next) aim = null; },
    // Point touché, repère du plan : { x, y, z, n: normale } ou null ; active : le geste est en cours.
    point(contact, { active = false } = {}) { aim = contact ?? null; pressed = Boolean(active && contact); },
    update(dt, { camera, contact, active } = {}) {
      if (contact !== undefined) this.point(contact, { active }); if (!camera) return; if (staged) { camera.updateMatrixWorld(); root.position.setFromMatrixPosition(camera.matrixWorld); root.quaternion.setFromRotationMatrix(camera.matrixWorld); return; } if (!held && want) { held = want; up = 0; work = 0; } const switching = held !== want; up = Math.min(1, Math.max(0, up + (switching ? -1 : 1) * dt * EASE.draw)); if (up === 0 && switching) { held = want; work = 0; } const show = Boolean(held) && view !== 'plan'; root.visible = show; if (!show) return; time += dt;
      camera.updateMatrixWorld(); inverse.copy(camera.matrixWorldInverse); root.position.setFromMatrixPosition(camera.matrixWorld); root.quaternion.setFromRotationMatrix(camera.matrixWorld);
      if (aim) { goal.copy(P(aim.x, aim.z, aim.y)); measure(dt); last.copy(goal); if (work < 0.05) { touch.copy(goal); airy = false; } else touch.lerp(goal, Math.min(1, dt * EASE.touch)); } else speed = 0;
      work += ((aim ? 1 : 0) - work) * Math.min(1, dt * (aim ? EASE.in : EASE.out)); broom.group.visible = held === 'broom'; rag.group.visible = held === 'cloth'; const on = work * work * (3 - 2 * work); if (held === 'broom') sweep(camera, dt, on); else if (held === 'cloth') wipe(camera, dt, on); else pull(on);
    },
    // Courant coupé, la nuit : dark de 0 à 1 ; exposure : celle de l'image, pour que le bras garde la même clarté dehors et dedans.
    night(dark, exposure = 1) { arm?.night((GLOOM * dark) / exposure); },
    setView(v) { view = v; if (v === 'plan') root.visible = false; },
    dispose() { alive = false; arm?.dispose(); broom.dispose(); rag.dispose(); root.removeFromParent(); },
  };
}
