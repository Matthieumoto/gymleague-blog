// J1b, intégration B (ui/) : pose en main en première personne (D9) et aperçu « drap et chiffon » (D10).
// Faux rendu, faux HUD, faux son : aucune règle ici, la validité vient de validatePlacement (Game.canPlace) et l'aperçu de
// game.preview (sim/preview.js). Rien n'est sauvegardé.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const EYE_Y = 1.65;
// Vise le point du sol (x, z) depuis (fx, fz) : cap 0 = +z, tangage négatif vers le bas.
const viewTo = (fx, fz, x, z, y = 0) => {
  const dx = x - fx; const dz = z - fz;
  return { eye: { x: fx, y: EYE_Y, z: fz }, yaw: Math.atan2(dx, dz), pitch: Math.atan2(y - EYE_Y, Math.hypot(dx, dz)) };
};
function placeEnv(game) {
  const log = { ghosts: [], looks: [] };
  const renderer = { setGhost: (def, x, z, rot, ok, opts) => log.ghosts.push(def ? { def, x, z, rot, ok, hatched: Boolean(opts?.hatched) } : null) };
  const hud = { setPlacement: (l) => log.looks.push(l) };
  return { log, renderer, hud };
}
async function avecTapis() {
  const g = await etatApresQ03();
  g.state.cashCents = 500000;
  assert.equal(g.buy('treadmill_refurb', 'r_tapis').ok, true);
  return g;
}

// --- Pose en main (D9) -------------------------------------------------------------------------
test('placectl : la machine suit le sol visé (aimant 50 cm), fantôme vert et consigne ; clic → Game.place, fin de pose', async () => {
  const g = await avecTapis();
  const { createPlaceControl } = await S('ui/placectl.js');
  const env = placeEnv(g);
  const pc = createPlaceControl({ game: g, renderer: env.renderer, hud: env.hud });
  assert.equal(pc.active, false);
  assert.equal(pc.frame({ view: 'fp', ...viewTo(6, 3, 6, 5.6), player: { x: 6, z: 3 } }), null, 'rien à faire sans pose');
  const uid = g.state.inventory.find((i) => i.def === 'treadmill').uid;
  pc.start({ uid, def: 'treadmill' });
  assert.equal(pc.active, true);
  const look = pc.frame({ view: 'fp', ...viewTo(6, 3, 6.1, 5.6), player: { x: 6, z: 3 } });
  assert.deepEqual([pc.state.x, pc.state.z, pc.state.rot, pc.step], [6, 5.5, 0, 0.5], 'aimanté à 50 cm');
  assert.deepEqual([look.ok, look.tone, look.hatched], [true, 'ok', false]);
  assert.deepEqual(env.log.ghosts.at(-1), { def: 'treadmill', x: 6, z: 5.5, rot: 0, ok: true, hatched: false });
  assert.equal(env.log.looks.at(-1).message, 'Clic pour poser ici.');
  assert.match(env.log.looks.at(-1).hint, /R pour pivoter · M : aimant 50 cm · Tab : vue plan · clic droit pour annuler/);
  const r = pc.commit({ x: 6, z: 3 });
  assert.equal(r.ok, true, r.message);
  assert.equal(pc.active, false, 'pose finie');
  const it = g.state.items.find((i) => i.def === 'treadmill');
  assert.deepEqual([it.x, it.z, it.rot, it.stored], [6, 5.5, 0, false]);
  assert.equal(env.log.ghosts.at(-1), null, 'fantôme retiré');
  assert.equal(env.log.looks.at(-1), null, 'consigne retirée');
});

test('placectl : refus en rouge hachuré avec le message de validatePlacement ; le clic refusé garde la pose', async () => {
  const g = await avecTapis();
  const { createPlaceControl } = await S('ui/placectl.js');
  const env = placeEnv(g);
  const pc = createPlaceControl({ game: g, renderer: env.renderer, hud: env.hud });
  pc.start({ uid: g.state.inventory[0].uid, def: 'treadmill' });
  const look = pc.frame({ view: 'fp', ...viewTo(10.6, 5, 11.9, 5), player: { x: 10.6, z: 5 } });
  assert.deepEqual([look.ok, look.tone, look.hatched, look.message], [false, 'refused', true, 'Ça dépasse du local.']);
  assert.equal(env.log.ghosts.at(-1).hatched, true);
  assert.equal(env.log.ghosts.at(-1).ok, false);
  const before = g.state.inventory.length;
  const r = pc.commit({ x: 10.6, z: 5 });
  assert.equal(r.ok, false);
  assert.equal(r.message, 'Ça dépasse du local.');
  assert.equal(pc.active, true, 'la pose continue après un refus');
  assert.equal(g.state.inventory.length, before);
  // Sur le joueur : refusé aussi (le joueur est passé à validatePlacement).
  const onMe = pc.frame({ view: 'fp', ...viewTo(6, 5.4, 6, 5.5), player: { x: 6, z: 5.4 } });
  assert.equal(onMe.ok, false);
});

test('placectl : R pivote, M change l’aimant (gardé d’une pose à l’autre), vue plan par moveTo, annulation', async () => {
  const g = await avecTapis();
  const { createPlaceControl } = await S('ui/placectl.js');
  const env = placeEnv(g);
  const pc = createPlaceControl({ game: g, renderer: env.renderer, hud: env.hud });
  assert.equal(pc.keyAction('KeyR', 'r'), null, 'aucune touche prise sans pose');
  pc.start({ uid: g.state.inventory[0].uid, def: 'treadmill' });
  assert.equal(pc.keyAction('KeyR', 'r'), 'rotate');
  assert.equal(pc.keyAction('Semicolon', 'm'), 'snap', 'M en AZERTY');
  assert.equal(pc.keyAction('KeyW', 'z'), null);
  assert.equal(pc.keyAction('Backspace', 'Backspace'), 'cancel');
  pc.key('rotate'); assert.equal(pc.state.rot, 1);
  pc.frame({ view: 'fp', ...viewTo(6, 3, 6.1, 5.6), player: { x: 6, z: 3 } });
  pc.key('snap');
  assert.equal(pc.step, 0.25);
  assert.deepEqual([pc.state.x, pc.state.z], [6, 5.5], 'ré-aimanté depuis le point brut, sans saut');
  for (let k = 0; k < 3; k += 1) pc.key('rotate');
  assert.equal(pc.state.rot, 0, 'quatre quarts de tour : retour au départ');
  // Vue plan : le point vient du rendu (déjà aimanté), le fantôme suit sans visée de la caméra.
  pc.moveTo({ x: 6, z: 6.25 });
  const look = pc.frame({ view: 'plan', player: { x: 6, z: 3 } });
  assert.deepEqual([pc.state.x, pc.state.z], [6, 6.25]);
  assert.equal(look.ok, true);
  assert.equal(env.log.looks.at(-1), null, 'en vue plan, la consigne est dans la barre de pose, pas dans le HUD');
  pc.cancel();
  assert.deepEqual([pc.active, env.log.ghosts.at(-1)], [false, null]);
  pc.start({ itemId: 'i1', def: 'bench', rot: 0 });
  assert.equal(pc.step, 0.25, 'aimant gardé');
  pc.frame({ view: 'fp', ...viewTo(6, 3, 6, 6.6), player: { x: 6, z: 3 } });
  const moved = pc.commit({ x: 6, z: 3 });
  assert.equal(moved.ok, true, moved.message);
  const bench = g.state.items.find((i) => i.id === 'i1');
  assert.deepEqual([bench.x, bench.z], [6, 6.5], 'déplacement d’une machine posée (ignoreId)');
  assert.deepEqual(pc.commit({ x: 6, z: 3 }), { ok: false, message: '' }, 'plus de pose : rien');
});

// JOU-01 : depuis la réserve ou le bureau, la visée qui traverse un mur plein est refusée ; le fantôme reste au pied du mur.
// Le passage est ouvert côté comptoir et fermé au fond par un muret (J1c) : par-dessus, on voit la salle et l'on peut y poser.
test('placectl : pas de pose à travers un mur plein (réserve vers la salle) ; par-dessus un muret, oui', async () => {
  const g = await avecTapis();
  const { createPlaceControl } = await S('ui/placectl.js');
  const env = placeEnv(g);
  const pc = createPlaceControl({ game: g, renderer: env.renderer, hud: env.hud });
  const uid = g.state.inventory.find((i) => i.def === 'treadmill').uid;
  pc.start({ uid, def: 'kettlebell_rack' });   // un objet qui tient entre la réserve et le banc
  const wall = g.plan().walls.find((w) => w.id === 'wing_back');
  const at = { x: 1.6, z: 3 };
  const fromReserve = { eye: { x: at.x, y: EYE_Y, z: at.z }, yaw: 0, pitch: Math.atan2(-EYE_Y, 3) };
  assert.equal(g.canPlace('kettlebell_rack', 1.5, 6, 1, { player: at }).ok, true, 'le point visé derrière la cloison est valide en soi');
  pc.key('rotate');
  const look = pc.frame({ view: 'fp', ...fromReserve, player: at });
  assert.deepEqual([look.ok, look.tone, look.hatched, look.message], [false, 'refused', true, 'Un mur cache cet endroit. Vise un sol que tu vois.']);
  assert.ok(pc.state.aim.z <= wall.z0, `fantôme du côté du joueur (${pc.state.aim.z})`);
  assert.deepEqual([env.log.ghosts.at(-1).ok, env.log.ghosts.at(-1).hatched], [false, true]);
  assert.equal(env.log.looks.at(-1).message, 'Un mur cache cet endroit. Vise un sol que tu vois.');
  const before = g.state.inventory.length;
  assert.deepEqual(pc.commit(at), { ok: false, message: 'Un mur cache cet endroit. Vise un sol que tu vois.' });
  assert.equal(pc.active, true, 'la pose continue');
  assert.equal(g.state.inventory.length, before, 'rien posé');
  pc.start({ uid, def: 'treadmill' }); const passage = { x: 2.75, z: 3.5 };
  const low = pc.frame({ view: 'fp', eye: { ...passage, y: EYE_Y }, yaw: Math.atan2(2.75, 3), pitch: -0.35, player: passage });
  assert.deepEqual([pc.state.hidden, low.ok], [false, true], 'du passage, par-dessus le muret du fond, le sol de la salle se voit');
  const over = pc.frame({ view: 'fp', eye: { x: 2.75, y: EYE_Y, z: 2.4 }, yaw: Math.PI / 2, pitch: -0.4, player: { x: 2.75, z: 2.4 } });
  assert.equal(pc.state.hidden, false, 'par-dessus le comptoir, le sol de la salle se voit');
  assert.ok(over, 'le fantôme suit');
  // Retour dans la salle : la visée voit le sol, la pose est acceptée.
  const ok = pc.frame({ view: 'fp', ...viewTo(6, 3, 6.1, 5.6), player: { x: 6, z: 3 } });
  assert.equal(ok.ok, true);
  assert.equal(pc.commit({ x: 6, z: 3 }).ok, true);
});

test('placectl : sans point visé valide, le clic dit quoi faire', async () => {
  const g = await avecTapis();
  const { createPlaceControl } = await S('ui/placectl.js');
  const env = placeEnv(g);
  const pc = createPlaceControl({ game: g, renderer: env.renderer, hud: env.hud });
  pc.start({ uid: g.state.inventory[0].uid, def: 'treadmill' });
  assert.equal(pc.frame({ view: 'fp', eye: null, yaw: 0, pitch: 0, player: null }), null);
  assert.deepEqual(pc.commit({ x: 6, z: 3 }), { ok: false, message: 'Vise le sol pour poser la machine.' });
});

// --- Aperçu « drap et chiffon » (D10) ----------------------------------------------------------
test('previewPrompt : retirer le drap (maintenir), essuyer au chiffon (maintenir), rien quand le banc est propre', async () => {
  const { previewPrompt } = await S('ui/previewctl.js');
  assert.deepEqual(previewPrompt('covered'), { text: 'Retirer le drap', hold: true });
  assert.deepEqual(previewPrompt('dirty'), { text: 'Essuyer le banc au chiffon', hold: true });
  assert.equal(previewPrompt('clean'), null);
  assert.equal(previewPrompt(undefined), null);
});

test('maskToRGBA : texel propre transparent, texel sale gris d’autant plus opaque qu’il est sale ; ligne 0 = v 0', async () => {
  const { maskToRGBA } = await S('ui/previewctl.js');
  const data = new Uint8Array(4); data[0] = 0; data[1] = 60; data[2] = 255; data[3] = 128;
  const out = maskToRGBA({ size: 2, data });
  assert.equal(out.length, 16);
  assert.equal(out[3], 0, 'propre : alpha nul');
  assert.ok(out[7] > 0 && out[11] > out[7], 'plus sale, plus opaque');
  assert.ok(out[11] <= 240, 'jamais tout à fait opaque');
  const reuse = new Uint8ClampedArray(16);
  assert.equal(maskToRGBA({ size: 2, data }, reuse), reuse, 'tampon réutilisé');
});

test('strokePath : points intermédiaires réguliers entre deux visées, aucun trou au chiffon', async () => {
  const { strokePath } = await S('ui/previewctl.js');
  assert.deepEqual(strokePath(null, { u: 0.5, v: 0.5 }, 0.03), [{ u: 0.5, v: 0.5 }]);
  const pts = strokePath({ u: 0, v: 0 }, { u: 0.3, v: 0 }, 0.1);
  assert.deepEqual(pts.map((p) => Math.round(p.u * 100) / 100), [0.1, 0.2, 0.3]);
  assert.equal(strokePath({ u: 0.2, v: 0.2 }, { u: 0.2, v: 0.2 }, 0.03).length, 1, 'immobile : un trait sur place');
  assert.ok(strokePath({ u: 0, v: 0 }, { u: 1, v: 1 }, 0.001).length <= 64, 'plafond de traits par image');
});

function previewEnv(preview) {
  const log = { holds: [], cleans: [], tools: [], says: [], plays: [], loops: [], view: [] };
  const hud = { setHold: (x) => log.holds.push(x), setClean: (x) => log.cleans.push(x), setTool: (x) => log.tools.push(x) };
  const loop = { active: true, sets: [], set(i) { this.sets.push(i); }, move() {}, stop() { this.active = false; log.loops.push('stop'); } };
  const audio = { play: (n, o) => log.plays.push([n, o?.at ?? null]), loop: (n, o) => { log.loops.push(n); loop.active = true; return loop; } };
  const view = { removeDrape: () => log.view.push('removeDrape'), setMask: (m) => log.view.push(['mask', m.data.length]), sparkle: () => log.view.push('sparkle') };
  return { log, hud, audio, view, loop, say: (m) => log.says.push(m) };
}
async function previewSetup() {
  const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true, preview: 'drap' });
  const { createPreviewControl } = await S('ui/previewctl.js');
  const env = previewEnv(g.preview);
  const ctl = createPreviewControl({ preview: g.preview, hud: env.hud, audio: env.audio, view: env.view, say: env.say });
  return { g, env, ctl, id: g.preview.bench.id };
}

test('previewctl : maintenir E 1,6 s sur le drap (anneau) le retire ; viser ailleurs annule ; le clic seul ne retire rien', async () => {
  const { g, env, ctl, id } = await previewSetup();
  assert.equal(ctl.begin('use', 'covered'), true, 'le clic sur le drap est pris (message)');
  assert.equal(env.log.says.at(-1), 'Maintiens E pour retirer le drap.');
  assert.equal(ctl.holding, false);
  assert.equal(ctl.begin('interact', 'covered'), true);
  assert.equal(ctl.holding, true);
  for (let k = 0; k < 8; k += 1) ctl.tick(0.1, { aimedId: id });
  const ring = env.log.holds.at(-1);
  assert.equal(ring.label, 'Retirer le drap');
  assert.ok(Math.abs(ring.progress - 0.5) < 1e-6, `anneau à mi-course (${ring.progress})`);
  ctl.tick(0.1, { aimedId: 'pc' });
  assert.deepEqual([ctl.holding, env.log.holds.at(-1), g.preview.stage], [false, null, 'covered'], 'viser ailleurs annule');
  ctl.begin('interact', 'covered');
  for (let k = 0; k < 8; k += 1) ctl.tick(0.1, { aimedId: id });
  ctl.end('interact');
  assert.deepEqual([ctl.holding, env.log.holds.at(-1), g.preview.stage], [false, null, 'covered'], 'relâcher avant la fin annule');
  ctl.begin('interact', 'covered');
  for (let k = 0; k < 17; k += 1) ctl.tick(0.1, { aimedId: id });
  assert.equal(g.preview.stage, 'dirty', 'drap retiré');
  assert.deepEqual(env.log.view, ['removeDrape']);
  assert.deepEqual(env.log.plays.map(([n]) => n), ['sheet_slide']);
  assert.equal(env.log.tools.at(-1), 'cloth', 'chiffon en main');
  assert.equal(ctl.tool, 'cloth');
  assert.equal(env.log.says.at(-1), 'Chiffon en main : maintiens le clic sur le banc.');
  assert.deepEqual(env.log.cleans.at(-1), { label: 'Banc', percent: 0, done: false }, 'pourcentage affiché dès le drap retiré');
  assert.equal(env.log.holds.at(-1), null);
});

test('previewctl : maintenir le clic sur le banc frotte (son en boucle), le masque et le pourcentage suivent ; 100 % → étincelles, carillon', async () => {
  const { g, env, ctl, id } = await previewSetup();
  g.preview.removeSheet(); ctl.sync();
  assert.equal(ctl.tool, 'cloth', 'drap déjà retiré : chiffon en main');
  assert.equal(ctl.begin('use', 'dirty'), true);
  assert.equal(ctl.rubbing, true);
  assert.deepEqual(env.log.loops, ['rub']);
  ctl.tick(0.016, { aimedId: id, uv: { u: 0.5, v: 0.5 } });
  ctl.tick(0.016, { aimedId: id, uv: { u: 0.6, v: 0.5 } });
  assert.ok(g.preview.percent > 0, 'un peu plus propre');
  assert.ok(env.log.view.some((x) => Array.isArray(x) && x[0] === 'mask' && x[1] === 128 * 128), 'texture renvoyée à chaque trait');
  const shown = env.log.cleans.at(-1);
  assert.equal(shown.label, 'Banc');
  assert.equal(shown.percent, g.preview.percent);
  assert.ok(env.loop.sets.at(-1) > 0, 'le frottement s’entend quand le chiffon bouge');
  ctl.tick(0.016, { aimedId: null, uv: null });
  assert.equal(env.loop.sets.at(-1), 0, 'chiffon hors du banc : silence');
  ctl.end('use');
  assert.deepEqual([ctl.rubbing, env.loop.active], [false, false], 'relâcher arrête le frottement');
  // Balayage complet de la surface : le banc devient propre une seule fois.
  ctl.begin('use', 'dirty');
  for (let v = 0; v <= 1.0001 && !g.preview.done; v += 0.04) for (let u = 0; u <= 1.0001; u += 0.04) ctl.tick(0.016, { aimedId: id, uv: { u, v } });
  assert.equal(g.preview.done, true);
  assert.equal(env.log.view.filter((x) => x === 'sparkle').length, 1, 'étincelles une fois');
  assert.deepEqual(env.log.plays.filter(([n]) => n === 'chime').length, 1, 'carillon une fois');
  assert.equal(env.log.says.at(-1), 'Banc propre');
  assert.deepEqual(env.log.cleans.at(-1), { label: 'Banc', percent: 100, done: true });
  assert.equal(ctl.rubbing, false, 'le frottement s’arrête au signal');
  assert.equal(env.log.tools.at(-1), null, 'chiffon rangé');
  for (let k = 0; k < 40; k += 1) ctl.tick(0.1, {});
  assert.equal(env.log.cleans.at(-1), null, '« Banc propre » s’efface après quelques secondes');
  assert.equal(ctl.begin('use', 'clean'), true);
  assert.equal(env.log.says.at(-1), 'Banc propre.');
});

test('previewctl : sans aperçu ou geste inconnu, rien n’est pris ; dispose coupe le son', async () => {
  const { createPreviewControl } = await S('ui/previewctl.js');
  const env = previewEnv(null);
  const none = createPreviewControl({ preview: null, hud: env.hud, audio: env.audio, view: env.view, say: env.say });
  assert.equal(none.begin('interact', 'covered'), false);
  none.tick(0.1, {}); none.end('use'); none.sync(); none.dispose();
  const { g, env: e2, ctl } = await previewSetup();
  g.preview.removeSheet(); ctl.sync();
  assert.equal(ctl.begin('plan', 'dirty'), false);
  ctl.begin('interact', 'dirty');
  assert.equal(ctl.rubbing, true, 'E maintenu frotte aussi');
  ctl.dispose();
  assert.equal(e2.loop.active, false);
});

// --- Invites de l'aperçu et visée coupée pendant la pose (fpview) ---------------------------------
async function fpEnv(game) {
  const { createFpView } = await S('ui/fpview.js');
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const log = { prompts: [] };
  const renderer = { setFp() {}, anchorOf: () => null };
  const hud = { setPrompt: (p) => log.prompts.push(p ? { ...p } : null) };
  const audio = { play() {}, ring: () => ({ stop() {} }), setListener() {} };
  return { fp: createFpView({ game, renderer, hud, audio, getSettings: () => DEFAULT_SETTINGS }), log };
}

test('fpview : invite de l’aperçu selon l’étape (maintenir E) ; aucune visée ni invite pendant une pose', async () => {
  const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true, preview: 'drap' });
  const { fp, log } = await fpEnv(g);
  const b = g.preview.bench;
  fp.teleport({ x: b.x, z: b.z - 1, yaw: 0, pitch: Math.atan2(b.h - EYE_Y, 1) });
  fp.frame(0.016, { actions: {}, playing: true, visible: true });
  assert.equal(fp.target?.id, 'preview_bench');
  assert.deepEqual(log.prompts.at(-1), { text: 'Retirer le drap', hold: true });
  g.preview.removeSheet();
  fp.frame(0.016, { actions: {}, playing: true, visible: true });
  assert.deepEqual(log.prompts.at(-1), { text: 'Essuyer le banc au chiffon', hold: true });
  fp.frame(0.016, { actions: {}, playing: true, visible: true, aim: false });
  assert.deepEqual([fp.target, log.prompts.at(-1)], [null, null], 'pose en cours : pas de visée');
});

// --- Crochets locaux : bouton de la souris tenu (chiffon) et état de la pose et de l'aperçu ---------
test('fphooks : mouse(down|up) par les écouteurs du jeu ; mode() expose la pose et l’aperçu', async () => {
  const { createFpHooks } = await S('ui/fphooks.js');
  const before = globalThis.MouseEvent;
  globalThis.MouseEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try {
    const events = [];
    const input = { state: { mode: 'play', sheetOpen: false }, emulateLock() {} };
    const fp = { body: { x: 1, z: 2, yaw: 0, pitch: 0 }, teleport: () => true, aim: () => null, look() {} };
    const doc = { querySelector: () => null, dispatchEvent: (e) => events.push([e.type, e.button]) };
    const hooks = createFpHooks({ fp, input, interact: () => null, paused: () => false, win: { dispatchEvent() {} }, doc,
      screens: () => ({ view: 'fp', sheet: null, placing: true, card: false, radial: false, seat: 'standing', place: { x: 6, z: 5.5, rot: 1, tone: 'ok' }, preview: { stage: 'dirty', percent: 12.5, tool: 'cloth' } }) });
    assert.equal(hooks.mouse('down'), 'play');
    hooks.mouse('up');
    assert.equal(hooks.mouse('sideways'), null, 'bord inconnu');
    assert.deepEqual(events, [['mousedown', 0], ['mouseup', 0]]);
    const m = hooks.mode();
    assert.deepEqual(m.place, { x: 6, z: 5.5, rot: 1, tone: 'ok' });
    assert.deepEqual(m.preview, { stage: 'dirty', percent: 12.5, tool: 'cloth' });
  } finally { if (before === undefined) delete globalThis.MouseEvent; else globalThis.MouseEvent = before; }
});

// --- Q08 jouée au PC : « Comparer » reste proposé après le retour -------------------------------
// Le rappel (callbacks) est consommé au matin du jour du retour : le bouton ne doit pas disparaître avec lui.
test('Avis du PC : « Comparer » est proposé dès l’essai prévu et reste après le retour (rappel consommé au matin)', async () => {
  const env = installFakeDocument();
  try {
    const g = await etatApresQ03();
    const { createDesktop } = await S('ui/pc/desktop.js'); const { plainFace } = await S('fp/face.js');
    const pc = createDesktop({ game: g, say: (r) => r, rid: () => 'op', face: plainFace, machine: () => env.doc.createElement('span'), startPlacing: () => {}, onLeave: () => {}, still: () => true, win: null, page: () => ({ width: 1280, height: 720, rem: 16 }) });
    const s = g.state;
    s.reviews.push({ id: 'r1', personId: 'nora', visitId: 'v0', read: true, day: 1, rating: 2, text: 'Pas de banc libre.' });
    s.visits.v0 = { id: 'v0', personId: 'nora', day: 1, steps: [], closed: true };
    const compareShown = () => {
      pc.open();
      pc.el.querySelector('.pc-desk').querySelector('[data-app="reviews"]').click();
      const shown = pc.el.querySelectorAll('button').some((b) => b.textContent === 'Comparer');
      pc.close();
      return shown;
    };
    assert.equal(compareShown(), false, 'aucun essai prévu : rien à comparer');
    s.callbacks = [{ personId: 'nora', day: s.day + 1, t: 0, free: true, retryOf: 'v0', need: 'bench' }];
    assert.equal(compareShown(), true, 'essai prévu');
    s.callbacks = [];
    const schedule = s.schedule;
    s.schedule = [{ t: 0, personId: 'nora', callback: { retryOf: 'v0', free: true } }];
    assert.equal(compareShown(), true, 'jour du retour : rappel passé au programme du jour');
    s.schedule = schedule;
    s.visits.v9 = { id: 'v9', personId: 'nora', day: 2, steps: [], retryOf: 'v0', closed: true };
    assert.equal(compareShown(), true, 'retour fait, rappel consommé : le bouton reste');
  } finally { env.restore(); }
});
