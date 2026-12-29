// Couleurs et déco choisies par le joueur : bloc decor = { v, objets: [[id, structure, détails]], salle: [[zone, couleur]], caches: [id] }, absent tant
// que rien n'est changé (la partie reste la même au caractère près). Règles pures, blocs remplacés et jamais modifiés, aucun tirage, aucun effet sur le jeu.
import { DECOR_TEXT, DECOR_V, HIDEABLE, PARTS, ZONES } from '../data/decor.js';

const HEX = /^#[0-9a-f]{6}$/; const REF = /^[A-Za-z0-9_-]{1,64}$/; const MOST = 200; const KEYS = ['v', 'objets', 'salle', 'caches'];
const EMPTY = Object.freeze({ v: DECOR_V, objets: [], salle: [], caches: [] });
const ZONE_IDS = ZONES.map((z) => z.id); const HIDE_IDS = HIDEABLE.map((d) => d.id); const NONE = Object.freeze([null, null]);
const refuse = (code) => ({ ok: false, code, message: DECOR_TEXT[code] }); const DONE = Object.freeze({ ok: true, message: '' });
const colorOf = (c) => (c === null ? null : typeof c === 'string' && HEX.test(c.toLowerCase()) ? c.toLowerCase() : undefined);
const decorOf = (state) => state.decor ?? EMPTY;

// Range le bloc : les objets partis de la partie en sortent (un carton de la réserve garde ses couleurs, sous son uid) ; tout d'origine, il disparaît.
// Au-delà de MOST lignes, la réserve cède les siennes la première : le serveur refuserait la sauvegarde.
function keep(state, next) {
  const posed = new Set(state.items.map((i) => i.id)); const boxed = new Set(state.inventory.map((i) => i.uid)); const rows = next.objets.filter(([id, a, b]) => (posed.has(id) || boxed.has(id)) && (a || b));
  const objets = rows.length > MOST ? [...rows.filter((r) => !posed.has(r[0])), ...rows.filter((r) => posed.has(r[0]))].slice(-MOST) : rows; const out = { ...next, v: DECOR_V, objets };
  if (objets.length || out.salle.length || out.caches.length) state.decor = out; else delete state.decor;
  return DONE;
}
// Les deux teintes d'un objet : [structure, détails], null pour la couleur d'origine.
export const tintsOf = (state, id) => { const row = decorOf(state).objets.find((r) => r[0] === id); return row ? [row[1], row[2]] : NONE; };
export const zoneColor = (state, zone) => decorOf(state).salle.find((r) => r[0] === zone)?.[1] ?? null;
export const isHidden = (state, id) => decorOf(state).caches.includes(id);

// Peint une partie d'un objet ; like : tous ceux du même genre aussi. color null : couleur d'origine.
export function tintItem(state, id, part, color, { like = false } = {}) {
  const c = colorOf(color); if (c === undefined || !PARTS.some((p) => p.id === part)) return refuse('color');
  const it = state.items.find((i) => i.id === id); if (!it) return refuse('unknown');
  const ids = like ? state.items.filter((i) => i.def === it.def).map((i) => i.id) : [id];
  const rows = ids.map((x) => { const t = [...tintsOf(state, x)]; t[part] = c; return [x, ...t]; });
  return keep(state, { ...decorOf(state), objets: [...decorOf(state).objets.filter((r) => !ids.includes(r[0])), ...rows] });
}
export function paintZone(state, zone, color) {
  const c = colorOf(color); if (c === undefined || !ZONE_IDS.includes(zone)) return refuse('color'); const rest = decorOf(state).salle.filter((r) => r[0] !== zone);
  return keep(state, { ...decorOf(state), salle: c ? [...rest, [zone, c]] : rest });
}
export function hideDecor(state, id, hidden) {
  if (!HIDE_IDS.includes(id)) return refuse('unknown'); const rest = decorOf(state).caches.filter((x) => x !== id);
  return keep(state, { ...decorOf(state), caches: hidden ? [...rest, id] : rest });
}
// Un objet change d'identifiant (rangé en réserve, puis reposé : sim/state.js) : ses couleurs le suivent. to null : il est parti. Pas peint : rien ne change.
export function followTints(state, from, to = null) {
  const rows = decorOf(state).objets; if (!rows.some((r) => r[0] === from)) return;
  keep(state, { ...decorOf(state), objets: rows.filter((r) => r[0] !== from || to).map((r) => (r[0] === from ? [to, r[1], r[2]] : r)) });
}
// Tout revient d'origine.
export function resetDecor(state) { delete state.decor; return DONE; }
// Pour l'écran Déco : zones et décorations, avec leur état. given : décorations reçues de la réputation ; wall : des prénoms sont au mur.
export function decorView(state, { given = [], wall = false } = {}) {
  const got = (d) => !d.gift || (d.id === 'prenoms' ? wall : given.includes(d.id));
  return Object.freeze({ zones: ZONES.map((z) => ({ ...z, color: zoneColor(state, z.id) })), deco: HIDEABLE.filter(got).map((d) => ({ ...d, hidden: isHidden(state, d.id) })), changed: Boolean(state.decor) });
}

// Bloc lu dans une sauvegarde : les règles du serveur. Un bloc qu'elles refusent ne pourrait plus être enregistré.
const list = (a, most, ok) => Array.isArray(a) && a.length <= most && a.every(ok); const unique = (a) => new Set(a).size === a.length; const hex = (c) => typeof c === 'string' && HEX.test(c);
export const soundDecor = (d) => d === undefined || d === null || (typeof d === 'object' && !Array.isArray(d) && Object.keys(d).length === KEYS.length && KEYS.every((k) => Object.hasOwn(d, k)) && d.v === DECOR_V
  && list(d.objets, MOST, (r) => Array.isArray(r) && r.length === 3 && typeof r[0] === 'string' && REF.test(r[0]) && (r[1] !== null || r[2] !== null) && [r[1], r[2]].every((c) => c === null || hex(c))) && unique(d.objets.map((r) => r[0]))
  && list(d.salle, ZONE_IDS.length, (r) => Array.isArray(r) && r.length === 2 && ZONE_IDS.includes(r[0]) && hex(r[1])) && unique(d.salle.map((r) => r[0]))
  && list(d.caches, HIDE_IDS.length, (id) => HIDE_IDS.includes(id)) && unique(d.caches));
