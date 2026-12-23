// Ménage, machines du quotidien : essuyer pièce par pièce en tenant la touche. Une commande par pièce finie. Un client qui s'installe passe avant : le
// geste s'arrête, les pièces finies restent acquises. Aucune règle ici : game.wipe dit ce qui reste, game.wipePiece compte.
import { isDirty } from '../data/renov.js';
import { WIPE_TEXT } from '../data/renov-text.js';
import { BY_HAND, pieceAt, rubStep } from '../fp/rub.js';
import { inBroomReach } from '../fp/broom.js';
import { LOOPS, SOUNDS } from '../fp/audio.js';

const FULL_SPEED = 0.6;                     // m/s de chiffon pour un son plein
const IDLE_SOUND = 0.22; const ASSIST_SOUND = 0.6;
const WIPE_R = Object.freeze({ cloth: 0.13, broom: 0.32 });          // m : trace sur la machine
const SPREAD = 0.62;                        // m : la trace gagne toute la pièce à mesure que le pourcentage monte ; l'image et le chiffre disent la même chose
const MIN_DT = 1e-3; const SMOOTH = 10; const HAND_Y = 0.7;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const along = ({ eye, dir }, d) => ({ x: eye.x + dir.x * d, y: eye.y + dir.y * d, z: eye.z + dir.z * d });
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

// half : { dirt (saleté de la machine au dernier passage), done: Map(pièce → avancement) } pièces entamées, gardées si le geste s'arrête puis reprend.
export function beginMachine(kit, id, half) {
  const { game, audio, view } = kit; const itemOf = () => game.state.items.find((i) => i.id === id);
  const first = game.wipe(id); const { x, z } = itemOf(); const tool = first.tool; kit.take(tool);
  const loop = audio.loop(tool === 'broom' ? LOOPS.BROOM : LOOPS.RUB, { at: { x, y: HAND_Y, z }, intensity: IDLE_SOUND });
  let last = null; let speed = 0;

  function refused(wipe) { kit.stop(true); if (wipe.code === 'busy') kit.say(wipe.message, { silent: false }); }
  // Pièce finie : la règle d'abord, puis l'éclat, la note (de plus en plus haute) ou l'accord.
  function pieceDone(item, wipe, piece, spec) {
    const r = game.wipePiece(id, piece.id); if (!r.ok) { kit.stop(true); return; }
    half.done.delete(piece.id); half.dirt = r.dirt; view.wipeDone(item, piece.id, { last: r.done }); view.burst(piece.point, { strong: r.done });
    if (r.done) audio.play(SOUNDS.CHORD, { at: piece.point }); else audio.play(SOUNDS.NOTE, { at: piece.point, note: wipe.pieces.length - r.left - 1 });
    kit.showClean(spec.name, 100, true); kit.tellPiece(spec.name, r.done);
    if (r.done) kit.stop(true);
  }
  return {
    loop, sheet: null, zone: null, wiping: true,
    tick(dt) {
      const item = itemOf(); const wipe = item ? game.wipe(id, { going: true }) : { ok: false }; if (!wipe.ok) { refused(wipe); return; }
      const look = kit.look(); const piece = pieceAt(item, wipe, look.eye, look.dir); if (!piece) { kit.stop(true); return; }
      const d = gap(piece.point, look.eye);
      // Plus rien à portée d'ici : le geste s'arrête, et l'invite dit de quoi s'approcher.
      if (piece.far || d > BY_HAND[tool]) { kit.stop(true); return; }
      const tip = along(look, d); const from = last ?? tip; last = tip;
      speed += (gap(tip, from) / Math.max(dt, MIN_DT) - speed) * Math.min(1, dt * SMOOTH);
      const assist = Boolean(kit.getSettings().assist); const spec = wipe.pieces.find((p) => p.id === piece.id);
      const share = rubStep(half.done.get(piece.id) ?? 0, { dt, speed, sec: spec.sec, assist }); half.done.set(piece.id, share);
      loop?.set(assist ? ASSIST_SOUND : IDLE_SOUND + (1 - IDLE_SOUND) * clamp01(speed / FULL_SPEED));
      kit.tool.point({ ...(tool === 'broom' ? inBroomReach(look.eye, piece.point) : piece.point), n: piece.normal }, { active: true });
      view.wipeAt(item, wipe, look, WIPE_R[tool], { piece: piece.id, spread: SPREAD * share ** 3 });
      if (share >= 1) pieceDone(item, wipe, piece, spec); else kit.showClean(spec.name, share * 100);
    },
    end() { kit.stop(); },
  };
}

// Invite d'une machine visée : la pièce sous le réticule, ou son état (propre, prise, attendue) ; null : l'invite ordinaire garde la main.
// look : { eye, dir } ou null.
export function machinePrompt(game, target, look) {
  const w = game.wipe(target.id); const item = game.state.items.find((i) => i.id === target.id); if (!item || w.code === 'unknown') return null;
  const told = (text) => ({ text: text.replace('{nom}', target.label), info: true });
  if (w.ok) {
    const seen = look && pieceAt(item, w, look.eye, look.dir); const at = seen?.id ?? w.next; const piece = w.pieces.find((p) => p.id === at);
    if (piece && seen?.far) return { text: WIPE_TEXT.closer.replace('{piece}', piece.name), info: true };
    return piece ? { text: `${WIPE_TEXT.verb[w.tool]} ${piece.name}`, hold: true } : null;
  }
  if (w.code === 'clean') return item.status === 'broken' || item.closed || item.occ ? null : told(WIPE_TEXT.clean);
  if (!isDirty(item)) return null;
  if (w.code === 'busy') return told(WIPE_TEXT.busy);
  return w.code === 'reserved' ? told(WIPE_TEXT.reserved) : null;
}
