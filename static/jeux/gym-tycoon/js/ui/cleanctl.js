// Gestes du ménage, première personne. Un geste se tient (E ou clic) : une seule traite (clean-hold.js), une surface à frotter (clean-surface.js), une
// machine à essuyer pièce par pièce (clean-machine.js). Ce module choisit le geste, le mène image par image et prête aux trois ce qu'ils
// partagent : outil, masques, fin d'une zone. Seul appelant, avec eux, de game.cleanZone et game.wipePiece : une commande par geste terminé ou par
// pièce finie, jamais par image. Aucune règle ici ; l'aspect vient de dirtview.js, l'outil en main de tool.js.
import { HELD_ACTIONS, ZONES, ZONE_BY_ID } from '../data/renov.js';
import { AIM_FLOOR, HOLD_TEXT, WIPE_TEXT } from '../data/renov-text.js';
import { createZoneMask } from '../fp/dustmask.js';
import { SOUNDS } from '../fp/audio.js';
import { seesGlass } from '../fp/mirror-gaze.js';
import { actionTarget, wcBowl } from '../sim/reach.js';
import { beginAction, beginPlain, beginSheet, createFallingSheet } from './clean-hold.js';
import { beginSurface } from './clean-surface.js';
import { beginMachine, machinePrompt } from './clean-machine.js';

export { surfacePoint } from './clean-surface.js';
export const TOOL_KEEP_SEC = 3;             // s : l'outil reste en main après le geste
export const DONE_SHOW_SEC = 1.4;           // s : « propre » reste affiché
export const HUSH_SEC = 2.5;                // s sans invite ni carte quand le miroir se découvre
export const ROOM_SEC = 2.2;                // s : la vague claire finit son tour avant que la photo soit proposée
const BOWL = 'clean_wc';                    // geste qui ouvre la porte de la cabine
const PUFF_EVERY = 0.05;                    // s entre deux volutes
const SAME_DIRT = 1e-6;

const capital = (s) => s.charAt(0).toLocaleUpperCase('fr') + s.slice(1);

// game : façade (renov, cleanZone, wipe, wipePiece, canInteract, state) ; hud : setHold, setClean, setTool ; audio : play, loop ; view : dirtview.js ;
// tool : tool.js ; say(texte, { silent }) ; onRoomClean() : salle entièrement propre, la vague passée ; onStop() : le geste s'est arrêté tout seul (la
// touche n'a plus rien à tenir) ; onAction(id) : action de la cabine WC tenue jusqu'au bout, à commander ; onFloor() : le joueur est debout sur le sol que
// l'étape demande de balayer ; openCabin(ouverte) : porte de la cabine WC (ui/items.js) ; glass : la glace du grand miroir (room.js mirrorGlass).
export function createCleanControl({ game, hud, audio, view, tool, getSettings, say = () => {}, onRoomClean = () => {}, onStop = () => {}, onAction = () => {}, onFloor = () => false, openCabin = () => {}, glass = null }) {
  let job = null; let look = null; let open = new Set(); let swept = false;
  let idle = 0; let shownFor = 0; let hush = 0; let roomIn = 0; let puffIn = 0;      // s : sans geste, « propre » affiché, silence du miroir, vague de fin, prochaine volute
  const masks = new Map(); const hinted = new Set(); const halves = new Map();

  const percentOf = (id) => game.renov().zones.find((z) => z.id === id)?.percent ?? 100;
  const readOpen = () => new Set(game.renov().zones.filter((z) => z.percent < 100).map((z) => z.id));
  const itemOf = (id) => game.state.items.find((i) => i.id === id);

  // --- Ce que les gestes partagent ---
  function maskOf(zone) {
    const kept = masks.get(zone.id); const now = percentOf(zone.id); if (kept && kept.percent >= now - 1) return kept;
    const made = createZoneMask(zone, now); masks.set(zone.id, made); return made;
  }
  function showClean(name, percent, done = false) { hud.setClean({ label: capital(name), percent, done }); shownFor = done ? DONE_SHOW_SEC : 0; }
  // Le geste s'arrête : son coupé, outil au repos. self : de lui-même, la touche est encore tenue.
  function stop(self = false) {
    job?.loop?.stop(); job?.leave?.(); job = null; game.hold?.(null); idle = 0; tool.point(null); hud.setHold(null);
    if (!shownFor) hud.setClean(null);
    if (self) onStop();
  }
  // Zone finie : une note de plus en plus haute, un éclat. La dernière : l'accord de la salle. Le miroir : le silence, puis deux notes.
  function zoneDone(zone, left, at) {
    open.delete(zone.id); masks.delete(zone.id); view.finish(zone.id);
    if (zone.id === 'sheet_mirror') { hush = HUSH_SEC; audio.play(SOUNDS.REVEAL); }
    else if (left === 0) audio.play(SOUNDS.ROOM_CLEAN);
    else audio.play(SOUNDS.NOTE, { note: ZONES.length - left - 1 });
    if (zone.kind !== 'sheet') { if (left) showClean(zone.name, 100, true); view.burst(at, { strong: true }); }
    say(WIPE_TEXT.zoneDone.replace('{nom}', capital(zone.name)), { silent: true });
    if (left === 0) { view.celebrate?.(); roomIn = ROOM_SEC; }
  }
  function commit(zone, percent, at) { const r = game.cleanZone(zone.id, percent); if (r.ok && r.done) zoneDone(zone, r.left, at); return r; }
  const falling = createFallingSheet({ audio, onBare: (zone, at) => { if (open.has(zone.id)) commit(zone, 100, at); } });
  const kit = {
    game, hud, audio, view, tool, getSettings, say, stop, commit, maskOf, showClean, falling, openCabin,
    look: () => look, isOpen: (id) => open.has(id), anyOpen: (kind) => [...open].some((id) => ZONE_BY_ID[id].kind === kind),
    keep(id, mask) { masks.set(id, mask); if (ZONE_BY_ID[id].kind === 'floor') swept = true; },
    take(name) { idle = 0; tool.set(name); hud.setTool(name === 'hand' ? null : name); },
    tellPiece: (name, all) => say(all ? WIPE_TEXT.machineDone : WIPE_TEXT.pieceDone.replace('{nom}', capital(name)), { silent: true }),
    puffDue(dt) { puffIn -= dt; if (puffIn > 0) return false; puffIn = PUFF_EVERY; return true; },
  };

  // --- Début d'un geste ---
  // Pièces entamées d'une machine : gardées tant que sa saleté n'a pas bougé (personne ne s'en est servi depuis).
  function halfOf(item) {
    const kept = halves.get(item.id); if (kept && Math.abs(kept.dirt - item.dirt) < SAME_DIRT) return kept;
    const made = { dirt: item.dirt, done: new Map() }; halves.set(item.id, made); return made;
  }
  const machine = (id) => (game.wipe(id).ok ? beginMachine(kit, id, halfOf(itemOf(id))) : null);
  function zone(id) {
    const z = ZONE_BY_ID[id]; if (!z) return null;
    open = readOpen(); if (!open.has(id)) return null;
    if (z.rect) return beginSurface(kit, z, hinted);
    const sheet = z.kind === 'sheet' ? view.sheet(id) : null;
    return sheet ? beginSheet(kit, z, sheet) : beginPlain(kit, z);
  }
  function action(id) {
    const spec = HELD_ACTIONS[id]; const target = spec && game.canInteract(id) ? actionTarget(game.state, id) : null;
    return target ? beginAction(kit, target, spec, () => onAction(id), id === BOWL ? wcBowl(game.state) : null) : null;
  }
  const BEGIN = { renov: zone, wipe: machine, action };

  // --- Repos : l'outil reste en main un moment, la main suit l'étoffe qui tombe ---
  function rest(dt) {
    idle += dt;
    if (tool.name === 'hand' && falling.grip) { tool.point(falling.grip, { active: true }); return; }
    if (tool.name && idle > (tool.name === 'hand' ? 0 : TOOL_KEEP_SEC)) { tool.set(null); hud.setTool(null); }
  }
  function timers(dt) {
    if (hush > 0) hush -= dt;
    if (roomIn > 0) { roomIn -= dt; if (roomIn <= 0) onRoomClean(); }
    if (shownFor > 0) { shownFor -= dt; if (shownFor <= 0) { shownFor = 0; if (!job) hud.setClean(null); } }
  }
  // Rien de visé. Avant le premier coup de balai, debout sur le sol à balayer : la poussière est à ses pieds. Devant la glace découverte, rien :
  // aucun mot ne se pose sur son reflet.
  const facesMirror = () => percentOf('sheet_mirror') >= 100 && seesGlass(look, glass);
  const lookDown = () => (!swept && !game.renov().zones.some((z) => z.kind === 'floor' && z.percent > 0) && onFloor() && !facesMirror() ? { text: AIM_FLOOR, info: true } : null);

  return {
    get holding() { return job !== null; }, get tool() { return tool.name ?? null; },
    // Le miroir vient de se découvrir : ni invite, ni carte, ni message.
    get quiet() { return hush > 0; },
    // Toute la salle est propre, la vague claire fait encore son tour.
    get finishing() { return roomIn > 0; },
    // Zone en cours de nettoyage, ou null.
    get zone() { return job?.zone ?? null; },
    // Une machine est en train d'être essuyée.
    get wiping() { return Boolean(job?.wiping); },
    // Début du geste. what : 'renov' (zone) ou 'wipe' (machine) après Game.interactAt, 'action' (cabine WC) avant lui. Renvoie true si le geste est pris.
    begin(what, id) { if (job) return true; job = BEGIN[what]?.(id) ?? null; if (job && what === 'wipe') game.hold?.(id); return job !== null; },
    // Fin du geste : touche relâchée, pause, souris perdue, page quittée. Un sol ou une vitre garde son pourcentage.
    end() { job?.end(); },
    // Une image : dt en secondes réelles ; target : cible visée (Game.aim) ; eye, dir : œil et regard, repère du plan.
    tick(dt, { playing = false, target = null, eye = null, dir = null } = {}) {
      if (eye && dir) look = { eye, dir };
      timers(dt); falling.tick(job?.sheet ?? null);
      if (!job) { rest(dt); return; }
      if (playing && look) job.tick(dt, target);
    },
    // Invite de la cible visée, ou null : l'invite ordinaire garde la main.
    prompt(target) {
      if (!target) return lookDown();
      if (target.kind === 'renov') { const z = ZONE_BY_ID[target.id]; return z ? { text: HOLD_TEXT[z.kind], hold: true } : null; }
      if (target.kind === 'action') return Object.hasOwn(HELD_ACTIONS, target.id) && game.canInteract(target.id) ? { text: target.label, hold: true } : null;
      return target.kind === 'item' ? machinePrompt(game, target, look) : null;
    },
    dispose() { stop(); falling.dispose(); tool.set(null); },
  };
}
