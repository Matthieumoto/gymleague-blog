// Pièces, murs et portes en vue plan : une pièce entière tirée d'un coin à l'autre, ou un segment d'un mètre visé, un clic ou un glissé pour poser. Le temps
// s'arrête pendant ce travail. Règles : Game.walls. Ici, seulement l'outil, l'aperçu et la barre.
import { h } from './dom.js';
import { segmentNear } from '../sim/walls.js';
import { rectOf } from '../sim/enclose.js';
import { segmentBox } from '../sim/terrain.js';
import { circleHitsBox } from '../sim/geometry.js';
import { WALL, WALL_TEXT as T } from '../data/terrain.js';
import { fmt } from '../data/texts.js';

const TOOLS = Object.freeze([['room', 'Pièce'], ['wall', 'Mur'], ['door', 'Porte'], ['remove', 'Enlever']]);
const NOTHING = 'none'; const WORKER = 0.25;      // m : rayon d'un employé ou du livreur

// $ : élément par identifiant ; body() : place du joueur ; workers() : employés et trajet du livreur, que la partie ne connaît pas ; onStart(), onStop() : l'interface suit ; onDone(outil) : un bruit, par exemple.
export function createBuildControl({ game, renderer, $, body, workers = () => [], onStart, onStop, onDone = () => {} }) {
  let tool = null; let seg = null; let look = null; let line = null; let corner = null;      // line : [axe, repère] du trait en cours ; corner : premier coin de la pièce tirée
  const buttons = TOOLS.map(([id, label]) => h('button', { type: 'button', 'data-tool': id, 'aria-pressed': 'false', onclick: () => pick(id) }, label)); $('build-tools').append(...buttons); $('build-end').onclick = () => stop();
  const full = () => [...seg, WALL.kinds.indexOf(tool)];
  function pick(id) { tool = id; line = null; corner = null; seg = null; for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.tool === id)); judge(); }
  const say = (text, bad = false) => { const m = $('build-msg'); if (m.textContent !== text) m.textContent = text; $('build-bar').dataset.tone = bad ? 'refused' : 'ok'; };
  const inTheWay = (boxes) => workers().some((p) => boxes.some((b) => circleHitsBox(p, WORKER, b)));
  // Pièce tirée : seg est alors le rectangle, look le jugement de la salle d'après.
  function draw(p) {
    const { w, d } = game.site(); const at = { x: Math.min(w, Math.max(0, Math.round(p.x))), z: Math.min(d, Math.max(0, Math.round(p.z))) }; if (!corner) { corner = at; seg = null; return; }
    const next = rectOf(corner, at); if (seg && Object.keys(next).every((k) => next[k] === seg[k])) return; seg = next; look = game.walls.checkRoom(seg, body()); if (look.ok && inTheWay(look.added.map(segmentBox))) look = { ok: false, code: 'person', message: T.person };
    renderer.previewWall(seg, look.ok); say(look.ok ? fmt(T.size, { l: seg.x1 - seg.x0, p: seg.z1 - seg.z0 }) : look.message, !look.ok);
  }
  function raise() {
    const rect = seg; const ready = look?.ok; corner = null; seg = null; look = null; renderer.previewWall(null); if (!rect) return; if (!ready) { if (rect.x0 === rect.x1 && rect.z0 === rect.z1) say(T.hint_room); return; }
    const r = game.walls.setRoom(rect, body()); say(r.ok ? T.built : r.message, !r.ok); if (r.ok) onDone('room');
  }
  function judge() {
    if (!seg) { look = null; renderer.previewWall(null); say(T[`hint_${tool}`]); return; }
    if (tool === 'remove') look = game.walls.at(seg) ? { ok: true } : { ok: false, code: NOTHING }; else { look = game.walls.check(full(), body()); if (look.ok && inTheWay([segmentBox(full())])) look = { ok: false, code: 'person', message: T.person }; }
    const quiet = look.code === NOTHING || look.code === 'same'; renderer.previewWall(quiet ? null : seg, look.ok && tool !== 'remove'); say(look.ok || quiet ? T[`hint_${tool}`] : look.message, !look.ok && !quiet);
  }
  function apply() {
    if (!look?.ok) return false; const r = tool === 'remove' ? game.walls.remove(seg) : game.walls.set(full(), body());
    if (r.ok) { onDone(tool); judge(); } else say(r.message, true); return r.ok;
  }
  function stop() { if (!tool) return; tool = null; seg = null; look = null; line = null; corner = null; renderer.previewWall(null); $('build-bar').hidden = true; $('bar').hidden = false; game.resume('build'); onStop(); }
  return {
    get active() { return Boolean(tool); }, get open() { return game.walls.open(); }, pick, stop,
    start() { if (tool || !game.walls.open()) return false; game.pause('build'); $('build-bar').hidden = false; $('bar').hidden = true; pick('room'); onStart(); return true; },
    // Souris : p, point du sol. En glissant, le trait garde sa ligne et n'avance que dans son sens.
    move(p, down) {
      if (!tool || !p) return; if (tool === 'room') { if (down && corner) draw(p); return; } let next = segmentNear(p); if (down && line && tool !== 'remove') next = line[0] === 0 ? [0, Math.floor(p.x), line[1]] : [1, line[1], Math.floor(p.z)];
      if (seg && next.every((v, i) => v === seg[i])) return; seg = next; judge(); if (down && line) apply();
    },
    press(p) { if (!tool) return; if (tool === 'room') { if (p) { corner = null; draw(p); } return; } this.move(p, false); if (!seg) return; line = [seg[0], seg[0] === 0 ? seg[2] : seg[1]]; apply(); },
    release() { line = null; if (tool === 'room' && corner) raise(); },
    leave() { if (!tool) return; seg = null; line = null; corner = null; judge(); },
  };
}
