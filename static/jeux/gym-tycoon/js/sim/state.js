// État du club, caisse en centimes et registre, achats, pose. Tout est JSON : la sauvegarde sérialise cet objet tel quel.
import { LOT1 } from '../data/lot1.js';
import { STAFF } from '../data/staff.js';
import { TERRAIN } from '../data/terrain.js';
import { CFG, at } from '../data/config.js';
import { DEFS, OFFERS, DEMO_OFFER, isDemo } from '../data/catalog.js';
import { ZONE_IDS } from '../data/renov.js';
import { NEED_STAND_IN } from '../data/people.js';
import { GIFTS } from '../data/reputation.js';
import { validatePlacement } from './geometry.js';
import { ID_PREFIX } from './ids.js';
import { followTints } from './decor.js';

// Version du contrat de sauvegarde (docs/jeux/etat-v2.md). Une sauvegarde plus ancienne passe par sim/migrate.js.
export const SAVE_VERSION = 2;
export const PENDING_MAX = 200;           // file transitoire des évènements à afficher : bornée, jamais sauvegardée
export const freshSeq = () => Object.fromEntries(Object.keys(ID_PREFIX).map((k) => [k, 1]));
// Blocs facultatifs de la v2 (§3 du contrat) : leur valeur dans une partie d'avant. renov null : salle déjà propre.
export const OPTIONAL_BLOCKS = Object.freeze({ renov: null, parcels: [], body: null, hero: null });
export const optionalBlocks = () => JSON.parse(JSON.stringify(OPTIONAL_BLOCKS));
// Salle abandonnée d'une partie neuve : toutes les zones à 0 % (data/renov.js, règles dans sim/cleaning.js).
export const freshRenov = () => ({ v: 1, zones: Object.fromEntries(ZONE_IDS.map((id) => [id, 0])) });

export function createState({ seed = 1812, clubName = 'Les Forges' } = {}) {
  const s = {
    v: SAVE_VERSION, seed, rng: seed >>> 0,
    day: 1, t: CFG.open.preopenStart, phase: 'preopen',     // preopen | open | closing | closed
    clubName, cashCents: 0, ledger: [],
    items: [{ id: 'i1', def: 'bench', stored: true, serviceable: false, x: 0, z: 0, rot: 0, level: 1, wear: 0, dirt: 0, status: 'ok' }],
    inventory: [], orders: [], nextUid: 1,
    people: {}, contracts: {}, visitors: {}, visits: {}, promises: {}, thoughts: [], reviews: [], calls: [], messes: [],
    queue: [], reservations: [], dayStats: {}, closedDays: [],
    quests: { done: {}, active: [], flags: {} }, flags: { guided: true }, scenario: {},
    eventsLog: [], eventSeq: 1, paint: { color: '#ff6a13', name: '' },
    nextDueDay: null, activeMembers: 0, objective: 'Récupérer le banc dans la réserve.', ledgerSeq: 1,
    seq: freshSeq(), ...optionalBlocks(), renov: freshRenov(),
  };
  addEntry(s, { type: 'opening_float', cents: CFG.startCash, ref: 'fund' });
  return s;
}

// Rechargement : le JSON ne conserve pas les références partagées, on relie donc les visiteurs présents à leur visite.
export function loadState(json) {
  const s = typeof json === 'string' ? JSON.parse(json) : json;
  for (const id of Object.keys(s.visitors ?? {})) { if (s.visits[id]) s.visitors[id] = s.visits[id]; else delete s.visitors[id]; }
  return s;
}

// --- Registre de caisse ----------------------------------------------------------
// Toute variation de caisse a une écriture : identifiant unique, motif, journée. Rejouer la même écriture ne fait rien.
export function addEntry(state, { type, cents, ref = '', period = null, note = '', def = null }) {
  const id = `${type}:${ref}${period === null ? '' : `:${period}`}${['fixed_costs', 'consumables', 'close', 'vending', 'salary', 'goal'].includes(type) ? `:d${state.day}` : ''}`;
  if (state.ledger.some((e) => e.id === id) || state.books?.once.includes(id)) return null;
  const e = { id, type, ref, period, day: state.day, t: Math.round(state.t), cents, note, ...(def ? { def } : {}) };
  state.ledger.push(e);
  state.cashCents += cents;
  return e;
}
export const cashFromLedger = (state) => state.ledger.reduce((a, e) => a + e.cents, state.books?.cents ?? 0);      // mois clos : sim/books.js

// --- Évènements nommés ----------------------------------------------------------
// Chaque évènement : identifiant unique, heure simulée, entités concernées, cause. Les quêtes écoutent les évènements confirmés.
// La file `pendingEvents` est une propriété non énumérable : aucune sérialisation JSON ne peut l'écrire dans une sauvegarde.
function pendingQueue(state) {
  const d = Object.getOwnPropertyDescriptor(state, 'pendingEvents');
  if (!d || d.enumerable) Object.defineProperty(state, 'pendingEvents', { value: Array.isArray(d?.value) ? d.value : [], writable: true, enumerable: false, configurable: true });
  return state.pendingEvents;
}
export function emit(state, type, data = {}) {
  const ev = { id: state.eventSeq++, type, day: state.day, t: Math.round(state.t), ...data };
  state.eventsLog.push(ev);
  if (state.eventsLog.length > 400) state.eventsLog.splice(0, state.eventsLog.length - 400);
  const queue = pendingQueue(state);
  queue.push(ev);
  if (queue.length > PENDING_MAX) queue.splice(0, queue.length - PENDING_MAX);
  return ev;
}
// Évènement à montrer seulement (réputation, corps) : dans la file, jamais au journal, et sans prendre de numéro. eventSeq choisit le texte des avis :
// une série de plus ne doit rien changer à la partie des clients.
export function announce(state, type, data = {}) { const ev = { id: null, type, day: state.day, t: Math.round(state.t), ...data }; const queue = pendingQueue(state); queue.push(ev); if (queue.length > PENDING_MAX) queue.splice(0, queue.length - PENDING_MAX); return ev; }
export function drainEvents(state) { const e = pendingQueue(state); state.pendingEvents = []; return e; }

// --- Achats -----------------------------------------------------------------
const uid = (state, p) => `${p}${state.nextUid++}`;
export function availableOffers(state) {
  return Object.values(OFFERS).filter((o) => !o.hidden && (!o.lot1 || LOT1.on) && (o.tutorial ? state.quests.flags.tutorialShop === o.id || state.quests.flags.tutorialShop === 'all' : state.flags.catalogOpen));
}

// Lots de la réouverture : un seul au départ. Une fois la salle ouverte, vélo et kettlebells s'achètent et se rachètent ; les haltères y ont déjà leur offre.
function lotBlock(state, offer) {
  if (!state.scenario.lot) return null;
  if (!offer.repeat) return state.scenario.lot === offer.id ? 'Déjà acheté.' : 'Prends plutôt le lot d’haltères du catalogue.';
  return state.flags.catalogOpen || state.day > 1 ? null : 'Un seul lot avant la réouverture. Les autres arrivent juste après.';
}

// Offre du début déjà prise : null si elle s'achète, sinon la raison. Celle qui se rachète attend la fin des achats de la réouverture : l'argent
// des WC ne part pas en casiers.
export function tutorialBlock(state, offer) {
  if (offer.lot) return lotBlock(state, offer);
  if (!offer.tutorial || offer.id === 'bench_kit' || !state.scenario[`bought_${offer.id}`]) return null;
  if (!offer.repeat) return 'Déjà acheté.';
  if (!state.scenario.bought_wc_kit) return 'Remets d’abord les WC en service.';
  return offer.id === 'wc_kit' && state.day < 2 ? 'Une cabine de plus : dès demain.' : null;      // le premier soir, la fuite se joue avec une seule cabine
}

export function buyOffer(state, offerId, { requestId = null } = {}) {
  const offer = OFFERS[offerId];
  if (!offer || (offer.lot1 && !LOT1.on) || (offer.staff && !STAFF.on) || (offer.terrain && !TERRAIN.on)) return { ok: false, message: 'Offre inconnue.' };
  const rid = requestId ?? `p${(state.purchaseSeq = (state.purchaseSeq ?? 0) + 1)}`;
  if (state.ledger.some((e) => e.id === `purchase:${rid}`)) return { ok: true, duplicate: true };   // même demande : jamais payée deux fois
  const allowed = offer.tutorial ? (state.quests.flags.tutorialShop === offerId || state.quests.flags.tutorialShop === 'all') : state.flags.catalogOpen;
  if (!allowed) return { ok: false, message: 'Cette offre n’est pas encore disponible.' };
  if (offer.demo) {
    if (state.scenario.demoUsed) return { ok: false, message: 'La démonstration fournisseur n’est offerte qu’une fois par partie.' };
    if (state.cashCents >= 16000) return { ok: false, message: 'La démonstration n’est proposée que si la caisse ne permet pas d’acheter un tapis.' };
    state.scenario.demoUsed = true;
  }
  const already = tutorialBlock(state, offer); if (already) return { ok: false, message: already };
  if (offerId === 'bench_kit' && !state.items.some((i) => i.def === 'bench' && !i.serviceable)) return { ok: false, message: 'Aucun châssis de banc à remettre en service.' };
  if (state.cashCents < offer.priceCents) return { ok: false, message: 'Caisse insuffisante.', short: offer.priceCents - state.cashCents };
  if (offer.priceCents > 0) addEntry(state, { type: 'purchase', cents: -offer.priceCents, ref: rid, note: offer.name }); else state.ledger.push({ id: `purchase:${rid}`, type: 'purchase', ref: rid, period: null, day: state.day, t: Math.round(state.t), cents: 0, note: offer.name });
  state.ledger[state.ledger.length - 1].offer = offerId;
  if (offer.lot) state.scenario.lot ??= offerId;      // le lot choisi à la réouverture reste celui des missions
  if (offer.tutorial) state.scenario[`bought_${offerId}`] = true;
  if (offerId === 'bench_kit') state.items.find((i) => i.def === 'bench' && !i.serviceable).serviceable = true;
  for (const def of offer.delivers) {
    if ((offer.delay ?? 0) > 0) state.orders.push({ uid: uid(state, 'o'), def, offer: offerId, deliverDay: state.day + offer.delay });
    else state.inventory.push({ uid: uid(state, 'inv'), def, offer: offerId, demo: offerId === DEMO_OFFER });
  }
  emit(state, 'ItemPurchased', { offer: offerId, cents: offer.priceCents });
  return { ok: true, offer };
}

// Machine offerte (cadeau de la frise, sim/reputation.js) : une écriture à 0 €, une seule fois par cadeau, et un carton dans la réserve. Le serveur
// la compte comme une livraison (docs/jeux/etat-v2.md §4 règle 21).
export function giveItem(state, { ref, def, note }) {
  if (!addEntry(state, { type: 'gift', cents: 0, ref, note, def })) return false;
  state.inventory.push({ uid: uid(state, 'inv'), def, offer: null, demo: false }); return true;
}

// Livraisons du lendemain : appelées à l'ouverture de la journée.
export function deliverOrders(state) {
  const due = state.orders.filter((o) => o.deliverDay <= state.day);
  state.orders = state.orders.filter((o) => o.deliverDay > state.day);
  for (const o of due) state.inventory.push({ uid: uid(state, 'inv'), def: o.def, offer: o.offer });
  return due.length;
}

// --- Pose ---------------------------------------------------------------------
// Aucun prélèvement au survol ni à l'annulation : l'achat est fait AVANT, la pose ne coûte rien, annuler rend l'objet au stock exactement une fois.
// Position finie et rotation entière de 0 à 3 (contrat etat-v2 §4 règle 12) ; la salle elle-même est vérifiée par validatePlacement.
const validPose = (x, z, rot) => Number.isFinite(x) && Number.isFinite(z) && Number.isInteger(rot) && rot >= 0 && rot <= 3;

export function placeItem(state, { uid: invUid = null, itemId = null, x, z, rot }) {
  if (!validPose(x, z, rot)) return { ok: false, message: 'Position ou orientation invalide.' };
  let item = null; let inv = null;
  if (itemId) {
    item = state.items.find((i) => i.id === itemId);
    if (!item) return { ok: false, message: 'Objet introuvable.' };
    if (item.def === 'bench' && !item.serviceable) return { ok: false, message: 'Il faut d’abord le kit de remise en service.' };
    const held = item.stored ? null : moveBlock(state, itemId); if (held) return { ok: false, ...held };
  } else {
    inv = state.inventory.find((i) => i.uid === invUid);
    if (!inv) return { ok: false, message: 'Cet objet n’est plus en stock.' };
  }
  const defId = item ? item.def : inv.def;
  const check = validatePlacement(state, defId, x, z, rot, item?.id ?? null);
  if (!check.ok) return check;
  if (inv) {
    state.inventory = state.inventory.filter((i) => i.uid !== invUid);
    item = { id: uid(state, 'i'), def: defId, stored: false, serviceable: true, x, z, rot, level: 1, wear: 0, dirt: DEFS[defId].comfort ? 0 : defId === 'wc' && !(state.quests.flags.cleanWc && state.quests.flags.cleanSink) ? 0.85 : 0.05, status: 'ok', offer: inv.offer, water: defId !== 'wc' || Boolean(state.quests.flags.water), demo: isDemo(inv) };
    state.items.push(item); followTints(state, invUid, item.id);
  } else {
    Object.assign(item, { x, z, rot, stored: false });
  }
  state.layoutVersion = (state.layoutVersion ?? 0) + 1;
  emit(state, 'ItemPlaced', { item: item.id, def: item.def });
  return { ok: true, item, check };
}

// Une machine est occupée tant qu'un visiteur s'en sert (état « use » écrit par la simulation des visites).
const inUse = (state, itemId) => Object.values(state.visitors ?? {}).some((v) => v.stationId === itemId && v.state === 'use');

// Ce qui empêche de déplacer une machine posée : { code: 'busy' | 'claimed' | 'reserved' | 'unknown', message }, ou null si elle est libre. Une machine
// vers laquelle quelqu'un marche ne bouge pas non plus : il s'installerait dans le vide.
const CHANGING = Object.freeze(['to_locker', 'dressing', 'to_locker_back']);
export function moveBlock(state, itemId) {
  const it = state.items.find((i) => i.id === itemId); const all = Object.values(state.visitors ?? {}); const block = (code, message) => Object.freeze({ code, message });
  if (!it || it.stored) return block('unknown', 'Rien à déplacer ici.');
  if (inUse(state, itemId)) return block('busy', 'Quelqu’un s’en sert : attends la fin de sa séance.');
  if (all.some((v) => v.lockerId === itemId && CHANGING.includes(v.state))) return block('busy', 'Quelqu’un est devant son casier : attends un instant.');
  if (all.some((v) => v.stationId === itemId) || (it.queue ?? []).length) return block('claimed', 'Quelqu’un vient s’en servir : attends la fin de sa séance.');
  if ((state.reservations ?? []).some((r) => r.itemId === itemId && r.until > state.t)) return block('reserved', 'Elle est réservée : attends la fin de la réservation.');
  return null;
}

export function pickUpItem(state, itemId) {
  const it = state.items.find((i) => i.id === itemId);
  if (!it || it.stored) return { ok: false, message: 'Rien à ranger.' };
  if (inUse(state, itemId)) return { ok: false, message: 'Quelqu’un s’en sert.' };
  if (it.def === 'bench' && it.id === 'i1') { it.stored = true; } else {
    state.items = state.items.filter((i) => i.id !== itemId);
    const box = { uid: uid(state, 'inv'), def: it.def, offer: it.offer, demo: isDemo(it) }; state.inventory.push(box); followTints(state, itemId, box.uid);   // la démonstration reste une démonstration
  }
  state.layoutVersion = (state.layoutVersion ?? 0) + 1;
  return { ok: true };
}

// Revente : toujours inférieure au prix payé pour les lots de départ (les valeurs sont dans DEFS).
// L'écriture porte sur l'objet vendu lui-même (référence = son identifiant, unique) et nomme sa référence catalogue (def).
// Une machine offerte par le quartier (giveItem : offer null) se range, mais ne se revend pas : le serveur tient la même règle.
const GIFT_DEFS = new Set(GIFTS.flatMap((g) => g.def ?? []));
export const isGift = (it) => it.offer === null && GIFT_DEFS.has(it.def);
export function sellItem(state, itemId) {
  const it = state.items.find((i) => i.id === itemId);
  if (!it || !DEFS[it.def] || it.stored) return { ok: false, message: 'Rien à revendre ici.' };
  if (isDemo(it)) return { ok: false, message: 'La démonstration fournisseur ne se revend pas : elle est reprise à la clôture.' };
  if (isGift(it)) return { ok: false, message: 'C’est un cadeau du quartier : il ne se revend pas. Tu peux le ranger.' };
  if (inUse(state, itemId)) return { ok: false, message: 'Quelqu’un s’en sert.' };
  const cents = DEFS[it.def].resale ?? 0;
  const entry = addEntry(state, { type: 'resale', cents, ref: it.id, note: DEFS[it.def].name, def: it.def });
  if (!entry) return { ok: false, message: 'Cet objet a déjà été revendu.' };
  state.items = state.items.filter((i) => i.id !== itemId); followTints(state, itemId);
  state.layoutVersion = (state.layoutVersion ?? 0) + 1;
  emit(state, 'ItemSold', { item: it.id, def: it.def, cents });
  return { ok: true, cents };
}

// Démonstration fournisseur : reprise à la clôture de son jour d'achat (contrat etat-v2 §4 règle 15, appelée par nextDay).
const DEMO_LISTS = Object.freeze(['items', 'inventory', 'orders']);
export function returnDemo(state) {
  let n = 0;
  for (const k of DEMO_LISTS) { const kept = (state[k] ?? []).filter((o) => !isDemo(o)); n += (state[k] ?? []).length - kept.length; if (state[k]) state[k] = kept; }
  if (n) state.layoutVersion = (state.layoutVersion ?? 0) + 1;
  return n;
}
// Anciennes sauvegardes : un tapis de démonstration rangé avant le correctif n'a pas le drapeau demo, seule son offre le désigne.
// Au chargement, il le reprend (offre treadmill_demo ⇒ demo: true). S'il a survécu à sa clôture (aucun achat treadmill_demo
// aujourd'hui), il est repris tout de suite : le serveur ne l'admet que le jour de l'achat (règle 15).
export function normalizeDemo(state) {
  for (const k of DEMO_LISTS) for (const o of state[k] ?? []) if (isDemo(o) && o.demo !== true) o.demo = true;
  const boughtToday = (state.ledger ?? []).some((e) => e.type === 'purchase' && e.offer === DEMO_OFFER && e.day === state.day);
  return boughtToday ? 0 : returnDemo(state);
}

// Anciennes parties : un besoin retiré des profils (le rameur, absent du catalogue) devient son remplaçant (data/people.js). Sans
// cela, ces clients chercheraient à chaque visite un poste que personne ne peut acheter.
export function replaceOldNeeds(state) {
  const old = (s) => NEED_STAND_IN[s.need] && !(LOT1.on && s.alts);      // lot 1 : l'envie d'un rameur (sim/wishes.js) se reconnaît à ses solutions de rechange, elle reste
  for (const p of Object.values(state.people ?? {})) if (p.steps?.some(old)) p.steps = p.steps.map((s) => (old(s) ? { ...NEED_STAND_IN[s.need] } : s));
}

// Pannes : une partie les active par state.flags.breakdowns, sinon la valeur par défaut CFG.breakdowns (désactivées tant
// qu'aucune interface ne permet de réparer).
export const breakdownsEnabled = (state) => Boolean(state.flags?.breakdowns ?? CFG.breakdowns);

// Sans pannes, une machine restée en panne dans une ancienne sauvegarde ne pourrait plus jamais servir : on la remet en service.
export function repairWithoutBreakdowns(state) {
  if (breakdownsEnabled(state)) return [];
  return state.items.filter((it) => it.status === 'broken').map((it) => repairItem(state, it.id)).filter((r) => r.ok);
}

// Réparation d'une machine en panne : gratuite pour l'instant (une révision payante demanderait un type d'écriture au contrat).
export function repairItem(state, itemId) {
  const it = state.items.find((i) => i.id === itemId);
  if (!it || it.stored) return { ok: false, message: 'Machine introuvable.' };
  if (it.status !== 'broken') return { ok: false, message: 'Cette machine fonctionne.' };
  it.status = 'ok'; it.wear = 0;
  emit(state, 'ItemRepaired', { item: it.id, def: it.def });
  return { ok: true, message: `${DEFS[it.def]?.name ?? 'Machine'} : réparation faite.` };
}
