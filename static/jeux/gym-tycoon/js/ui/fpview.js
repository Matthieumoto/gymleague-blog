// Première personne, image par image : corps du joueur (fp/frame.js, collisions de la simulation via Game.stepPlayer),
// caméra, visée (Game.aim), invite du HUD, pas selon le sol, signaux sonores (clochette, sonnerie, tiroir-caisse).
// Aucune règle ici : une interaction est une commande Game.interactAt par geste terminé, jamais par image.
// La position du joueur reste hors sauvegarde (décision 1 du plan).
import { bodyAt, stepBody, withLook, teleportBody } from '../fp/frame.js';
import { look, surfaceAt } from '../fp/controls.js';
import { promptFor } from '../fp/prompts.js';
import { cueSnapshot, cuesBetween, ringAction } from '../fp/cues.js';
import { footstepSound, SOUNDS } from '../fp/audio.js';
import { parquetZones, phoneSpot, bellSpot, tillSpot } from '../fp/layout.js';
import { viewDir } from '../sim/reach.js';

const FOOT_Y = 0.05;                 // les pas partent du sol

export function createFpView({ game, renderer, hud, audio, getSettings }) {
  const plan = game.plan(); const PLAYER = plan.player;
  const speeds = Object.freeze({ walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed });
  const zones = parquetZones(plan); const phone = phoneSpot(plan); const bell = bellSpot(plan); const till = tillSpot(plan);
  let body = bodyAt(game.spawn());
  let target = null; let cues = null; let ring = null;

  const eye = () => ({ x: body.x, y: PLAYER.eyeHeight + body.bob, z: body.z });
  // Clients visés à leur position affichée (interpolée, ou assis sur une machine).
  const persons = () => game.visitorPoses().map((v) => ({ id: v.id, label: v.name || undefined, ...(renderer.anchorOf(v.id) ?? { x: v.x, z: v.z }) }));
  const aim = () => game.aim(eye(), viewDir(body.yaw, body.pitch), { persons: persons() });
  const step = (p, d) => game.stepPlayer(p, d);

  // quiet : jeu suspendu (menu pause, voile) ; la sonnerie se tait puis reprend si l'appel sonne encore.
  function sounds(quiet) {
    const snap = cueSnapshot({ counterIds: game.atCounter().map((v) => v.id), ringingId: game.ringing()?.id ?? null });
    for (const c of cuesBetween(cues, snap, game.events())) {
      if (c.cue === 'bell') audio.play(SOUNDS.BELL, { at: bell });
      else if (c.cue === 'till') audio.play(SOUNDS.TILL, { at: till });
    }
    const act = ringAction(Boolean(ring), { ringing: snap.ringing, quiet });
    if (act === 'start') ring = audio.ring(phone);
    else if (act === 'stop') { ring.stop(); ring = null; }
    cues = snap;
  }

  // dt en secondes réelles ; playing : souris capturée et première personne affichée (sinon le corps ne bouge pas) ;
  // quiet : jeu suspendu (menu pause, voile), la sonnerie se tait.
  function frame(dt, { actions, playing, visible, quiet = false }) {
    const s = getSettings();
    const r = stepBody(body, { actions, dt, enabled: playing, headBob: s.headBob, speeds }, step);
    body = r.body;
    if (r.steps > 0) audio.play(footstepSound(surfaceAt(body, zones)), { at: { x: body.x, y: FOOT_Y, z: body.z } });
    const e = eye();
    renderer.setFp({ ...e, yaw: body.yaw, pitch: body.pitch, fov: s.fov });
    audio.setListener({ ...e, yaw: body.yaw });
    sounds(quiet);
    target = visible ? aim() : null;
    hud.setPrompt(playing && target ? promptFor(target, { counterBusy: game.atCounter().length > 0 }) : null);
  }

  return {
    frame,
    look(dx, dy) { const s = getSettings(); body = withLook(body, look(body, dx, dy, { sensitivity: s.sensitivity, invertY: s.invertY })); },
    // E ou clic gauche : vise, puis une seule commande. Renvoie { target, result } ou null si rien n'est visé.
    interact() {
      const t = aim(); target = t;
      return t ? { target: t, result: game.interactAt(t.id, eye(), { persons: persons() }) } : null;
    },
    aim() { target = aim(); return target; },
    teleport(pos) { const b = teleportBody(body, pos); if (b) body = b; return Boolean(b); },
    get body() { return body; },
    get target() { return target; },
    get prompt() { return target ? promptFor(target, { counterBusy: game.atCounter().length > 0 }) : null; },
    dispose() { ring?.stop(); },
  };
}
