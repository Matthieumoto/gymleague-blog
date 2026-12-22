// Visiteurs : arrivée, comptoir, casier, postes, files, substitutions, départ. Chaque visite a une chronologie vérifiable
// (« 7 minutes d'attente » découle de deux évènements). Pas de téléportation : une impasse est un motif, pas un effacement.
import { CFG } from '../data/config.js';
import { DEFS } from '../data/catalog.js';
import { THOUGHTS, NEED_LABEL, fmt } from '../data/texts.js';
import { nextFloat, pick } from './rng.js';
import { buildGrid, findPath, accessPoint, layoutVersion, pathLength, queueSpot, OUTSIDE_SPAWN, COUNTER_QUEUE, COUNTER_STAND, KIOSK, BADGE_SPOT, DOOR } from './geometry.js';
import { emit, breakdownsEnabled } from './state.js';
import { hasAccess } from './contracts.js';
import { nextId } from './ids.js';
import { visitScore, priceFit, nextMemory, repeatedMotive } from './satisfaction.js';

const gridCache = new Map();
function gridFor(state) {
  const v = layoutVersion(state.items) + state.items.filter((i) => !i.stored).length * 1000003;
  if (!gridCache.has(v)) { if (gridCache.size > 6) gridCache.clear(); gridCache.set(v, buildGrid(state.items)); }
  return gridCache.get(v);
}
export const resetPathCache = () => gridCache.clear();

const stationItems = (state, tag) => state.items.filter((i) => !i.stored && DEFS[i.def]?.provides?.[tag]);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// Pensées gardées sur la fiche d'une personne : la carte « qui est-ce » n'en montre que 3 (le journal complet est state.thoughts).
const PERSON_THOUGHTS = 3;
function log(state, v, ev, data = {}) { v.timeline.push({ t: Math.round(state.t), ev, ...data }); }

export function thought(state, v, cause, vars = {}) {
  const p = state.people[v.personId];
  const list = THOUGHTS[cause] ?? THOUGHTS.POSITIVE;
  const text = fmt(pick(state, list), vars);
  const th = { id: `th${state.eventSeq}`, day: state.day, t: Math.round(state.t), personId: p.id, visitId: v.id, cause, text, need: vars.need ?? null };
  p.thoughts = [...(p.thoughts ?? []), th].slice(-PERSON_THOUGHTS);
  state.thoughts.push(th);
  if (state.thoughts.length > 300) state.thoughts.splice(0, state.thoughts.length - 300);
  emit(state, 'ThoughtCreated', { person: p.id, visit: v.id, cause });
  return th;
}

// --- Création d'une visite ---------------------------------------------------
export function makePerson(spec, extra = {}) {
  return {
    id: spec.id, name: spec.name, limitMin: spec.limitMin, patienceMin: spec.patienceMin, refMin: spec.refMin ?? 12, acceptAlt: spec.acceptAlt, rotate: spec.rotate,
    budgetCents: spec.budgetCents, fidelity: spec.fidelity, writes: Boolean(spec.writes), steps: spec.steps.map((s) => ({ ...s })),
    status: 'prospect', contractId: null, memory: CFG.satisfaction.memoryStart, causes: [], thoughts: [], visits: [], archetype: spec.archetype ?? null,
    motiveOpen: null, fixedVerified: false, freq: spec.freq ?? 8, ...extra,
  };
}

export function spawnVisit(state, person, { callback = false } = {}) {
  const member = hasAccess(state, person.id);
  const v = {
    id: nextId(state, 'visit'), personId: person.id, day: state.day, t0: Math.round(state.t), state: 'approach', x: OUTSIDE_SPAWN.x + (nextFloat(state) - 0.5), z: OUTSIDE_SPAWN.z,
    path: null, pathI: 0, timeline: [], steps: person.steps.map((s) => ({ ...s, status: 'todo', waitSec: 0, deferred: false, cause: null })), stepIdx: -1,
    waitSec: 0, cleanSamples: [], service: 0.8, noLocker: false, member, trial: false, badge: member, callback, stationId: null, lockerId: null, leaveBy: Math.round(state.t) + person.limitMin * 60,
    timer: 0, counterWait: 0, decision: null, closed: false, willing: false, promiseId: null, reserved: false, score: null,
  };
  state.visits[v.id] = v; state.visitors[v.id] = v; person.visits.push(v.id); person.lastVisitDay = state.day;
  log(state, v, 'arrive'); emit(state, 'MemberArrived', { visit: v.id, person: person.id });
  return v;
}

function setPath(state, v, target) {
  const grid = gridFor(state);
  const p = findPath(grid, { x: v.x, z: v.z }, target);
  v.path = p; v.pathI = 0;
  return p !== null;
}
// Vitesse de marche des clients (m par seconde de jeu) : l'ancienne par défaut, la marche réaliste si l'option est active.
export const walkSpeed = (state) => ((state.flags?.fpWalk ?? CFG.fpWalk) ? CFG.walkSpeedFp : CFG.walkSpeed);
function walk(state, v, dt) {
  if (!v.path || v.pathI >= v.path.length) return true;
  let budget = walkSpeed(state) * dt;
  while (budget > 0 && v.pathI < v.path.length) {
    const q = v.path[v.pathI]; const d = dist(v, q);
    if (d <= budget) { v.x = q.x; v.z = q.z; budget -= d; v.pathI += 1; } else { v.x += ((q.x - v.x) / d) * budget; v.z += ((q.z - v.z) / d) * budget; budget = 0; }
  }
  return v.pathI >= v.path.length;
}

// --- Mouvement pour le rendu : position du pas précédent et cap (hors sauvegarde : propriétés non énumérables) ---------
const MOTION_KEYS = Object.freeze(['px', 'pz', 'heading']);
function trackMotion(v) {
  if (!Object.hasOwn(v, 'px')) for (const k of MOTION_KEYS) Object.defineProperty(v, k, { value: 0, writable: true, configurable: true, enumerable: false });
  v.px = v.x; v.pz = v.z;
}
function updateHeading(v) {
  const dx = v.x - v.px; const dz = v.z - v.pz;
  if (Math.hypot(dx, dz) > 1e-9) { v.heading = Math.atan2(dx, dz); return; }
  const to = gazePoint(v);
  if (to) v.heading = Math.atan2(to.x - v.x, to.z - v.z);
}
// Immobile, un client regarde ce qu'il attend : le joueur au comptoir (là où l'on sert), l'écran de la borne quand il badge.
const KIOSK_FACE = Object.freeze({ x: KIOSK.x0, z: (KIOSK.z0 + KIOSK.z1) / 2 });
function gazePoint(v) {
  if (v.state === 'counter_wait' || v.state === 'counter_return') return COUNTER_STAND;
  return atKiosk(v) ? KIOSK_FACE : null;
}
// Ce que le rendu interpole : position précédente → position actuelle, et cap (radians, 0 = vers +z, sens de la marche).
// Un visiteur rechargé d'une sauvegarde n'a pas encore bougé : aucun mouvement inventé.
export const motionOf = (v) => ({ x: v.x, z: v.z, px: v.px ?? v.x, pz: v.pz ?? v.z, heading: v.heading ?? 0 });

// --- Borne de badge : l'abonné s'y arrête CFG.badgeStopSec (une seconde réelle à ×1), puis il entre --------------------
// Aucun champ nouveau : pendant l'approche, v.timer compte les secondes passées devant la borne (0 tant qu'il marche).
export const atKiosk = (v) => Boolean(v) && v.state === 'approach' && Boolean(v.member) && v.timer > 0;
const stopsAtKiosk = (state) => state.flags?.badgeStop ?? CFG.badgeStop;
const PASS_THROUGH = Object.freeze({ x: DOOR.x0 + 1, z: 2.4 });   // sans arrêt : il badge en passant
export const badgeTarget = (state) => (stopsAtKiosk(state) ? BADGE_SPOT : PASS_THROUGH);
// Borne déjà occupée par un autre abonné : le suivant badge en passant, à bout de bras, sans s'arrêter ni entrer dans lui.
const PASS_BY = 0.7;   // m
const kioskBusy = (state, v) => Object.values(state.visitors).some((o) => o !== v && atKiosk(o));
const badgesInPassing = (state, v) => v.timer <= 0 && dist(v, BADGE_SPOT) < PASS_BY && stopsAtKiosk(state) && kioskBusy(state, v);
function badge(state, v, dt, { stop = true } = {}) {
  if (v.timer <= 0) { log(state, v, 'badge'); emit(state, 'BadgeScanned', { visit: v.id }); }
  v.timer += dt;
  if (stop && stopsAtKiosk(state) && v.timer <= CFG.badgeStopSec) return;
  v.state = 'to_locker'; v.path = null; v.timer = 0;
}

// --- File au comptoir : chacun sa place derrière le précédent, dans l'ordre de state.queue ---------------------------
const SPOT_EPS = 0.05;
// Garde le chemin du visiteur vers sa place ; renvoie false si la place est inaccessible (et le comptoir aussi).
function keepSpot(state, v, spot) {
  const dest = v.path?.length ? v.path[v.path.length - 1] : v;
  if (dist(dest, spot) <= SPOT_EPS) return true;
  return setPath(state, v, spot) || setPath(state, v, COUNTER_QUEUE);
}
const queuedSpot = (state, v) => queueSpot(Math.max(0, state.queue.indexOf(v.id)));

// --- Stations ------------------------------------------------------------------
function remaining(state, it) { return it.occ ? Math.max(0, it.until - state.t) : 0; }
function reservedAgainst(state, it, personId) {
  return state.reservations.find((r) => r.itemId === it.id && r.personId !== personId && r.until > state.t && r.from <= state.t + 60);
}
function estWait(state, it, personId) {
  const q = (it.queue ?? []).filter((id) => state.visitors[id]?.personId !== personId);
  let w = remaining(state, it);
  for (const id of q) { const o = state.visitors[id]; const s = o?.steps[o.stepIdx]; w += (s?.min ?? 10) * 60; }
  const r = reservedAgainst(state, it, personId);
  if (r) w = Math.max(w, r.until - state.t);
  return w;
}

function candidates(state, v, step) {
  const p = state.people[v.personId];
  const tags = [[step.need, 1]];
  for (const [tag, w] of Object.entries(step.alts ?? {})) if (p.acceptAlt || step.alts) tags.push([tag, w]);
  const out = []; const grid = gridFor(state);
  for (const [tag, weight] of tags) {
    for (const it of stationItems(state, tag)) {
      if (it.def === 'lockers' || it.def === 'wc') continue;
      const def = DEFS[it.def]; const ap = accessPoint(def, it.x, it.z, it.rot);
      const path = findPath(grid, { x: v.x, z: v.z }, ap);
      out.push({ it, tag, weight, ap, path, travel: path ? pathLength(v, path) / walkSpeed(state) : Infinity, broken: it.status === 'broken' });
    }
  }
  return out;
}
function diagnose(state, cands, step) {
  if (cands.length === 0) return 'MISSING';
  if (cands.every((c) => !c.path)) return 'BLOCKED';
  if (cands.filter((c) => c.path).every((c) => c.broken)) return 'BROKEN';
  return 'FULL';
}

function finishStep(state, v, status, cause = null) {
  const s = v.steps[v.stepIdx]; s.status = status; s.cause = cause;
  if (v.stationId) { const it = state.items.find((i) => i.id === v.stationId); if (it) { if (it.occ === v.id) { it.occ = null; it.until = 0; } it.queue = (it.queue ?? []).filter((x) => x !== v.id); } v.stationId = null; }
}

function planNext(state, v) {
  const p = state.people[v.personId];
  const todo = v.steps.map((s, i) => [s, i]).filter(([s]) => s.status === 'todo');
  if (todo.length === 0) { v.state = 'to_locker_back'; v.timer = 6; v.path = null; return; }
  v.stepIdx = todo[0][1];
  const s = v.steps[v.stepIdx];
  log(state, v, 'request', { need: s.need }); emit(state, 'StationRequested', { visit: v.id, need: s.need });
  const cands = candidates(state, v, s);
  const usable = cands.filter((c) => c.path && !c.broken);
  if (usable.length === 0) {
    const cause = diagnose(state, cands, s);
    emit(state, 'StationUnavailable', { visit: v.id, need: s.need, cause });
    thought(state, v, cause, { equip: NEED_LABEL[s.need] ?? s.need, need: s.need, min: Math.round(v.waitSec / 60) });
    log(state, v, 'unavailable', { need: s.need, cause });
    finishStep(state, v, 'missed', cause);
    return planNext(state, v);
  }
  const patienceSec = p.patienceMin * 60;
  const allowed = Math.max(0, patienceSec - v.waitSec);
  const scored = usable.map((c) => ({ ...c, wait: estWait(state, c.it, p.id) })).sort((a, b) => (a.wait + a.travel + (1 - a.weight) * 240) - (b.wait + b.travel + (1 - b.weight) * 240));
  let best = scored[0];
  if (best.wait > allowed) {
    const freeNow = scored.find((c) => c.weight < 1 && c.wait <= allowed);
    const other = todo.slice(1).find(([o]) => !o.deferred && candidates(state, v, o).some((c) => c.path && !c.broken && estWait(state, c.it, p.id) <= allowed));
    if (!v.decision && v.state !== 'wait_decision' && (state.flags.guided || v.askPlayer)) {
      v.state = 'wait_decision'; v.timer = v.askPlayer ? CFG.decisionTimeoutSec : CFG.hesitationSec; v.decisionInfo = { need: s.need, wait: Math.round(best.wait), canRotate: Boolean(other) && p.rotate, alt: freeNow ? freeNow.tag : null };
      log(state, v, 'wait_decision', v.decisionInfo); return;
    }
    if (v.decision === 'wait' && best.wait <= (v.leaveBy - state.t - s.min * 60 - 120)) { /* attente chiffrée acceptée */ } else if (v.decision === 'defer') {
      v.deferTo = state.day + 1; finishStep(state, v, 'missed', 'FULL'); log(state, v, 'deferred');
      v.steps.forEach((x) => { if (x.status === 'todo') { x.status = 'missed'; x.cause = 'FULL'; } });
      return planNext(state, v);
    } else if (other && p.rotate && !s.deferred) {
      s.deferred = true; const [os, oi] = other; v.steps.splice(oi, 1); v.steps.splice(v.stepIdx, 0, os); log(state, v, 'rotate', { first: os.need }); return planNext(state, v);
    } else if (freeNow) { best = freeNow; } else {
      const cause = reservedAgainst(state, best.it, p.id) ? 'RESERVATION' : 'FULL';
      emit(state, 'QueueAbandoned', { visit: v.id, need: s.need, cause });
      thought(state, v, cause, { equip: NEED_LABEL[s.need] ?? s.need, need: s.need, min: Math.round(best.wait / 60) });
      log(state, v, 'abandon', { need: s.need, cause });
      finishStep(state, v, 'missed', cause); return planNext(state, v);
    }
  }
  v.decision = null;
  s.chosen = best.tag; v.stationId = best.it.id; s.alt = best.tag !== s.need ? best.tag : null;
  (best.it.queue ??= []).push(v.id);
  v.target = best.ap; v.path = best.path; v.pathI = 0; v.state = 'to_station';
}

function startUse(state, v) {
  const it = state.items.find((i) => i.id === v.stationId); const s = v.steps[v.stepIdx];
  const left = v.leaveBy - state.t - 150;
  const dur = Math.min(s.min * 60, Math.max(0, left));
  if (dur < s.min * 60 * 0.4) { thought(state, v, 'FULL', { equip: NEED_LABEL[s.need], need: s.need, min: Math.round(v.waitSec / 60) }); finishStep(state, v, 'missed', 'TIME'); log(state, v, 'no_time'); return planNext(state, v); }
  it.queue = (it.queue ?? []).filter((x) => x !== v.id); it.occ = v.id; it.until = state.t + dur;
  v.timer = dur; v.state = 'use'; log(state, v, 'start', { need: s.need, station: it.id, alt: s.alt ?? null });
  if (s.alt) { emit(state, 'AlternativeAccepted', { visit: v.id, need: s.need, with: s.alt }); }
  v.cleanSamples.push(1 - Math.min(1, it.dirt));
  return undefined;
}

// --- Pas de simulation -------------------------------------------------------------
export function stepVisitor(state, v, dt) {
  const p = state.people[v.personId];
  trackMotion(v);
  switch (v.state) {
    case 'approach': {
      // Un prospect vise la prochaine place libre de la file (le comptoir si personne n'attend) ; un abonné, la borne de badge.
      const reached = v.member ? (v.path || setPath(state, v, badgeTarget(state))) : keepSpot(state, v, queueSpot(state.queue.length));
      if (!reached) { v.state = 'leaving'; log(state, v, 'blocked_entry'); break; }
      const arrived = walk(state, v, dt);
      if (v.member && badgesInPassing(state, v)) { badge(state, v, dt, { stop: false }); break; }
      if (arrived) { if (v.member) badge(state, v, dt); else { state.queue.push(v.id); v.state = 'counter_wait'; v.path = null; log(state, v, 'counter'); } }
      break;
    }
    case 'counter_wait': {
      if (keepSpot(state, v, queuedSpot(state, v))) walk(state, v, dt);
      v.counterWait += dt;
      if (v.counterWait > CFG.counterPatienceSec) {
        state.queue = state.queue.filter((x) => x !== v.id); v.state = 'leaving'; v.path = null; v.service = 0; v.left = 'before_badge';
        thought(state, v, 'COUNTER'); log(state, v, 'left_before_badge'); emit(state, 'QueueAbandoned', { visit: v.id, cause: 'COUNTER' });
      }
      break;
    }
    case 'to_locker': {
      if (!v.path) {
        const lk = state.items.find((i) => !i.stored && i.def === 'lockers' && (i.slots ??= []).length < 4);
        if (!lk) { v.noLocker = true; v.state = 'choose'; thought(state, v, 'NO_LOCKER'); log(state, v, 'no_locker'); break; }
        lk.slots.push(v.id); v.lockerId = lk.id;
        const ap = accessPoint(DEFS.lockers, lk.x, lk.z, lk.rot);
        if (!setPath(state, v, ap)) { v.state = 'choose'; break; }
      }
      if (walk(state, v, dt)) { v.state = 'dressing'; v.timer = 8; v.path = null; v.cleanSamples.push(1 - zoneDirt(state, 'lockers')); log(state, v, 'locker'); }
      break;
    }
    case 'dressing': v.timer -= dt; if (v.timer <= 0) { passByWc(state, v); v.state = 'choose'; } break;
    case 'choose': planNext(state, v); break;
    case 'wait_decision': {
      v.timer -= dt; v.waitSec += dt;
      if (v.timer <= 0) { v.decision = 'auto'; v.askPlayer = false; v.state = 'choose'; }
      break;
    }
    case 'to_station': {
      if (walk(state, v, dt)) {
        const it = state.items.find((i) => i.id === v.stationId);
        if (!it) { v.state = 'choose'; break; }
        if ((!it.occ || it.occ === v.id) && it.status !== 'broken' && (it.queue ?? [])[0] === v.id && !reservedAgainst(state, it, p.id)) { startUse(state, v); } else { v.state = 'queued'; v.queuedAt = state.t; log(state, v, 'queue', { station: it.id }); }
      }
      break;
    }
    case 'queued': {
      v.waitSec += dt; v.steps[v.stepIdx].waitSec += dt;
      const it = state.items.find((i) => i.id === v.stationId);
      if (!it) { v.state = 'choose'; break; }
      if (it.status === 'broken') { thought(state, v, 'BROKEN', { equip: NEED_LABEL[v.steps[v.stepIdx].need], need: v.steps[v.stepIdx].need }); finishStep(state, v, 'missed', 'BROKEN'); v.state = 'choose'; break; }
      if (v.waitSec > p.patienceMin * 60 && !(v.decision === 'wait')) {
        const s = v.steps[v.stepIdx]; const cause = reservedAgainst(state, it, p.id) ? 'RESERVATION' : 'FULL';
        emit(state, 'QueueAbandoned', { visit: v.id, need: s.need, cause });
        thought(state, v, cause, { equip: NEED_LABEL[s.need], need: s.need, min: Math.round(v.waitSec / 60) });
        log(state, v, 'abandon', { need: s.need, cause }); finishStep(state, v, 'missed', cause); v.state = 'choose'; break;
      }
      if (!it.occ && it.queue[0] === v.id && !reservedAgainst(state, it, p.id)) startUse(state, v);
      break;
    }
    case 'use': {
      const it = state.items.find((i) => i.id === v.stationId);
      v.timer -= dt;
      if (it) { it.wear = Math.min(1, it.wear + dt / 3600 * 0.02); it.dirt = Math.min(1, it.dirt + dt / 3600 * 0.12); if (v.timer < 0) it.until = state.t; }
      if (v.timer <= 0) {
        const s = v.steps[v.stepIdx];
        log(state, v, 'end', { need: s.need }); emit(state, 'StepCompleted', { visit: v.id, need: s.need });
        finishStep(state, v, s.alt ? 'alt' : 'done');
        wearOut(state, it);
        if (v.steps.every((x) => x.status !== 'todo')) emit(state, 'WorkoutCompleted', { visit: v.id });
        v.state = 'choose';
      }
      break;
    }
    case 'to_locker_back': {
      v.timer -= dt;
      if (v.timer <= 0) {
        const lk = state.items.find((i) => i.id === v.lockerId); if (lk) lk.slots = lk.slots.filter((x) => x !== v.id);
        closeVisit(state, v);
        if (v.willingToSign && !v.contractSigned) { v.state = 'counter_return'; v.counterWait = 0; state.queue.push(v.id); setPath(state, v, queuedSpot(state, v)); log(state, v, 'to_counter'); } else { v.state = 'leaving'; v.path = null; }
      }
      break;
    }
    case 'counter_return': {
      // La patience court dès l'arrivée au comptoir, y compris quand le client avance d'une place.
      keepSpot(state, v, queuedSpot(state, v));
      if (!walk(state, v, dt) && v.counterWait === 0) break;
      v.counterWait += dt;
      if (v.counterWait > CFG.counterPatienceSec) { state.queue = state.queue.filter((x) => x !== v.id); v.state = 'leaving'; v.path = null; log(state, v, 'lost_sale'); emit(state, 'SaleLost', { visit: v.id, person: p.id }); }
      break;
    }
    case 'leaving': {
      if (!v.path) { if (!setPath(state, v, { x: OUTSIDE_SPAWN.x, z: OUTSIDE_SPAWN.z + 0.5 })) { v.state = 'gone'; break; } }
      if (walk(state, v, dt)) { v.state = 'gone'; }
      break;
    }
    default:
  }
  updateHeading(v);
  if (v.state === 'gone') { if (!v.closed) closeVisit(state, v); delete state.visitors[v.id]; }
}

function zoneDirt(state, def) { const it = state.items.find((i) => i.def === def && !i.stored); return it ? it.dirt : 0; }

// Passage aux WC en sortant du vestiaire. Une cabine fermée n'est pas utilisée : le visiteur le remarque (service moindre).
// Une fuite laissée ouverte salit le passage (propreté nulle). Une cabine ouverte et sans fuite ne change rien.
function passByWc(state, v) {
  const w = state.items.find((i) => i.def === 'wc' && !i.stored);
  if (!w) return;
  if (w.closed) {
    v.service = Math.min(v.service, CFG.wcClosedService);
    log(state, v, 'wc_closed'); thought(state, v, 'WC_CLOSED', { equip: NEED_LABEL.wc, need: 'wc' });
  } else if (w.leak) {
    v.cleanSamples.push(0);
    log(state, v, 'wc_leak'); thought(state, v, 'WC_LEAK', { equip: NEED_LABEL.wc, need: 'wc' });
  }
}

// Usure : une machine usée à fond (CFG.breakAtWear) tombe en panne à la fin d'une séance. Le visiteur en cours termine la sienne.
// Règle désactivée par défaut (CFG.breakdowns) tant qu'aucune interface ne permet de réparer.
function wearOut(state, it) {
  if (!breakdownsEnabled(state) || !it || it.status === 'broken' || it.wear < CFG.breakAtWear) return;
  it.status = 'broken';
  emit(state, 'ItemBroken', { item: it.id, def: it.def });
}

// Bilan : note, mémoire, motif répété, avis plus tard (jamais avant la visite).
export function closeVisit(state, v) {
  if (v.closed) return;
  v.closed = true;
  const p = state.people[v.personId];
  const entered = v.badge || v.trial || v.member;
  state.dayStats[state.day] ??= { visits: 0, entered: 0, before_badge: 0, sales: 0, trials: 0 };
  if (!entered) { state.dayStats[state.day].before_badge += 1; v.score = null; emit(state, 'VisitClosed', { visit: v.id, person: p.id, entered: false }); log(state, v, 'close'); return; }
  const price = CFG.formulas.libre.priceCents;
  const portion = v.steps.length ? v.steps.filter((s) => s.status !== 'missed').length / v.steps.length : 0;
  const promise = v.promiseResult ?? null;
  const res = visitScore({ steps: v.steps, waitSec: v.waitSec, refSec: p.refMin * 60, cleanSamples: v.cleanSamples, service: v.noLocker ? 0.5 : v.service, priceFit: priceFit(portion, price, p.budgetCents), promise });
  v.score = res.score; v.scoreParts = res.parts;
  p.memory = nextMemory(p.memory, res.score);
  const worst = v.steps.find((s) => s.status === 'missed' && s.cause);
  p.causes = [...p.causes, worst ? worst.cause : null].slice(-6);
  p.motiveOpen = repeatedMotive(p.causes);
  if (res.score >= 85 && !worst) thought(state, v, 'POSITIVE');
  v.willingToSign = !v.contractSigned && !hasAccess(state, p.id) && res.score >= CFG.satisfaction.signThreshold && v.state !== 'leaving' && p.budgetCents >= price;
  if (v.willingToSign) { p.status = p.status === 'prospect' ? 'trial' : p.status; }
  state.dayStats[state.day].entered += 1;
  log(state, v, 'close', { score: Math.round(res.score) });
  emit(state, 'VisitClosed', { visit: v.id, person: p.id, entered: true, score: Math.round(res.score), cause: worst?.cause ?? null });
  resolvePromises(state, v, p);
}

function resolvePromises(state, v, p) {
  for (const pr of Object.values(state.promises)) {
    if (pr.personId !== p.id || pr.status !== 'open' || pr.day !== state.day) continue;
    const step = v.steps.find((s) => s.need === pr.need);
    if (!step || step.status === 'missed' && step.cause === 'MISSING') continue;
    const waited = step.waitSec <= pr.thresholdSec && step.status !== 'missed';
    pr.status = waited ? 'kept' : 'broken'; pr.resolvedDay = state.day; pr.measuredSec = Math.round(step.waitSec);
    emit(state, 'PromiseResolved', { promise: pr.id, person: p.id, result: pr.status });
  }
}

export function stepAll(state, dt) {
  for (const v of Object.values(state.visitors)) stepVisitor(state, v, dt);
  // Les files du comptoir ne gardent que des visiteurs présents.
  state.queue = state.queue.filter((id) => state.visitors[id] && ['counter_wait', 'counter_return', 'approach'].includes(state.visitors[id].state));
  // Réservations expirées : libérées automatiquement.
  state.reservations = state.reservations.filter((r) => r.until > state.t);
}
export const visitorsAtCounter = (state) => state.queue.map((id) => state.visitors[id]).filter((v) => v && ['counter_wait', 'counter_return'].includes(v.state));
