// Le manche du balai ne s'étire jamais (retour de Matt : « quand tu regardes vers le haut, il s'étend »). Sol, toile, vitre et machine frottés en
// balayant tout le débattement du regard : le balai garde sa longueur, la main reste dessus, et le geste fini, l'outil revient doucement devant soi.
import './three-node.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { banc, fauxJeu } from './helpers/faux-menage.mjs';

const THREE = await import('three'); const RAD = Math.PI / 180; const EYE = 1.65; const DT = 1 / 60; const HAUT = 85; const BAS = -85;
const crayon = new Proxy({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) }, { get: (o, k) => o[k] ?? (() => {}), set: () => true });
const avant = globalThis.document; globalThis.document = { ...avant, createElement: () => ({ width: 0, height: 0, getContext: () => crayon }) }; test.after(() => { if (avant === undefined) delete globalThis.document; else globalThis.document = avant; });

// Outil réel et caméra du joueur : regarde(pitch, contact) joue une image et rend ce qu'on voit, dans le repère de l'œil.
async function outil(name) {
  const { createTool } = await S('ui/tool.js'); const monde = new THREE.Group(); const stage = { pbr: { get: () => new THREE.MeshStandardMaterial() }, people3d: { people: { load: async () => { throw new Error('absent'); }, create: async () => null } } };
  const t = createTool(monde, { stage, layer: 2 }); await t.prepare(); t.stow(); t.set(name); const camera = new THREE.PerspectiveCamera(75, 16 / 9, 0.05, 60); camera.rotation.order = 'YXZ'; camera.position.set(6, EYE, -5);
  const balai = t.group.getObjectByName('balai'); const [wood, cap] = [balai.children[1].children[1], balai.children[1].children[2]]; const [a, b, c, g] = Array.from({ length: 4 }, () => new THREE.Vector3());
  function regarde(pitch, contact, dt = DT, yaw = 0) {
    camera.rotation.set(pitch * RAD, yaw * RAD, 0); t.point(contact, { active: Boolean(contact) }); t.update(dt, { camera }); monde.updateMatrixWorld(true); const pose = t.pose; const tete = balai.getWorldPosition(a).clone(); const collier = balai.children[1].getWorldPosition(b).clone(); const bout = cap.getWorldPosition(c).clone(); if (pose) g.copy(pose.grip);
    const axe = bout.clone().sub(collier); const main = pose ? g.clone().sub(collier) : null; const long = main ? main.dot(axe.clone().normalize()) : null;
    return { tete, oeil: tete.clone().applyMatrix4(camera.matrixWorldInverse), longueur: axe.length(), bois: wood.scale.y, main: long, ecart: main ? Math.sqrt(Math.max(0, main.lengthSq() - long * long)) : null, chiffon: t.group.getObjectByName('chiffon').position.clone() };
  }
  return { regarde, camera, t };
}
const dirDe = (pitch) => ({ x: 0, y: Math.sin(pitch * RAD), z: Math.cos(pitch * RAD) });
// Le regard va de haut en bas puis revient, à une vitesse donnée (degrés par seconde).
function* tour(vitesse) { for (let p = -40; p > BAS; p -= vitesse * DT) yield p; for (let p = BAS; p < HAUT; p += vitesse * DT) yield p; for (let p = HAUT; p > -40; p -= vitesse * DT) yield p; }

test('sol : tout le débattement du regard, lent ou vif, le balai garde sa longueur et la main reste dessus', async () => {
  const { STICK, SPAN, inBroomReach } = await S('fp/broom.js'); const { surfacePoint, stretchedPoint } = await S('ui/clean-surface.js'); const { REACH_OF } = await S('data/renov.js');
  for (const vitesse of [40, 160, 600]) {
    const { regarde } = await outil('broom'); const oeil = { x: 6, y: EYE, z: 5 }; for (let i = 0; i < 60; i += 1) regarde(-40, { x: 6, y: 0, z: 6.6, n: { x: 0, y: 1, z: 0 } });
    let vus = 0; let suite = 0;      // suite : images de balayage d'affilée, le temps que la brosse se pose
    for (const p of tour(vitesse)) {
      const d = dirDe(p); const brut = surfacePoint('floor', oeil, d, REACH_OF.broom) ?? stretchedPoint(oeil, d, REACH_OF.broom); const v = regarde(p, brut && { ...inBroomReach(oeil, brut), n: { x: 0, y: 1, z: 0 } });
      assert.ok(Math.abs(v.longueur - STICK) < 0.02, `${vitesse}°/s, regard ${p.toFixed(0)}° : ${v.longueur.toFixed(2)} m`); assert.ok(v.main > 0.3 && v.main <= SPAN + 1e-3, `main à ${v.main.toFixed(2)} m du collier`); assert.ok(v.ecart < 1e-3, 'la main tient le manche');
      suite = brut ? suite + 1 : 0; if (suite > 45 && vitesse === 40 && p > -80) { vus += 1; assert.ok(v.tete.y < 0.05, `regard ${p.toFixed(0)}° : brosse à ${v.tete.y.toFixed(2)} m du sol`); }
    }
    if (vitesse === 40) assert.ok(vus > 100);
  }
});

test('regard relevé d’un coup : la brosse quitte le sol, suit le regard et revient devant soi sans à-coup', async () => {
  const { regarde } = await outil('broom'); for (let i = 0; i < 90; i += 1) regarde(-40, { x: 6, y: 0, z: 6.7, n: { x: 0, y: 1, z: 0 } });
  let v = regarde(-40, { x: 6, y: 0, z: 6.7, n: { x: 0, y: 1, z: 0 } }); assert.ok(v.tete.y < 0.05); let avantOeil = v.oeil; let pas = 0; for (let i = 0; i < 90; i += 1) { v = regarde(Math.min(60, -40 + i * 5), null); pas = Math.max(pas, v.oeil.distanceTo(avantOeil)); avantOeil = v.oeil; }
  assert.ok(pas < 0.12, `au plus ${pas.toFixed(2)} m par image, vu de l’œil`); assert.ok(v.oeil.z < -0.5 && v.oeil.y < -0.5 && v.oeil.y > -1.65, 'devant soi, en bas'); assert.ok(v.tete.y > 1, 'plus au sol : il suit le regard');
});

test('au repos, tête droite ou baissée, la brosse reste devant soi et ne s’enfonce jamais dans le sol', async () => {
  const { regarde } = await outil('broom'); for (let p = 80; p > -88; p -= 1) { const v = regarde(p, null); if (p < 60) assert.ok(v.tete.y > -0.02, `regard ${p}° : ${v.tete.y.toFixed(2)} m`); }
});

test('toile : brosse en l’air, même longueur ; à portée, la brosse la touche', async () => {
  const { STICK, SPAN, WEB_REACH } = await S('fp/broom.js'); const { ZONES, REACH_OF } = await S('data/renov.js'); assert.ok(WEB_REACH < REACH_OF.broom);
  for (const z of ZONES.filter((x) => x.kind === 'web')) {
    const { regarde, camera } = await outil('broom'); const plat = Math.hypot(z.point.x - z.stand.x, z.point.z - z.stand.z); const pitch = Math.atan2(z.point.y - EYE, plat) / RAD; camera.position.set(6, EYE, -5); const at = { x: 6, y: z.point.y, z: 5 + plat, n: { x: 0, y: -1, z: 0 } };
    let v = null; for (let i = 0; i < 90; i += 1) { v = regarde(pitch, at); assert.ok(Math.abs(v.longueur - STICK) < 0.02 && v.main <= SPAN + 1e-3); }
    assert.ok(v.tete.distanceTo(new THREE.Vector3(6, at.y, -at.z)) < 0.25, `${z.id} : à ${v.tete.distanceTo(new THREE.Vector3(6, at.y, -at.z)).toFixed(2)} m`);
    for (const p of tour(160)) { v = regarde(p, Math.abs(p - pitch) < 10 ? at : null); assert.ok(Math.abs(v.longueur - STICK) < 0.02 && v.main <= SPAN + 1e-3, `regard ${p.toFixed(0)}°`); }
  }
});

test('machine au balai (couloir) et chiffon sur vitre, mur ou machine : jamais plus loin que le bras', async () => {
  const { STICK } = await S('fp/broom.js'); const { regarde } = await outil('broom'); const bord = { x: 6, y: 0.02, z: 8.2, n: { x: 0, y: 1, z: 0 } };
  for (const p of tour(160)) { const v = regarde(p, p < -20 ? bord : null); assert.ok(Math.abs(v.longueur - STICK) < 0.02, `regard ${p.toFixed(0)}°`); }
  for (const contact of [{ x: 6, y: 1.4, z: 5.9, n: { x: 0, y: 0, z: -1 } }, { x: 6, y: 0.5, z: 6.6, n: { x: 0, y: 1, z: 0 } }, { x: 6.8, y: 2.2, z: 6.6, n: { x: -1, y: 0, z: 0 } }]) {
    const c = await outil('cloth'); for (let i = 0; i < 40; i += 1) c.regarde(-40, null); for (const p of tour(160)) { const v = c.regarde(p, Math.abs(p) < 45 ? contact : null); assert.ok(v.chiffon.length() < 0.75, `chiffon à ${v.chiffon.length().toFixed(2)} m de l’œil`); assert.ok(v.chiffon.z < 0.05, 'jamais derrière soi'); }
  }
});

test('le trait de propre suit la brosse, pas le réticule : au-delà du manche, le geste reste au bout du balai', async () => {
  const { inBroomReach, BROOM_OUT } = await S('fp/broom.js'); const jeu = await fauxJeu(); const { ctl, note, image } = await banc({ jeu }); const oeil = { x: 6.5, y: EYE, z: 1 };
  ctl.begin('renov', 'floor_entry'); image(oeil, { x: 9.2, y: 0, z: 1.6 }, { id: 'floor_entry', kind: 'renov' }); const [p] = note.points.at(-1); assert.ok(Math.abs(Math.hypot(p.x - oeil.x, p.z - oeil.z) - BROOM_OUT) < 1e-9); image(oeil, { x: 8, y: 0, z: 1.6 }, { id: 'floor_entry', kind: 'renov' }); assert.ok(Math.abs(note.points.at(-1)[0].x - 8) < 1e-9, 'à portée : exactement là où il vise');
  image(oeil, { x: 9, y: 2.5, z: 1.6 }, null); assert.equal(note.points.at(-1)[0], null, 'regard trop haut : le geste s’arrête'); assert.deepEqual(inBroomReach({ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }), { x: 1, y: 0, z: 0 });
});

test('avec ce balai, chaque sol se finit encore, depuis les places où l’on tient debout', async () => {
  const { ZONES, STROKE_R, ZONE_DONE } = await S('data/renov.js'); const { BROOM_OUT } = await S('fp/broom.js'); const { createZoneMask, strokeZone } = await S('fp/dustmask.js'); const { Game } = await S('game.js'); const G = await S('sim/geometry.js'); const g = Game.fresh(); const grid = g.playerGrid(); const vus = G.reachableCells(grid, g.spawn());
  const places = []; for (let x = 0.4; x < 12; x += 0.4) for (let z = 0.4; z < 10; z += 0.4) if (G.cellReached(vus, { x, z })) places.push({ x, z }); assert.ok(places.length > 150);
  for (const z of ZONES.filter((x) => x.kind === 'floor')) { let m = createZoneMask(z, 0); for (let a = z.rect.x0; a <= z.rect.x1; a += 0.3) for (let b = z.rect.z0; b <= z.rect.z1; b += 0.3) if (places.some((p) => Math.hypot(p.x - a, p.z - b) <= BROOM_OUT)) m = strokeZone(m, z, [{ a, b }], STROKE_R.broom); assert.ok(m.percent >= ZONE_DONE, `${z.id} : ${m.percent} %`); }
});
