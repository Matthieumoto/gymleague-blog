// L'attente du début (retours de la bêta) : tout prêt et rien à faire, l'horloge avance d'elle-même jusqu'à un peu avant le premier client. Mêmes
// arrivées, mêmes tirages, même caisse au caractère près ; la femme devant la vitre garde son moment ; la journée reste assez longue pour le serveur.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe } from './helpers.mjs';

const DT = 1 / 60; const servir = (g, type = 'sell') => { for (const v of g.atCounter()) if (!g.serve(v.id, type === 'sell' ? { type, payment: 'card' } : { type }).ok) g.serve(v.id, { type: 'trial' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); const F = g.state.quests.flags; if (F.leakStarted && !F.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id); if (g.curtain().ready) g.interact('curtain_down'); };
// Attente vraie, comme dans le jeu : la commande de l'interface, image par image. Renvoie les secondes réelles jusqu'au premier client.
async function attente(g, { toDo = () => false, hold = () => false, moving = false, aimed = false, max = 400 } = {}) {
  const { installFakeDocument } = await import('./helpers/fake-dom.mjs'); const env = installFakeDocument(); try {
    const { createLullControl } = await S('ui/lullctl.js'); const dits = []; const root = document.createElement('div'); const c = createLullControl({ game: g, shell: { hud: { announce: (t) => dits.push(t) }, audio: { soften() {} } }, toDo, hold, root }); let s = 0; let debut = null; let fin = null;
    while (!g.visitorPoses().length && s < max) { g.advance(DT); c.frame(DT, { free: true, moving, aimed }); s += DT; if (c.active) debut ??= s; else if (debut && !fin) fin = s; } return { s, debut, fin, dits, texte: root.textContent };
  } finally { env.restore(); }
}

test('jour 1 : la première cliente arrive 12 à 20 s après la dernière chose à faire, à 18 h 12, dans la même partie au caractère près', async (t) => {
  const g = await etatApresQ03(); const temoin = await etatApresQ03(); const r = await attente(g); assert.equal(g.state.t, 18 * 3600 + 12 * 60); assert.ok(r.s >= 12 && r.s <= 20, `${r.s.toFixed(1)} s`); t.diagnostic(`jour 1 : ${r.s.toFixed(1)} s (120 s avant)`);
  while (temoin.state.t < g.state.t) temoin.advance(DT); assert.equal(g.serialize(), temoin.serialize()); assert.ok(r.debut >= 2.9 && r.fin - r.debut < 2.6, `noir de ${(r.fin - r.debut).toFixed(1)} s`); assert.deepEqual(r.dits, ['Il est 18 h 11.']); assert.match(r.texte, /Tout est prêt.*premier client/);
});
test('« S’entraîner » sous les yeux : l’heure ne saute pas ; il détourne le regard, elle avance', async () => {
  const g = await etatApresQ03(); const r = await attente(g, { hold: () => g.state.t < 18 * 3600 + 5 * 60 }); assert.ok(r.debut > 45, `${r.debut} s : la machine visée retient l’heure`);
});
test('jour 1 : la femme devant la vitre est là dès le retour de l’image, et regarde sa montre avant d’entrer', async () => {
  const { waiterNow, WAITER } = await S('fp/lingering.js'); const { CFG } = await S('data/config.js'); const g = await etatApresQ03(); await attente(g, { max: 6 }); let vue = 0; let montre = 0; let avant = 0; assert.ok(waiterNow(g.state), 'déjà là'); while (g.state.t < WAITER.to - 6) { g.advance(DT); const w = waiterNow(g.state); if (w) vue += DT; if (w?.watch > 0.5 && avant <= 0.5) montre += 1; avant = w?.watch ?? 0; } assert.ok(vue > 7 && montre === 1, `${vue.toFixed(0)} s, ${montre} fois`); assert.ok(CFG.lull.lead >= 60);
});
test('jours 2 à 8 : 40 s au plus avant le premier client, sur 25 graines, sans rien changer à la partie', async (t) => {
  const tous = []; for (let seed = 1; seed <= 25; seed += 1) { const g = await clubEquipe({ seed }); g.devSkipTo(2); for (let k = 2; k <= 8; k += 1) { const avant = g.serialize(); const premier = g.state.schedule[0].t; const { Game } = await S('game.js'); const temoin = Game.restore(avant, { dev: true }); const r = await attente(g); tous.push(r.s); assert.ok(g.state.t >= premier && g.state.t < premier + 60, 'un abonné peut entrer pendant que l’heure défile'); assert.ok(r.s <= 40, `graine ${seed}, jour ${k} : ${r.s.toFixed(1)} s`); if (seed <= 4) { while (temoin.state.t < g.state.t) temoin.advance(DT); assert.equal(g.serialize(), temoin.serialize(), `graine ${seed}, jour ${k}`); } while (g.state.phase !== 'closed') { g.advance(0.25); servir(g); } g.closeCash(); g.nextDay(); } }
  tous.sort((a, b) => a - b); t.diagnostic(`jours 2 à 8 : médiane ${tous[tous.length >> 1].toFixed(1)} s, pire ${tous.at(-1).toFixed(1)} s`);
});
test('soldes figés du premier soir avec le saut : 386 € en vendant à tous, 218 € sans vente', async () => {
  const soir = async (ventes) => { const g = await etatApresQ03(); await attente(g); let n = 0; while (g.state.phase !== 'closed') { g.advance(0.05); for (const v of g.atCounter().filter((x) => x.state === 'counter_wait')) { n += 1; assert.ok(g.serve(v.id, n <= ventes ? { type: 'sell', payment: 'card' } : { type: 'trial' }).ok); } for (const v of g.atCounter().filter((x) => x.state === 'counter_return')) g.serve(v.id, { type: 'dismiss' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); } assert.equal(g.closeCash().ok, true); return g.state.cashCents; };
  assert.equal(await soir(4), 38600); assert.equal(await soir(0), 21800);
});
test('il reste une machine à poser ou une étape : l’horloge attend que le joueur soit immobile ; rien à faire, elle part aussi s’il se promène, jamais s’il vise quelque chose', async () => {
  const a = await attente(await etatApresQ03(), { toDo: () => true }); assert.ok(a.debut >= 8.9 && a.s <= 37, `${a.debut} s`); const b = await attente(await etatApresQ03(), { toDo: () => true, moving: true }); assert.equal(b.debut, null); assert.ok(b.s > 110); const c = await attente(await etatApresQ03(), { moving: true }); assert.ok(c.debut > 7.9 && c.debut < 8.2, `${c.debut} s à se promener`); const d = await attente(await etatApresQ03(), { moving: true, aimed: true }); assert.equal(d.debut, null, 'il va vers quelque chose');
});
test('un appel, un écran, une machine en main : pas de saut ; en plein saut, l’heure s’arrête là où elle est', async () => {
  const g = await etatApresQ03(); g.pause('place'); assert.equal(g.lull(), null); g.resume('place'); const { ring } = await S('sim/quests.js'); const { signals } = g; g.signals = () => [{ kind: 'call' }]; assert.equal(g.lull(), null); g.signals = signals; assert.equal(typeof ring, 'function');
  assert.ok(g.leap()); g.advance(0.4); const t = g.state.t; assert.ok(t > 18 * 3600 + 60 && t < 18 * 3600 + 540); g.stopLeap(); g.advance(DT); assert.ok(g.state.t - t <= 1); assert.equal(g.leaping, null);
  while (!g.visitorPoses().length) g.advance(0.25); assert.equal(g.lull(), null, 'quelqu’un est là'); assert.equal(g.leap(), null); while (Object.keys(g.state.visitors).length) { g.advance(0.25); servir(g); } assert.equal(g.lull(), null, 'seulement avant le premier');
});
test('journée la plus courte, tout refusé, saut et touche F tenue : au moins 145 s réelles ; le rideau attend 13 min après un premier client tardif', async (t) => {
  let min = Infinity; let tard = 0; for (let seed = 1; seed <= 30; seed += 1) { const g = await clubEquipe({ seed }); g.devSkipTo(2); for (let k = 0; k < 6; k += 1) { let s = 0; const premier = g.state.schedule[0].t; if (premier > 18 * 3600 + 17 * 60) tard += 1; while (g.state.phase !== 'closed') { if (g.lull() && s > 3) g.leap(); g.setWaiting(true); g.advance(0.05); s += 0.05; for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); if (g.curtain().ready) { assert.ok(g.state.t >= premier + 780); g.interact('curtain_down'); } } min = Math.min(min, s); g.closeCash(); g.nextDay(); } }
  assert.ok(min >= 145, `${min.toFixed(1)} s`); t.diagnostic(`journée la plus courte : ${min.toFixed(1)} s ; premier client après 18 h 17 : ${tard} soirs sur 180`);
});
test('premier client à 18 h 27 : la journée reste assez longue, et la fin de soirée annonce la bonne heure', async () => {
  const g = await clubEquipe({ seed: 3 }); g.devSkipTo(2); g.state.schedule = [{ ...g.state.schedule[0], t: 18 * 3600 + 27 * 60 }]; let s = 0; const { closingView } = await S('fp/closing.js'); let titre = '';
  while (g.state.phase !== 'closed') { if (g.lull() && s > 3) g.leap(); g.setWaiting(true); g.advance(0.05); s += 0.05; for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); const c = closingView(g.state); if (c?.id === 'early') titre = c.title; if (g.curtain().ready) g.interact('curtain_down'); } assert.ok(s >= 145, `${s.toFixed(1)} s`); assert.equal(titre, 'Reste ouvert jusqu’à 18 h 40');
});
