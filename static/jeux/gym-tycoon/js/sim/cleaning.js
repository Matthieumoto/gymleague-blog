// Nettoyage, règles pures sur l'état (J3a). Deux choses se nettoient :
// - les zones de la salle abandonnée (data/renov.js), dans le bloc renov de la sauvegarde ; renov null : salle déjà propre (parties d'avant) ;
// - les machines du quotidien, pièce par pièce (data/pieces.js), par leur saleté it.dirt, qui existait déjà et compte dans la satisfaction.
// Aucun tirage au hasard, aucun argent, aucune statistique : la propreté des zones n'entre dans aucun calcul.
import { ZONES, ZONE_BY_ID, ZONE_DONE, isBinary, DIRT_CLEAN, RENOV_TEXT } from '../data/renov.js';
import { PIECES } from '../data/pieces.js';
import { reservedAgainst } from './stations.js';

const CLEAN = 100;
const done = (more = {}) => ({ ok: true, message: '', ...more });
const refuse = (code, more = {}) => ({ ok: false, code, message: RENOV_TEXT[code], ...more });

// --- Zones -----------------------------------------------------------------------------------------------------------------
export const zonePercent = (state, id) => (state.renov ? state.renov.zones[id] ?? 0 : CLEAN);
// Zones qui restent à nettoyer, dans l'ordre de la liste ; kind : 'sheet', 'web', 'glass' ou 'floor', toutes sinon.
export const zonesLeft = (state, kind = null) => (state.renov ? ZONES.filter((z) => (!kind || z.kind === kind) && zonePercent(state, z.id) < CLEAN) : []);
export const roomIsClean = (state) => zonesLeft(state).length === 0;

// Pourcentage retenu : entier arrondi vers le bas, 100 dès le seuil ; un drap ou une toile ne compte qu'une fois fini.
function keptPercent(zone, percent) {
  const p = Math.floor(Math.min(CLEAN, Math.max(0, percent)));
  if (p >= (isBinary(zone) ? CLEAN : ZONE_DONE)) return CLEAN;
  return isBinary(zone) ? 0 : p;
}
// Un geste terminé sur une zone. Un pourcentage plus bas que l'actuel est accepté sans effet : une zone ne se resalit jamais.
export function cleanZone(state, id, percent) {
  const zone = Object.hasOwn(ZONE_BY_ID, id ?? '') ? ZONE_BY_ID[id] : null;
  if (!zone || !Number.isFinite(percent)) return refuse('unknown');
  if (!state.renov) return refuse('none', { percent: CLEAN });
  const was = zonePercent(state, id); if (was >= CLEAN) return refuse('clean', { percent: CLEAN });
  const next = Math.max(was, keptPercent(zone, percent)); state.renov.zones[id] = next;
  return done({ percent: next, done: next === CLEAN, left: zonesLeft(state).length });
}
// Tout d'un coup, par la même règle (avances de test et de développement). N'essuie aucune machine.
export function cleanEverything(state) { for (const z of zonesLeft(state)) cleanZone(state, z.id, CLEAN); }

// --- Machines du quotidien --------------------------------------------------------------------------------------------------
// Travail commencé (session) : { base (saleté au premier geste), done: [pièces finies], dirt (saleté laissée) }. Gardé en mémoire par la
// façade, jamais sauvegardé. Il vaut tant que la saleté n'a pas bougé : une machine utilisée depuis repart avec toutes ses pièces à faire.
const SAME_DIRT = 1e-6;
const DIRT_DIGITS = 1e4;
const live = (it, session) => (session && Math.abs(session.dirt - it.dirt) < SAME_DIRT ? session : null);
// Client devant ses casiers : il se change, ou reprend ses affaires. En route vers eux, il les réserve sans arrêter un geste commencé.
const AT_LOCKERS = Object.freeze(['dressing', 'to_locker_back']);
const lockersBusy = (state, it, going) => Object.values(state.visitors).some((v) => v.lockerId === it.id && (AT_LOCKERS.includes(v.state) || (!going && v.state === 'to_locker')));

// Pourquoi on ne peut pas essuyer maintenant (code de RENOV_TEXT), ou null. going : geste commencé, seul un client qui s'installe l'arrête.
function wipeBlock(state, it, going) {
  if (it.def === 'wc') {
    if (it.closed || it.leak) return 'closed';
    const F = state.quests.flags; return F.cleanWc && F.cleanSink ? null : 'first_water';      // l'étape « Nettoie les WC » passe d'abord
  }
  if (it.def === 'lockers') return lockersBusy(state, it, going) ? 'busy' : null;
  if (it.occ) return 'busy';
  return !going && ((it.queue ?? []).length > 0 || reservedAgainst(state, it, null)) ? 'reserved' : null;
}
const piecesOf = (it) => (it && Object.hasOwn(PIECES, it.def) ? PIECES[it.def] : null);
const posed = (state, itemId) => state.items.find((i) => i.id === itemId && !i.stored) ?? null;

// Ce qu'il y a à faire sur une machine, lecture pure : { ok, code, message, dirt, shown, tool, pieces: [{ id, name, sec, part, done }], next }.
// shown : saleté à montrer sur les pièces qui restent. next : pièce conseillée. Propre : la réponse est la même, occupée ou non.
export function wipeView(state, itemId, session = null, { going = false } = {}) {
  const it = posed(state, itemId); const spec = piecesOf(it); if (!spec) return refuse('unknown');
  const work = live(it, session); const total = spec.pieces.reduce((a, p) => a + p.sec, 0);
  const pieces = spec.pieces.map((p) => ({ id: p.id, name: p.name, sec: p.sec, part: p.sec / total, done: Boolean(work?.done.includes(p.id)) }));
  const view = { dirt: it.dirt, shown: work?.base ?? it.dirt, tool: spec.tool, pieces, next: pieces.find((p) => !p.done)?.id ?? null };
  if (!work && it.dirt < DIRT_CLEAN) return refuse('clean', { ...view, next: null });
  const code = wipeBlock(state, it, going);
  return code ? refuse(code, view) : done(view);
}
// Une pièce finie : elle retire sa part de la saleté de départ, la dernière met la machine à 0. Renvoie { result, session }.
export function wipePiece(state, itemId, pieceId, session = null) {
  const view = wipeView(state, itemId, session, { going: true }); if (!view.ok) return { result: view, session };
  const piece = view.pieces.find((p) => p.id === pieceId); if (!piece) return { result: refuse('unknown'), session };
  const rest = view.pieces.filter((p) => !p.done && p !== piece).length;
  if (piece.done) return { result: done({ dirt: view.dirt, done: false, left: rest, noop: true }), session };
  const it = posed(state, itemId);
  it.dirt = rest ? Math.round(Math.max(0, it.dirt - view.shown * piece.part) * DIRT_DIGITS) / DIRT_DIGITS : 0;
  const finished = [...view.pieces.filter((p) => p.done).map((p) => p.id), pieceId];
  return { result: done({ dirt: it.dirt, done: !rest, left: rest }), session: rest ? { base: view.shown, done: finished, dirt: it.dirt } : null };
}
