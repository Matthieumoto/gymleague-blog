// L'intro, partie pure (contrat docs/jeux/J3B-HISTOIRE.md, H6 à H19, annexe D) : quand elle joue, horloge et ses trois attentes, bornes des
// courbes pour qui se baisse et pour qui reste debout, plans fixes, tête des deux garçons hors du cadre de près, souffle jamais avant la poussée.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

const I = () => S('fp/intro.js'); const DEG = 180 / Math.PI; const DT = 1 / 60;
const LIMITS = Object.freeze({ turn: 90, speed: 3, millimetre: 0.001 });      // ° par seconde, m par seconde, m
const neuve = async () => (await S('game.js')).Game.fresh();
const relue = async (change = () => {}) => { const { Game } = await S('game.js'); const s = JSON.parse((await neuve()).serialize()); change(s); return Game.restore(JSON.stringify(s)); };
const pendant = async (o, f) => { const { END, sceneAt } = await I(); for (let t = 0; t <= END; t += DT) f(sceneAt(t, o), t); };
const DEUX = Object.freeze([['se baisse', { bent: true }], ['reste debout', { bent: false }]]);

test('elle joue pour une partie vierge, relue ou non, et pour elle seule', async () => {
  const { wantsIntro } = await I(); const g = await neuve(); assert.equal(wantsIntro(g.state), true); assert.equal(wantsIntro((await relue()).state), true, 'rechargée au milieu : elle recommence');
  g.interact('curtain'); assert.equal(wantsIntro(g.state), false, 'rideau levé');
  const n = await neuve(); n.interact('breaker'); assert.equal(wantsIntro(n.state), false, 'courant remis'); assert.equal(wantsIntro((await relue((s) => { s.quests.flags.hours = true; })).state), false, 'horaires posés, partie d’avant cette règle');
  const sale = await neuve(); const zone = Object.keys(sale.state.renov.zones)[0]; sale.state.renov.zones[zone] = 12; assert.equal(wantsIntro(sale.state), false, 'ménage commencé');
  assert.equal(wantsIntro((await relue((s) => { s.renov = null; })).state), false, 'partie d’avant la rénovation'); assert.equal(wantsIntro({ ...(await neuve()).state, day: 2 }), false);
  const { etatApresQ03 } = await import('./helpers.mjs'); assert.equal(wantsIntro((await etatApresQ03()).state), false);
});

test('une partie de la version 1 ne la voit jamais', async () => {
  const { wantsIntro } = await I(); const g = await relue((s) => { s.v = 1; delete s.renov; delete s.hero; }); assert.equal(wantsIntro(g.state), false);
});

test('regarder l’intro ne change pas la partie', async () => {
  const { wantsIntro, START, sceneAt, tick } = await I(); const g = await neuve(); const avant = g.serialize(); wantsIntro(g.state); let c = START; for (let i = 0; i < 6000; i += 1) { c = tick(c, DT); sceneAt(c.t, { bent: c.bent }); } assert.equal(g.serialize(), avant);
});

test('horloge : 80 s si le joueur répond, 89,5 s s’il ne touche à rien', async () => {
  const { START, END, tick } = await I(); const joue = (held) => { let c = START; let s = 0; const vus = new Set(); while (c.t < END && s < 200) { c = tick(c, DT, { held: held(c) }); if (c.asking) vus.add(c.asking); s += DT; } return { s, vus: [...vus], bent: c.bent }; };
  const vif = joue(() => true); assert.ok(Math.abs(vif.s - 80) < 0.1, `${vif.s}`); assert.equal(vif.bent, true); const lent = joue(() => false); assert.ok(Math.abs(lent.s - 89.5) < 0.2, `${lent.s}`); assert.deepEqual(lent.vus, ['bonnet', 'rideau', 'yeux']); assert.equal(lent.bent, false, 'il est resté debout');
});

test('attentes : le geste reprend l’horloge, le lâcher l’arrête, un appui compté avant l’heure ne compte pas', async () => {
  const { GATES, START, tick } = await I(); const [bonnet, rideau] = GATES; const avance = (c, s, held) => { let k = c; for (let i = 0; i < s / DT; i += 1) k = tick(k, DT, { held }); return k; };
  const at = (g) => ({ ...START, t: g.at }); let c = avance(at(rideau), 1, false); assert.equal(c.t, rideau.at); assert.equal(c.asking, 'rideau'); c = avance(c, 0.5, true); assert.ok(c.t > rideau.at + 0.45 && c.t < rideau.end); const lache = avance(c, 1, false); assert.ok(Math.abs(lache.t - c.t) < 0.02, 'lâché : il s’arrête'); assert.ok(avance(lache, 9, false).t > rideau.end, 'seul après l’attente');
  assert.equal(avance({ ...START, t: bonnet.at - 1 }, 0.9, true).bent, false); assert.equal(avance(at(bonnet), 0.2, true).bent, true); assert.equal(avance(at(bonnet), 4, false).bent, false);
});

for (const [nom, o] of DEUX) test(`courbes, le joueur ${nom} : regard à 90° par seconde au plus, 3 m par seconde au plus`, async () => {
  const { sceneAt, viewOf } = await I(); let avant = null; let pire = { turn: 0, speed: 0 };
  await pendant(o, (s, t) => { const v = viewOf(s, { fov: 75 }); if (avant && !(avant.veil > 0.98 && s.veil > 0.98)) { const turn = Math.hypot(v.yaw - avant.yaw, v.pitch - avant.pitch) / DT * DEG; const speed = Math.hypot(s.pose.x - avant.x, s.pose.z - avant.z) / DT; if (turn > pire.turn) pire = { ...pire, turn, a: t }; if (speed > pire.speed) pire = { ...pire, speed, b: t }; } avant = { ...v, x: s.pose.x, z: s.pose.z, veil: s.veil }; });
  assert.ok(pire.turn <= LIMITS.turn, `${pire.turn.toFixed(1)}° par seconde à ${pire.a?.toFixed(2)} s`); assert.ok(pire.speed <= LIMITS.speed, `${pire.speed.toFixed(2)} m par seconde à ${pire.b?.toFixed(2)} s`); assert.ok(sceneAt(43.45, o).veil > 0.98, 'demi-tour dans le noir');
});

for (const [nom, o] of DEUX) test(`trajet, le joueur ${nom} : sur le trottoir dehors, jamais dans un mur ni sur la chaussée`, async () => {
  await pendant(o, ({ pose, shutter }, t) => { if (t < 50.6) assert.ok(pose.z >= -2 && pose.z <= -0.7, `z ${pose.z.toFixed(2)} à ${t.toFixed(1)} s`); if (pose.z > -0.45 && pose.z < 0.15) { assert.ok(pose.x > 5.2 && pose.x < 6.8, 'par la porte'); assert.ok(pose.y < shutter - 0.1, `sous le rideau à ${t.toFixed(2)} s`); } assert.ok(pose.y > 0.8 && pose.y < 1.7); });
});

for (const [nom, o] of DEUX) test(`fin, le joueur ${nom} : la pose de départ du jeu, au millimètre`, async () => {
  const { END, sceneAt, viewOf } = await I(); const { startPose } = await S('fp/start.js'); const { guideNow } = await S('fp/guide.js'); const g = await neuve(); const start = startPose({ spawn: g.spawn(), target: guideNow(g.state, { plan: g.plan() }).target, path: (a, b) => g.playerPath(a, b) });
  const fin = sceneAt(END, o); const v = viewOf(fin, { fov: 75 }); for (const [k, a, b] of [['x', fin.pose.x, start.x], ['z', fin.pose.z, start.z], ['cap', v.yaw, start.yaw], ['regard', v.pitch, start.pitch], ['œil', fin.pose.y, g.plan().player.eyeHeight]]) assert.ok(Math.abs(a - b) < LIMITS.millimetre, `${k} : ${a} pour ${b}`);
  assert.equal(fin.veil, 0); assert.equal(fin.tears, 0); assert.equal(fin.shutter, 0);
});

// Il baisse les yeux : dès qu'ils sont proches, et jusqu'au demi-tour, le haut de l'image s'arrête sous leur menton, quel que soit le champ de
// vision et même si le joueur lève la tête autant qu'il peut.
test('de près, le cadre s’arrête sous le menton : champs de vision de 60 à 100°, tête levée au plus haut', async () => {
  const { CHINS, HEAD, NEAR, sceneAt, viewOf } = await I(); const { BOUNDS } = await S('fp/settings.js'); let vus = 0;
  for (const [, o] of DEUX) for (const fov of [BOUNDS.fov.min, 75, BOUNDS.fov.max]) for (const yaw of [-HEAD.yaw, 0, HEAD.yaw]) for (let t = NEAR.from; t < NEAR.to; t += 0.1) {
    const s = sceneAt(t, o); const v = viewOf(s, { fov, head: { yaw, pitch: HEAD.pitch } }); s.two.forEach((p, i) => { const dx = p.x - s.pose.x; const dz = p.z - s.pose.z; const loin = dx * Math.sin(v.yaw) + dz * Math.cos(v.yaw); if (loin < 0.2) return; vus += 1; const haut = v.pitch + fov / 2 / DEG; assert.ok(Math.atan2(CHINS[i] - s.pose.y, loin) >= haut - 0.02, `${t.toFixed(1)} s, champ ${fov}, cap ${yaw.toFixed(1)}, ${i ? 'l’autre' : 'l’un'}`); });
  }
  assert.ok(vus > 2000); assert.ok(NEAR.from <= 24 && NEAR.to >= 43.2);
});

test('tête libre : ±34° de côté, ±20° de haut en bas, retour seul', async () => {
  const { HEAD, headBack, headTurn } = await I(); assert.ok(Math.abs(HEAD.yaw * DEG - 34) < 0.5 && Math.abs(HEAD.pitch * DEG - 20) < 0.5); let h = { yaw: 0, pitch: 0 }; for (let i = 0; i < 100; i += 1) h = headTurn(h, 0.1, -0.1); assert.deepEqual([h.yaw, h.pitch], [HEAD.yaw, -HEAD.pitch]); const r = headBack(h, 5); assert.ok(Math.abs(r.yaw) < 0.12 * HEAD.yaw + 0.05); assert.ok(headBack(h, 0).yaw === h.yaw);
});

test('animations réduites : treize plans fixes séparés par un noir, sans larmes ni pas de caméra', async () => {
  const { SHOTS } = await I(); assert.equal(SHOTS.length, 13); const poses = new Set(); let noirs = 0; let bas = false;
  await pendant({ still: true, bent: true }, (s) => { poses.add(`${s.pose.x.toFixed(4)}|${s.pose.z.toFixed(4)}|${s.pose.yaw.toFixed(4)}`); assert.equal(s.tears, 0); assert.equal(s.speed, 0); if (s.veil > 0.98 && !bas) noirs += 1; bas = s.veil > 0.98; });
  assert.equal(poses.size, 13); assert.ok(noirs >= 12, `${noirs} noirs`); const { END, GATES, sceneAt } = await I(); assert.deepEqual(sceneAt(END, { still: true }).pose, sceneAt(END).pose); for (const g of GATES) assert.ok(sceneAt(g.at, { still: true }).veil < 0.05, `${g.id} : on voit ce qu’on attend`);
});

test('textes : tous montrés, un à la fois, à la seconde écrite', async () => {
  const { LINES } = await S('data/intro.js'); const { lineAt } = await I(); for (const l of LINES) { assert.equal(lineAt(l.t + 0.01), l); assert.equal(lineAt(l.t + l.d - 0.01), l); } assert.equal(lineAt(0), null); assert.equal(lineAt(79), null);
});

test('souffle : jamais avant la poussée ; serré pendant la fuite, de plus en plus lent, puis plus rien', async () => {
  const { breathAt, CUES } = await I(); const { LINES } = await S('data/intro.js'); for (let t = 0; t < 31; t += 0.05) assert.equal(breathAt(t), null, `${t}`); assert.ok(breathAt(31.6)); assert.ok(Math.abs(breathAt(46).every - 1.2) < 0.05); assert.ok(breathAt(66).every > breathAt(56).every && breathAt(72).every > breathAt(66).every); assert.ok(breathAt(72).effort < breathAt(46).effort);
  const rien = LINES.find((l) => l.text.includes('Plus rien')); assert.equal(breathAt(rien.t), null, '« (Plus rien.) »'); assert.equal(CUES.some((c) => c.sound === 'breath'), false, 'le souffle suit le joueur, pas l’horloge');
});

test('sons à l’heure de leur sous-titre : trois notes, trois notes, puis deux', async () => {
  const { CUES } = await I(); const { LINES } = await S('data/intro.js'); const { SOUNDS } = await S('fp/audio.js'); const connus = new Set(Object.values(SOUNDS)); for (const c of CUES) assert.ok(connus.has(c.sound), c.sound);
  const notes = CUES.filter((c) => c.sound === 'whistle'); assert.deepEqual(notes.map((c) => c.note), [3, 3, 2]); for (const c of notes) assert.ok(LINES.some((l) => /note/i.test(l.text) && c.t >= l.t && c.t < l.t + l.d), `${c.t}`); for (const [son, mot] of [['thud', 'pousse'], ['sole', 'chaussure']]) { const c = CUES.find((x) => x.sound === son); const l = LINES.find((x) => x.text.includes(mot)); assert.ok(Math.abs(c.t - l.t) < 1, son); }
});

test('rue étouffée : pleine dehors, 500 Hz une fois le rideau baissé, jamais de retour en arrière', async () => {
  const { muffleAt } = await I(); assert.equal(muffleAt(20), 8000); assert.equal(Math.round(muffleAt(58.4)), 500); let v = Infinity; for (let t = 0; t < 80; t += 0.1) { const n = muffleAt(t); assert.ok(n <= v + 1e-6); v = n; }
});

test('le bonnet : hors de l’ombre des jambes, sous la chaussure, puis sous la voiture', async () => {
  const { sceneAt } = await I(); assert.equal(sceneAt(31).cap.shown, false); const pose = sceneAt(36.4).cap; assert.ok(pose.shown && pose.z <= -1.6 && pose.z >= -1.9, `z ${pose.z}`); assert.ok(pose.flat < 0.7, 'écrasé'); assert.ok(sceneAt(33).cap.flat > 0.95); const pied = sceneAt(37).foot; assert.ok(pied.k > 0.98 && Math.hypot(pied.x + 0.12 - pose.x, pied.z - pose.z) < 0.06, 'la semelle est dessus'); assert.equal(sceneAt(30).foot.k, 0); assert.ok(sceneAt(43).cap.z < -4); assert.equal(sceneAt(44).cap.shown, false);
});

test('revoir : en entier tant que la partie est vierge ; ensuite, noir à partir du rideau, sans geste, jusqu’au dernier « Laisse. Viens. »', async () => {
  const { REPLAY, START, sceneAt, tick } = await I(); let c = START; let s = 0; const vus = new Set(); while (c.t < REPLAY.end && s < 200) { c = tick(c, DT, { replay: true }); if (c.asking) vus.add(c.asking); s += DT; } assert.deepEqual([...vus], ['bonnet']); assert.ok(sceneAt(REPLAY.dark + 0.1, { replay: true }).veil === 1 && sceneAt(65, { replay: true }).veil === 1); assert.ok(sceneAt(48, { replay: true }).veil < 0.1); assert.equal(REPLAY.dark, 51); assert.equal(REPLAY.end, 71.3); assert.ok(!sceneAt(65, { replay: true }).pictured && sceneAt(48, { replay: true }).pictured);
});
