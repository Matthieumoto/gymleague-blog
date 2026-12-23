// Ce qui attend le joueur (game.signals()) : projection d'une position du monde à l'écran, indicateurs en bord d'écran pour ce
// qui est hors du champ (flèche, prénom, minutes) et liste « En attente » du HUD (4 lignes au plus). Fonctions pures, plus deux
// vues construites avec h() (jamais innerHTML). Aucune règle : les signaux viennent de la simulation.
// Repère de la simulation : x à droite, y vertical, z s'éloigne de la façade ; cap 0 = regard vers +z, tangage > 0 = vers le haut.
import { h, svg } from '../ui/dom.js';
import { icon } from './icons.js';
import { plainFace } from './face.js';
import { WIPE_TEXT } from '../data/renov-text.js';

export const SIGNAL_KINDS = Object.freeze(['decision', 'call', 'counter', 'unhappy', 'wipe']);      // wipe : machine à essuyer (fp/wipenote.js), dans la liste seulement
export const WAITING_MAX_LINES = 4;
export const EDGE_MARGIN = 44;         // px : distance des indicateurs au bord de l'écran
export const EDGE_GAP = 40;            // px : écart minimal entre deux indicateurs d'un même bord
export const EDGE_MAX = 6;             // indicateurs affichés au plus
export const PERSON_NEAR = 2;          // m : personne si proche, aucun repère quand elle est en face (joueur qui baisse ou lève les yeux)
export const NEAR_DEPTH = 0.05;        // m : en deçà, le point est traité comme derrière la caméra
export const URGENT_SECONDS = 10;      // s réelles : décision bientôt tranchée d'office (120 s de jeu = 20 s réelles à ×1)
export const BEHIND_TILT = 0.35;       // derrière : flèche sur le côté du demi-tour, un peu vers le bas
export const NAME_MAX = 40;
const KEY_MAX = 12;                    // libellé d'une touche (« T », « Maj gauche »)
const NB = '\u00a0';                  // espace insécable : un nombre ne se sépare jamais de son unité en fin de ligne
// Hauteur visée par défaut (m) : l'icône au-dessus de la tête, le client, le téléphone posé sur le bureau.
export const SIGNAL_HEIGHTS = Object.freeze({ decision: 1.95, call: 0.85, counter: 1.6, unhappy: 1.6 });
const RANK = Object.freeze({ decision: 0, call: 1, counter: 2, unhappy: 3, wipe: 4 });
const TIMELESS = Object.freeze(['call', 'decision', 'wipe']);      // aucune minute d'attente à montrer
const FOV_BOUNDS = Object.freeze({ min: 20, max: 140 });
const DEG = Math.PI / 180;

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const round1 = (v) => Math.round(v * 10) / 10;

// Axes de la caméra (repère de la simulation) pour un cap et un tangage (Euler YXZ du rendu).
export function cameraBasis(yaw, pitch) {
  const sy = Math.sin(yaw); const cy = Math.cos(yaw); const sp = Math.sin(pitch); const cp = Math.cos(pitch);
  return { forward: { x: sy * cp, y: sp, z: cy * cp }, right: { x: cy, y: 0, z: -sy }, up: { x: -sy * sp, y: cp, z: -cy * sp } };
}

function edgePoint(ux, uy, width, height, margin) {
  const dx = Math.hypot(ux, uy) < 1e-9 ? 0 : ux; const dy = Math.hypot(ux, uy) < 1e-9 ? 1 : uy;
  const hw = Math.max(1, width / 2 - margin); const hh = Math.max(1, height / 2 - margin);
  const tx = dx !== 0 ? hw / Math.abs(dx) : Infinity; const ty = dy !== 0 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  const horizontal = tx <= ty;
  const edge = horizontal ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'bottom' : 'top');
  return { x: width / 2 + dx * t, y: height / 2 + dy * t, angle: Math.atan2(dy, dx), edge };
}

// Position à l'écran d'un point { x, z, y } vu par camera { x, y, z, yaw, pitch, fov (degrés, vertical), aspect? }.
// Dans le champ : { onScreen: true, x, y, depth }. Sinon : { onScreen: false, x, y (sur le bord, à margin px), angle (radians,
// repère de l'écran, 0 = vers la droite), edge, behind, depth }. Entrées invalides : null.
export function projectPoint(point, camera, viewport, { margin = EDGE_MARGIN } = {}) {
  const width = viewport?.width; const height = viewport?.height;
  if (!(width > 0 && height > 0) || !finite(point?.x) || !finite(point?.z)) return null;
  if (!finite(camera?.x) || !finite(camera?.z)) return null;
  const b = cameraBasis(finite(camera.yaw) ? camera.yaw : 0, finite(camera.pitch) ? camera.pitch : 0);
  const d = { x: point.x - camera.x, y: (finite(point.y) ? point.y : 0) - (finite(camera.y) ? camera.y : 0), z: point.z - camera.z };
  const cx = dot(d, b.right); const cy = dot(d, b.up); const cz = dot(d, b.forward);
  const tanV = Math.tan((clamp(finite(camera.fov) ? camera.fov : 75, FOV_BOUNDS.min, FOV_BOUNDS.max) * DEG) / 2);
  const tanH = tanV * (camera.aspect > 0 ? camera.aspect : width / height);
  if (cz > NEAR_DEPTH) {
    const nx = cx / (cz * tanH); const ny = cy / (cz * tanV);
    if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) return Object.freeze({ onScreen: true, x: ((nx + 1) / 2) * width, y: ((1 - ny) / 2) * height, depth: cz });
    return Object.freeze({ onScreen: false, ...edgePoint(cx / tanH, -cy / tanV, width, height, margin), behind: false, depth: cz });
  }
  // Derrière : flèche sur le côté où se retourner ; pile derrière : en bas.
  const side = cx === 0 ? 0 : Math.sign(cx);
  return Object.freeze({ onScreen: false, ...edgePoint(side, side === 0 ? 1 : BEHIND_TILT, width, height, margin), behind: true, depth: cz });
}

// Durées lisibles : minutes d'attente (arrondies vers le bas) et secondes restantes (arrondies vers le haut), avec des espaces
// insécables (« 1 min 35 s » reste sur une ligne).
export function formatMinutes(minutes) {
  if (!finite(minutes) || minutes < 1) return `moins d’1${NB}min`;
  return `${Math.floor(minutes)}${NB}min`;
}
export function formatSecondsLeft(seconds) {
  const s = finite(seconds) ? Math.max(0, Math.ceil(seconds)) : 0;
  if (s < 60) return `${s}${NB}s`;
  const m = Math.floor(s / 60); const r = s % 60;
  return r ? `${m}${NB}min${NB}${r}${NB}s` : `${m}${NB}min`;
}

const clean = (v, max = NAME_MAX) => String(v ?? '').trim().slice(0, max);

// Morceaux d'une ligne : before + name + after, puis sep + time (ou sep + key + tail). Le texte complet est leur suite exacte :
// la vue met le nom en gras et range le temps à droite sans changer un mot.
const PARTS = Object.freeze({
  decision: (n, l, t) => ({ name: n, after: ` demande ${l || 'un poste'}`, sep: ' · encore ', time: t }),
  call: (n, l, t, key) => ({ before: n ? 'Appel de ' : '', name: n || 'Le téléphone', after: n ? ' au bureau' : ' sonne au bureau', sep: ' · ', key, tail: ' pour décrocher' }),
  counter: (n, l, t) => ({ name: n, after: ` ${l || 'attend au comptoir'}`, sep: ' · ', time: t }),
  unhappy: (n, l, t) => ({ name: n, after: ` attend ${l || 'un poste'}`, sep: ' · ', time: t }),
  wipe: (n) => ({ name: n, after: WIPE_TEXT.waiting }),
});
const joined = (p) => `${p.before}${p.name}${p.after}${p.time ? `${p.sep}${p.time}` : ''}${p.key ? `${p.sep}${p.key}${p.tail}` : ''}`;

// Entrée de game.signals() { kind, id, name, label, minutes | realSecondsLeft, x, z } → textes du HUD, ou null si invalide.
// label : poste demandé (décision, mécontent), ou ce que fait le client au comptoir (« attend au comptoir », « revient pour
// s'inscrire ») ; ignoré pour l'appel. Décision : seul le temps RÉEL restant s'affiche (realSecondsLeft ; secondsLeft compte
// en secondes de jeu, six fois plus vite). Appel : pickUpKey (libellé de la touche T) ajouté quand le joueur peut décrocher.
export function formatSignal(entry) {
  if (!entry || typeof entry !== 'object' || !SIGNAL_KINDS.includes(entry.kind)) return null;
  if (entry.id === undefined || entry.id === null || entry.id === '') return null;
  const { kind } = entry;
  const raw = clean(entry.name);
  const name = raw || (kind === 'call' ? '' : 'Un client');
  const label = clean(entry.label, 60);
  const left = kind === 'decision' && finite(entry.realSecondsLeft) ? entry.realSecondsLeft : null;
  let time = '';
  if (left !== null) time = formatSecondsLeft(left);
  else if (!TIMELESS.includes(kind)) time = formatMinutes(entry.minutes);
  const urgent = left !== null && left <= URGENT_SECONDS;
  const key = kind === 'call' ? clean(entry.pickUpKey, KEY_MAX) : '';
  const parts = Object.freeze({ before: '', time: '', key: '', tail: '', ...PARTS[kind](name, label, time, key) });
  const short = kind === 'call' ? 'Téléphone' : time ? `${name} · ${time}` : name;
  return Object.freeze({ key: `${kind}:${entry.id}`, id: entry.id, person: personOf(entry), kind, name, label, time, urgent, parts, text: joined(parts), short });
}
// Qui montrer : la personne du signal ; pour un appel, celui qui appelle (« marc_intro » → « marc »), ou personne tant qu'il n'a pas dit son nom.
const callerOf = (s) => (clean(s.name) ? String(s.callId ?? '').split('_')[0] : '');
const personOf = (s) => (s.kind === 'call' ? callerOf(s) : s.personId) || null;

const waitOf = (s) => (finite(s.minutes) ? s.minutes : 0);
const leftOf = (s) => (finite(s.realSecondsLeft) ? s.realSecondsLeft : Infinity);

// Ordre d'importance : décisions (les plus pressées d'abord), appel, comptoir puis mécontents (les plus longues attentes
// d'abord). Copie triée des entrées valides.
export function sortSignals(list) {
  const valid = (Array.isArray(list) ? list : []).filter((s) => formatSignal(s));
  return valid.slice().sort((a, b) => RANK[a.kind] - RANK[b.kind]
    || (a.kind === 'decision' ? leftOf(a) - leftOf(b) : waitOf(b) - waitOf(a))
    || String(a.name ?? '').localeCompare(String(b.name ?? ''), 'fr') || String(a.id).localeCompare(String(b.id)));
}

// Lignes de la liste « En attente » : au plus max ; au-delà, max - 1 lignes puis « + n autres en attente ».
export function waitingLines(signals, max = WAITING_MAX_LINES) {
  const all = sortSignals(signals).map(formatSignal);
  const lines = (l) => l.map((f) => Object.freeze({ key: f.key, kind: f.kind, text: f.text, urgent: f.urgent, parts: f.parts, person: f.person, name: f.name }));
  if (all.length <= max) return Object.freeze({ lines: Object.freeze(lines(all)), more: 0 });
  const shown = all.slice(0, Math.max(0, max - 1)); const more = all.length - shown.length;
  const tail = Object.freeze({ key: 'more', kind: 'more', text: `+ ${more} ${more > 1 ? 'autres' : 'autre'} en attente`, urgent: false });
  return Object.freeze({ lines: Object.freeze([...lines(shown), tail]), more });
}

// Écarte les indicateurs d'un même bord d'au moins gap px, en restant dans l'écran. lanes : { left: [min, max], … } portion
// libre de chaque bord (entre la carte d'objectif et la liste, sous l'heure), le bord entier sinon.
function spread(items, viewport, margin, gap, lanes) {
  const out = items.map((i) => ({ ...i }));
  for (const edge of ['left', 'right', 'top', 'bottom']) {
    const axis = edge === 'left' || edge === 'right' ? 'y' : 'x';
    const size = axis === 'y' ? viewport.height : viewport.width; const lane = lanes?.[edge];
    const free = lane && lane[1] > lane[0]; const limit = Math.min(size - margin, free ? lane[1] : Infinity); const start = Math.max(margin, free ? lane[0] : -Infinity);
    const group = out.filter((i) => i.edge === edge).sort((a, b) => a[axis] - b[axis]);
    if (free) group.forEach((i) => { i[axis] = clamp(i[axis], start, limit); });
    for (let k = 1; k < group.length; k += 1) group[k][axis] = Math.max(group[k][axis], group[k - 1][axis] + gap);
    const overflow = group.length ? group[group.length - 1][axis] - limit : 0;
    if (overflow > 0) group.forEach((i) => { i[axis] = Math.max(start, i[axis] - overflow); });
  }
  return out.map((i) => Object.freeze(i));
}

// Indicateurs en bord d'écran pour les signaux hors du champ (les autres ont leur icône dans la scène). topMin : hauteur minimale
// des repères du haut (sous un message affiché).
const near = (s, camera) => s.kind !== 'call' && Math.hypot(s.x - camera?.x, s.z - camera?.z) < PERSON_NEAR;
const facing = (p) => !p.behind && (p.edge === 'top' || p.edge === 'bottom');
export function placeIndicators(signals, camera, viewport, { margin = EDGE_MARGIN, gap = EDGE_GAP, max = EDGE_MAX, lanes = null, topMin = 0 } = {}) {
  if (!(viewport?.width > 0 && viewport?.height > 0)) return Object.freeze([]);
  const out = [];
  for (const s of sortSignals(signals)) {
    if (out.length >= max) break;
    if (!finite(s.x) || !finite(s.z) || s.kind === 'wipe') continue;      // personne n'attend : pas de repère au bord de l'écran
    const p = projectPoint({ x: s.x, z: s.z, y: finite(s.y) ? s.y : SIGNAL_HEIGHTS[s.kind] }, camera, viewport, { margin });
    if (!p || p.onScreen || (near(s, camera) && facing(p))) continue;      // à côté ou derrière, même tout près : son nom seul ne s'affiche pas hors du champ
    const f = formatSignal(s);
    out.push({ key: f.key, kind: f.kind, person: f.person, name: f.name || f.short, time: f.time, urgent: f.urgent, x: p.x, y: p.edge === 'top' ? Math.max(p.y, topMin) : p.y, angle: p.angle, edge: p.edge, behind: p.behind });
  }
  return Object.freeze(spread(out, viewport, margin, gap, lanes));
}

function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}

// Goutte qui pointe vers la droite au repos (angle 0) ; le visage est posé dedans, sans tourner.
const DROP = 'M46.5 17.5A20.5 20.5 0 1 0 46.5 46.5L59.6 33.4Q61 32 59.6 30.6Z';
const TOPICS = Object.freeze({ decision: 'hand', call: 'phone', counter: 'bell', unhappy: 'unhappy', wipe: 'cloth' });

// Vue des indicateurs : un élément par signal (réutilisé), masqué aux lecteurs d'écran (la liste « En attente » le dit déjà).
// face(personne, nom) : visage rendu par le moteur (ui/thumbs.js), initiale par défaut.
export function createIndicatorView({ face = plainFace } = {}) {
  const el = h('div', { class: 'fp-edges', 'aria-hidden': 'true' });
  const nodes = new Map();
  function node(it) {
    if (nodes.has(it.key)) return nodes.get(it.key);
    const drop = h('span', { class: 'fp-edge-arrow' }, svg('svg', { viewBox: '0 0 64 64', focusable: 'false' }, svg('path', { d: DROP })));
    const n = { arrow: drop, name: h('span', { class: 'fp-edge-name' }), time: h('span', { class: 'fp-edge-time' }) };
    const who = it.kind === 'call' ? h('span', { class: 'fp-edge-round' }, icon('phone')) : face(it.person, it.name);
    n.root = h('div', { class: 'fp-edge' }, drop, h('span', { class: 'fp-edge-who' }, who), h('span', { class: 'fp-edge-text' }, n.name, n.time));
    el.append(n.root); nodes.set(it.key, n);
    return n;
  }
  function update(list = []) {
    const seen = new Set();
    for (const it of Array.isArray(list) ? list : []) {
      const n = node(it); seen.add(it.key);
      Object.assign(n.root.dataset, { kind: it.kind, edge: it.edge, urgent: String(Boolean(it.urgent)), behind: String(Boolean(it.behind)) });
      n.root.style.transform = `translate(${round1(it.x)}px, ${round1(it.y)}px)`;
      n.arrow.style.transform = `rotate(${round1(it.angle / DEG)}deg)`;
      setText(n.name, it.name); setText(n.time, it.time);
    }
    for (const [key, n] of nodes) if (!seen.has(key)) { n.root.remove(); nodes.delete(key); }
    el.hidden = nodes.size === 0;
  }
  update([]);
  return { el, update };
}

const SHORT_WAIT = 'moins';      // attente de moins d'une minute : rien à droite de la ligne, le texte complet reste lu
// Ligne de la liste : visage et sujet, phrase, temps à droite. Le texte lu est exactement celui de formatSignal.
function waitingRow(line, face) {
  if (line.kind === 'more') return { el: h('li', { class: 'fp-waiting-more', dataset: { kind: 'more', urgent: 'false' } }, line.text), paint() {} };
  const name = h('strong', {}); const before = h('span', {}); const after = h('span', {}); const sep = h('span', { class: 'fp-sr' }); const time = h('span', { class: 'fp-waiting-time' });
  const key = h('kbd', { class: 'key goal' }); const tail = h('span', { class: 'fp-sr' });
  const topic = icon(TOPICS[line.kind]);
  // Machine, ou voix qui n'a pas encore dit son nom : le sujet seul, aucun visage.
  const who = line.kind === 'wipe' || (line.kind === 'call' && !line.person) ? h('span', { class: 'fp-waiting-thing', 'aria-hidden': 'true' }, topic) : h('span', { class: 'fp-waiting-who', 'aria-hidden': 'true' }, face(line.person, line.name), h('span', { class: 'fp-waiting-topic' }, topic));
  const el = h('li', { class: 'fp-waiting-item' }, who, h('span', { class: 'fp-waiting-what' }, before, name, after), sep, time, key, tail);
  return {
    el,
    paint(l) {
      const p = l.parts; Object.assign(el.dataset, { kind: l.kind, urgent: String(l.urgent) });
      setText(before, p.before); setText(name, p.name); setText(after, p.after); setText(sep, p.time || p.key ? p.sep : ''); setText(time, p.time);
      time.classList.toggle('fp-sr', p.time.startsWith(SHORT_WAIT)); setText(key, p.key); key.hidden = !p.key; setText(tail, p.key ? p.tail : '');
    },
  };
}

// Vue de la liste « En attente » : el (panneau) et live (annonce des seuls nouveaux signaux, à garder dans le DOM).
export function createWaitingView({ face = plainFace } = {}) {
  const list = h('ul', { class: 'fp-waiting-list' });
  const hint = h('p', { class: 'fp-waiting-hint' });
  const el = h('section', { class: 'fp-waiting', 'aria-label': 'En attente' }, h('p', { class: 'fp-waiting-title' }, 'En attente'), list, hint);
  const live = h('p', { class: 'fp-waiting-live fp-sr', role: 'status', 'aria-live': 'polite' });
  let known = new Set(); let rows = new Map(); let order = '';
  hint.hidden = true;
  // only (facultatif) : signaux à montrer pendant un choix en cercle ; l'annonce porte toujours sur tous.
  function update(signals = [], { only = null } = {}) {
    const { lines } = waitingLines(only ? signals.filter(only) : signals);
    const next = new Map(lines.map((l) => [l.key, l.kind === 'more' ? waitingRow(l, face) : rows.get(l.key) ?? waitingRow(l, face)]));
    lines.forEach((l) => next.get(l.key).paint(l));
    const now = lines.map((l) => (l.kind === 'more' ? l.text : l.key)).join('\n');
    if (now !== order) { list.replaceChildren(...[...next.values()].map((r) => r.el)); order = now; rows = next; }
    const all = sortSignals(signals).map(formatSignal);
    const fresh = all.filter((f) => !known.has(f.key));
    if (fresh.length) setText(live, `Nouveau : ${fresh.map((f) => f.text).join(' ; ')}`);
    known = new Set(all.map((f) => f.key));
    el.hidden = lines.length === 0;
  }
  // Ligne d'aide sous la liste (vue plan : comment revenir servir), ou null.
  function setHint(text) {
    const v = text ? String(text) : '';
    if (hint.textContent !== v) hint.textContent = v;
    hint.hidden = !v;
  }
  update([]);
  return { el, live, update, setHint };
}
