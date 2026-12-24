// Première personne, image par image : corps du joueur (fp/frame.js, collisions de la simulation via Game.stepPlayer),
// caméra, visée (Game.aim), invite du HUD, pas selon le sol, signaux sonores (clochette à chaque arrivée au comptoir,
// sonnerie positionnelle du téléphone, main levée, tiroir-caisse). Aucune règle ici : une interaction est une commande
// Game.interactAt par geste terminé, jamais par image. La position du joueur reste hors sauvegarde (décision 1 du plan).
import { isDemo } from '../data/catalog.js';
import { bodyAt, stepBody, withLook, teleportBody } from '../fp/frame.js';
import { STILL, jump, lift, headroom, grounded } from '../fp/leap.js';
import { look, turnBy, glideLook, surfaceAt } from '../fp/controls.js';
import { promptFor, itemStatus } from '../fp/prompts.js';
import { cueSnapshot, cuesBetween, ringAction } from '../fp/cues.js';
import { footstepSound, SOUNDS } from '../fp/audio.js';
import { parquetZones, phoneSpot, bellSpot, tillSpot, kioskSpot } from '../fp/layout.js';
import { viewDir } from '../sim/reach.js';
import { APART } from '../sim/player.js';
import { BADGE } from '../fp/stance.js';
import { CURTAIN, curtainPrompt } from '../fp/closing.js';
import { callVoices } from '../data/voices.js';

const FOOT_Y = 0.05;                 // les pas partent du sol
const HAND_Y = 1.9;                  // la main levée sonne au-dessus de la tête
const SHUTTER_Y = 2.2;               // le rideau roule en haut de la porte
const SOFT_STEP = 0.45;              // les pas sous le bruit du balai ou du chiffon
const GLIDE_RATE = 3;                // 1/s : le regard rejoint la porte en une seconde environ
const idsOf = (signals, kind) => signals.filter((x) => x.kind === kind).map((x) => x.id);

// start : pose de départ { x, z, yaw, pitch } (fp/start.js), sinon le point d'apparition ; onSaid(visite) : un client vient de parler ; onEvents(liste) :
// évènements de la simulation depuis l'image d'avant (cette vue est la seule à les vider) ; extra(cible, invite) : invite complétée (s'entraîner).
export function createFpView({ game, renderer, hud, audio, getSettings, start = game.spawn(), onSaid = () => {}, onEvents = () => {}, extra = (t, invite) => invite }) {
  const plan = game.plan(); const PLAYER = plan.player;
  // Le pas s'allonge un peu avec l'endurance (Game.body().effects.marche), relu une fois par seconde.
  let speeds = Object.freeze({ walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed }); let strideAt = 0;
  function stride(dt) { strideAt -= dt; if (strideAt > 0) return; strideAt = 1; const k = game.body?.().effects.marche ?? 1; if (speeds.walkSpeed !== PLAYER.walkSpeed * k) speeds = Object.freeze({ walkSpeed: PLAYER.walkSpeed * k, runSpeed: PLAYER.runSpeed * k }); }
  const zones = parquetZones(plan); const phone = phoneSpot(plan); const bell = bellSpot(plan); const till = tillSpot(plan); const kiosk = kioskSpot(plan);
  let body = bodyAt(start); let motion = STILL;      // motion : élan et saut
  let target = null; let first = () => null; let cues = null; let ring = null; let shot = null; let promptCtx = {}; let glide = null;
  let beep = null;                   // s avant le bip de la borne : il sonne quand la carte touche le lecteur, pas quand le client s'arrête

  const eye = () => ({ x: body.x, y: PLAYER.eyeHeight + body.bob + (grounded(motion) ? lift(motion) : lift(motion, headroom(plan.openings, body, PLAYER.eyeHeight))), z: body.z });
  // Clients visés à leur position affichée (interpolée, ou assis sur une machine).
  const persons = () => game.visitorPoses().map((v) => ({ id: v.id, label: v.name || undefined, ...(renderer.anchorOf(v.id) ?? { x: v.x, z: v.z }) }));
  const aim = () => game.aim(eye(), viewDir(body.yaw, body.pitch), { persons: persons() });
  // L'équipe se contourne, mais ne se vise pas. Arrivé sur le joueur, un employé ne compte plus tant qu'il n'en est pas sorti : jamais coincé.
  const team = (p) => (renderer.staff?.solid ?? []).filter((c) => Math.hypot(c.x - p.x, c.z - p.z) > APART - 0.01);
  const step = (p, d) => game.stepPlayer(p, d, [...persons(), ...team(p)]);
  // Contexte des invites : côté du comptoir, téléphone qui sonne, mains levées, clients au comptoir.
  const contextOf = (signals) => ({ counterBusy: game.atCounter().length > 0, behindCounter: game.behindCounter(body),
    ringing: Boolean(game.ringing()), decisionIds: idsOf(signals, 'decision'), counterIds: idsOf(signals, 'counter') });

  // Invite de la cible : celle du ménage d'abord (first, donnée à frame ; elle parle parfois sans cible), sinon fp/prompts.js.
  const statusOf = (t) => (t.kind === 'item' ? itemStatus(game.state.items.find((i) => i.id === t.id), game.moveBlock(t.id)) : null);
  const promptOf = (t) => (t.id === CURTAIN ? curtainPrompt(game.curtain()) : promptFor(t, { ...promptCtx, status: statusOf(t), lent: isDemo(game.state.items.find((i) => i.id === t.id)) }));      // rideau : à maintenir, ou la raison d'attendre
  // Machine posée et libre : sa touche de déplacement s'ajoute, qu'on puisse ou non l'essuyer.
  const withMove = (t, invite) => (invite && t?.kind === 'item' && !game.moveBlock(t.id) ? { ...invite, move: true } : invite);
  const inviteOf = (t) => extra(t, withMove(t, first(t) ?? (t ? promptOf(t) : null)));

  // quiet : jeu suspendu (menu pause, voile) ; la sonnerie se tait puis reprend si l'appel sonne encore.
  // Clochette : un client ARRIVE à sa place au comptoir (signaux de la simulation) ; main levée : une nouvelle décision.
  function sounds(quiet, signals) {
    const events = game.events(); if (events.length) onEvents(events);
    const snap = cueSnapshot({ counterIds: idsOf(signals, 'counter'), ringingId: game.ringing()?.id ?? null, decisionIds: idsOf(signals, 'decision') });
    for (const c of cuesBetween(cues, snap, events)) {
      if (c.cue === 'bell') { audio.play(SOUNDS.BELL, { at: bell }); renderer.ringBell?.(); }
      else if (c.cue === 'till') audio.play(SOUNDS.TILL, { at: till });
      else if (c.cue === 'badge') beep = BADGE.read;
      else if (c.cue === 'hand') { const s = signals.find((x) => x.kind === 'decision' && x.id === c.id); audio.play(SOUNDS.HAND_RAISE, { at: s ? { x: s.x, y: HAND_Y, z: s.z } : null }); }
      else if (c.cue === 'said') onSaid(c.id);
      else if (c.cue === 'shutter') audio.play(SOUNDS.SHUTTER_DOWN, { at: { x: (plan.door.x0 + plan.door.x1) / 2, y: SHUTTER_Y, z: 0 } });
    }
    const act = ringAction(Boolean(ring), { ringing: snap.ringing, quiet });
    if (act === 'start') { ring = audio.ring(phone); audio.speech?.preload(callVoices(game.ringing()?.callId)); }
    else if (act === 'stop') { ring.stop(); ring = null; }
    cues = snap;
  }

  // dt en secondes réelles ; playing : souris capturée et première personne affichée (sinon le corps ne bouge pas) ;
  // quiet : jeu suspendu (menu pause, voile), la sonnerie se tait ; camera : pose imposée (assis au PC), sinon l'œil du corps ;
  // signals : game.signals() de l'image (lu ici sinon) ; aim : false pendant une pose en main (ni visée ni invite) ;
  // gesture : un geste maintenu est en cours (drap, chiffon), l'invite a fait son travail et s'efface ;
  // isGoal(cible, clients au comptoir) : la cible visée est celle de l'étape en cours (touche orange) ;
  // invite(cible ou null) : invite du ménage, ou null pour laisser l'invite ordinaire.
  function frame(dt, { actions, playing, visible, quiet = false, camera = null, signals = null, aim: aiming = true, isGoal = null, gesture = false, invite: before = () => null }) {
    const s = getSettings(); const list = signals ?? game.signals(); first = before; stride(dt);
    if (glide && (!playing || camera || Object.values(actions).some(Boolean))) glide = null;      // le joueur bouge : il reprend la main
    if (glide) { const next = glideLook(body, glide, dt, GLIDE_RATE); if (next) body = withLook(body, next); else glide = null; }
    const r = stepBody(body, { actions, dt, enabled: playing && !camera, headBob: s.headBob, speeds, motion }, step);
    body = r.body; motion = r.motion; if (r.landed) audio.play(SOUNDS.LAND, { at: { x: body.x, y: FOOT_Y, z: body.z } });
    if (r.steps > 0) audio.play(footstepSound(surfaceAt(body, zones)), { at: { x: body.x, y: FOOT_Y, z: body.z }, gain: gesture ? SOFT_STEP : 1 });
    const e = eye();
    shot = camera ? { x: camera.x, y: camera.y, z: camera.z, yaw: camera.yaw, pitch: camera.pitch, fov: s.fov }
      : { ...e, yaw: body.yaw, pitch: body.pitch, fov: s.fov };
    renderer.setFp(shot);
    audio.setListener(shot);
    sounds(quiet, list);
    if (beep !== null && (beep -= dt) <= 0) { beep = null; audio.play(SOUNDS.BADGE, { at: kiosk }); }
    promptCtx = contextOf(list);
    target = visible && !camera && aiming ? aim() : null;
    const invite = playing && !gesture && aiming ? inviteOf(target) : null;
    hud.setPrompt(invite && !invite.info && isGoal?.(target, promptCtx.counterIds) ? { ...invite, goal: true } : invite);
  }

  return {
    frame,
    look(dx, dy) { const s = getSettings(); glide = null; body = withLook(body, look(body, dx, dy, { sensitivity: s.sensitivity, invertY: s.invertY })); },
    // Flèches du clavier (fp/input.js heldTurn) : le regard tourne tant qu'elles sont tenues.
    turn(turn, dt) { const next = turnBy(body, turn, dt); if (next !== body) { glide = null; body = withLook(body, next); } },
    // Le regard glisse vers un point (le rideau qui descend) ; la souris, les flèches ou un pas l'arrêtent aussitôt. still : il y est d'un coup.
    turnTo(p, { still = false } = {}) { const dx = p.x - body.x; const dz = p.z - body.z; const to = { yaw: Math.atan2(dx, dz), pitch: Math.atan2(p.y - PLAYER.eyeHeight, Math.hypot(dx, dz)) }; glide = still ? null : to; if (still) body = withLook(body, to); },
    // Clochette du comptoir : elle sonne, autant de fois qu'on veut. Rien d'autre ne se passe.
    ringBell() { audio.play(SOUNDS.BELL, { at: bell }); renderer.ringBell?.(); },
    // E ou clic gauche : vise, puis une seule commande. Renvoie { target, result } ou null si rien n'est visé.
    interact() {
      const t = aim(); target = t;
      return t ? { target: t, result: game.interactAt(t.id, eye(), { persons: persons() }) } : null;
    },
    aim() { target = aim(); return target; },
    teleport(pos) { const b = teleportBody(body, pos); if (b) { body = b; glide = null; motion = STILL; } return Boolean(b); },
    // Sauter (fp/leap.js) : l'appelant sait s'il a les mains libres. Rend faux en l'air.
    jump() { if (!grounded(motion)) return false; motion = jump(motion); audio.play(SOUNDS.JUMP, { at: { x: body.x, y: FOOT_Y, z: body.z } }); return true; },
    // Caméra rendue à la dernière image (œil du corps, ou pose imposée) : sert aux indicateurs en bord d'écran.
    cameraView() { return shot ?? { ...eye(), yaw: body.yaw, pitch: body.pitch, fov: getSettings().fov }; },
    get eye() { return eye(); },
    get body() { return body; },
    get target() { return target; },
    get prompt() { return inviteOf(target); },
    // Œil et regard de cette image, repère du plan : gestes du ménage.
    sight: () => ({ eye: eye(), dir: viewDir(body.yaw, body.pitch) }),
    dispose() { ring?.stop(); },
  };
}
