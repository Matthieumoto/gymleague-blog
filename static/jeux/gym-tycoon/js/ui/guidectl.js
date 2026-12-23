// Guidage du tutoriel et de la fin de soirée, câblé pour app.js : cible de l'étape (fp/guide.js), chemin du joueur (Game.playerPath), chevrons et
// colonne dans la scène (ui/guideview.js), étiquette dans le HUD (fp/beacon.js). Le chemin est recalculé avec mesure : nouvelle
// cible, machine déplacée ou joueur sorti du tracé, au plus quatre fois par seconde. Rien n'est sauvegardé.
import { GUIDE, CHEVRON_CLEAR, guideNow, smoothCorners, pathTrack, chevronSlots, progressOn, walkLeft, needsRoute, routeKey, guideShown, inTraining, isGoalAim, zoneReached } from '../fp/guide.js';
import { circleHitsBox } from '../sim/geometry.js';
import { projectPoint } from '../fp/indicators.js';
import { stepNow } from '../fp/stepnow.js';

const SIGNAL_KIND = Object.freeze({ phone: 'call', counter: 'counter' });      // ces cibles ont déjà un repère en bord d'écran
const SIDES = Object.freeze(['left', 'right']);                                 // bords où l'étiquette dit de quel côté tourner
const AT_HAND = Object.freeze(['renov', 'take']);                               // arrivé, la chose reste à trouver des yeux : la balise reste
const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// view3d : renderer.guide ; beacon : hud.beacon ; still() : animations réduites ; fetch() : une livraison attend dans la réserve (ui/deliveryctl.js).
export function createGuideControl({ game, view3d, beacon, still = () => false, fetch = () => false }) {
  const plan = game.plan();
  let target = null; let closing = null; let spec = null; let key = ''; let checkedAt = -Infinity; let route = null; let slots = []; let sizes = new Map(); let drawn = ''; let last = 0;

  // Cible : tout de suite quand l'étape ou la pose change, sinon quatre fois par seconde (un client arrive, un geste est fait).
  function findTarget(now, placing, pos, working) {
    const o = game.objective(); const wanted = fetch(); const k = `${o?.quest}/${o?.step}/${placing}/${working}/${wanted}`;
    if (k === key && now - checkedAt < GUIDE.everyMs) return target;
    key = k; checkedAt = now;
    const found = guideNow(game.state, { plan, placing, pos, keep: target, working, parcels: game.parcels(), fetch: wanted }); const next = found.target; closing = found.closing; spec = stepNow(game.state)?.spec ?? null;
    if (!next || !target || routeKey(next) !== routeKey(target)) sizes = new Map();
    target = next;
    return target;
  }
  function trace(now, pos) {
    const grid = game.playerGrid();
    if (!needsRoute(route, { target, grid, pos, now })) return;
    const path = game.playerPath(pos, target.stand); const clear = (p) => !grid.solids.some((b) => circleHitsBox(p, CHEVRON_CLEAR, b));
    route = { key: routeKey(target), grid, track: path ? pathTrack(smoothCorners([{ x: pos.x, z: pos.z }, ...path], clear)) : null, at: now };
    slots = chevronSlots(route.track);
  }
  // Chevrons à dessiner : les dépassés rapetissent, les suivants grandissent ; les autres ne bougent pas.
  function visibleSlots(dtMs, pos) {
    if (!route.track) return [];
    const { s } = progressOn(route.track, pos); let count = 0; const next = new Map(); const out = [];
    for (const c of slots) {
      const on = c.d > s + GUIDE.passed && count < GUIDE.max; if (on) count += 1;
      const was = sizes.get(c.k) ?? 0; const step = still() ? 1 : dtMs / GUIDE.rampMs;
      const size = Math.min(1, Math.max(0, was + (on ? step : -step)));
      if (size > 0) { next.set(c.k, size); out.push({ ...c, size }); }
    }
    sizes = next;
    return out.slice(0, GUIDE.max);
  }
  // here : debout sur le sol à balayer ; une balise hors du champ enverrait ailleurs, l'invite dit de baisser les yeux.
  function label(distance, { camera, viewport, avoid, signals, aimedId, here }) {
    const top = view3d.top; if (!top || !camera || aimedId === target.id) return null;
    const p = projectPoint(top, camera, viewport, { margin: 0 }); if (!p) return null;
    if (!p.onScreen && (here || signals.some((s) => s.kind === SIGNAL_KIND[target.id]))) return null;
    return { info: { label: target.label, icon: target.icon, distance, x: p.x, y: p.y, side: SIDES.includes(p.edge) ? p.edge : null }, where: { viewport, avoid } };
  }
  function hide() { view3d.hide(); beacon.update(null); drawn = ''; }

  return {
    get target() { return target; },
    // Plus rien au sol ni en l'air, tout de suite (l'intro se joue) ; l'image de jeu suivante remontre ce qu'il faut.
    hide,
    // Fin de soirée (rideau, caisse, jour suivant) ou null : la carte d'objectif dit la même chose que les flèches.
    get closing() { return closing; },
    // Étape telle qu'elle se présente ce soir (fp/stepnow.js) : son texte, pour la carte.
    get spec() { return spec; },
    // La cible visée est-elle celle de l'étape ? (touche orange ; ménage : fp/guide.js isGoalAim). aimed : { id, kind } ; counterIds : clients au comptoir.
    // Étape « installe ton matériel » : n'importe quel carton de la réserve.
    isGoal(aimed, counterIds = []) { return isGoalAim(target, aimed, counterIds) || (target?.id === 'reserve' && (aimed?.kind === 'parcel' || Boolean(aimed?.ready))); },
    // now en ms ; pos : joueur { x, z } ; busy : un écran, le PC ou le cercle est ouvert ; placing : une machine en main ; aimed : cible visée
    // { id, kind } ou null ; working : zone sous le balai ou le chiffon, ou null ; quiet : pas d'étiquette (un panneau occupe le haut de l'écran).
    frame(now, { enabled, view, busy, placing, pos, camera, viewport, avoid = [], signals = [], aimed = null, working = null, quiet = false }) {
      const dtMs = Math.min(100, Math.max(0, now - last)); last = now; const aimedId = aimed?.id ?? null;
      const t = findTarget(now, placing, pos, working); const arrived = placing ? inTraining(plan, pos) : zoneReached(t, pos);
      const seen = { enabled, view, busy, arrived, cleaning: AT_HAND.includes(t?.kind), inHand: Boolean(working) || (aimedId !== null && aimedId === t?.id), useful: isGoalAim(t, aimed) };
      if (!t || !guideShown({ ...seen, distance: GUIDE.near }).beacon) { hide(); return t; }
      // Distance à pied : dans le passage, le PC est à un mètre, derrière un mur. Sans chemin, à vol d'oiseau.
      trace(now, pos);
      const distance = walkLeft(route.track, pos) ?? flatDistance(pos, t.stand);
      const show = guideShown({ ...seen, distance });
      if (!show.beacon) { hide(); return t; }
      const sig = `${routeKey(t)}|${show.arrows}`;
      if (sig !== drawn) { view3d.setTarget(t, { arrows: show.arrows }); drawn = sig; }
      if (show.arrows) { view3d.draw(visibleSlots(dtMs, pos), now, { still: still() }); }
      const l = quiet ? null : label(distance, { camera, viewport, avoid, signals, aimedId, here: seen.cleaning && arrived });
      beacon.update(l?.info ?? null, l?.where);
      return t;
    },
  };
}
