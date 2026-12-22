// Faux jeu, faux HUD, faux son, fausse vue et faux outil pour tester les gestes du ménage (ui/cleanctl.js) sans simulation ni rendu. Mêmes
// retours que la façade (contrat J3a § 3.2), sans règle fine. Chaque commande est notée : on vérifie qu'il n'y en a qu'une par geste.
import { S } from '../helpers.mjs';

export async function fauxJeu({ zones = {}, items = [], wipes = {}, renov = true } = {}) {
  const { ZONES } = await S('data/renov.js'); const { PIECES } = await S('data/pieces.js'); const percent = Object.fromEntries(ZONES.map((z) => [z.id, zones[z.id] ?? 0])); const appels = []; const finies = new Map();
  const left = () => ZONES.filter((z) => percent[z.id] < 100).length;
  const wipeOf = (id) => { const it = items.find((i) => i.id === id); if (!it) return { ok: false, code: 'unknown', message: '' }; const spec = PIECES[it.def]; const total = spec.pieces.reduce((s, p) => s + p.sec, 0); const done = finies.get(id) ?? []; const pieces = spec.pieces.map((p) => ({ id: p.id, name: p.name, sec: p.sec, part: p.sec / total, done: done.includes(p.id) }));
    return { ok: true, code: '', message: '', dirt: it.dirt, shown: it.dirt, tool: spec.tool, pieces, next: pieces.find((p) => !p.done)?.id ?? null, ...(wipes[id] ?? {}) }; };
  return {
    appels, percent, wipes, state: { items, renov: renov ? { v: 1, zones: percent } : null, quests: { flags: {} } },
    renov: () => ({ active: renov, clean: left() === 0, left: left(), zones: ZONES.map((z) => ({ id: z.id, kind: z.kind, tool: z.tool, name: z.name, percent: renov ? percent[z.id] : 100 })) }),
    cleanZone(id, p) { appels.push(['cleanZone', id, p]); const next = p >= 97 ? 100 : Math.max(percent[id], Math.floor(p)); percent[id] = next; return { ok: true, message: '', percent: next, done: next === 100, left: left() }; },
    wipe: wipeOf,
    wipePiece(id, piece) { appels.push(['wipePiece', id, piece]); finies.set(id, [...(finies.get(id) ?? []), piece]); const w = wipeOf(id); const reste = w.pieces.filter((p) => !p.done).length; const it = items.find((i) => i.id === id); it.dirt = reste ? it.dirt : 0; return { ok: true, message: '', dirt: it.dirt, done: !reste, left: reste }; },
    photoReady: () => renov && left() === 0,
  };
}

// Commande des gestes avec tout ce qu'elle touche, noté au passage.
export async function banc({ jeu, assist = false, drap = true } = {}) {
  const { createCleanControl } = await S('ui/cleanctl.js'); const note = { sons: [], boucles: [], propre: [], hold: [], outil: [], peint: [], finies: [], pieces: [], dits: [], draps: [], traits: 0, volutes: 0, salle: 0, arrets: 0, points: [] }; const tissu = { holding: false, bare: false, moving: false, clothSpeed: 0 };
  const poignee = { grab() { note.draps.push('prend'); tissu.holding = true; return true; }, pull: (k) => note.draps.push(['tire', k]), drop() { note.draps.push('lache'); tissu.holding = false; }, get holding() { return tissu.holding; }, get bare() { return tissu.bare; }, get moving() { return tissu.moving; }, get clothSpeed() { return tissu.clothSpeed; } };
  const view = { sheet: () => (drap ? poignee : null), paint: (id, m) => note.peint.push([id, m.percent]), finish: (id) => { note.finies.push(id); tissu.holding = false; }, wipeAt: () => { note.traits += 1; }, wipeDone: (it, p, o) => note.pieces.push([p, Boolean(o?.last)]), burst() {}, puff: () => { note.volutes += 1; }, celebrate: () => { note.salle += 1; } };
  const tool = { name: null, set(n) { this.name = n; note.outil.push(n); }, point: (c, o) => note.points.push([c, Boolean(o?.active)]) };
  const ctl = createCleanControl({ game: jeu, view, tool, hud: { setHold: (h) => note.hold.push(h), setClean: (c) => note.propre.push(c), setTool() {} }, audio: { play: (n, o) => note.sons.push([n, o?.note ?? null]), loop: (n) => { const b = { n, arretee: false, niveaux: [] }; note.boucles.push(b); return { set: (v) => b.niveaux.push(v), move() {}, stop() { b.arretee = true; } }; } }, getSettings: () => ({ assist }), say: (t, o) => note.dits.push([t, Boolean(o?.silent)]), onRoomClean: () => { note.salle += 10; }, onStop: () => { note.arrets += 1; } });
  // Regarde un point depuis un autre, et joue une image.
  const image = (oeil, cible, target, dt = 1 / 60, playing = true) => { const v = [cible.x - oeil.x, cible.y - oeil.y, cible.z - oeil.z]; const l = Math.hypot(...v); ctl.tick(dt, { playing, target, eye: oeil, dir: { x: v[0] / l, y: v[1] / l, z: v[2] / l } }); };
  return { ctl, note, tissu, tool, image };
}
