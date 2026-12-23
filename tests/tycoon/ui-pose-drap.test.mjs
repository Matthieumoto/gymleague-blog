// J1b, intégration B (ui/) : pose en main en première personne (D9), invites de la vue et crochets locaux.
// Faux rendu, faux HUD, faux son : aucune règle ici, la validité vient de validatePlacement (Game.canPlace). Rien n'est sauvegardé.
// Le drap et le chiffon de l'ancien aperçu sont passés dans le jeu : drap-geste.test.mjs, menage-*.test.mjs, apercu-salle.test.mjs.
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
  assert.deepEqual([look.ok, look.tone, look.hatched, look.message], [false, 'refused', true, 'Superposition avec Module de quatre casiers.'], 'collé au mur, il tombe sur les casiers');
  assert.equal(env.log.ghosts.at(-1).hatched, true);
  assert.equal(env.log.ghosts.at(-1).ok, false);
  const before = g.state.inventory.length;
  const r = pc.commit({ x: 10.6, z: 5 });
  assert.equal(r.ok, false);
  assert.equal(r.message, 'Superposition avec Module de quatre casiers.');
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

// --- Invites du ménage et visée coupée pendant la pose (fpview) ---------------------------------
async function fpEnv(game) {
  const { createFpView } = await S('ui/fpview.js');
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const log = { prompts: [] };
  const renderer = { setFp() {}, anchorOf: () => null };
  const hud = { setPrompt: (p) => log.prompts.push(p ? { ...p } : null) };
  const audio = { play() {}, ring: () => ({ stop() {} }), setListener() {} };
  return { fp: createFpView({ game, renderer, hud, audio, getSettings: () => DEFAULT_SETTINGS }), log };
}

test('fpview : le ménage donne son invite, sinon l’invite ordinaire ; aucune visée ni invite pendant une pose', async () => {
  const { Game } = await S('game.js');
  const g = Game.fresh({ dev: true, preview: 'salle' });
  const { fp, log } = await fpEnv(g);
  const image = (o = {}) => fp.frame(0.016, { actions: {}, playing: true, visible: true, invite: (t) => (t.kind === 'renov' ? { text: 'Retirer le drap', hold: true } : null), ...o });
  fp.teleport({ x: 7.6, z: 8.85, yaw: 0, pitch: 0 }); image();
  assert.equal(fp.target?.id, 'sheet_mirror'); assert.deepEqual(log.prompts.at(-1), { text: 'Retirer le drap', hold: true }); assert.deepEqual(fp.prompt, { text: 'Retirer le drap', hold: true });
  image({ isGoal: () => true }); assert.equal(log.prompts.at(-1).goal, true, 'touche orange à l’étape des draps');
  const { sight } = fp; assert.deepEqual(sight().eye, fp.eye); assert.ok(sight().dir.z > 0.99, 'le regard va vers le fond');
  fp.teleport({ x: 1.625, z: 1.125, yaw: 0, pitch: 0 }); const pc = g.plan().pc; const dx = (pc.x0 + pc.x1) / 2 - 1.625; const dz = pc.z0 - 1.125;
  fp.teleport({ x: 1.625, z: 1.125, yaw: Math.atan2(dx, dz), pitch: Math.atan2((pc.y0 + pc.y1) / 2 - EYE_Y, Math.hypot(dx, dz)) }); image(); assert.equal(fp.target?.id, 'pc'); assert.ok(log.prompts.at(-1).text, 'l’invite ordinaire garde la main');
  image({ aim: false }); assert.deepEqual([fp.target, log.prompts.at(-1)], [null, null], 'pose en cours : pas de visée');
});

// --- Crochets locaux : bouton de la souris tenu, état de la pose et du ménage ---------
test('fphooks : mouse(down|up) par les écouteurs du jeu ; mode() expose la pose et le ménage', async () => {
  const { createFpHooks } = await S('ui/fphooks.js');
  const before = globalThis.MouseEvent;
  globalThis.MouseEvent = class { constructor(type, init) { this.type = type; Object.assign(this, init); } };
  try {
    const events = [];
    const input = { state: { mode: 'play', sheetOpen: false }, emulateLock() {} };
    const fp = { body: { x: 1, z: 2, yaw: 0, pitch: 0 }, teleport: () => true, aim: () => null, look() {} };
    const doc = { querySelector: () => null, dispatchEvent: (e) => events.push([e.type, e.button]) };
    const hooks = createFpHooks({ fp, input, interact: () => null, paused: () => false, win: { dispatchEvent() {} }, doc,
      screens: () => ({ view: 'fp', sheet: null, placing: true, card: false, radial: false, seat: 'standing', place: { x: 6, z: 5.5, rot: 1, tone: 'ok' }, clean: { holding: true, tool: 'cloth', quiet: false, photo: false } }) });
    assert.equal(hooks.mouse('down'), 'play');
    hooks.mouse('up');
    assert.equal(hooks.mouse('sideways'), null, 'bord inconnu');
    assert.deepEqual(events, [['mousedown', 0], ['mouseup', 0]]);
    const m = hooks.mode();
    assert.deepEqual(m.place, { x: 6, z: 5.5, rot: 1, tone: 'ok' });
    assert.deepEqual(m.clean, { holding: true, tool: 'cloth', quiet: false, photo: false });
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
