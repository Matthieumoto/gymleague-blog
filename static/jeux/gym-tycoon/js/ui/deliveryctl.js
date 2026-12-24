// Livraison des achats, câblée pour app.js : la façade dit ce qui part (game.road), fp/delivery.js fait avancer la tournée, ui/courier.js la montre,
// et les flèches mènent à la réserve jusqu'au premier carton pris. Rien n'est sauvegardé, rien n'est décidé ici sur la partie.
import { DODGE, VAN, beside, createDelivery, deliveryRoute, dodge, pointAt } from '../fp/delivery.js';

const HEAD = 1.95;                   // m : hauteur de rideau sous laquelle le livreur ne passe pas
const INSIDE = 0.6;                  // m : passé la porte, il peut s'écarter
const LONG = 0.25;                   // s : une image plus longue compte pour cela

// place : placectl.js (ce que le joueur a en main) ; still() : animations réduites ; onLand() : des cartons viennent d'être posés.
export function createDeliveryControl({ game, renderer, place, still = () => false, onLand = () => {} }) {
  const plan = game.plan(); const door = Object.freeze({ x: (plan.door.x0 + plan.door.x1) / 2, z: 0 }); const reserve = plan.access.find((a) => a.id === 'reserve'); const landed = new Set(); let told = new Set();
  const passes = () => renderer.room.shutter.open > HEAD;
  const spot = (name) => (name === 'parcel' ? { x: reserve.x, z: reserve.z, y: 0.6 } : { x: door.x + VAN.x, z: -VAN.d, y: 0.8 });
  const run = createDelivery({
    route: () => deliveryRoute(plan, { walk: (a, b) => game.playerPath(a, b), open: passes() }), still, onCue: (name) => renderer.cue(name, spot(name), { street: name !== 'parcel' }),
    onLand(uids) { game.road.land(uids); for (const u of uids) landed.add(u); told = new Set([...told, ...uids]); onLand(); },
  });
  game.road.call = (uids) => { renderer.courier?.load(); run.order(uids); };
  // Il fait un pas de côté devant le joueur ou un client ; aucune place pour passer : vrai, il attend un instant. aside : son écart (m),
  // qui glisse d'une image à l'autre, même dans un virage.
  const ON_TRACK = Object.freeze({ x: 0, z: 0 }); let aside = ON_TRACK;
  function makeWay(pos, dt) {
    const w = run.walker; if (!w) { aside = ON_TRACK; return false; } const people = [...(pos ? [pos] : []), ...game.visitorPoses().map((v) => renderer.anchorOf?.(v.id) ?? v)];
    const wanted = w.z > INSIDE ? dodge(run.ahead, people, game.playerGrid().solids, aside.x * w.uz - aside.z * w.ux) : 0; if (wanted === null) return true;
    const to = beside({ ...ON_TRACK, ux: w.ux, uz: w.uz }, wanted); const [dx, dz] = [to.x - aside.x, to.z - aside.z]; const far = Math.hypot(dx, dz); const k = far > DODGE.rate * dt ? (DODGE.rate * dt) / far : 1; aside = Object.freeze({ x: aside.x + dx * k, z: aside.z + dz * k }); return false;
  }
  return {
    // Une image. running : le jeu n'est pas en pause ; ready : le joueur est aux commandes ; pos : où il se tient.
    frame(dt, { running = true, ready = true, pos = null } = {}) {
      const step = running ? Math.min(LONG, dt) : 0; const stock = new Set(game.state.inventory.map((i) => i.uid)); const was = run.along;
      if (landed.size && (landed.has(place.state?.uid) || [...landed].some((u) => !stock.has(u)))) landed.clear();      // un premier carton est pris : plus de flèches
      if (run.busy) { run.keep((u) => stock.has(u)); run.frame(step, { ready, clear: renderer.room.street?.traffic?.clear ?? true, blocked: makeWay(pos, step), open: passes() }); }
      renderer.courier?.set(run.busy && run.phase !== 'called' ? { van: run.van, walker: run.walker && { ...run.walker, x: run.walker.x + aside.x, z: run.walker.z + aside.z }, moving: run.along !== was, cargo: run.cargo } : null);
    },
    // Où il marche encore, un point tous les 20 cm : un mur posé en travers le ferait passer au travers.
    get trail() { const { walker, way, along } = run; if (!walker) return []; const [a, b] = run.phase === 'back' ? [0, along] : [0, way.track.total]; return Array.from({ length: Math.ceil((b - a) / 0.2) + 1 }, (_, i) => { const { x, z } = pointAt(way.track, Math.min(b, a + i * 0.2)); return { x, z }; }); },
    // Des cartons livrés attendent encore qu'on vienne les chercher.
    get waiting() { return landed.size > 0; },
    // Ce carton vient-il d'une livraison ? (la ligne « Livré dans la réserve », ui/movectl.js)
    brought: (uid) => told.has(uid), coming: (uid) => game.road.has(uid),
    // La camionnette ou le livreur se voient, ou vont se voir : l'heure ne saute pas devant eux.
    get passing() { return run.busy && run.phase !== 'quiet'; }, get phase() { return run.phase; }, get along() { return run.along; },
  };
}
