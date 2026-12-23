// Ménage, gestes d'une seule traite (E ou clic maintenu) : retirer un drap, décrocher une toile, laver la cuvette ou le lavabo, éponger la fuite.
// Relâcher ou regarder ailleurs annule. kit : ce que ui/cleanctl.js prête à tous les gestes. Aucune règle ici.
import { IDLE_HOLD, holdRing, holdSet, holdTick } from '../fp/hold.js';
import { DRAPE_HOLD_SEC, commits } from '../sim/renov.js';
import { HOLD_TEXT } from '../data/renov-text.js';
import { LOOPS, SOUNDS } from '../fp/audio.js';

const SHEET_SOUND = Object.freeze({ quiet: 0.08, loud: 1.7 });       // m/s de tissu
const DOWN = Object.freeze({ x: 0, y: -1, z: 0 }); const UP = Object.freeze({ x: 0, y: 1, z: 0 });
const HOLD_SOUND = 0.5;                     // force du frottement pendant un maintien
const WEB_FALL = Object.freeze({ x: 0, y: -0.3, z: 0 });      // m/s : ce qui tombe d'une toile qu'on décroche
const GRAB_HEIGHT = 0.6;                    // part de la hauteur du drap où le geste se passe
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const middleOf = ({ box: b }) => ({ x: (b.x0 + b.x1) / 2, y: b.y1 * GRAB_HEIGHT, z: (b.z0 + b.z1) / 2 });
// Face verticale tournée vers l'œil, à plat sur un des deux axes du plan : là où le chiffon se pose.
function facing(at, eye) {
  if (!eye) return UP; const [dx, dz] = [eye.x - at.x, eye.z - at.z];
  return Math.abs(dx) > Math.abs(dz) ? { x: Math.sign(dx), y: 0, z: 0 } : { x: 0, y: 0, z: Math.sign(dz) || 1 };
}
const start = (id, duration) => holdSet(IDLE_HOLD, true, { target: id, duration });

// Drap lâché ou retiré : il finit de tomber tout seul. Son tenu tant que le tissu bouge, réglé sur sa vitesse réelle.
// onBare(zone, at) : relâché trop tôt, il a pourtant fini par terre tout entier (le joueur reculait) ; la règle suit ce qu'on voit.
export function createFallingSheet({ audio, onBare }) {
  let falling = null; let loose = null; let loop = null;
  function sound(sheet) {
    const speed = sheet?.clothSpeed ?? 0;
    const level = clamp01((speed - SHEET_SOUND.quiet) / (SHEET_SOUND.loud - SHEET_SOUND.quiet));
    if (loop) loop.set(level); else if (level > 0) loop = audio.loop(LOOPS.SHEET, { intensity: level });
    if (loop && speed === 0) { loop.stop(); loop = null; }
  }
  function settle() {
    if (falling && !falling.moving) falling = null;
    if (!loose?.sheet.bare) return;
    const { zone, at } = loose; loose = null; onBare(zone, at);
  }
  return {
    get grip() { return falling?.grip ?? null; },
    follow(sheet) { falling = sheet; },
    letGo(zone, sheet, at) { sheet.drop(); falling = sheet; loose = { zone, sheet, at }; },
    caught() { loose = null; },
    // inHand : drap encore tenu par le geste en cours, ou null.
    tick(inHand) { sound(inHand ?? falling); settle(); },
    dispose() { loop?.stop(); loop = null; },
  };
}

// Drap : étoffe en main, on peut tourner la tête ou reculer, c'est tirer dessus, pas viser ailleurs. Passé la moitié, relâcher vaut retrait.
export function beginSheet(kit, zone, sheet) {
  const at = middleOf(zone); let hold = start(zone.id, DRAPE_HOLD_SEC); const label = HOLD_TEXT.sheet;
  kit.take('hand'); kit.falling.caught(); sheet.grab(); kit.hud.setHold({ progress: 0, label });
  return {
    zone: zone.id, sheet,
    tick(dt, target) {
      hold = holdTick(hold, dt, { target: sheet.holding ? zone.id : target?.id ?? null });
      if (hold.event === 'done') { kit.falling.follow(sheet); kit.stop(true); kit.commit(zone, 100, at); return; }
      if (!hold.active) { kit.falling.letGo(zone, sheet, at); kit.stop(true); return; }
      sheet.pull(hold.progress); kit.tool.point(sheet.grip ?? null, { active: true });
      kit.hud.setHold({ progress: holdRing(hold) ?? 0, label });
    },
    end() {
      if (!commits(hold.progress)) { kit.falling.letGo(zone, sheet, at); kit.stop(); return; }
      kit.falling.follow(sheet); kit.stop(); kit.commit(zone, 100, at);
    },
  };
}

// Maintien simple, outil sur place : toile d'araignée, cabine WC. zone : zone nettoyée, s'il y en a une ; onDone : le geste est fini ; onTick(dt) : à
// chaque image tenue ; leave() : le geste s'arrête, fini ou non.
function beginStill(kit, { id, zone = null, sec, tool, label, loop, at, normal, onTick = () => {}, onDone, leave = null }) {
  let hold = start(id, sec); kit.take(tool); kit.hud.setHold({ progress: 0, label });
  return {
    zone, sheet: null, leave, loop: kit.audio.loop(loop, { at, intensity: HOLD_SOUND }),
    tick(dt, target) {
      hold = holdTick(hold, dt, { target: target?.id ?? null });
      if (hold.event === 'done') { kit.stop(true); onDone(); return; }
      if (!hold.active) { kit.stop(true); return; }
      kit.tool.point({ ...at, n: normal }, { active: true }); onTick(dt);
      kit.hud.setHold({ progress: holdRing(hold) ?? 0, label });
    },
    end() { kit.stop(); },
  };
}
// Toile d'araignée, ou drap dont le tissu n'est plus là.
export function beginPlain(kit, zone) {
  const at = zone.point ?? middleOf(zone);
  return beginStill(kit, {
    id: zone.id, zone: zone.id, sec: zone.sec, tool: 'broom', label: HOLD_TEXT[zone.kind], loop: LOOPS.BROOM, at, normal: DOWN,
    onTick: (dt) => { if (kit.puffDue(dt)) kit.view.puff(at, WEB_FALL, 1, 0.3); },
    onDone: () => { if (zone.kind === 'web') kit.audio.play(SOUNDS.WEB, { at }); kit.commit(zone, 100, at); },
  });
}
// Action de la cabine WC : la commande part à la fin du geste (onDone), comme avant à l'appui. target : cible visée { id, label, point } ; bowl : point
// de la cuvette quand c'est elle qu'on nettoie, la porte s'ouvre alors le temps du geste.
export function beginAction(kit, target, { tool, sec }, onDone, bowl = null) {
  const onFloor = tool === 'broom'; const at = bowl ?? (onFloor ? { ...target.point, y: 0 } : target.point);
  if (bowl) { kit.openCabin(true); kit.audio.play(SOUNDS.DOOR, { at: target.point }); }
  return beginStill(kit, { id: target.id, sec, tool, label: target.label, loop: onFloor ? LOOPS.BROOM : LOOPS.RUB, at, normal: onFloor || bowl ? UP : facing(at, kit.look()?.eye), onDone, leave: bowl ? () => kit.openCabin(false) : null });
}
