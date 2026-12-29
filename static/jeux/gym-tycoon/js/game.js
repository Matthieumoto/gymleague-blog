// Façade du jeu : une seule porte d'entrée pour l'interface (3D, panneaux, tests). Rien ici ne touche au DOM ni à Three.js.
import { CFG, at } from './data/config.js';
import { DEFS, OFFERS } from './data/catalog.js'; import { teamView, hire, release, chooseBonus } from './sim/staff.js';
import { SCRIPTED } from './data/people.js';
import { createState, loadState, buyOffer, moveBlock, placeItem, pickUpItem, sellItem, repairItem, repairWithoutBreakdowns, normalizeDemo, replaceOldNeeds, drainEvents, cashFromLedger } from './sim/state.js';
import { migrate } from './sim/migrate.js';
import { BOOKS, closeMonths } from './sim/books.js'; import { CARDS, shortCards } from './sim/cards.js'; import { clearPaths, storeMisplaced, NO_RELAYOUT } from './sim/relayout.js'; import { demoDeal, keepDemo } from './sim/demo.js';
import { beginDay, tick, closeDay, nextDay, proposeTrial, compareReturn } from './sim/day.js';
import { boardOf, swapGoal } from './sim/goals.js';
import { serve, intervene, counterInfo } from './sim/counter.js';
import { firstLull, shortestDay } from './sim/lull.js';
import { carryOver, createScout, evenPace, longWait, rushPace, someoneComing, spentAtLeast } from './sim/rush.js';
import { capOnMat, curtainView, leaking } from './sim/evening.js';
import { nameHero, repairNames } from './sim/names.js';
import { reasonOf } from './sim/reasons.js';
import { visitorsAtCounter, resetPathCache, motionOf } from './sim/visits.js';
import { initQuests, updateQuests, answerCall, ignoreCall, callView, objectiveOf } from './sim/quests.js';
import { interact, canInteract, paintClub, scriptedEvents, availableInteractions } from './sim/interactions.js';
import { refreshAggregates, resolveRenewal, normalizeContracts, answerByDay } from './sim/contracts.js';
import { decorView, hideDecor, paintZone, resetDecor, tintItem, tintsOf } from './sim/decor.js'; import { siteOf } from './sim/terrain.js'; import { buyParcel, nextParcel, lotList, terrainOpen } from './sim/parcels.js'; import { removeWall, setWall, validateWall, wallAt, wallsOpen } from './sim/walls.js'; import { setRoom, validateRoom } from './sim/enclose.js'; import { roomsOf } from './sim/rooms.js'; import { TERRAIN } from './data/terrain.js'; import { ROOM, DOOR, WALLS, ROOMS, OPENINGS, FURNITURE, COUNTER, PC, PHONE, NOTEBOOK, CAP, FIXED, STAFF_ZONES, PLAYER_SPAWN, PLAYER_ACCESS, validatePlacement, roomAt, behindCounterAt, playerGrid, stackedPairs } from './sim/geometry.js';
import { openTarget, pcAccess, canPickUpPhone, pickUpPhone, badPosition, deskClient } from './sim/places.js';
import { signalsOf, decisionView, thoughtsSince } from './sim/signals.js';
import { cleanEverything, cleanZone, roomIsClean, wipePiece, wipeView, zonePercent, zonesLeft } from './sim/cleaning.js';
import { ZONES } from './data/renov.js';
import { openPreview, setProgress } from './sim/preview.js';
import { devFastForward } from './sim/devplay.js';
import { bodyView, chooseStyle } from './sim/body.js';
import { trainable, trainView, startSet, addRep, finishSet, wantedBy, oneMoreSet, recordsOf } from './sim/training.js';
import { ensureProgress, reputationView, goalsOf, markSeen, hasSeen, photoStep, watchers } from './sim/reputation.js';
import { REPS, TRAIN_TEXT } from './data/training.js';
import { findPlayerPath } from './sim/playerpath.js';
import { backTo, homeSpot, settle } from './sim/magnet.js';
import { standClear } from './sim/standing.js';
import { assignSlots, createRoad, parcelsOf } from './sim/storage.js';
import { PLAYER, playerSolids, stepPlayer } from './sim/player.js';
import { aimAt, findTarget, actionTarget, targetDistance, REACH, REACH_MARGIN } from './sim/reach.js';

const DEV_ONLY = Object.freeze({ ok: false, message: 'Réservé au développement.' });

const SPEEDS = { normal: CFG.speeds.normal, fast: CFG.speeds.fast, calm: CFG.speeds.calm };      // vitesses que le joueur choisit
const WAIT_STOPS = Object.freeze(['call', 'decision', 'counter', 'curtain']);      // quelqu'un, ou le rideau, a besoin du joueur : le temps reprend son pas
const FIRST = SCRIPTED[0].arrive; const WAIT_UNTIL = FIRST - 60;                   // premier soir : l'horloge reprend son pas une minute avant la première cliente
// Plan du local pour le rendu en première personne : les exports de sim/geometry.js eux-mêmes, jamais une copie.
const PLAN = Object.freeze({ room: ROOM, door: DOOR, walls: WALLS, rooms: ROOMS, openings: OPENINGS, furniture: FURNITURE, counter: COUNTER, pc: PC, phone: PHONE, notebook: NOTEBOOK, cap: CAP, fixed: FIXED, staffZones: STAFF_ZONES, spawn: PLAYER_SPAWN, access: PLAYER_ACCESS, player: PLAYER });
const stops = (st, signals) => leaking(st) || signals.some((x) => WAIT_STOPS.includes(x.kind));
// Le temps peut filer : le premier soir, une fois la première cliente arrivée.
const rushable = (st) => st.phase !== 'closed' && (st.day > 1 || st.t >= FIRST);
const sendWhenDone = (r) => (r.done ? 'cmd' : 'soft');      // ménage : seule une fin mérite un envoi immédiat
const finitePos = (p) => Boolean(p) && Number.isFinite(p.x) && Number.isFinite(p.z);
// Point du trajet [pas précédent → position actuelle] le plus proche du joueur : le rendu interpole sur ce segment.
function nearestOnStep(m, from) {
  const sx = m.x - m.px; const sz = m.z - m.pz; const l2 = sx * sx + sz * sz;
  const k = l2 > 0 ? Math.min(1, Math.max(0, ((from.x - m.px) * sx + (from.z - m.pz) * sz) / l2)) : 1;
  return { x: m.px + sx * k, z: m.pz + sz * k };
}

export class Game {
  constructor(state, { dev = false } = {}) {
    this.state = state; this.dev = dev; this.speed = 'normal'; this.pauses = new Set(); this.acc = 0; this.listeners = new Set(); this.dirty = false; this.waiting = false;
    this.gridCache = { solids: null, grid: null };
    this.wipes = new Map();        // essuyages commencés, par machine (sim/cleaning.js) : en mémoire seulement, jamais sauvegardés
    this.held = null;              // machine que le joueur essuie en ce moment (hold) : l'agent d'entretien n'y touche pas ; en mémoire seulement
    this.carried = null;           // machine posée que le joueur a en main (pose en cours) : elle ne barre plus son chemin ; en mémoire seulement
    this.leaping = null; this.leapt = false; this.spent = spentAtLeast(state); this.real = this.spent; this.bank = 0; this.receivedDay = null;      // horloge qui avance seule ; faite aujourd'hui ; secondes réelles jouées aujourd'hui
    this.rushing = false; this.pace = CFG.speeds.normal; this.scout = createScout({ step: (st) => { tick(st, 1, this.hands()); scriptedEvents(st); updateQuests(st); }, needs: (st) => !rushable(st) || someoneComing(st) || stops(st, signalsOf(st)) });      // temps qui file : voulu, allure en cours, éclaireur
    this.stock = { key: null, slots: new Map(), list: [] }; this.road = createRoad();      // place de chaque carton dans la réserve, cartons encore en route (sim/storage.js) : en mémoire seulement
    this.capTaken = false;         // bonnet du lendemain ramassé : en mémoire seulement, il peut reparaître après un rechargement
    this.set = null; this.lastSet = null; this.yieldFrom = null;      // série en cours, bilan de la dernière, heure où un client a voulu la machine : en mémoire seulement
    this.relayout = NO_RELAYOUT;   // objets rangés au chargement (plan du local changé) : voir restore()
    this.state.flags ??= {}; normalizeContracts(this.state); this.lost = normalizeDemo(this.state); replaceOldNeeds(this.state); repairWithoutBreakdowns(this.state); ensureProgress(this.state); initQuests(this.state); refreshAggregates(this.state);
    if (this.state.quests.flags.clockRunning && !this.state.schedule) beginDay(this.state);
  }
  // preview : aperçu du mode développement (sim/preview.js), une partie neuve déjà menée jusqu'à un moment à montrer.
  static fresh({ seed = 1812, clubName = 'Les Forges', dev = false, preview = null } = {}) { const g = new Game(createState({ seed, clubName }), { dev }); return dev ? openPreview(g, preview) : g; }
  // Toute sauvegarde passe par migrate() (v1 → v2, version inconnue ou trop récente : erreur explicite) avant d'être chargée.
  // Ses noms sont réparés si la règle d'aujourd'hui les refuse (sim/names.js), avant tout envoi. Puis les objets qu'un ancien plan du local
  // acceptait et que le plan actuel refuse sont rangés dans le stock (relayout).
  static restore(json, opts) {
    resetPathCache();
    const loaded = loadState(migrate(json)); const state = repairNames(loaded); const older = !state.body || !state.longue; const g = new Game(state, opts);
    g.relayout = { ...storeMisplaced(g.state), ...(g.lost ? { returned: g.lost } : {}) }; if (g.lost || g.relayout.moved.length || state !== loaded || older) g.dirty = true;
    return g;
  }
  // La file d'évènements à afficher est transitoire : jamais écrite dans la sauvegarde.
  serialize() { const { pendingEvents: _transitoire, ...saved } = this.state; return JSON.stringify({ ...saved, people: CARDS.on ? shortCards(this.state) : saved.people }); }

  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  notify(kind = 'change') { this.dirty = true; if (kind !== 'tick') this.scout.forget(); for (const fn of this.listeners) fn(kind, this); }
  pause(reason) { this.pauses.add(reason); }
  resume(reason) { this.pauses.delete(reason); }
  get paused() { return this.pauses.size > 0; }
  get running() { return Boolean(this.state.quests.flags.clockRunning) || this.state.day > 1; }
  setSpeed(s) { if (SPEEDS[s]) this.speed = s; this.notify('speed'); }

  // Une décision posée au joueur attend (main levée) : le temps continue, à ×1 seulement (D3).
  get decisionPending() { return Object.values(this.state.visitors).some((v) => v.state === 'wait_decision' && v.askPlayer); }
  // « Laisser passer le temps » : la touche est tenue, et rien n'attend le joueur. Un client mécontent ou une machine sale n'arrêtent rien : il est
  // libre. Le premier soir, l'horloge garde son pas de 18 h 11 à l'arrivée de la première cliente, et s'arrête pour la fuite. Rien n'est sauvegardé, la
  // partie est la même au caractère près. heldBack : rien n'attend le joueur, mais la journée serait trop courte (owesTime) ou la première cliente
  // arrive ; il doit le savoir.
  canWait() { return this.waitable() && !this.owesTime(); }
  heldBack() { return this.idle() && !this.canWait(); }
  waitable() { const st = this.state; return (st.day > 1 || st.t < WAIT_UNTIL || rushable(st)) && this.idle(); }
  idle() { const st = this.state; return !this.set && this.running && !this.paused && st.phase !== 'closed' && !stops(st, this.signals()); }
  // Longue attente : l'horloge avance seule jusqu'à un peu avant le prochain client, seconde par seconde comme d'habitude (sim/lull.js, sim/rush.js). La partie est
  // la même au caractère près. lull() : ce qui peut se passer, ou null ; leap() : c'est parti ; stopLeap() : le joueur a repris la main.
  lull() { const st = this.state; return this.canWait() ? (st.day === 1 ? firstLull(st) : null) ?? (rushable(st) ? longWait(st, this.scout.look(st), this.played) : null) : null; }
  leap() { const l = this.lull(); this.leaping = l && Object.freeze({ ...l, rate: (l.to - l.from) / CFG.lull.sec }); if (l) this.leapt = true; return this.leaping; }
  stopLeap() { if (this.leaping) { this.leaping = null; this.acc = 0; } }
  leapOn(dt) {
    const st = this.state; const { to, rate } = this.leaping; this.acc += dt * rate; let n = 0;
    while (this.acc >= 1 && this.leaping) { this.acc -= 1; n += 1; tick(st, 1, this.hands()); scriptedEvents(st); if (st.t >= to || !this.canWait()) this.stopLeap(); }
    if (n) { updateQuests(st); this.notify('tick'); } return n;
  }
  // Journée raccourcie de ce creux : plus rien ne l'accélère tant qu'elle pourrait finir trop tôt pour le serveur.
  owesTime() { return this.leapt && !this.leaping && (this.state.day === 1 ? shortestDay(this.state, this.played) < CFG.lull.floor : evenPace(this.state, this.played) < CFG.speeds.normal * 1.5); }
  // Temps réel de la journée, avance et ménage du premier jour compris (sim/rush.js, carryOver). Ils ne servent que si le compte a bien reçu la journée en
  // cours : ui/app.js le dit.
  get played() { return this.receivedDay === this.state.day ? this.real + this.bank : this.spent; }
  received(day) { this.receivedDay = day; }
  setWaiting(on) { this.waiting = Boolean(on); return this.waiting && this.canWait(); }
  // Le temps file de lui-même tant que rien n'attend le joueur : l'interface dit s'il a les mains libres, sim/rush.js dit jusqu'où aller.
  get haste() { return this.pace / CFG.speeds.normal; }      // 1 : allure normale
  setRush(on) { this.rushing = Boolean(on) && rushable(this.state); return this.rushing && this.canWait(); }
  // Vitesse réellement appliquée ('normal' | 'fast' | 'calm' | 'wait') : ×2 et Calme cèdent à ×1 quand une décision attend,
  // Calme n'est accepté que salle vide. Le choix du joueur (this.speed) est gardé et revient ensuite.
  get effectiveSpeed() {
    if (this.set) return 'normal';      // pendant une série, l'horloge tourne à son pas
    if ((this.waiting || this.rushing) && this.canWait()) return 'wait'; return this.chosenSpeed;
  }
  get chosenSpeed() {
    if (this.owesTime()) return 'normal';
    if (this.speed === 'normal' || this.decisionPending) return 'normal';
    return this.speed === 'calm' && !this.calmAllowed() ? 'normal' : this.speed;
  }
  // Avance le temps de jeu : realDt en secondes réelles. Le temps ne court pas pendant un dialogue, une pause ou le tutoriel d'avant ouverture.
  // Une décision qui attend ne gèle plus le temps : elle ramène la vitesse à ×1, y compris au milieu d'un lot de secondes.
  advance(realDt) {
    const st = this.state; const dt = Math.min(realDt, 0.25); this.real += dt; if (!this.running || st.phase === 'closed') { this.pace = CFG.speeds.normal; return 0; }
    this.spent += dt; if (this.paused) { this.pace = CFG.speeds.normal; return 0; } if (this.leaping) return this.leapOn(dt);      // sous une pause aussi, le temps réel passe
    const speed = this.effectiveSpeed; this.pace = this.paceOf(speed, dt); this.acc += dt * this.pace;
    let n = 0;
    while (this.acc >= 1 && n < 90) {
      this.acc -= 1; n += 1; tick(st, 1, this.hands()); scriptedEvents(st);
      if (this.slowsFrom(speed)) { this.acc -= Math.floor(this.acc); break; }   // le reste du lot rapide est abandonné
    }
    if (n) { updateQuests(st); this.yieldSet(); this.notify('tick'); }
    return n;
  }
  // Secondes de jeu par seconde réelle. Dès le jour 2, aucune allure ne raccourcit la journée sous sa durée minimale.
  paceOf(speed, dt) {
    const st = this.state; if (st.day === 1 && !rushable(st)) return CFG.speeds[speed]; const limit = evenPace(st, this.played); const within = (rate) => Math.max(CFG.speeds.normal, Math.min(rate, limit));
    return speed === 'wait' ? rushPace(this.pace, { dt, far: this.scout.look(st), limit, base: within(CFG.speeds[this.chosenSpeed]) }) : within(CFG.speeds[speed]);
  }
  slowsFrom(speed) { return speed !== 'normal' && (this.effectiveSpeed === 'normal' || (speed === 'wait' && !this.canWait())); }
  // Les périodes calmes sont accélérées, les pointes reviennent à vitesse normale.
  calmAllowed() { const vs = Object.values(this.state.visitors); return vs.length === 0 && (this.state.schedule?.[0]?.t ?? 1e9) - this.state.t > 120; }

  // --- Commandes (toutes renvoient { ok, message }) ---
  // kind : 'cmd' part tout de suite au serveur, 'soft' attend l'envoi groupé ; ou une fonction du résultat.
  run(fn, kind = 'cmd') { const r = fn(); this.yieldSet(); updateQuests(this.state); this.notify(typeof kind === 'function' ? kind(r) : kind); return r; }
  interact(id) { return this.run(() => interact(this.state, id)); }
  interactions() { return availableInteractions(this.state); }
  // Lecture : l'action existe et serait acceptée maintenant (gestes tenus de la cabine WC).
  canInteract(id) { return canInteract(this.state, id); }
  // --- Nettoyage (J3a, règles dans sim/cleaning.js) : une commande par geste terminé, jamais par image ---
  // Salle abandonnée, lecture : { active, clean, left, zones: [{ id, kind, tool, name, percent }] }. active faux : partie d'avant, salle déjà propre.
  renov() {
    const st = this.state; const zones = ZONES.map((z) => Object.freeze({ id: z.id, kind: z.kind, tool: z.tool, name: z.name, percent: zonePercent(st, z.id) }));
    return Object.freeze({ active: Boolean(st.renov), clean: roomIsClean(st), left: zonesLeft(st).length, zones: Object.freeze(zones) });
  }
  // Geste terminé sur une zone : { ok, percent, done, left } ou refus { code: 'unknown' | 'none' | 'clean', message }.
  cleanZone(id, percent) { return this.run(() => cleanZone(this.state, id, percent), sendWhenDone); }
  // Machine à essuyer, lecture : { ok, code, message, dirt, shown, tool, pieces, next }. going : geste déjà commencé.
  wipe(itemId, { going = false } = {}) { return wipeView(this.state, itemId, this.wipes.get(itemId) ?? null, { going }); }
  // Le joueur commence à essuyer une machine, ou s'arrête (null). hands() : tout ce qu'il occupe, pour les employés.
  hold(itemId = null) { if (this.held !== itemId) { this.held = itemId; this.scout.forget(); } }
  hands() { return { held: [this.held, this.set?.itemId].filter(Boolean) }; }
  // --- Employés (règles dans sim/staff.js) : team() est une lecture ; les autres renvoient { ok, message } ---
  team() { return teamView(this.state, { priceOf: (id) => OFFERS[id].priceCents }); }
  walls = Object.freeze({ open: () => wallsOpen(this.state), at: (seg) => wallAt(this.state, seg), check: (seg, player) => validateWall(this.state, seg, { player }), set: (seg, player) => this.run(() => setWall(this.state, seg, { player })), remove: (seg) => this.run(() => removeWall(this.state, seg)), checkRoom: (rect, player) => validateRoom(this.state, rect, { player }), setRoom: (rect, player) => this.run(() => setRoom(this.state, rect, { player })), rooms: () => roomsOf(this.state) }); grounds() { return { shown: TERRAIN.on || Boolean(this.state.terrain?.lots.length), open: terrainOpen(this.state), offer: nextParcel(this.state), lots: lotList(this.state) }; } buyParcel(lot, requestId = null) { return this.run(() => buyParcel(this.state, lot, { requestId })); }      // offer : prochaine parcelle, ou null
  decor = Object.freeze({ view: () => { const { objects, wall } = this.reputation(); return decorView(this.state, { given: objects, wall: wall.length > 0 }); }, tints: (id) => tintsOf(this.state, id), tint: (...a) => this.run(() => tintItem(this.state, ...a), 'soft'), zone: (...a) => this.run(() => paintZone(this.state, ...a), 'soft'), hide: (...a) => this.run(() => hideDecor(this.state, ...a), 'soft'), reset: () => this.run(() => resetDecor(this.state), 'soft') });      // couleurs et déco (sim/decor.js)
  hire(job, cand, requestId = null) { return this.run(() => hire(this.state, job, cand, { requestId })); }
  letGo(id) { return this.run(() => release(this.state, id)); }
  chooseBonus(id, bonus) { return this.run(() => chooseBonus(this.state, id, bonus)); }
  // Pièce finie : { ok, dirt, done, left } ou refus { code: 'busy' | 'closed' | 'first_water' | 'clean' | 'unknown', message }.
  wipePiece(itemId, pieceId) {
    return this.run(() => {
      const { result, session } = wipePiece(this.state, itemId, pieceId, this.wipes.get(itemId) ?? null);
      if (session) this.wipes.set(itemId, session); else this.wipes.delete(itemId);
      return result;
    }, sendWhenDone);
  }
  // --- S'entraîner (R1 à R3, règles dans sim/training.js et sim/body.js) ---------------------------------------------------
  // Machines posées où l'on s'entraîne : [{ itemId, def, name, machine, gains, ok, code, message }] ; trainView(id) : tout ce qu'il faut avant de commencer.
  trainable() { return trainable(this.state, { held: this.carried }); }
  trainView(itemId) { return trainView(this.state, itemId, { held: this.carried }); }
  // Commence une série : { ok, view } ou { ok: false, code, message }. load : 'light' | 'advised' | 'heavy' ; assist : série « sans rythme ».
  startSet(itemId, { load = 'advised', assist = false } = {}) {
    if (this.set) return { ok: false, code: 'already', message: TRAIN_TEXT.already };
    const r = startSet(this.state, itemId, { load, assist, held: this.carried }); if (!r.ok) return r;
    this.set = r.set; this.scout.forget(); this.yieldFrom = null; this.lastSet = null; this.stopLeap(); return { ok: true, message: '', view: r.view };
  }
  // Série en cours, lecture : { itemId, def, load, assist, reps, left, streak, layer, wanted } ou null. wanted : un client attend, elle s'arrête après la répétition.
  currentSet() { const s = this.set; return s && { itemId: s.itemId, def: s.def, load: s.load, assist: s.assist, reps: s.values.length, left: REPS - s.values.length, streak: s.streak, layer: s.layer, wanted: wantedBy(this.state, s.itemId) }; }
  // Répétition finie, justesse de 0 à 1 : { ok, index, left, verdict, quality, streak, layer, end } ; end : bilan si la série vient de finir, sinon null.
  rep(quality) {
    if (!this.set) return { ok: false, code: 'none', message: TRAIN_TEXT.none };
    const { set, rep } = addRep(this.set, quality); this.set = set; const over = !rep.left ? 'whole' : wantedBy(this.state, set.itemId) ? 'wanted' : null;
    return { ok: true, ...rep, end: over ? this.endSet(over) : null };
  }
  // Fin de la série : bilan { ok, reason, reps, justesse, clean, gains, palier, reputation, record, fatigue, message } (sim/training.js finishSet).
  endSet(reason = 'left') {
    const { set } = this; if (!set) return { ok: false, code: 'none', message: TRAIN_TEXT.none };
    this.set = null; this.yieldFrom = null; this.lastSet = this.run(() => finishSet(this.state, set, reason)); return this.lastSet;
  }
  // Un client veut la machine : le joueur finit sa répétition ; s'il ne bouge plus, ou si le client est là, la place est rendue. Machine partie : fin.
  yieldSet() {
    const { set } = this; if (!set) return; const it = this.state.items.find((i) => i.id === set.itemId && !i.stored);
    if (!it) { this.endSet('gone'); return; } if (!wantedBy(this.state, set.itemId)) { this.yieldFrom = null; return; }
    this.yieldFrom ??= this.state.t; if (it.occ || this.state.t - this.yieldFrom >= CFG.training.yieldSec) this.endSet('wanted');
  }
  oneMoreSet() { return oneMoreSet(this.state); }
  // Le corps : { stats, series, palier, title, next, look, start, effects, fatigue, charges, style }. chooseStyle({ tenue, coupe }) : { ok, code, message }.
  body() { return { ...bodyView(this.state), records: recordsOf(this.state) }; }
  chooseStyle(choice) { return this.run(() => chooseStyle(this.state, choice), 'soft'); }
  // --- La réputation (R6 à R9, sim/reputation.js) : { level, points, from, to, share, left, next, sources, tonight, waiting, objects, wall, clean } ---
  reputation() { return reputationView(this.state); } watchers() { return watchers(this.state); }
  // Objectifs sans fin, dès la fin de Q08 : { goals, next, faits, title, left, last } ou null ; swapGoal(case) : un autre à la place, gratuit.
  board() { return boardOf(this.state); }
  swapGoal(slot) { return this.run(() => swapGoal(this.state, slot), 'soft'); }
  goals() { return goalsOf(this.state, this.objective()); }
  photoStep() { return photoStep(this.state); }
  hasSeen(id) { return hasSeen(this.state, id); }
  markSeen(id) { return this.run(() => markSeen(this.state, id), 'soft'); }
  devProgress(arg) { return this.dev ? this.run(() => setProgress(this.state, arg)) : DEV_ONLY; }
  photoReady() { return Boolean(this.state.renov) && roomIsClean(this.state); }
  devCleanAll() { return this.dev ? this.run(() => { cleanEverything(this.state); return { ok: true, message: '' }; }) : DEV_ONLY; }
  paint(color, name) { return this.run(() => paintClub(this.state, { color, name })); }
  // Prénom du héros : { ok, message } ; champ vide : hero revient à null. Aucun évènement.
  nameHero(text) { return this.run(() => nameHero(this.state, text)); }
  buy(offerId, requestId) { if (OFFERS[offerId]?.staff) return { ok: false, message: 'Les embauches se font dans Équipe, au PC.' }; if (OFFERS[offerId]?.terrain) return { ok: false, message: 'Les parcelles s’achètent dans Agrandir, au PC.' }; return this.run(() => this.road.ship(this.state, () => buyOffer(this.state, offerId, { requestId }))); }
  // arg.player { x, z } (facultatif) : position du joueur, sur laquelle rien ne se pose.
  place(arg) {
    return this.run(() => {
      const st = this.state;
      const it = arg.itemId ? st.items.find((i) => i.id === arg.itemId) : null;
      if (it && it.def === 'bench' && it.id === 'i1' && !st.quests.flags.chassisOut) return { ok: false, message: 'Sors d’abord le châssis de la réserve avec le chariot.' };
      const defId = it?.def ?? st.inventory.find((i) => i.uid === arg.uid)?.def;
      if (arg.player && defId) { const c = this.canPlace(defId, arg.x, arg.z, arg.rot, { ignoreId: it?.id ?? null, player: arg.player }); if (!c.ok) return c; }
      const r = placeItem(st, arg); if (r.ok) clearPaths(st, r.item); return r;
    });
  }
  // Ce qu'un objet posé recouvre depuis une règle plus ancienne : le nom de l'autre, ou null.
  stackedWith(id) { const p = stackedPairs(this.state.items).find(({ a, b }) => a.id === id || b.id === id); return p ? (p.a.id === id ? p.b : p.a).name : null; }
  canPlace(defId, x, z, rot, { ignoreId = null, player = null } = {}) { return validatePlacement(this.state, defId, x, z, rot, ignoreId, { player }); }
  // Position rendue pour un point visé : grille, et bords collés aux murs et aux voisines (sim/magnet.js). Lecture pure.
  settle(defId, point, rot, { step = 0, ignoreId = null } = {}) { return settle(defId, point, rot, { step, ignoreId, items: this.state.items, site: this.site() }); }
  // Place d'où vient la machine en main, si le point visé en est proche ; null sinon.
  homeSpot(itemId, point, rot) { return homeSpot(this.state.items, itemId, point, rot); }
  // Rotation qui met le dos au mur visé, ou null loin des murs.
  backTo(defId, point) { return backTo(defId, point, this.site()); }
  // Machine posée à prendre directement en main, lecture : null si elle est libre, sinon { code, message } (occupée, attendue, réservée).
  moveBlock(itemId) { return moveBlock(this.state, itemId); }
  demoDeal() { return demoDeal(this.state); } keepDemo() { return this.run(() => keepDemo(this.state)); }      // tapis prêté : le garder
  pickUp(itemId) { return this.run(() => pickUpItem(this.state, itemId)); }
  sell(itemId) { return this.run(() => sellItem(this.state, itemId)); }
  repair(itemId) { return this.run(() => repairItem(this.state, itemId)); }
  answerRenewal(contractId, answer) { return this.run(() => resolveRenewal(this.state, contractId, answer)); }
  // Membres qui hésitent à renouveler (statut « ask ») : le joueur répond au PC avant la fin du jour lastDay, sinon ils partent.
  pendingRenewals() {
    const st = this.state;
    return Object.values(st.contracts).filter((c) => c.status === 'ask')
      .map((c) => ({ contractId: c.id, personId: c.personId, name: st.people[c.personId]?.name ?? c.personId, lastDay: answerByDay(c) }))
      .sort((a, b) => a.lastDay - b.lastDay || a.contractId.localeCompare(b.contractId));
  }
  serve(visitId, action) { return this.run(() => serve(this.state, visitId, action)); }
  counterInfo(visitId) { return counterInfo(this.state, visitId); }
  atCounter() { return visitorsAtCounter(this.state); }
  // Client en face du joueur : le premier arrivé de la file, une fois à sa place ; null tant qu'il avance encore.
  atDesk() { return deskClient(this.state); }
  intervene(visitId, choice) { return this.run(() => intervene(this.state, visitId, choice)); }
  waitingDecision() { return Object.values(this.state.visitors).find((v) => v.state === 'wait_decision' && v.askPlayer) ?? null; }
  // Choix en cercle d'une décision (D7) : { id, name, need, label, secondsLeft (de jeu), realSecondsLeft (à ×1), waitMinutes,
  // choices: [{ id, label, hint }] (tous honorés), blocked: [{ id, label, hint }] (impossibles, hint dit pourquoi) } ou null.
  decisionView(visitId) { return decisionView(this.state, visitId); }
  // Ce qui attend le joueur (D8), lecture pure : appel, décisions, comptoir, mécontents, rideau à baisser. Voir sim/signals.js.
  signals() { return signalsOf(this.state); }
  // Rideau, lecture pure : { ready, down, code, message, present, expected, target }. ready : interact('curtain_down') sera accepté ;
  // sinon message dit pourquoi (code : 'present' | 'expected' | 'leak' | 'early' | 'waiting' | 'closed'). down : rideau baissé.
  curtain() { return curtainView(this.state); }
  // Pourquoi ce client signe (kind 'sign') ou s'en va sans signer ('leave') après son essai : { kind, cause, need, minutes, also, text }
  // ou null. Même réponse à chaque lecture. Voir sim/reasons.js.
  visitReason(visitId) { return reasonOf(this.state, visitId); }
  // Flux des pensées des clients après le curseur `after` (champ seq de la dernière pensée lue ; 0 au départ).
  thoughtsSince(after = 0) { return thoughtsSince(this.state, after); }
  answerCall(id, answer) { return this.run(() => answerCall(this.state, id, answer)); }
  ignoreCall(id) { return this.run(() => ignoreCall(this.state, id)); }
  ringing() { return this.state.calls.find((c) => c.status === 'ringing') ?? null; }
  // Appel à montrer, textes remplis : { id, callId, status, from, role, stranger, person, ask, lines, answers }. Voir sim/quests.js.
  callView(c) { return callView(this.state, c); }
  objective() { return objectiveOf(this.state); }

  closeCash() { return this.run(() => { const r = closeDay(this.state); if (r.ok) { this.state.quests.flags.ticketFound = true; } return r; }); }
  nextDay() {
    if (this.set) this.endSet('left');
    return this.run(() => { const r = this.road.ship(this.state, () => nextDay(this.state)); if (r.ok) { if (BOOKS.on) closeMonths(this.state, this.receivedDay ?? undefined); this.acc = 0; this.leaping = null; this.leapt = false; this.bank = carryOver(this.bank, this.real); this.spent = 0; this.real = 0; resetPathCache(); } return r; });
  }
  readReview(id) { return this.run(() => { const r = this.state.reviews.find((x) => x.id === id); if (!r) return { ok: false }; r.read = true; this.state.quests.flags.reviewRead = true; return { ok: true, review: r }; }); }
  proposeTrial(reviewId) { return this.run(() => proposeTrial(this.state, reviewId)); }
  // Q08 : compare la première visite et le dernier retour à partir du journal (un essai raté à la pointe se propose à nouveau).
  // N'ouvre la récompense que si l'amélioration est mesurée.
  compare(reviewId) { return this.run(() => compareReturn(this.state, reviewId)); }
  // --- Première personne : lectures pour le rendu (rien de tout cela n'entre dans la sauvegarde) ---
  spawn() { return PLAYER_SPAWN; } plan() { return PLAN; } site() { return siteOf(this.state); }      // salle d'origine ; salle d'aujourd'hui, parcelles et murs compris (sim/terrain.js)
  // Solides du joueur : ceux de la disposition (même tableau tant qu'elle ne change pas).
  playerSolids() { return playerSolids(this.itemsAround(), this.site()); }
  itemsAround() { const { items } = this.state; return this.carried ? items.filter((i) => i.id !== this.carried) : items; }
  carry(itemId = null) { this.carried = itemId; }
  // among : personnes debout autour, là où elles se voient.
  stepPlayer(pos, delta, among = []) { return stepPlayer(pos, delta, this.playerSolids(), { among }); }
  // Machine rendue à sa place (itemId) : où mettre le joueur s'il s'y tenait, ou null s'il ne gêne pas. À lire après carry(null).
  standClear(pos, itemId = null) { return standClear(pos, { before: playerGrid(this.state.items.filter((i) => i.id !== itemId), [], { site: this.site() }), after: this.playerGrid() }); }
  // Grille du joueur (cases de 25 cm) de la disposition en place, et plus court chemin lissé (flèches, robots, crochets).
  playerGrid() {
    const solids = this.playerSolids();
    if (this.gridCache.solids !== solids) this.gridCache = { solids, grid: playerGrid(this.itemsAround(), [], { site: this.site() }) };
    return this.gridCache.grid;
  }
  playerPath(from, to) { return findPlayerPath(this.playerGrid(), from, to); }
  aim(eye, dir, { persons = [] } = {}) { return aimAt(this.state, eye, dir, { persons, cap: !this.capTaken, parcels: this.parcels() }); }
  // Cartons de la réserve, lecture : [{ id, uid, def, name, slot, more }], même liste tant que le stock ne change pas.
  parcels() {
    const { inventory } = this.state; const key = `${this.road.turn}|${inventory.map((i) => i.uid).join('|')}`; if (key === this.stock.key) return this.stock.list;
    const slots = assignSlots(this.stock.slots, inventory.map((i) => i.uid)); this.stock = { key, slots, list: parcelsOf(inventory.filter((i) => !this.road.has(i.uid)), slots) }; return this.stock.list;
  }
  // Visiteurs à dessiner : position du pas précédent (px, pz), position actuelle, cap. Interpoler avec interpolation().
  visitorPoses() {
    return Object.values(this.state.visitors).filter((v) => v.state !== 'gone')
      .map((v) => ({ id: v.id, personId: v.personId, name: this.state.people[v.personId]?.name ?? '', state: v.state, ...motionOf(v) }));
  }
  interpolation() { return Math.min(Math.max(this.acc, 0), 1 - Number.EPSILON); }
  simPersons(from) {
    return this.visitorPoses().map((v) => ({ id: v.id, label: v.name || undefined, ...nearestOnStep(v, from) }));
  }
  // Clients à leur position affichée quand le rendu la donne (assis sur une machine, interpolés : la visée les voit là),
  // sinon à celle de la simulation. Seuls les visiteurs présents comptent : une position donnée pour un inconnu est ignorée.
  personsSeen(from, shown) {
    const sim = this.simPersons(from);
    if (!Array.isArray(shown)) return sim;
    const byId = new Map(shown.filter(finitePos).map((p) => [p.id, p]));
    return sim.map((p) => (byId.has(p.id) ? { ...p, x: byId.get(p.id).x, z: byId.get(p.id).z } : p));
  }
  // Touche E sur la cible visée : vérifie la portée, puis délègue (une commande par geste terminé).
  // Action du tutoriel → interact() ; PC → { open: 'pc' } ; comptoir, ou client qui y attend → { open: 'counter' (, id) } depuis
  // le passage ou le portillon du personnel seulement, sinon { ok: false, code: 'wrong_side' } ; téléphone → { open: 'call', id } s'il sonne, sinon
  // { ok: false, code: 'silent' } ; client qui lève la main → { open: 'decision', id } ; machine ou client → { open: 'item' | 'person', id }.
  // opts.persons : [{ id, x, z }] positions affichées des clients (celles que la visée a utilisées). Une action déjà faite
  // reste mesurée à son point : rejouée à portée elle est sans effet, de loin elle est refusée.
  // PC sans courant → { ok: false, code: 'no_power' } ; carnet → { open: 'notebook' } ; bonnet du lendemain → { open: 'cap' }.
  // Carton de la réserve, ou banc du chariot → { open: 'take', id, take: { uid | itemId, def } } (à passer à la pose en main) ; banc sans son kit → 'no_kit'.
  // Zone à nettoyer → { open: 'renov', id } ; machine sale → { open: 'wipe', id }, ou { ok: false, code, message } si elle est prise.
  interactAt(targetId, playerPos, { persons = null } = {}) {
    if (!finitePos(playerPos)) return badPosition();
    const t = findTarget(this.state, targetId, { persons: this.personsSeen(playerPos, persons), cap: !this.capTaken, parcels: this.parcels() }) ?? actionTarget(this.state, targetId);
    if (!t) return { ok: false, code: 'unknown', message: 'Rien à faire ici.' };
    const eye = { x: playerPos.x, y: playerPos.y ?? PLAYER.eyeHeight, z: playerPos.z };
    if (targetDistance(t, eye) > (t.reach ?? REACH) + REACH_MARGIN) return { ok: false, code: 'too_far', message: 'C’est trop loin : approche-toi.' };
    if (t.kind === 'action') return this.interact(targetId);
    return (t.kind === 'item' ? this.wipeAt(targetId) : null) ?? openTarget(this.state, t, playerPos);
  }
  // Machine visée : le chiffon, le refus qui dit d'attendre, ou null (propre, ou rien à y essuyer : sa fiche s'ouvre comme avant).
  wipeAt(itemId) {
    const w = this.wipe(itemId); if (w.ok) return { ok: true, message: '', open: 'wipe', id: itemId };
    return ['clean', 'unknown'].includes(w.code) ? null : { ok: false, code: w.code, message: w.message };
  }
  // PC du bureau, lecture : { ok, open: 'pc' } ou { ok: false, code: 'no_power', message }. À lire avant toute ouverture, vue plan comprise.
  pcAccess() { return pcAccess(this.state); }
  // Bonnet du lendemain : se voit-il, et le ramasser { ok }. Rien n'est écrit dans la partie ; ensuite il ne se vise plus.
  capShown() { return !this.capTaken && capOnMat(this.state); }
  pickUpCap() { const ok = this.capShown(); if (ok) this.capTaken = true; return { ok }; }
  // Pièce du personnel où se tient le joueur : 'passage' | 'office' | 'reserve' | null.
  roomAt(pos) { return roomAt(pos); }
  // Côté personnel du comptoir (passage ou portillon) : là seulement on sert (D4).
  behindCounter(pos) { return behindCounterAt(pos); }
  // Touche T : décrocher est possible depuis le bureau ou à moins de 2,5 m du téléphone (booléen, pour l'invite).
  canPickUpPhone(pos) { return canPickUpPhone(pos); }
  // Touche T : { open: 'call', id } ; ailleurs { code: 'not_here', « Le téléphone sonne au bureau. » } ; rien ne sonne : 'silent'.
  pickUpPhone(pos) { return pickUpPhone(this.state, pos); }
  events() { return drainEvents(this.state); }
  cashCheck() { return cashFromLedger(this.state) === this.state.cashCents; }

  // Avance de test déterministe : réservée au développement (jamais proposée sans le drapeau dev). onSync : voir devFastForward.
  devSkipTo(day, { onSync = null } = {}) {
    if (!this.dev) return DEV_ONLY;
    return this.run(() => devFastForward(this.state, day, { onSync }));
  }
}

export { DEFS, at, devFastForward };
