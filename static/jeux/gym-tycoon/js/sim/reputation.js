// La réputation de la salle (bloc longue de la sauvegarde) : elle ne baisse jamais, ne s'achète pas, ne touche jamais la caisse. Quatre voies : les
// séances finies par les clients, les bons avis, une salle propre à la clôture, et le héros. Règles pures : aucun tirage dans state.rng, aucun
// évènement au journal de la partie (eventSeq choisit le texte des avis). Une partie menée sans la façade n'a pas de bloc longue : rien ne se passe.
import { CFG } from '../data/config.js';
import { CURIOUS, FRISE, POINTS, SOURCES, SOURCE_TEXT, CATCH_UP, GIFTS, giftOf, WALL_NAMES, SEEN_IDS, BODY_STEPS, REP_TEXT } from '../data/reputation.js';
import { fmt } from '../data/texts.js';
import { announce, giveItem } from './state.js';
import { freshBody, stepOf, lookOf, START_LOOK, fatigueOf, bodyView } from './body.js';
import { roomIsClean } from './cleaning.js';
import { hashOf } from './rng.js';
import { curiousAt, curiousToday } from './curious.js';

const F = Object.freeze;
export const LONGUE_VERSION = 1;
export const TOP = FRISE.length;
const zeros = () => Object.fromEntries(SOURCES.map((k) => [k, 0]));
const salleOf = (state) => state.longue?.salle ?? null;

export const pointsOf = (salle) => SOURCES.reduce((a, k) => a + salle[k], 0);
export const levelOf = (points) => FRISE.filter((p) => points >= p).length;

// finies, avis, propre, heros : points par voie ; frise : niveau dont les cadeaux sont donnés ; mur : rangs des prénoms peints (WALL_NAMES) ;
// depuis : jour où la réputation est entrée dans la partie ; soir : les points au matin, et les séries juste faites devant des clients aujourd'hui.
export const freshLongue = (day = 1, finies = 0) => ({ v: LONGUE_VERSION, salle: { depuis: day, ...zeros(), finies, frise: 0, mur: [], soir: { jour: day, ...zeros(), finies, devant: 0 } }, perso: { vus: [] } });
export const paidVisits = (state) => (state.books?.visits ?? [0, 0]).reduce((a, n) => a + n, 0) + Math.round(state.ledger.reduce((a, e) => a - (e.type === 'consumables' ? e.cents : 0), 0) / CFG.visitCost);

// Partie neuve ou commencée avant ce chantier : le corps au départ, la réputation calculée une fois sur les visites déjà payées. Renvoie vrai si
// quelque chose a été ajouté. Refait sans effet.
export function ensureProgress(state) {
  let added = false;
  if (!state.body) { state.body = freshBody(state.day); added = true; }
  if (!state.longue) { state.longue = freshLongue(state.day, Math.floor(paidVisits(state) * CATCH_UP)); added = true; }
  return added;
}

// --- Niveaux et cadeaux ----------------------------------------------------------------------------------------------------
// Une partie d'avant reçoit ses cadeaux le lendemain matin, en une fois ; ensuite, chacun arrive au moment où le niveau est gagné.
const waitsMorning = (salle, day) => salle.depuis > 1 && day === salle.depuis;

// Prénom à peindre : la personne qui vient de finir, sinon un abonné, le plus ancien d'abord, sinon quelqu'un venu, sinon un prénom de la liste.
function nameFor(state, mur, personId) {
  const taken = new Set(mur); const rank = (p) => (p ? WALL_NAMES.indexOf(p.name) : -1); const free = (i) => i >= 0 && !taken.has(i);
  const members = Object.values(state.contracts).filter((c) => c.status !== 'ended').sort((a, b) => a.startDay - b.startDay).map((c) => state.people[c.personId]);
  const known = [state.people[personId], ...members, ...Object.values(state.people).filter((p) => p.lastVisitDay)].map(rank).find(free);
  if (known !== undefined) return known;
  const from = hashOf(state.seed, 'mur', mur.length) % WALL_NAMES.length;
  return WALL_NAMES.map((_, k) => (from + k) % WALL_NAMES.length).find(free) ?? null;
}
// Un cadeau de plus : le prénom entre au mur, la machine arrive en carton. Renvoie ce que l'écran montre ; crowd : ce niveau amène aussi un curieux.
function give(state, n, personId) {
  const salle = salleOf(state); const gift = giftOf(n); let name = '';
  if (gift.kind === 'prenom') { const i = nameFor(state, salle.mur, personId); if (i !== null) { salle.mur = [...salle.mur, i]; name = WALL_NAMES[i]; } }
  if (gift.def) giveItem(state, { ref: `n${n}`, def: gift.def, note: gift.title });
  salle.frise = n;
  return F({ ...gift, name, crowd: CURIOUS.levels.includes(n), text: fmt(gift.text, { prenom: name }) });
}
function settle(state, personId = null) {
  const salle = salleOf(state); const level = levelOf(pointsOf(salle)); if (waitsMorning(salle, state.day) || level <= salle.frise) return [];
  const from = salle.frise; const gifts = []; while (salle.frise < level) gifts.push(give(state, salle.frise + 1, personId));
  return gifts.map((g, i) => ({ g, level: from + i + 1 }));
}

// Des points de plus par une voie. personId : le client qui vient de finir. Renvoie les niveaux gagnés.
export function gain(state, source, n, { personId = null } = {}) {
  const salle = salleOf(state); if (!salle || !(n > 0)) return [];
  salle[source] += n; const points = pointsOf(salle);
  announce(state, 'ReputationGained', { source, n, points, person: personId });
  const won = settle(state, personId);
  for (const { g, level } of won) announce(state, 'ReputationLevel', { level, gift: g });
  return won.map((w) => w.level);
}

// --- Les quatre voies --------------------------------------------------------------------------------------------------------
// Visite close : une séance est finie quand aucun exercice n'a manqué, remplacements compris (appelée par closeVisit, visiteur entré).
export function visitFinished(state, visit) {
  if (visit.steps.length && visit.steps.every((s) => s.status === 'done' || s.status === 'alt')) gain(state, 'finies', POINTS.finies, { personId: visit.personId });
}
const DIRTY = (it) => !it.stored && (it.dirt > POINTS.dirt || it.leak);
export const kept = (state) => roomIsClean(state) && state.items.some((it) => !it.stored) && !state.items.some(DIRTY);
// Machines encore à essuyer pour que la clôture compte comme une salle propre ; dit avant, jamais reproché après. null : rien à dire.
function tidyText(state) {
  const n = roomIsClean(state) ? state.items.filter(DIRTY).length : 0; return n && !state.closedDays.includes(state.day) ? fmt(n > 1 ? REP_TEXT.tidy : REP_TEXT.tidyOne, { n, p: POINTS.propre }) : null;
}
// Clôture : une salle tenue propre.
export function eveningClosed(state) { if (kept(state)) gain(state, 'propre', POINTS.propre); }
// Matin : le compte du soir repart, puis les bons avis de la veille, puis les cadeaux qui attendaient.
export function morning(state, day) {
  const salle = salleOf(state); if (!salle) return;
  const catchUp = salle.depuis > 1 && day === salle.depuis; const from = salle.frise;
  salle.soir = { jour: state.day, ...Object.fromEntries(SOURCES.map((k) => [k, salle[k]])), devant: 0 };
  const good = Math.min(POINTS.reviews, state.reviews.filter((r) => r.forDay === day && (r.rating ?? 0) >= POINTS.stars).length) * POINTS.avis;
  if (!catchUp) { gain(state, 'avis', good); return; }
  salle.avis += good; const won = settle(state); if (!won.length) return;
  announce(state, 'ReputationCatchUp', { from, level: salle.frise, gifts: F(won.map((w) => w.g)), text: fmt(REP_TEXT.catchUp, { n: salle.frise }) });
}
// Série du héros : juste, entière et devant des clients, elle compte ; un palier du corps aussi. Renvoie les points gagnés.
export const watchers = (state) => Object.values(state.visitors).filter((v) => !['approach', 'leaving', 'gone'].includes(v.state)).length;
export function heroTrained(state, { clean, step }) {
  const salle = salleOf(state); if (!salle) return 0; const before = salle.heros;
  if (clean && watchers(state) > 0 && salle.soir.devant < POINTS.shows) { salle.soir = { ...salle.soir, devant: salle.soir.devant + 1 }; gain(state, 'heros', POINTS.devant); }
  if (step) { announce(state, 'BodyStep', { palier: step, title: BODY_STEPS[step - 1].title }); gain(state, 'heros', POINTS.palier); }
  return salle.heros - before;
}

// --- Lectures ----------------------------------------------------------------------------------------------------------------
function tonightOf(salle) {
  const lines = SOURCES.map((id) => ({ id, n: salle[id] - salle.soir[id] })).filter((l) => l.n > 0).map((l) => F({ ...l, text: fmt(SOURCE_TEXT[l.id][l.n > 1 ? 1 : 0], { n: l.n }) }));
  const total = lines.reduce((a, l) => a + l.n, 0); const before = pointsOf(salle) - total;
  return F({ total, lines: F(lines), from: levelOf(before), before });
}
// Les curieux, comptés pour de vrai. came : ceux de ce soir ; full : le niveau du matin en promettait plus, il manque une machine ; soon : un niveau
// gagné depuis ce matin en amène dès demain ; next : prochain niveau qui en amène un, ou null. Les avis ne tombent que le matin, avant les arrivées.
function crowdOf(state, salle) {
  const atDawn = waitsMorning(salle, state.day) ? 0 : curiousAt(levelOf(pointsOf({ ...salle.soir, avis: salle.avis }))); const came = curiousToday(state);
  return F({ came, full: Array.isArray(state.schedule) && came < atDawn, soon: curiousAt(salle.frise) > atDawn, next: CURIOUS.levels.find((l) => l > salle.frise) ?? null });
}
export function reputationView(state) {
  const salle = salleOf(state) ?? freshLongue(state.day).salle; const points = pointsOf(salle); const level = levelOf(points); const next = level < TOP ? level + 1 : null;
  const from = level ? FRISE[level - 1] : 0; const to = next ? FRISE[level] : from; const left = to - points; const gift = next && giftOf(next);
  return F({
    level, top: TOP, points, from, to, share: next ? (points - from) / (to - from) : 1, left: next ? left : 0,
    next: next && F({ n: next, kind: gift.kind, title: gift.title, text: fmt(left === 1 ? REP_TEXT.nextOne : REP_TEXT.next, { n: left, gift: gift.title.charAt(0).toLowerCase() + gift.title.slice(1) }) }),
    sources: F(Object.fromEntries(SOURCES.map((k) => [k, salle[k]]))), tonight: tonightOf(salle), waiting: waitsMorning(salle, state.day) && level > salle.frise ? REP_TEXT.morning : null,
    given: salle.frise, objects: F(GIFTS.filter((g) => g.object && g.n <= salle.frise).map((g) => g.object)), wall: F(salle.mur.map((i) => WALL_NAMES[i])), clean: kept(state), tidy: tidyText(state), crowd: crowdOf(state, salle),
  });
}

// Choses déjà montrées une fois. Un identifiant inconnu est refusé ; une photo de palier vaut aussi pour les paliers d'avant.
const PHOTO = /^photo_(\d+)$/;
export const hasSeen = (state, id) => Boolean(state.longue?.perso.vus?.includes(id));
export function markSeen(state, id) {
  if (!state.longue || !SEEN_IDS.includes(id)) return { ok: false };
  const n = Number(PHOTO.exec(id)?.[1] ?? 0); const ids = n ? SEEN_IDS.filter((x) => Number(PHOTO.exec(x)?.[1] ?? Infinity) <= n) : [id];
  state.longue = { ...state.longue, perso: { ...state.longue.perso, vus: [...state.longue.perso.vus, ...ids.filter((x) => !hasSeen(state, x))] } };
  return { ok: true };
}
// Photo d'étape à proposer devant le miroir : le dernier palier atteint, si sa photo n'a pas encore été montrée. null sinon.
export function photoStep(state) {
  const palier = state.body ? stepOf(state.body) : 0; if (!palier || hasSeen(state, `photo_${palier}`)) return null;
  return F({ palier, id: `photo_${palier}`, title: BODY_STEPS[palier - 1].title, before: START_LOOK, now: lookOf(state.body) });
}

// Ce qui se poursuit, trois lignes au plus : la mission, le prochain niveau, le corps.
export function goalsOf(state, objective) {
  const rep = reputationView(state); const body = bodyView(state); const fatigue = fatigueOf(state); const list = [];
  if (objective) list.push({ id: 'mission', title: objective.title, text: objective.text, share: (objective.index - 1) / objective.count });
  if (rep.next) list.push({ id: 'reputation', title: `Réputation ${rep.level}`, text: rep.next.text, share: rep.share });
  const dose = fatigue.fullLeft > 1 ? fmt(REP_TEXT.dose, { n: fatigue.fullLeft }) : fatigue.fullLeft === 1 ? REP_TEXT.doseOne : fmt(REP_TEXT.bodyNext, { title: body.next?.title ?? body.title });
  if (body.next || fatigue.fullLeft) list.push({ id: 'corps', title: 'Ton corps', text: dose, share: body.next?.share ?? 1 });
  return F(list.map(F));
}
