// Ménage, sol et vitrine : frotter une grande surface en tenant la touche. Le masque de la zone (fp/dustmask.js) suit l'outil image par image ; la
// commande du jeu part au relâchement (page quittée comprise, ui/leave.js). Aucune règle ici.
import { REACH_OF, STROKE_R, ZONES, ZONE_BY_ID, ZONE_DONE } from '../data/renov.js';
import { HINT_TEXT } from '../data/renov-text.js';
import { inBroomReach } from '../fp/broom.js';
import { assistStep, spanOf, strokePoints, strokeZone } from '../fp/dustmask.js';
import { LOOPS } from '../fp/audio.js';

const FULL_SPEED = Object.freeze({ floor: 2.2, glass: 1.2 });        // m/s d'outil pour un son plein
const IDLE_SOUND = 0.22; const ASSIST_SOUND = 0.6;
const PUFF = Object.freeze({ n: 5, wide: 0.32, push: 0.35, up: 0.35, low: 0.03 });     // volutes à la fois, étalées sur (m) ; part de la vitesse de l'outil prise par une volute ; m/s et m
const HINT = Object.freeze({ sec: 1.8, speed: 0.2 });                // touche tenue, outil immobile, plus rien à nettoyer sous lui
const LOOP_OF = Object.freeze({ floor: LOOPS.BROOM, glass: LOOPS.GLASS });
const TOOL_OF = Object.freeze({ floor: 'broom', glass: 'cloth' });
const NORMAL_OF = Object.freeze({ floor: Object.freeze({ x: 0, y: 1, z: 0 }), glass: Object.freeze({ x: 0, y: 0, z: 1 }) });
const HAND_Y = 1.4;                         // m : d'où vient le son sur une vitre
const MIN_DT = 1e-3; const SMOOTH = 10;     // s ; 1/s : vitesse de l'outil, adoucie
const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Point du sol ou de la vitre sous le réticule, dans le repère du plan, à portée d'outil ; null sinon.
export function surfacePoint(kind, eye, dir, reach) {
  const along = kind === 'glass' ? -eye.z / dir.z : -eye.y / dir.y;
  if (!Number.isFinite(along) || along <= 0 || along > reach) return null;
  return { x: eye.x + dir.x * along, y: kind === 'glass' ? eye.y + dir.y * along : 0, z: kind === 'glass' ? 0 : eye.z + dir.z * along };
}
// Balai déjà en mouvement, regard un peu trop loin : il va aussi loin que le bras le permet, dans la même direction. Plus loin encore, il s'arrête.
const STRETCH = 1.4;                        // en portées
export function stretchedPoint(eye, dir, reach) {
  const along = -eye.y / dir.y; const flat = Math.hypot(dir.x, dir.z); if (!Number.isFinite(along) || along <= reach || along > reach * STRETCH || !flat) return null;
  const far = Math.sqrt(reach * reach - eye.y * eye.y) / flat; return { x: eye.x + dir.x * far, y: 0, z: eye.z + dir.z * far };
}
// Le réticule est-il sur une zone de ce genre, ou dans le vide au bord ? Une machine déjà posée ne cache pas le sol : le balai passe dessous, sinon la
// zone resterait bloquée sous son seuil. Un client, un meuble, un mur l'arrêtent.
function overZone(kind, target) {
  if (!target || (kind === 'floor' && target.kind === 'item')) return true;
  return target.kind === 'renov' && ZONE_BY_ID[target.id]?.kind === kind;
}
const onZone = (zone, p) => ({ a: p.x, b: zone.kind === 'glass' ? p.y : p.z });
// Distance d'un point au rectangle frotté d'une zone (m).
function away(zone, { a, b }) {
  const s = spanOf(zone);
  return Math.hypot(Math.max(0, s.a0 - a, a - s.a1), Math.max(0, s.b0 - b, b - s.b1));
}

// hinted : genres dont l'aide a déjà été dite.
export function beginSurface(kit, zone, hinted) {
  const kind = zone.kind; const toolName = TOOL_OF[kind]; const radius = STROKE_R[toolName] * (kit.game.body?.().effects.menage ?? 1);
  const touched = new Set(); let last = null; let speed = 0; let stuck = 0; let current = zone.id;
  let wave = { zone: null, at: null };      // vague du nettoyage assisté
  kit.take(toolName);
  const loop = kit.audio.loop(LOOP_OF[kind], { at: { ...zone.stand, y: kind === 'glass' ? HAND_Y : 0 }, intensity: 0 });

  const nearZones = (p) => ZONES.filter((z) => z.kind === kind && kit.isOpen(z.id) && away(z, onZone(z, p)) < radius);
  const assisted = () => Boolean(kit.getSettings().assist);
  function rest() { last = null; loop?.set(0); kit.tool.point(null); }
  // Points frottés sur une zone pendant cette image ; en nettoyage assisté, la vague de la zone visée s'y ajoute.
  function pointsOn(z, mask, from, p, moved, isMain, dt) {
    const [a, b] = [onZone(z, from), onZone(z, p)]; const points = moved > 0 ? strokePoints(a, b) : [b];
    if (!isMain || !assisted()) return points;
    if (wave.zone !== z.id) wave = { zone: z.id, at: b };
    const step = assistStep(mask, z, wave.at, dt); wave = { zone: z.id, at: step.at };
    return [...points, ...step.points];
  }
  // Une zone sous l'outil : son masque, son image, sa fin. Renvoie les points de pourcentage gagnés.
  function rub(z, from, p, moved, isMain, dt) {
    const before = kit.maskOf(z); const after = strokeZone(before, z, pointsOn(z, before, from, p, moved, isMain, dt), radius);
    if (after === before) return 0;
    kit.keep(z.id, after); touched.add(z.id);
    if (after.percent >= ZONE_DONE) { kit.commit(z, 100, p); wave = { zone: null, at: null }; } else kit.view.paint(z.id, after);
    return after.percent - before.percent;
  }
  function hint(dt, cleaned) {
    stuck = cleaned > 0 || speed > HINT.speed || assisted() ? 0 : stuck + dt;
    if (stuck < HINT.sec || hinted.has(kind)) return;
    hinted.add(kind); kit.say(HINT_TEXT[kind], { silent: false });
  }
  function sound(p, moved) {
    const level = clamp01(speed / FULL_SPEED[kind]) * (1 - IDLE_SOUND) + (moved > 0 ? IDLE_SOUND : 0);
    loop?.set(assisted() ? ASSIST_SOUND : level); loop?.move(p);
  }
  function dust(p, from, dt, cleaned) {
    if (kind !== 'floor' || cleaned <= 0 || !kit.puffDue(dt)) return;
    const push = (k) => ((p[k] - from[k]) / Math.max(dt, MIN_DT)) * PUFF.push;
    kit.view.puff({ ...p, y: PUFF.low }, { x: push('x'), y: PUFF.up, z: push('z') }, PUFF.n, PUFF.wide);
  }

  return {
    loop, sheet: null,
    // Zone sous l'outil : les flèches la gardent pour cible (fp/guide.js).
    get zone() { return current; },
    tick(dt, target) {
      const { eye, dir } = kit.look();
      const reach = REACH_OF[toolName]; const seen = overZone(kind, target) ? surfacePoint(kind, eye, dir, reach) ?? (kind === 'floor' && last ? stretchedPoint(eye, dir, reach) : null) : null;
      // Le trait suit la brosse, jamais plus loin que son manche.
      const p = seen && kind === 'floor' ? inBroomReach(eye, seen) : seen; const list = p ? nearZones(p) : [];
      if (!p || (!list.length && !target)) { rest(); return; }
      const from = last ?? p; last = p; const moved = Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z);
      speed += (moved / Math.max(dt, MIN_DT) - speed) * Math.min(1, dt * SMOOTH);
      kit.tool.point({ ...p, n: NORMAL_OF[kind] }, { active: true });
      const main = list.find((z) => away(z, onZone(z, p)) === 0) ?? list[0]; let cleaned = 0;
      for (const z of list) cleaned += rub(z, from, p, moved, z === main, dt);
      hint(dt, cleaned); sound(p, moved); dust(p, from, dt, cleaned);
      if (main) { current = main.id; if (kit.isOpen(main.id)) kit.showClean(main.name, kit.maskOf(main).percent); }
      if (!kit.anyOpen(kind)) kit.stop(true);
    },
    end() {
      kit.stop();
      for (const id of touched) if (kit.isOpen(id)) kit.commit(ZONE_BY_ID[id], Math.floor(kit.maskOf(ZONE_BY_ID[id]).percent), null);
    },
  };
}
