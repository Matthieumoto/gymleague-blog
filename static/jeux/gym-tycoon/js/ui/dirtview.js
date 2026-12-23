// Saleté de la salle, telle qu'on la voit : poussière au sol, vitrine terne, toiles, draps, machines, volutes et étincelles. Une seule porte
// d'entrée pour le rendu (render.js) et pour les gestes (cleanctl.js). Tout est créé avant la préparation des programmes ; aucune règle :
// les pourcentages viennent de la partie (state.renov), les masques détaillés se recréent d'eux.
import * as THREE from 'three';
import { ZONES, ZONE_BY_ID } from '../data/renov.js';
import { createZoneMask } from '../fp/dustmask.js';
import { roomDaylight } from './street-time.js';
import { P } from './materials.js';
import { createDust } from './cloth/dust.js';
import { createGlassDirt } from './dirt-glass.js';
import { createItemDirt } from './dirt-items.js';
import { createRoomDrapes } from './room-drapes.js';
import { createSparks } from './sparks.js';
import { createWebs } from './dirt-webs.js';

const LIGHT = Object.freeze({ night: 0.2, day: 0.62, neon: 0.6 });      // clarté des volutes selon le jour et les néons
const ENTER_RATE = 6;                // 1/s : les néons éclairent la crasse en douceur
const MOTES = Object.freeze({ every: 0.16, low: 0.4, high: 2.1 });       // s entre deux grains qui flottent dans le jour de la vitrine
const percentOf = (state, id) => (state.renov ? state.renov.zones?.[id] ?? 0 : 100);

// world : groupe de la scène ; plan : plan du local ; tools : { stage, camera (première personne), dust (createFloorDust, déjà dans la salle),
// coverMirror(caché), still(), onChange() (la salle a changé : son reflet dans la vitrine est à refaire) }.
export function createDirtView(world, plan, { stage, camera, dust, coverMirror = () => {}, still = () => false, onChange = () => {} }) {
  const group = new THREE.Group(); group.name = 'salete'; world.add(group); const puffs = createDust(group); const glass = createGlassDirt({ still }); const webs = createWebs(plan, { still }); const items = createItemDirt({ still }); const sparks = createSparks({ still }); const drapes = createRoomDrapes(group, plan, { camera, dust: puffs, coverMirror, still }); group.add(glass.mesh, webs.mesh, sparks.points);
  const shown = new Map(); let power = 0; let view = 'fp'; let wait = 0; let mote = 0;      // shown : zone → pourcentage affiché
  const surface = (zone) => (zone.kind === 'floor' ? dust : glass);
  const dirtyShare = () => [...shown.values()].filter((p) => p < 100).length / ZONES.length;      // murs et plafond pâlissent avec le ménage
  function lay(id, percent) { const z = ZONE_BY_ID[id]; shown.set(id, percent); if (z.kind === 'web') webs.set(id, percent < 100); else if (z.rect) { if (percent < 100) surface(z).paint(id, createZoneMask(z, percent)); else surface(z).finish(id, { quiet: true }); } }
  function light(state, dt, hour) { const to = state.quests?.flags?.power ? 1 : 0; power += (to - power) * Math.min(1, dt * ENTER_RATE); const day = roomDaylight(hour ?? 17).intensity; glass.update(dt, { day, power }); puffs.setLight(Math.min(1, LIGHT.night + LIGHT.day * day + LIGHT.neon * power)); return day; }
  // Grains qui flottent près de la vitrine, tant que la salle est poussiéreuse : le soleil les attrape.
  function motes(dt, day) { if (still() || stage.level === 'bas' || view === 'plan' || !dust.dirty || day < 0.2) return; mote += dt; if (mote < MOTES.every) return; mote = 0; const t = shown.size + performance.now() * 0.001; const [u, v, w] = [31.7, 57.3, 11.9].map((k) => { const s = Math.sin(t * k) * 43758.5; return s - Math.floor(s); }); puffs.puff({ x: 5.2 + 6.4 * u, y: MOTES.low + (MOTES.high - MOTES.low) * v, z: -(0.6 + 3.2 * w) }, { x: 0.1, y: 0.05, z: -0.1 }, 1, 0.05, 'mote'); }
  const api = {
    group, dust, glass, webs, drapes, items,
    // À attendre avant la préparation des programmes. Un tas ou un drap déjà retiré n'est pas créé.
    async prepare(state) { for (const id of ZONES.map((z) => z.id)) lay(id, percentOf(state, id)); dust.walls?.aim(dirtyShare(), { now: true }); await drapes.create(ZONES.filter((z) => z.kind === 'sheet' && percentOf(state, z.id) < 100).map((z) => z.id)); },
    // Programmes prêts : le miroir se reflète une fois, sous son drap, avant l'ouverture. Sinon la première image du geste s'accrocherait.
    rehearse(render) { if (!drapes.has('sheet_mirror')) return; coverMirror(false); const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 60); cam.position.copy(P(plan.room.w * 0.63, plan.room.d - 3, 1.5)); cam.updateMatrixWorld(); render(cam); coverMirror(true); },
    // Une image : dt en secondes réelles ; hour : heure du dehors (room.sky), qui éclaire la crasse des vitres. Une zone finie ailleurs (test, autre commande) suit toute seule.
    sync(state, dt, { hour } = {}) {
      for (const [id, was] of shown) { const p = percentOf(state, id); if (p >= 100 && was < 100) this.finish(id); }
      dust.walls?.update(dt);
      const day = light(state, dt, hour); if (dust.update(dt)) wait = 0.1; webs.update(dt, { power }); items.update(dt, state.items); drapes.update(dt); motes(dt, day); puffs.update(dt); sparks.update(dt); if (wait > 0 && (wait -= dt) <= 0) onChange();
    },
    // Trait de balai ou de chiffon : le nouveau masque de la zone (fp/dustmask.js).
    paint(id, mask) { const z = ZONE_BY_ID[id]; if (z?.rect && (shown.get(id) ?? 100) < 100) { surface(z).paint(id, mask); shown.set(id, Math.min(99, mask.percent)); } },
    // Zone finie : le reste se dissout ; une toile tombe ; un drap encore en place est retiré tout seul.
    finish(id) { if ((shown.get(id) ?? 100) >= 100) return; shown.set(id, 100); dust.walls?.aim(dirtyShare()); const z = ZONE_BY_ID[id]; if (z.kind === 'web') webs.finish(id); else if (z.kind === 'sheet') drapes.handle(id)?.finish(); else surface(z).finish(id); wait = 1; },
    // Drap encore en place : { grab, pull, drop, finish, holding, bare, clothSpeed }, ou null.
    sheet: (id) => drapes.handle(id),
    wipeAt: (item, wipe, look, r, o) => items.wipeAt(item, wipe, look, r, o), wipeDone: (item, pieceId, o) => items.wipeDone(item, pieceId, o), itemDirt: (item) => items.dirtOf(item),
    // Points dans le repère du plan. burst : étincelles ; puff : volutes, push : m/s vers x et z du plan.
    burst(at, o) { sparks.burst(P(at.x, at.z, at.y), o); },
    puff(at, push = { x: 0, y: 0, z: 0 }, n = 1, spread = 0.12) { if (!still() && view !== 'plan') puffs.puff(P(at.x, at.z, at.y), { x: push.x, y: push.y, z: -push.z }, n, spread); },
    // Salle entièrement propre : une vague claire parcourt tout le sol.
    celebrate() { if (!still()) dust.wave(plan.room.w / 2 + 1.5, plan.room.d / 2, 9); },
    // Photo avant / après. stageSheets() recrée les draps dans leur pose de départ, cachés dès leur création : le jeu continue de se dessiner derrière la carte. pose() montre la salle d'un seul état ; à rendre.
    async stageSheets() { const extra = createRoomDrapes(group, plan, { camera, dust: puffs, still, hidden: true }); await extra.create(ZONES.filter((z) => z.kind === 'sheet').map((z) => z.id)); return extra; },
    pose(which, extra = null) {
      const before = which === 'before'; const undo = [drapes.show(false)]; for (const o of [puffs, sparks]) undo.push(hide(o.points)); if (dust.walls) undo.push(dust.walls.hold(before ? 1 : 0)); if (extra) undo.push(extra.show(before));
      if (before) { const fresh = (kind) => Object.fromEntries(ZONES.filter((z) => z.kind === kind).map((z) => [z.id, createZoneMask(z)])); undo.push(dust.swap(fresh('floor')), glass.swap(fresh('glass')), webs.swap(true)); } else undo.push(dust.bare(), glass.bare(), webs.swap(false));
      if (before) coverMirror(true); undo.push(() => coverMirror(drapes.has('sheet_mirror') && (shown.get('sheet_mirror') ?? 100) < 100)); return () => { for (const f of undo.reverse()) f(); };
    },
    setView(v) { view = v; glass.setView(v); webs.setView(v); },
    get live() { return puffs.live; },
    dispose() { for (const o of [glass, webs, items, sparks, drapes, puffs]) o.dispose(); group.removeFromParent(); },
  };
  return api;
}
const hide = (o) => { if (!o) return () => {}; const was = o.visible; o.visible = false; return () => { o.visible = was; }; };
