// Le temps file quand rien n'attend le joueur (retour de Matt : « il faut que le temps se passe beaucoup, beaucoup plus rapidement ») : même partie, rien de
// manqué, journée assez longue pour le serveur, et jamais plus de quinze secondes réelles à attendre.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe, etatApresQ03 } from './helpers.mjs';

const DT = 1 / 60; const STOPS = ['call', 'decision', 'counter', 'curtain'];
const fuit = (g) => { const F = g.state.quests.flags; return g.state.day === 1 && F.leakStarted && !F.leakFixed; };
const appelle = (g) => g.signals().some((x) => STOPS.includes(x.kind)) || Boolean(fuit(g));
const vient = (g) => Object.values(g.state.visitors).some((v) => ['counter_wait', 'counter_return'].includes(v.state) || (v.state === 'approach' && !v.member));
const servir = (g) => { for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.ringing()) g.answerCall(g.ringing().id, 'equipped'); if (fuit(g)) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); if (g.curtain().ready) g.interact('curtain_down'); };
// Une soirée. pose : s réelles que prend le joueur pour répondre (marche, lecture) ; calme : s avant que le temps file ; saut : une longue attente passe d'un
// coup, comme dans le jeu (ui/lullctl.js). Rend { s, vide (plus longue attente), heures, surprises }.
function soir(g, { file = true, pose = 0, calme = 1, saut = false, dt = DT } = {}) {
  let s = 0; let vide = 0; let pire = 0; let ou = 0; let calm = 0; let mur = 0; const heures = []; const surprises = []; let doux = 1;
  while (g.state.phase !== 'closed' && s < 4000) {
    const occupe = appelle(g); if (occupe) { calm = 0; vide = 0; mur += dt; if (mur > pose) { heures.push(g.state.t); servir(g); mur = 0; } } else { calm += dt; vide = vient(g) ? 0 : vide + dt; if (vide > pire) { pire = vide; ou = g.state.t; } }
    g.setRush(file && !occupe && calm >= calme); const l = saut && !g.leaping && calm > 3 ? g.lull() : null; if (l && (l.first || calm > 5)) g.leap();
    const avant = [appelle(g), vient(g)]; g.advance(dt); s += dt; doux = g.pace > 6.01 ? 0 : doux + dt; if ((!avant[0] && appelle(g)) || (!avant[1] && vient(g))) if (!g.leapt || !g.leaping) surprises.push(doux);
  }
  return { s, vide: pire, ou, heures, surprises };
}

test('même partie au caractère près, avec ou sans : mêmes heures d’appel, même caisse, sur 6 graines et 3 soirs', async () => {
  for (const seed of [1812, 5, 7, 42, 99, 777]) { const [a, b] = [await clubEquipe({ seed }), await clubEquipe({ seed })]; a.devSkipTo(4); b.devSkipTo(4);
    for (let k = 0; k < 3; k += 1) { const x = soir(a, { file: false }); const y = soir(b); assert.deepEqual(y.heures, x.heures, `graine ${seed}`); assert.ok(y.s < x.s * 0.45, `${y.s.toFixed(0)} s contre ${x.s.toFixed(0)} s`); for (const g of [a, b]) { g.closeCash(); g.nextDay(); } assert.equal(b.serialize(), a.serialize(), `graine ${seed}, soir ${k + 1}`); } }
});

test('rien ne surprend : quand un client passe la porte pour lui, qu’une main se lève ou que tout le monde est parti, l’allure est normale depuis une seconde', async () => {
  let n = 0; for (const seed of [3, 11, 28]) for (const dt of [1 / 60, 1 / 20]) { const g = await clubEquipe({ seed }); g.devSkipTo(3); for (let k = 0; k < 4; k += 1) { const r = soir(g, { dt }); n += r.surprises.length; assert.ok(Math.min(...r.surprises) >= 1, `${Math.min(...r.surprises).toFixed(2)} s`); g.closeCash(); g.nextDay(); } } assert.ok(n > 60, `${n}`);
});

test('huit fois plus vite, montée en une seconde, retour franc ; un geste, un écran ou une série le ramènent aussitôt', async () => {
  const { CFG } = await S('data/config.js'); const g = await clubEquipe({ seed: 5 }); g.devSkipTo(3); g.spent = 1000; assert.ok(CFG.rush.rate / CFG.speeds.normal >= 6 && CFG.rush.rate / CFG.speeds.normal <= 10); g.setRush(true); g.advance(DT); assert.ok(g.pace < 8, 'il monte'); for (let i = 0; i < 75; i += 1) g.advance(DT); assert.equal(g.pace, CFG.rush.rate);
  g.setRush(false); g.advance(DT); assert.equal(g.pace, 6); g.setRush(true); for (let i = 0; i < 75; i += 1) g.advance(DT); g.pause('sheet'); g.advance(DT); assert.equal(g.pace, 6); g.resume('sheet'); g.advance(DT); assert.ok(g.pace < 8, 'il repart de l’allure normale');
});

test('premier soir : rien ne change avant la première cliente ; ensuite le temps file quand rien n’attend le joueur, jamais pendant la fuite, et les soldes restent 386 et 218 €', async () => {
  const jour1 = async (vend) => { const g = await etatApresQ03(); let avant = 0; let apres = 0; while (g.state.phase !== 'closed') { const pret = g.state.t >= 18.2 * 3600 && !appelle(g); g.setRush(true); g.advance(DT); if (g.pace > 6) { if (pret) apres += 1; else avant += 1; } for (const v of g.atCounter()) if (v.state === 'counter_wait' && vend) g.serve(v.id, { type: 'sell', payment: 'card' }); else g.serve(v.id, { type: v.state === 'counter_wait' ? 'trial' : 'dismiss' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); if (g.curtain().ready) g.interact('curtain_down'); } g.closeCash(); assert.equal(avant, 0); assert.ok(apres > 0); return g.state.cashCents; };
  assert.equal(await jour1(true), 38600); assert.equal(await jour1(false), 21800);
});

test('journée la plus courte : 150 s réelles au moins, tout refusé, le temps qui file, le saut et la touche F ensemble, même rechargée', async (t) => {
  const { Game } = await S('game.js'); let min = Infinity; for (let seed = 1; seed <= 20; seed += 1) { let g = await clubEquipe({ seed }); g.devSkipTo(2); for (let k = 0; k < 6; k += 1) { let s = 0; let relu = false; while (g.state.phase !== 'closed') { if (g.lull() && s > 1 && seed % 2) g.leap(); g.setRush(true); g.setWaiting(seed % 3 === 0); g.advance(0.05); s += 0.05; if (!relu && seed % 4 === 1 && !g.leaping && g.state.t > 18.2 * 3600) { g = Game.restore(g.serialize(), { dev: true }); relu = true; } for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); if (g.curtain().ready) g.interact('curtain_down'); } min = Math.min(min, s); g.closeCash(); g.nextDay(); } }
  assert.ok(min >= 150, `${min.toFixed(1)} s`); t.diagnostic(`journée la plus courte : ${min.toFixed(1)} s`);
});

// Temps réel avant le premier soir (ménage, achats, pose : joueur rapide, renov-duree.test.mjs) et entre deux soirs (caisse, carnet, PC, nuit).
const PREPARER = 120; const ENTRE = 45;
test('dix graines, dix jours : jamais plus de quinze secondes réelles sans rien à faire', async (t) => {
  const { carryOver } = await S('sim/rush.js'); const tous = []; const durees = []; const attendre = (g, s) => { for (let k = 0; k < s; k += DT) g.advance(DT); };
  const un = await etatApresQ03(); const premier = soir(un, { pose: 5, saut: true }); attendre(un, ENTRE); const avance = carryOver(0, PREPARER + un.real); t.diagnostic(`premier soir : ${premier.s.toFixed(0)} s ; avance au matin du jour 2 : ${avance.toFixed(0)} s`);
  for (let seed = 1; seed <= 10; seed += 1) { const g = await clubEquipe({ seed }); g.devSkipTo(2); g.bank = avance; for (let k = 2; k <= 11; k += 1) { g.received(k); const r = soir(g, { pose: 5, saut: true }); tous.push([r.vide, seed, k, r.ou]); durees.push(r.s); g.closeCash(); attendre(g, ENTRE); g.nextDay(); } }
  tous.sort((a, b) => a[0] - b[0]); durees.sort((a, b) => a - b); t.diagnostic(`attente la plus longue d'un soir : médiane ${tous[50][0].toFixed(1)} s, pire ${tous.at(-1)[0].toFixed(1)} s ; soirée médiane ${durees[50].toFixed(0)} s`);
  assert.ok(tous.at(-1)[0] <= 15, JSON.stringify(tous.slice(-5)));
});

test('en cumul, la partie ne va jamais plus vite que son temps réel : avance comprise, au plus un jour par 120 s, et une journée que le compte n’a pas reçue dure 150 s', async (t) => {
  const { CFG } = await S('data/config.js'); const { carryOver, spentAtLeast } = await S('sim/rush.js'); assert.equal(carryOver(0, 100), 0); assert.equal(carryOver(40, 150), 40); assert.equal(carryOver(0, 1e9), CFG.rush.bank); let marge = Infinity; let courte = Infinity;
  for (let seed = 1; seed <= 8; seed += 1) { const g = await clubEquipe({ seed }); g.devSkipTo(2); const d0 = g.state.day; g.bank = 200; let reel = 200; for (let k = 0; k < 8; k += 1) { const recu = k % 4 !== 3; if (recu) g.received(g.state.day); let s = 0; let calm = 0;
    while (g.state.phase !== 'closed') { calm += 0.05; if (calm > 1 && !g.leaping && g.lull()) g.leap(); g.setRush(true); g.setWaiting(true); g.advance(0.05); s += 0.05; for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); if (g.curtain().ready) g.interact('curtain_down'); assert.ok(spentAtLeast(g.state) <= g.spent + g.bank + 1, 'rechargée ici, elle ne compterait pas plus que son temps réel'); }
    reel += s; if (recu) courte = Math.min(courte, s); else assert.ok(s >= 150, `${s.toFixed(1)} s sans accusé`); g.closeCash(); g.nextDay(); marge = Math.min(marge, reel - 120 * (g.state.day - d0)); } }
  assert.ok(marge >= 0, `${marge.toFixed(0)} s`); t.diagnostic(`marge la plus faible : ${marge.toFixed(0)} s ; soirée la plus courte avec avance : ${courte.toFixed(0)} s`);
});

// --- L'interface ---------------------------------------------------------------------------------------------------------------
async function commande(reglages, fn) {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try {
    const { createWaitControl } = await S('ui/waitctl.js'); const g = await clubEquipe({ seed: 5 }); g.devSkipTo(3); g.spent = 1000; const vu = { rates: [], vite: [], dits: [], sourd: [], invites: [] };
    const hud = { setFast: (on) => vu.vite.push(on), setHaste: (r) => vu.rates.push(r), flash: (t) => vu.dits.push(t), setWait: (w) => vu.invites.push(w && `${w.before}${w.key}${w.after}`) };
    const c = createWaitControl({ game: g, shell: { hud, audio: { soften: (on) => vu.sourd.push(on) }, settings: { holdMode: 'hold', keys: { wait: 'KeyF' }, ...reglages }, keyLabel: () => 'F' } });
    const image = (s, o = {}) => { for (let k = 0; k < Math.round(s / DT); k += 1) { g.advance(DT); c.frame(DT, { free: true, ...o }); } }; return await fn({ g, c, vu, image });
  } finally { env.restore(); }
}
test('réglage activé, mains libres une seconde : le temps file tout seul, l’heure dit son allure, une ligne l’explique une fois ; un geste l’arrête à l’image même', async () => {
  await commande({ autoRush: true }, ({ g, vu, image }) => {
    image(0.9); assert.equal(g.haste, 1); image(1.3); assert.equal(g.haste, 8); assert.equal(vu.rates.at(-1), 8); assert.ok(vu.rates.length <= 8 && vu.rates.every((r, i) => !i || r > vu.rates[i - 1]), `${vu.rates}`); assert.deepEqual(vu.dits, ['Rien ne t’attend : le temps file.']); assert.deepEqual(vu.sourd, [true]);
    image(DT, { free: false }); image(DT, { free: false }); assert.equal(g.haste, 1); assert.equal(vu.rates.at(-1), 0); assert.deepEqual(vu.sourd, [true, false]); assert.deepEqual(vu.vite, [true, false]); image(2.5); assert.equal(g.haste, 8); assert.equal(vu.dits.length, 1, 'dit une seule fois'); assert.ok(!vu.invites.some(Boolean), 'rien à tenir : pas d’invite');
  });
});
test('réglage de départ : rien ne file, l’invite revient, et la touche F fait la même chose à la demande', async () => {
  await commande({}, ({ g, c, vu, image }) => { image(4); assert.equal(g.haste, 1); while (!vu.invites.some(Boolean)) image(0.5); assert.match(vu.invites.at(-1), /Tenir.*F.*laisser passer/); c.begin(); image(1.2); assert.equal(g.haste, 8); assert.equal(vu.rates.at(-1), 8); c.end(); image(DT * 2); assert.equal(g.haste, 1); assert.equal(vu.rates.at(-1), 0); });
});
test('pastille de l’heure et réglage : l’allure s’affiche à côté de l’heure, le réglage est coupé par défaut, même pour qui avait l’ancien', async () => {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try { const { createStatusView } = await S('fp/status.js'); const v = createStatusView(); v.set({ clock: '18 h 12', day: 2 }); v.fast(true); v.haste(8); assert.equal(v.el.dataset.fast, 'true'); assert.match(v.el.textContent, /18 h 12.*×8/); v.fast(false); v.haste(0); assert.equal(v.el.dataset.fast, 'false'); } finally { env.restore(); }
  const { DEFAULT_SETTINGS, sanitizeSettings } = await S('fp/settings.js'); const { SETTINGS_TABS } = await S('fp/pause-menu.js'); assert.equal(DEFAULT_SETTINGS.autoRush, false); assert.equal(sanitizeSettings({ rush: true }).autoRush, false, 'ancien choix enregistré'); assert.equal(sanitizeSettings({ autoRush: true }).autoRush, true); assert.ok(SETTINGS_TABS.some((t) => t.items.includes('autoRush')));
});
