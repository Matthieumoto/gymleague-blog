// Marcher plus vite, courir vraiment, sauter (retour de Matt : « augmenter un peu la vitesse et pouvoir sauter ») : élan, saut, collisions, touche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs';

const RIEN = Object.freeze({ forward: false, back: false, left: false, right: false, run: false }); const AVANT = Object.freeze({ ...RIEN, forward: true }); const COURSE = Object.freeze({ ...AVANT, run: true });
const libre = (p, d) => ({ x: p.x + d.x, z: p.z + d.z }); const pres = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} au lieu de ${b}`);
const outils = async () => ({ ...(await S('fp/frame.js')), ...(await S('fp/leap.js')), PLAYER: (await S('data/config.js')).CFG.player });
// Avance le joueur image par image : quoi(i) rend les touches tenues ; saute : temps du saut (s) ou null.
function joue(o, { depart = { x: 0, z: 0 }, yaw = 0, fps = 60, duree = 1, touches, saut = null, pas = libre, vitesses = o.PLAYER, headBob = false }) {
  let b = o.bodyAt({ ...depart, yaw }); let m = o.STILL; const suite = []; const dt = 1 / fps; let fait = false;
  for (let t = 0; t < duree - 1e-9; t += dt) { if (saut !== null && !fait && t >= saut) { m = o.jump(m); fait = true; } const r = o.stepBody(b, { actions: touches(t), dt, enabled: true, headBob, speeds: vitesses, motion: m }, pas); b = r.body; m = r.motion; suite.push({ t: t + dt, x: b.x, z: b.z, y: o.lift(m), v: Math.hypot(m.vx, m.vz), steps: r.steps, landed: r.landed, bob: b.bob }); }
  return suite;
}

test('vitesses : marche vers 2,3 m/s, course vers 4,2 m/s, départ et arrêt en moins de trois dixièmes, même trajet à 20 et 144 images par seconde', async () => {
  const o = await outils(); pres(o.PLAYER.walkSpeed, 2.3, 0.05); pres(o.PLAYER.runSpeed, 4.2, 0.05);
  for (const [touches, v] of [[AVANT, 2.3], [COURSE, 4.2]]) {
    const s = joue(o, { touches: (t) => (t < 1 ? touches : RIEN), duree: 1.6 }); assert.ok(s[0].v < v * 0.4, 'il ne part pas d’un coup'); assert.ok(s.find((k) => k.v > v * 0.98).t < 0.3, 'départ vif'); assert.ok(s.find((k) => k.t > 1 && k.v < 0.01).t < 1.3, 'arrêt vif'); assert.ok(s.at(-1).z - s.find((k) => k.t >= 1).z < 0.5, 'il ne glisse pas');
    const loin = [20, 144].map((fps) => joue(o, { fps, touches: () => touches, duree: 2 }).at(-1).z); pres(loin[0], loin[1], 0.05, 'cadence');
  }
  const { STEP_LENGTH } = await S('fp/controls.js'); for (const [v, l] of [[2.3, STEP_LENGTH.walk], [4.2, STEP_LENGTH.run]]) assert.ok(v / l > 2 && v / l < 3.3, `${v / l} pas par seconde`);
});

test('saut : 45 cm et 0,55 s à toute cadence, élan gardé même touches relâchées, aucun pas en l’air, retour exact au sol', async () => {
  const o = await outils();
  for (const fps of [20, 30, 60, 144]) {
    const s = joue(o, { fps, saut: 0.5, duree: 1.8, touches: (t) => (t < 0.55 ? COURSE : RIEN) }); const enLair = s.filter((k) => k.y > 0); pres(Math.max(...s.map((k) => k.y)), 0.45, 0.02, `${fps} i/s hauteur`); pres(enLair.length / fps, 0.55, 1.01 / fps + 1e-9, `${fps} i/s durée`);
    assert.equal(s.filter((k) => k.landed).length, 1); assert.ok(enLair.every((k) => k.v > 4.1 && k.steps === 0), 'élan gardé, pas de pas'); assert.equal(s.at(-1).y, 0); assert.ok(s.at(-1).v === 0);
  }
  assert.equal(o.jump(o.jump(o.STILL)).air, 0); const enVol = Object.freeze({ ...o.STILL, air: 0.2 }); assert.equal(o.jump(enVol), enVol, 'pas de second saut en l’air');
});

test('réception : les genoux plient un peu, jamais en animations réduites', async () => {
  const o = await outils(); const bas = (headBob) => Math.min(...joue(o, { saut: 0, duree: 1.2, touches: () => RIEN, headBob }).map((k) => k.y)); assert.ok(bas(true) < -0.02 && bas(true) > -0.07); assert.equal(bas(false), 0);
});

test('on ne traverse rien et on ne monte sur rien : course, effets du corps au plus haut et sauts, à 20 et 10 images par seconde', async () => {
  const o = await outils(); const g = await clubEquipe({ seed: 3 }); const { circleHitsBox } = await S('sim/geometry.js'); const { stepPlayer, playerSolids } = await S('sim/player.js'); let graine = 7; const hasard = () => { graine = (graine * 16807) % 2147483647; return graine / 2147483647; };
  const solides = playerSolids(g.state.items); const v = { walkSpeed: 2.3 * 1.15, runSpeed: 4.2 * 1.15 }; const gens = [{ x: 5.5, z: 4.2 }, { x: 7, z: 5.5 }, { x: 3.4, z: 5.2 }]; const grille = g.playerGrid(); const coin = (i) => ({ x: (i % grille.cols + 0.5) * grille.cell, z: (Math.floor(i / grille.cols) + 0.5) * grille.cell });
  const libres = [...grille.blocked].map((b, i) => (b ? null : coin(i))).filter((p) => p && !solides.some((b) => circleHitsBox(p, 0.31, b)) && gens.every((c) => Math.hypot(c.x - p.x, c.z - p.z) > 0.6));
  const joint = (a, b) => { for (let k = 0; k <= 20; k += 1) if (solides.some((s) => circleHitsBox({ x: a.x + ((b.x - a.x) * k) / 20, z: a.z + ((b.z - a.z) * k) / 20 }, 0.05, s))) return false; return true; };
  for (const fps of [20, 10]) for (let k = 0; k < 160; k += 1) {
    const depart = libres[Math.floor(hasard() * libres.length)];
    joue(o, { depart, yaw: hasard() * 6.28, fps, duree: 2.5, saut: hasard(), vitesses: v, touches: () => COURSE, pas: (q, d) => { const n = stepPlayer(q, d, solides, { among: gens }); assert.ok(solides.every((b) => !circleHitsBox(n, 0.3 - 1e-6, b)), `dans un solide ${JSON.stringify(n)}`); assert.ok(gens.every((c) => Math.hypot(c.x - n.x, c.z - n.z) > 0.44), 'dans un client'); assert.ok(joint(q, n), 'à travers une cloison'); assert.ok(gens.every((c) => { const l = Math.hypot(n.x - q.x, n.z - q.z) || 1; const u = Math.max(0, Math.min(1, ((c.x - q.x) * (n.x - q.x) + (c.z - q.z) * (n.z - q.z)) / l ** 2)); return Math.hypot(q.x + (n.x - q.x) * u - c.x, q.z + (n.z - q.z) * u - c.z) > 0.2; }), 'à travers un client'); return n; } });
  }
});

test('un client arrivé sur le joueur ne le bloque pas : tout pas qui éloigne passe, et l’on glisse autour de lui', async () => {
  const { stepPlayer } = await S('sim/player.js'); const c = [{ x: 0.1, z: 0 }]; assert.ok(stepPlayer({ x: 0, z: 0 }, { x: -0.3, z: 0 }, [], { among: c }).x < -0.29); assert.ok(stepPlayer({ x: 0, z: 0 }, { x: 0, z: 0.4 }, [], { among: c }).z > 0.3); const dedans = stepPlayer({ x: 0, z: 0 }, { x: 0.05, z: 0 }, [], { among: c }); assert.ok(Math.hypot(dedans.x - 0.1, dedans.z) >= 0.1 - 1e-6);
  let p = { x: -1, z: 0.1 }; for (let i = 0; i < 40; i += 1) p = stepPlayer(p, { x: 0.1, z: 0 }, [], { among: [{ x: 0, z: 0 }] }); assert.ok(p.x > 1, `glisse autour (${p.x})`); const seul = stepPlayer({ x: 0, z: 0 }, { x: 1, z: 0 }, []); pres(seul.x, 1, 1e-9);
});

test('touche : Espace par défaut, réglable, « Sauter » ; une vieille sauvegarde de réglages la gagne sans perdre les siennes', async () => {
  const k = await S('fp/keys.js'); assert.equal(k.DEFAULT_KEYS.jump, 'Space'); assert.equal(k.ACTION_LABELS.jump, 'Sauter'); assert.ok(k.ACTIONS.includes('jump')); const { jump, ...avant } = k.DEFAULT_KEYS; assert.equal(k.sanitizeKeys(avant).jump, jump);
  const pris = k.sanitizeKeys({ ...avant, interact: 'Space' }); assert.equal(pris.interact, 'Space'); assert.notEqual(pris.jump, 'Space'); assert.equal(new Set(Object.values(pris)).size, k.ACTIONS.length); assert.equal(k.rebindKey(k.DEFAULT_KEYS, 'jump', 'KeyJ').keys.jump, 'KeyJ');
});

test('sauter dans une porte : l’œil reste 15 cm sous le linteau, sans à-coup en passant ; ailleurs, et au-dessus du portillon, le saut est entier', async () => {
  const o = await outils(); const G = await S('sim/geometry.js'); const oeil = o.PLAYER.eyeHeight; const portes = G.OPENINGS.filter((x) => x.y1 > oeil); assert.equal(portes.length, 2); const place = (x, z) => o.headroom(G.OPENINGS, { x, z }, oeil);
  for (const p of portes) { const z = (p.z0 + p.z1) / 2; const x = (p.x0 + p.x1) / 2; assert.ok(oeil + Math.max(...joue(o, { saut: 0, duree: 0.6, touches: () => RIEN }).map((k) => Math.min(k.y, place(x, z)))) <= p.y1 - 0.15 + 1e-9); let avant = null; for (let d = -1.5; d <= 1.5; d += 0.02) { const h = Math.min(o.JUMP.height, place(x + d, z)); if (avant !== null) assert.ok(Math.abs(h - avant) < 0.02, 'continu'); avant = h; } }
  assert.equal(place(8, 6), Infinity); const g = G.OPENINGS.find((x) => x.id === 'staff_gate'); assert.equal(place((g.x0 + g.x1) / 2, (g.z0 + g.z1) / 2) >= o.JUMP.height, true); assert.equal(o.lift({ air: o.JUMP.time / 2, give: null }, 0.3), 0.3); assert.equal(o.lift({ air: o.JUMP.time / 2, give: null }), o.JUMP.height);
});
