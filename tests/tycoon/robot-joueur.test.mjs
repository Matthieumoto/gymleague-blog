// J1b : robot joueur en première personne, de l'état après Q03 jusqu'à la fin de Q08. Il marche (stepPlayer le long de
// playerPath, sans téléportation), sert depuis l'arrière du comptoir, décroche au bureau, répond aux décisions en rejoignant
// le client, baisse le rideau en façade, clôture au PC. Oracles : 4 ventes et 386 € à la clôture du premier soir, caisse égale au registre, chaque pensée
// émise présente dans le flux game.thoughtsSince(). Les décisions ne gèlent plus le temps : il tourne à ×1 pendant qu'il marche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';
import { creerRobot, DT } from './robot-joueur.mjs';

test('robot joueur : Q04 à Q08 à pied, 4 ventes, 386 € à la clôture, caisse = registre, pensées dans le flux', async () => {
  const { CFG } = await S('data/config.js');
  const g = await etatApresQ03();
  const r = await creerRobot(g);

  // Premier soir (×1 : la vitesse normale est celle du jeu guidé), jusqu'à la clôture de la caisse.
  r.jouer((s) => s.closedDays.includes(1));
  assert.deepEqual(r.closeCash, { cents: 38600, sales: 4, cashCheck: true }, 'clôture du premier soir : 386 €, 4 ventes');
  for (const q of ['Q04', 'Q05']) assert.ok(g.state.quests.done[q], `${q} faite`);
  assert.deepEqual([...r.counterRooms], ['passage'], 'toujours servi depuis l’arrière du comptoir');
  assert.ok(r.served.filter((x) => x.day === 1 && x.type === 'sell').length === 4);
  assert.ok(r.decisions.length >= 1, 'au moins une décision prise en rejoignant le client');
  for (const d of r.decisions) assert.ok(d.secondsLeft > 0 && d.secondsLeft <= CFG.decisionTimeoutSec, `décision de ${d.name} prise à temps`);
  assert.deepEqual([...r.speedsDuringDecision], ['normal'], 'pendant une décision, le temps tourne à ×1');
  assert.ok(['leak_close', 'leak_clean', 'leak_open'].every((id) => r.journal.some((j) => j.quoi === 'action' && j.id === id)), 'fuite réglée sur place');

  // Jours 2 et 3 : le joueur peut accélérer (×2) ; le robot continue à marcher à 1,5 m/s réels.
  g.setSpeed('fast');
  r.jouer((s) => Boolean(s.quests.done.Q08) || (r.comparison && !r.comparison.comparison?.improved));
  for (const q of ['Q04', 'Q05', 'Q06', 'Q07', 'Q08']) assert.ok(g.state.quests.done[q], `${q} faite`);
  // Dès le jour 2, on essaie avant de signer, et chaque soirée se finit par le rideau.
  const apres = r.served.filter((x) => x.day > 1);
  assert.ok(apres.some((x) => x.type === 'trial') && apres.some((x) => x.type === 'sell'), 'des essais, puis des signatures');
  assert.ok(apres.every((x) => (x.type === 'sell') === x.returning), 'aucune vente à la première rencontre');
  for (const d of g.state.closedDays) assert.ok(r.journal.some((j) => j.quoi === 'action' && j.id === 'curtain_down' && j.day === d), `rideau baissé le jour ${d}`);
  assert.equal(r.comparison?.ok, true); assert.equal(g.state.quests.flags.firstRecovery, true);
  assert.equal(g.cashCheck(), true, 'caisse = registre à la fin');
  assert.ok(g.state.quests.flags.ticketHung, 'ticket accroché au bureau');
  assert.ok(r.calls.includes('marc_close_4') && r.calls.includes('marc_axial'), `appels décrochés au bureau : ${r.calls.join(', ')}`);
  assert.deepEqual([...r.counterRooms], ['passage']);

  // Déplacements réalistes : jamais plus vite que la marche, aucun solide traversé (vérifié à chaque pas), du chemin parcouru.
  assert.ok(r.maxStep <= CFG.player.walkSpeed * DT + 1e-9, `pas maximal ${r.maxStep}`);
  assert.ok(r.walked > 50, `${r.walked.toFixed(0)} m parcourus`);
  assert.ok(r.thoughts > 0, 'des pensées émises et retrouvées dans le flux');
  assert.equal(g.serialize().includes('"preview'), false);
});
