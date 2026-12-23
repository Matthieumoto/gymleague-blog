// La réputation de la salle (règles R6 à R9) : points, niveaux, cadeaux, curieux, reprise des parties commencées avant. Aucun rendu.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, clubEquipe, etatApresQ03, scene } from './helpers.mjs';

const copie = (o) => JSON.parse(JSON.stringify(o));
const banc = (g) => g.state.items.find((i) => i.def === 'bench' && !i.stored).id;
const serie = (g, id) => { assert.equal(g.startSet(id).ok, true); let r; for (let i = 0; i < 8; i += 1) r = g.rep(1); return r.end; };
// Partie d'avant ce chantier : la même, sans les deux blocs.
const avant = (g) => { const s = JSON.parse(g.serialize()); s.body = null; delete s.longue; return s; };

test('données : quarante seuils croissants, douze cadeaux écrits, un prénom de plus au-delà, références du catalogue', async () => {
  const d = await S('data/reputation.js'); const { DEFS } = await S('data/catalog.js'); assert.equal(d.FRISE.length, 40); assert.ok(d.FRISE.every((p, i) => i === 0 || p > d.FRISE[i - 1])); assert.equal(d.GIFTS.length, 12); assert.deepEqual(d.GIFTS.map((g) => g.n), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  for (const g of d.GIFTS) { assert.ok(['prenom', 'lampe', 'plante', 'decor', 'machine'].includes(g.kind)); assert.equal(g.kind === 'machine', Boolean(g.def)); assert.equal(['lampe', 'plante', 'decor'].includes(g.kind), Boolean(g.object)); if (g.def) assert.ok(DEFS[g.def]); }
  assert.equal(new Set(d.GIFTS.map((g) => g.object).filter(Boolean)).size, 8); assert.equal(d.giftOf(13).kind, 'prenom'); assert.equal(d.giftOf(40).n, 40); assert.equal(new Set(d.WALL_NAMES).size, d.WALL_NAMES.length); assert.ok(d.BODY_STEPS.every((s, i) => i === 0 || s.sum > d.BODY_STEPS[i - 1].sum));
});

test('partie neuve : réputation à zéro, corps au départ, et rien au journal', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh(); const r = g.reputation(); assert.deepEqual([r.level, r.points, r.left, r.tonight.total, r.waiting, r.wall.length], [0, 0, 1, 0, null, 0]); assert.equal(r.next.n, 1); assert.match(r.next.text, /^Encore 1 point : un prénom au mur\.$/);
  assert.equal(g.state.body.v, 1); assert.equal(g.state.longue.v, 1); assert.equal(g.state.eventsLog.some((e) => /Reputation|SetDone|BodyStep/.test(e.type)), false);
});

test('premier soir : chaque séance finie compte, le premier prénom est celui de la personne qui a fini, la feuille du soir dit d’où vient tout', async () => {
  const g = await etatApresQ03(); g.events(); const vus = []; const { devFastForward } = await S('game.js'); devFastForward(g.state, 1); let n = 0;
  while (g.state.phase !== 'closed' && n++ < 40000) { g.advance(1 / 6); for (const v of g.atCounter()) if (!g.serve(v.id, { type: 'sell', payment: 'card' }).ok) g.serve(v.id, { type: 'trial' }); const w = g.waitingDecision(); if (w) g.intervene(w.id, 'wait'); if (g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) for (const a of ['leak_close', 'leak_clean', 'leak_open']) g.interact(a); if (g.curtain().ready) g.interact('curtain_down'); vus.push(...g.events()); }
  const finies = Object.values(g.state.visits).filter((v) => v.score !== null && v.steps.every((s) => s.status !== 'missed')); const r = g.reputation(); assert.ok(finies.length >= 1); assert.equal(r.sources.finies, finies.length); assert.equal(r.tonight.total, finies.length); assert.equal(r.tonight.lines[0].id, 'finies');
  const premier = vus.find((e) => e.type === 'ReputationLevel'); assert.equal(premier.level, 1); const nom = g.state.people[vus.find((e) => e.type === 'ReputationGained').person].name; assert.equal(premier.gift.name, nom); assert.deepEqual(r.wall, [nom]); assert.match(premier.gift.text, new RegExp(nom));
  const caisse = g.state.cashCents; assert.equal(g.closeCash().ok, true); assert.ok(caisse > g.state.cashCents); const apres = g.reputation(); assert.equal(apres.sources.propre, apres.clean ? 2 : 0); assert.ok(apres.points >= r.points); assert.equal(apres.sources.finies * 50 <= -g.state.ledger.filter((e) => e.type === 'consumables').reduce((a, e) => a + e.cents, 0), true);
});

test('la réputation ne baisse jamais, aucun niveau ne saute un cadeau, et chaque machine offerte a son écriture à 0 €', async () => {
  const g = await clubEquipe({ seed: 3 }); const { devFastForward } = await S('game.js'); let points = 0; let frise = 0;
  devFastForward(g.state, 40, { onSync: (s) => { const { salle } = s.longue; const p = salle.finies + salle.avis + salle.propre + salle.heros; assert.ok(p >= points && salle.frise >= frise); points = p; frise = salle.frise; } });
  assert.ok(frise >= 9, `niveau ${frise}`); const dons = g.state.ledger.filter((e) => e.type === 'gift'); assert.deepEqual(dons.map((e) => [e.id, e.cents, e.def]), [['gift:n4', 0, 'kettlebell_rack'], ['gift:n9', 0, 'carry_lane'], ['gift:n12', 0, 'bike_upright']].slice(0, dons.length)); assert.ok(dons.length >= 2);
  assert.ok(g.cashCheck()); assert.equal(g.state.inventory.filter((i) => i.def === 'kettlebell_rack').length, 1); assert.equal(g.reputation().objects.length, [2, 3, 5, 6, 7, 8, 10, 11].filter((n) => n <= frise).length);
});

test('quatre voies : bons avis du matin (trois au plus), salle propre à la clôture, séries justes devant des clients (trois par jour), paliers du corps', async () => {
  const sc = await scene({ items: [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1]], people: [{ id: 'a', limitMin: 200, steps: [{ need: 'bench', min: 60 }] }] }); const { Game } = await S('game.js'); const g = new Game(sc.state, { dev: true }); g.state.quests.flags.clockRunning = true; g.state.renov = null;
  assert.equal(serie(g, 't2').reputation, 0, 'personne ne regarde : aucun point'); sc.run(900); assert.equal(g.watchers(), 1); assert.deepEqual([serie(g, 't2').reputation, serie(g, 't2').reputation, serie(g, 't2').reputation, serie(g, 't2').reputation], [1, 1, 1, 0]); assert.equal(g.reputation().sources.heros, 3);
  g.events(); g.devProgress({ force: 10.9, endurance: 5, mobilite: 5 }); const r = serie(g, 't2'); assert.equal(r.palier, 1); assert.equal(r.reputation, 6); assert.ok(g.events().some((e) => e.type === 'BodyStep' && e.palier === 1)); assert.deepEqual(g.reputation().tonight.lines.map((l) => [l.id, l.n]), [['heros', 9]]);
  const { eveningClosed, morning } = await S('sim/reputation.js'); eveningClosed(g.state); assert.equal(g.reputation().sources.propre, 2); g.state.items[0].dirt = 0.4; eveningClosed(g.state); assert.equal(g.reputation().sources.propre, 2, 'une machine sale : rien, et rien de retiré');
  g.state.reviews = [5, 4, 5, 4, 3, null].map((rating, i) => ({ id: `r${i}`, forDay: g.state.day, rating })); g.state.day += 1; morning(g.state, g.state.day - 1); assert.equal(g.reputation().sources.avis, 3); assert.deepEqual(g.reputation().tonight.lines.map((l) => l.id), ['avis'], 'au matin, le compte du soir repart de zéro');
});

test('partie d’avant : corps au départ, réputation calculée une fois sur les visites payées, cadeaux le lendemain matin en une seule annonce', async () => {
  const { Game, devFastForward } = await S('game.js'); const source = await clubEquipe({ seed: 5 }); devFastForward(source.state, 25); const vieille = avant(source); const paye = -vieille.ledger.filter((e) => e.type === 'consumables').reduce((a, e) => a + e.cents, 0) / 50;
  const sansDon = { ...vieille, ledger: vieille.ledger.filter((e) => e.type !== 'gift'), inventory: vieille.inventory.filter((i) => i.offer !== null) };
  const g = Game.restore(copie(sansDon), { dev: true }); assert.equal(g.dirty, true); assert.deepEqual(g.body().stats.map((s) => s.value), [5, 5, 5]); assert.equal(g.state.body.depuis, 25);
  const r = g.reputation(); assert.equal(r.points, Math.floor(paye * 0.6)); assert.ok(r.level >= 6, `niveau ${r.level}`); assert.equal(r.given, 0); assert.match(r.waiting, /demain matin/); assert.deepEqual([r.tonight.total, r.wall.length, r.objects.length], [0, 0, 0]); assert.deepEqual(g.events().filter((e) => /Reputation/.test(e.type)), []);
  const encore = Game.restore(g.serialize(), { dev: true }); assert.equal(encore.serialize(), g.serialize(), 'rechargée : rien n’est recalculé'); assert.equal(encore.dirty, false);
  devFastForward(g.state, 26); const ev = g.events(); const annonces = ev.filter((e) => e.type === 'ReputationCatchUp'); assert.equal(annonces.length, 1); assert.equal(ev.filter((e) => e.type === 'ReputationLevel').length, 0); assert.equal(annonces[0].gifts.length, annonces[0].level); assert.equal(g.state.longue.salle.frise, annonces[0].level);
  assert.equal(g.reputation().waiting, null); assert.equal(g.state.inventory.filter((i) => i.def === 'kettlebell_rack').length, 1); const membres = Object.values(g.state.people).map((p) => p.name); assert.ok(membres.includes(g.reputation().wall[0]), 'le premier prénom est celui d’une vraie personne de la salle');
  devFastForward(g.state, 27); assert.equal(g.events().filter((e) => e.type === 'ReputationCatchUp').length, 0, 'une seule fois');
});

test('à réputation égale, rien ne change pour les clients : tirages, arrivées, journal, caisse, textes des avis', async () => {
  const { CURIOUS } = await S('data/reputation.js'); const { devFastForward } = await S('game.js'); const a = await clubEquipe({ seed: 11 }); const b = await clubEquipe({ seed: 11 }); a.state.longue = null; a.state.body = null; b.state.longue.salle.finies = 0;
  for (let jour = 2; jour <= 4; jour += 1) {
    for (let i = 0; i < 3; i += 1) serie(b, banc(b)); for (const g of [a, b]) devFastForward(g.state, jour); assert.ok(b.state.longue.salle.frise < CURIOUS.levels[0], `niveau ${b.state.longue.salle.frise}`);
    for (const k of ['rng', 'schedule', 'cashCents', 'eventSeq', 'eventsLog', 'contracts', 'reviews', 'thoughts', 'visits', 'people', 'seq']) assert.deepEqual(b.state[k], a.state[k], `jour ${jour} : ${k}`);
  }
});

test('curieux : un de plus par niveau franchi, tirés à part ; les autres arrivées restent les mêmes, au caractère près', async () => {
  const day = await S('sim/day.js'); const { CURIOUS } = await S('data/reputation.js'); const { curiousAt, curiousArrivals, freeHour, roomFor } = await S('sim/curious.js'); const { reputationView } = await S('sim/reputation.js'); assert.deepEqual([0, 5, 6, 10, 39, 40].map(curiousAt), [0, 0, 1, 2, 8, 8]); assert.ok(CURIOUS.levels.every((l, i) => i === 0 || l > CURIOUS.levels[i - 1]));
  const duSoir = (x) => x.personId.startsWith('e12_'); const g = await clubEquipe({ seed: 21 }); g.devSkipTo(12); const base = copie({ ...g.state, pendingEvents: undefined }); for (const v of [1, 2, 3, 4]) base.items.push({ id: `x${v}`, def: 'treadmill', stored: false, serviceable: true, x: 9, z: 2 + v, rot: 0, dirt: 0, wear: 0, status: 'ok' }); base.schedule = null;
  const matin = (frise) => { const s = copie(base); s.longue.salle.frise = frise; day.scheduleDay(s); return s; }; const sans = matin(0); const avec = matin(20); const plus = avec.schedule.filter((x) => duSoir(x));
  assert.equal(plus.length, curiousAt(20), 'autant de curieux que promis'); assert.equal(reputationView(avec).crowd.came, plus.length, 'l’écran lit les venues, pas la promesse'); assert.deepEqual(avec.schedule.filter((x) => !duSoir(x)), sans.schedule); assert.equal(avec.rng, sans.rng); assert.deepEqual(avec.seq, sans.seq); for (const x of sans.schedule) assert.deepEqual(avec.people[x.personId], sans.people[x.personId]);
  assert.deepEqual(matin(20).schedule, avec.schedule, 'mêmes entrées, mêmes curieux'); const noms = avec.schedule.map((x) => avec.people[x.personId].name); assert.equal(new Set(noms).size, noms.length); for (const x of plus) assert.ok(x.t >= 17.5 * 3600 && x.t <= 18.5 * 3600 && avec.people[x.personId].steps.length);
  const pleine = copie(base); pleine.longue.salle.frise = 40; pleine.items = pleine.items.filter((i) => i.def === 'bench' || i.def === 'lockers'); day.scheduleDay(pleine); const venus = pleine.schedule.filter(duSoir).sort((a, b) => Number(a.personId.slice(4)) - Number(b.personId.slice(4))); assert.ok(venus.length < curiousAt(40), 'une petite salle n’en reçoit pas plus qu’elle ne peut');
  for (const [i, x] of venus.entries()) assert.equal([...pleine.schedule.filter((y) => !duSoir(y)), ...venus.slice(0, i)].filter((y) => y.t > x.t - CURIOUS.stay * 60 && y.t <= x.t).length, 0, 'une seule machine : quand il est attendu, personne d’autre n’est là');
  const bondee = copie(base); bondee.longue.salle.frise = 40; const autres = Array.from({ length: roomFor(bondee, 0) }, (_, i) => ({ t: 17.5 * 3600 + i, personId: `x${i}` })); assert.equal(curiousArrivals(bondee, autres, { make: (p) => p, arrivalAt: () => 18 * 3600, nameFrom: () => 'Zoé' }).length, 0, 'autant de monde que de places dans la soirée : les abonnés passent avant');
  pleine.longue.salle.finies = 5000; pleine.longue.salle.soir.finies = 5000; assert.equal(reputationView(pleine).crowd.full, true, 'la salle est pleine : on le dit'); pleine.items = []; assert.equal(freeHour(pleine, 18 * 3600, []), null, 'aucune machine : personne');
});

test('une machine offerte se range mais ne se revend pas ; la même, achetée, si', async () => {
  const { giveItem, isGift } = await S('sim/state.js'); const g = await clubEquipe({ seed: 9 }); giveItem(g.state, { ref: 'n4', def: 'kettlebell_rack', note: '' }); g.state.inventory.push({ uid: 'achat', def: 'kettlebell_rack', offer: 'lot_hybrid' });
  const pose = (uid) => { for (let x = 1; x < 12; x += 0.5) for (let z = 1; z < 10; z += 0.5) { const r = g.place({ uid, x, z, rot: 0 }); if (r.ok) return r.item; } return assert.fail(uid); };
  const cadeau = pose(g.state.inventory.find((i) => i.offer === null).uid); const achat = pose('achat'); const caisse = g.state.cashCents; assert.deepEqual([isGift(cadeau), isGift(achat), isGift(g.state.items.find((i) => i.def === 'bench'))], [true, false, false]);
  const non = g.sell(cadeau.id); assert.equal(non.ok, false); assert.match(non.message, /cadeau/); assert.equal(g.state.cashCents, caisse); assert.equal(g.sell(achat.id).ok, true); assert.equal(g.pickUp(cadeau.id).ok, true); assert.equal(isGift(g.state.inventory.at(-1)), true, 'rangée, elle reste un cadeau');
});

test('les curieux promis viennent vraiment : 4 machines au jour 10, 6 au jour 20, cinq graines', async () => {
  const { curiousAt, isCurious } = await S('sim/curious.js'); const { reputationView } = await S('sim/reputation.js'); const { giveItem } = await S('sim/state.js');
  const pose = (g, def, spots) => { giveItem(g.state, { ref: `essai_${def}_${g.state.day}`, def, note: '' }); const { uid } = g.state.inventory.at(-1); assert.ok(spots.some(([x, z, rot]) => g.place({ uid, x, z, rot }).ok), def); };
  const partout = [0, 1].flatMap((rot) => Array.from({ length: 160 }, (_, i) => [1 + (i % 16) * 0.7, 1 + Math.floor(i / 16) * 0.85, rot]));
  for (const seed of [3, 5, 7, 11, 18]) {
    const g = await clubEquipe({ seed }); for (const d of ['treadmill', 'bike_upright']) pose(g, d, partout);
    for (const [jour, plus] of [[10, ['bench', 'treadmill']], [20, []]]) {
      g.devSkipTo(jour); const promis = curiousAt(g.state.longue.salle.frise); const venus = g.state.schedule.filter((a) => isCurious(a.personId) && a.personId.startsWith(`e${jour}_`)).length;
      if (jour === 20) assert.ok(promis >= 1, `graine ${seed} : niveau ${g.state.longue.salle.frise}`); assert.equal(venus, promis, `graine ${seed}, jour ${jour}`); assert.deepEqual([reputationView(g.state).crowd.came, reputationView(g.state).crowd.full], [promis, false]); for (const d of plus) pose(g, d, partout);
    }
  }
});

test('un niveau gagné le soir amène un curieux dès demain, pas ce soir : rien n’est dit de trop', async () => {
  const { reputationView, gain } = await S('sim/reputation.js'); const { CURIOUS, FRISE } = await S('data/reputation.js'); const g = await clubEquipe({ seed: 21 }); g.devSkipTo(3); const s = g.state;
  gain(s, 'finies', FRISE[CURIOUS.levels[0] - 1]); const { crowd } = reputationView(s); assert.deepEqual({ ...crowd }, { came: 0, full: false, soon: true, next: CURIOUS.levels[1] }); g.devSkipTo(4); assert.deepEqual([reputationView(g.state).crowd.came, reputationView(g.state).crowd.soon], [1, false]);
});

test('un curieux se conduit comme un client : il entre, s’entraîne, s’inscrit ; ses pensées ne touchent pas l’aléa de la partie', async () => {
  const { diceFor } = await S('sim/curious.js'); const { pick } = await S('sim/rng.js'); const s = { rng: 42, seed: 1 }; pick(diceFor(s, 'e3_1', 'a'), [1, 2, 3]); assert.equal(s.rng, 42); pick(diceFor(s, 'p3', 'a'), [1, 2, 3]); assert.notEqual(s.rng, 42);
  const { devFastForward } = await S('game.js'); const g = await clubEquipe({ seed: 8 }); g.state.longue.salle.finies = 700; for (const [d, x, z, rot] of [['treadmill', 10.5, 7.5, 0], ['carry_lane', 6, 7, 0]]) { g.state.inventory.push({ uid: `t_${d}`, def: d, offer: null }); assert.equal(g.place({ uid: `t_${d}`, x, z, rot }).ok, true); }
  devFastForward(g.state, 14); const curieux = Object.values(g.state.people).filter((p) => /^e\d+_\d+$/.test(p.id)); assert.ok(curieux.length >= 5, `${curieux.length}`); assert.ok(curieux.some((p) => p.contractId), 'au moins un s’est abonné'); assert.ok(g.cashCheck());
});

test('trois buts au plus : la mission, le prochain niveau, le corps', async () => {
  const g = await etatApresQ03(); const l = g.goals(); assert.deepEqual(l.map((x) => x.id), ['mission', 'reputation', 'corps']); assert.ok(l.every((x) => x.text && x.title && x.share >= 0 && x.share <= 1 && !/[{}]/.test(x.text))); assert.match(l[2].text, /3 séries à plein effet/);
  for (let i = 0; i < 3; i += 1) serie(g, banc(g)); assert.match(g.goals()[2].text, /^Prochain palier/); g.state.quests.active = []; assert.equal(g.goals().length, 2);
});

test('déterminisme : même graine, mêmes gestes, même partie, rechargement compris', async () => {
  const { Game, devFastForward } = await S('game.js'); const jouer = async (recharge) => { let g = await clubEquipe({ seed: 4 }); for (let j = 2; j <= 9; j += 1) { serie(g, g.trainable()[j % 2].itemId); devFastForward(g.state, j); if (recharge) g = Game.restore(g.serialize(), { dev: true }); } return g.serialize(); };
  assert.equal(await jouer(true), await jouer(false));
});
