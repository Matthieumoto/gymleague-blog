// Ce que le joueur attend vraiment, avec les commandes du jeu (ui/waitctl.js, ui/lullctl.js) : secondes réelles entre une chose faite et la prochaine
// qu'on lui demande, marche du client comprise, touche F tenue. Sans elle, rien ne s'accélère. Et ce qui retient l'heure : une livraison devant lui.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe, etatApresQ03 } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const DT = 1 / 60; const STOPS = ['call', 'decision', 'counter', 'curtain']; const LEAK = ['leak_close', 'leak_clean', 'leak_open']; const POSE = 5; const MENAGE = 120; const ENTRE = 60;      // s réelles : répondre ; ménage d’avant le premier soir ; caisse, carnet, PC, nuit
const fuit = (g) => { const F = g.state.quests.flags; return Boolean(g.state.day === 1 && F.leakStarted && !F.leakFixed); };
const appelle = (g) => fuit(g) || g.signals().some((x) => STOPS.includes(x.kind));
const servir = (g) => { for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.ringing()) g.answerCall(g.ringing().id, 'equipped'); if (fuit(g)) for (const id of LEAK) g.interact(id); if (g.curtain().ready) g.interact('curtain_down'); };
async function commandes(g, { autoRush = false, show = () => false } = {}) {
  const { createWaitControl } = await S('ui/waitctl.js'); const { createLullControl } = await S('ui/lullctl.js'); const shell = { hud: { setFast() {}, setHaste() {}, flash() {}, setWait() {}, announce() {} }, audio: { soften() {} }, settings: { holdMode: 'hold', keys: { wait: 'KeyF' }, autoRush }, keyLabel: () => 'F' };
  const wait = createWaitControl({ game: g, shell }); const lull = createLullControl({ game: g, shell, show, root: document.createElement('div') });
  // Une image, comme ui/story.js.
  return { wait, lull, image: ({ reading = false } = {}) => { const free = !appelle(g); g.advance(DT); wait.frame(DT, { free: free && !lull.active, hands: free && !lull.active, leaping: lull.active, reading }); lull.frame(DT, { free, asked: wait.active, reading }); } };
}
async function soir(g, { tenue = false } = {}) {
  const c = await commandes(g); const attentes = []; let att = 0; let mur = 0;
  while (g.state.phase !== 'closed') { if (appelle(g)) { if (att) attentes.push(att); att = 0; mur += DT; if (mur > POSE) { servir(g); mur = 0; } } else { att += DT; if (tenue && !c.wait.active && g.canWait()) c.wait.begin(); } c.image(); }
  return attentes;
}
const vide = (fn) => async (t) => { const env = installFakeDocument(); try { await fn(t); } finally { env.restore(); } };
async function partie(o) {
  const { carryOver } = await S('sim/rush.js'); const patiente = (g) => { for (let k = 0; k < ENTRE; k += DT) g.advance(DT); }; const un = await etatApresQ03(); un.real += MENAGE; un.received(1); const premier = await soir(un, o); patiente(un); const avance = carryOver(0, un.real); const tous = [];
  for (const seed of [2, 3, 8]) { const g = await clubEquipe({ seed }); g.devSkipTo(2); g.bank = avance; for (let k = 2; k <= 5; k += 1) { g.received(k); tous.push(...await soir(g, o)); g.closeCash(); patiente(g); g.nextDay(); } }
  tous.sort((a, b) => a - b); return { premier: Math.max(...premier), mediane: tous[tous.length >> 1], pire: tous.at(-1), n: tous.length };
}
const dit = (r) => `premier soir ${r.premier.toFixed(1)} s au plus ; ensuite médiane ${r.mediane.toFixed(1)} s, pire ${r.pire.toFixed(1)} s, sur ${r.n} attentes`;

test('touche F tenue : l’heure défile tout de suite, dix secondes le plus souvent, trente-cinq au pire', vide(async (t) => { const r = await partie({ tenue: true }); t.diagnostic(dit(r)); assert.ok(r.n > 50 && r.mediane <= 10 && r.premier <= 18 && r.pire <= 35, dit(r)); }));
test('sans toucher F, le temps ne s’accélère jamais : deux soirées entières, le premier soir compris', vide(async () => {
  for (const g of [await etatApresQ03(), await longue()]) { const c = await commandes(g); let n = 0; while (g.state.phase !== 'closed' && n < 60 * 400) { if (appelle(g)) servir(g); c.image(); n += 1; assert.ok(g.haste <= 1 && !g.leaping && !c.lull.active, `image ${n}`); } }
}));
test('F tenue et une phrase paraît tout près : allure normale tant qu’elle se lit, puis le temps repart sans relâcher', vide(async () => {
  const g = await longue(); const c = await commandes(g, { show: () => true }); c.wait.begin(); for (let k = 0; k < 90; k += 1) c.image(); assert.equal(g.haste, 8); for (let k = 0; k < 60; k += 1) c.image({ reading: true }); assert.equal(g.haste, 1); assert.equal(c.wait.active, true); for (let k = 0; k < 90; k += 1) c.image(); assert.equal(g.haste, 8);
}));

// Soirée qui commence par une longue attente, avec du temps réel d'avance.
async function longue() { const g = await clubEquipe({ seed: 1 }); g.devSkipTo(4); g.received(4); g.bank = 1000; return g; }
test('touche F : une demi-seconde suffit, elle reste tenue pendant que l’heure défile, et le temps file encore après ; elle seule le fait', vide(async () => {
  const g = await longue(); const c = await commandes(g); for (let k = 0; k < 6 * 60; k += 1) c.image(); assert.equal(c.lull.active, false, 'jamais tout seul'); assert.equal(g.haste, 1); for (let k = 0; k < 130; k += 1) g.lull(); assert.ok(g.lull(), 'une longue attente'); c.wait.begin(); let n = 0; while (!c.lull.active && n < 200) { c.image(); n += 1; }
  assert.ok(n >= 29 && n <= 32, `${n} images`); while (c.lull.active) { c.image(); assert.equal(c.wait.active, true); } assert.equal(c.wait.active, true, 'toujours tenue'); c.wait.end(); assert.equal(c.wait.active, false);
}));
test('une livraison passe devant lui : l’heure ne défile pas, même touche F tenue ; le temps, lui, file quand même', vide(async () => {
  let livreur = true; const g = await longue(); const c = await commandes(g, { show: () => livreur }); c.wait.begin(); for (let k = 0; k < 4 * 60; k += 1) c.image(); assert.equal(c.lull.active, false); assert.equal(g.haste, 8); livreur = false; for (let k = 0; k < 40; k += 1) c.image(); assert.equal(c.lull.active, true);
}));
test('premier jour : le temps passé au ménage compte pour la durée de la journée, seulement si le compte a la partie ; au moins 150 s en tout', async () => {
  const joue = async (recu) => { const g = await etatApresQ03(); g.real += 100; if (recu) g.received(1); const debut = g.spent; while (g.state.phase !== 'closed') { if (g.lull()) g.leap(); g.setRush(true); g.setWaiting(true); g.advance(0.05); for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); if (fuit(g)) for (const id of LEAK) g.interact(id); if (g.curtain().ready) g.interact('curtain_down'); } return g.spent - debut; };
  const sans = await joue(false); const avec = await joue(true); assert.ok(sans >= 145, `${sans.toFixed(0)} s sans accusé`); assert.ok(avec + 100 >= 145 && avec < sans, `${avec.toFixed(0)} s de soirée`);
});
