// Soirées resserrées (règles R1 à R4, R7 et R10) : ouverture de 17 h 30 à 19 h 30 dès le jour 2, arrivées autour de 18 h 12 sans
// tirage en plus, rideau baissé par le joueur quand plus personne n'est attendu, fuite du premier soir avancée si la salle se
// vide, « Reporter » qui fait vraiment revenir, durée réelle minimale d'une journée (le serveur en refuse plus d'une par 120 s).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03, clubEquipe, scene } from './helpers.mjs';

const H = (h, m = 0) => h * 3600 + m * 60;
const LEAK = ['leak_close', 'leak_clean', 'leak_open'];
const copie = (o) => JSON.parse(JSON.stringify(o));
const EV = () => S('sim/evening.js');

// Une seconde de jeu à ×1, par la façade.
const pas = (g) => g.advance(1 / 6);
function reglerFuite(g) { if (g.state.quests.flags.leakStarted && !g.state.quests.flags.leakFixed) for (const id of LEAK) assert.equal(g.interact(id).ok, true, id); }
const congedier = (g) => { for (const v of g.atCounter()) g.serve(v.id, { type: 'dismiss' }); };
const accueillir = (g) => { for (const v of g.atCounter()) { const r = g.serve(v.id, { type: 'sell', payment: 'card' }); if (!r.ok) g.serve(v.id, { type: 'trial' }); } };
// Joue la journée jusqu'à la fermeture. rideau : le joueur le baisse dès que c'est possible.
function jouerSoir(g, { servir = accueillir, rideau = true, fuite = true, fin = () => g.state.phase === 'closed' } = {}) {
  for (let i = 0; i < 40000 && !fin(); i += 1) {
    pas(g); servir(g); if (fuite) reglerFuite(g);
    const w = g.waitingDecision(); if (w && !fin()) g.intervene(w.id, w.decisionInfo.canRotate ? 'rotate' : 'wait');
    if (rideau && g.curtain().ready) assert.equal(g.interact('curtain_down').ok, true);
  }
  assert.ok(fin(), `soirée finie (jour ${g.state.day}, ${g.state.t}, ${g.state.phase})`);
}
function jourSuivant(g) { assert.equal(g.closeCash().ok, true); assert.equal(g.nextDay().ok, true); }
// Club au matin du jour voulu, joué par la politique de test.
async function clubAuJour(jour, opts) { const g = await clubEquipe(opts); assert.equal(g.devSkipTo(jour).ok, true); return g; }

// ---------- R1 et R2 : horaires et arrivées ----------

test('R1 : le jour 1 garde ses heures, dès le jour 2 la salle ouvre de 17 h 30 à 19 h 30', async () => {
  const { dayWindow } = await EV();
  assert.deepEqual(dayWindow(1), { start: H(17, 30), end: H(19) });
  for (const jour of [2, 3, 90]) assert.deepEqual(dayWindow(jour), { start: H(17, 30), end: H(19, 30) }, `jour ${jour}`);
  const g = await clubAuJour(2); assert.equal(g.state.t, H(17, 30)); assert.equal(g.state.phase, 'open');
});

// Points réglés après mesure : avec 17 h 55, 18 h 18 et 18 h 30, trop de soirées duraient moins de 13 min au début et plus de 16 min ensuite.
test('R2 : courbe d’arrivée par morceaux autour de 18 h 12, croissante, la moitié du monde entre 17 h 58 et 18 h 23', async () => {
  const { arrivalTime } = await EV(); const { CFG } = await S('data/config.js');
  assert.deepEqual([0, 0.25, 0.75, 1].map(arrivalTime), [H(17, 30), H(17, 58), H(18, 23), H(18, 27)]); assert.ok(Math.abs(arrivalTime(0.5) - H(18, 12)) <= 120, 'la moitié est là vers 18 h 12');
  assert.deepEqual(CFG.arrivalCurve.map(([u, t]) => [u, t]), [[0, H(17, 30)], [0.25, H(17, 58)], [0.75, H(18, 23)], [1, H(18, 27)]], 'la courbe vit dans la configuration');
  let avant = -1;
  for (let k = 0; k <= 1000; k += 1) { const t = arrivalTime(k / 1000); assert.ok(Number.isInteger(t) && t >= avant, `u = ${k / 1000}`); avant = t; }
});

// Ancien tirage d'une journée, recopié : même ordre, même nombre de tirages. Renvoie qui vient et le nombre aléatoire de son heure.
async function ancienTirage(state) {
  const { nextFloat, nextInt, pick } = await S('sim/rng.js'); const { hasAccess } = await S('sim/contracts.js'); const { ARCH_ORDER } = await S('data/people.js');
  const venus = [];
  for (const p of Object.values(state.people)) if (hasAccess(state, p.id) && p.freq > 0 && nextFloat(state) < p.freq / 30 * 1.2) venus.push({ id: p.id, u: nextFloat(state) });
  const n = nextInt(state, 3, 5) + Math.min(4, Math.floor(state.day / 8));
  for (let i = 0; i < n; i += 1) {
    const id = `p${state.seq.person + i}`;
    pick(state, ARCH_ORDER); pick(state, ['prénom']); nextFloat(state); nextFloat(state); nextInt(state, 6, 12);
    venus.push({ id, u: nextFloat(state) });
  }
  return { rng: state.rng, venus };
}

test('R2 : même nombre aléatoire, même ordre et même nombre de tirages qu’avant ; seule l’heure change', async () => {
  const { scheduleDay } = await S('sim/day.js'); const { arrivalTime } = await EV();
  for (const seed of [1, 5, 42, 1812]) for (const jour of [2, 9, 20]) {
    const g = await clubAuJour(jour, { seed });
    g.state.callbacks = [];
    const attendu = await ancienTirage(copie(g.state));
    scheduleDay(g.state);
    assert.equal(g.state.rng, attendu.rng, `graine ${seed}, jour ${jour} : aléa après le tirage`);
    const tirees = g.state.schedule.filter((a) => !a.fixed && !a.callback && !a.personId.startsWith(`e${jour}_`));      // les curieux de la réputation viennent en plus, tirés à part
    const imposees = new Set(g.state.schedule.filter((a) => a.fixed || a.callback).map((a) => a.personId));
    const heures = new Map(tirees.map((a) => [a.personId, a.t]));
    for (const { id, u } of attendu.venus) if (!imposees.has(id)) assert.equal(heures.get(id), arrivalTime(u), `graine ${seed}, jour ${jour}, ${id}`);
    assert.equal(tirees.length, attendu.venus.filter(({ id }) => !imposees.has(id)).length);
  }
});

test('R2 : les heures imposées sont gardées, et ramenées dans l’ouverture si elles en sortent ; une seule venue par soir', async () => {
  const { scheduleDay } = await S('sim/day.js');
  const g = await clubAuJour(2); const s = g.state;
  const nora = s.schedule.filter((a) => a.personId === 'nora');
  assert.deepEqual(nora.map((a) => [a.t, a.fixed]), [[H(18, 12), true]], 'Nora : 18 h 12, une seule fois');
  s.callbacks = [{ personId: 'malik', day: 2, t: H(17, 5), free: false }, { personId: 'lucie', day: 2, t: H(18, 17), free: true, retryOf: 'v3', need: 'run' }, { personId: 'sami', day: 2, t: H(19, 45), free: false }];
  scheduleDay(s);
  const heures = (id) => s.schedule.filter((a) => a.personId === id).map((a) => a.t);
  assert.deepEqual([heures('malik'), heures('lucie'), heures('sami')], [[H(17, 30)], [H(18, 17)], [H(19, 30)]]);
  assert.deepEqual(s.schedule.map((a) => a.t), s.schedule.map((a) => a.t).sort((a, b) => a - b), 'dans l’ordre des heures');
  assert.deepEqual(s.callbacks, [], 'rappels consommés');
});

// ---------- R3 : le rideau ----------

test('R3 : rideau refusé avec un message pour chaque cas, puis accepté : la soirée se termine tout de suite', async () => {
  const g = await clubAuJour(3); const s = g.state;
  const refus = (code, message) => {
    const avant = s.phase; const r = g.interact('curtain_down');
    assert.deepEqual([r.ok, r.code], [false, code]); assert.match(r.message, message); assert.equal(s.phase, avant, 'rien ne change');
    assert.deepEqual([g.curtain().ready, g.curtain().code, g.curtain().message], [false, code, r.message]);
    assert.equal(g.signals().some((x) => x.kind === 'curtain'), false, 'pas de signal tant que c’est refusé');
  };
  assert.ok(s.schedule.length > 0); refus('expected', /attendu/);
  while (!g.atCounter().length) pas(g);
  refus('present', /là|dans la salle/); assert.ok(g.curtain().present >= 1, 'le client du comptoir compte');
  // Tout le monde est refusé : la salle se vide avant 18 h 30.
  s.schedule = []; congedier(g);
  for (let i = 0; i < 600 && Object.keys(s.visitors).length; i += 1) { pas(g); congedier(g); }
  s.t = H(18, 20); refus('early', /18 h 30/);
  s.t = H(18, 30);
  const vue = g.curtain(); assert.deepEqual([vue.ready, vue.down, vue.code, vue.present, vue.expected], [true, false, null, 0, 0]);
  const r = g.interact('curtain_down');
  assert.equal(r.ok, true); assert.ok(r.message.length > 5); assert.equal(s.phase, 'closed'); assert.equal(g.curtain().down, true);
  assert.equal(pas(g), 0, 'le temps ne court plus'); assert.equal(g.signals().some((x) => x.kind === 'curtain'), false);
  assert.deepEqual(g.interact('curtain_down'), { ok: true, message: '', noop: true }, 'rejouer ne fait rien');
  jourSuivant(g); assert.equal(s.phase, 'open', 'le rideau est relevé au matin'); assert.equal(g.curtain().down, false);
});

test('R3 : avant la première ouverture, le rideau ne se baisse pas', async () => {
  const { Game } = await S('game.js'); const g = Game.fresh();
  assert.equal(g.interactions().some((a) => a.id === 'curtain_down'), false);
  assert.deepEqual(g.interact('curtain_down'), { ok: true, message: '', noop: true }); assert.equal(g.state.phase, 'preopen'); assert.equal(g.curtain().ready, false);
});

test('R3 : la commande est celle du début, en façade : visée et actionnée depuis le même point d’appui', async () => {
  const { HOTSPOTS, hotspotOf, HOTSPOTS_2D } = await S('data/hotspots.js'); const { aimAt, findTarget } = await S('sim/reach.js');
  assert.equal(hotspotOf('curtain_down'), HOTSPOTS.curtain); assert.deepEqual(HOTSPOTS_2D.curtain_down, HOTSPOTS_2D.curtain); assert.equal(hotspotOf('inconnu'), null);
  const g = await clubAuJour(2); g.state.quests.flags.curtain = true;
  const { stand } = HOTSPOTS.curtain; const eye = { x: stand.x, y: 1.65, z: stand.z }; const p = findTarget(g.state, 'curtain_down').point;
  const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
  assert.deepEqual([aimAt(g.state, eye, d).id, aimAt(g.state, eye, d).label], ['curtain_down', 'Baisser le rideau']);
  assert.equal(g.interactAt('curtain_down', stand).code, 'expected', 'le refus dit pourquoi, sur place'); assert.equal(g.interactAt('curtain_down', { x: 5, z: 8 }).code, 'too_far');
});

test('R3 : signal « plus personne n’est attendu », avec sa cible, dès que le rideau peut se baisser ; lecture pure', async () => {
  const g = await clubAuJour(3); const { HOTSPOTS } = await S('data/hotspots.js');
  jouerSoir(g, { rideau: false, fin: () => g.curtain().ready });
  const avant = JSON.stringify(g.state); const sig = g.signals().filter((x) => x.kind === 'curtain'); const vue = g.curtain();
  assert.equal(JSON.stringify(g.state), avant); assert.equal(sig.length, 1);
  assert.deepEqual([sig[0].id, sig[0].x, sig[0].z], ['curtain_down', HOTSPOTS.curtain.x, HOTSPOTS.curtain.z]); assert.match(sig[0].label, /Plus personne n’est attendu/);
  assert.ok(Object.isFrozen(vue)); assert.deepEqual(vue.target, { id: 'curtain_down', x: HOTSPOTS.curtain.x, y: HOTSPOTS.curtain.y, z: HOTSPOTS.curtain.z, stand: HOTSPOTS.curtain.stand });
});

test('R3 : si le joueur n’y touche pas, les portes ferment seules à 19 h 30 et la caisse se clôture', async () => {
  const g = await clubAuJour(2); let porte = null;
  jouerSoir(g, { rideau: false, fin: () => { if (g.state.phase !== 'open') porte ??= g.state.t; return g.state.phase === 'closed'; } });
  assert.equal(porte, H(19, 30)); jourSuivant(g);
});

// ---------- R4 : la fuite du premier soir ----------

test('R4 : quatre refus, la salle se vide avant 18 h 26 : la fuite démarre, puis Q05, Q06 et Q07 s’enchaînent jusqu’au jour 2', async () => {
  const g = await etatApresQ03(); const s = g.state;
  jouerSoir(g, { servir: congedier, rideau: false, fuite: false, fin: () => Boolean(s.quests.flags.leakStarted) });
  assert.ok(s.t > H(18, 21) && s.t < H(18, 26), `fuite à ${s.t}`); assert.equal(Object.keys(s.visitors).length, 0);
  assert.deepEqual([g.objective().quest, g.objective().step], ['Q05', 'leak']);
  assert.equal(g.interact('curtain_down').code, 'leak'); assert.match(g.curtain().message, /fuite/);
  reglerFuite(g); assert.deepEqual([g.objective().quest, g.objective().step], ['Q06', 'close']); assert.ok(s.quests.done.Q05);
  assert.doesNotMatch(g.objective().text, /19|h\b/, 'une fin de soirée, pas une heure');
  jouerSoir(g, { servir: congedier });
  assert.ok(s.t < H(18, 45), `sans attendre 19 h (${s.t})`); assert.equal(g.objective().step, 'pc');
  assert.equal(g.closeCash().ok, true); assert.equal(g.interact('ticket').ok, true); assert.ok(s.quests.done.Q06);
  assert.deepEqual([g.objective().quest, g.objective().step], ['Q07', 'next']); assert.equal(g.nextDay().ok, true); assert.equal(s.day, 2);
  assert.equal(g.objective().quest, 'Q07'); assert.equal(g.cashCheck(), true);
});

test('R4 : la soirée servie garde sa fuite à 18 h 26 ; sans rideau, Q06 passe à la caisse quand les portes ont fermé seules', async () => {
  const g = await etatApresQ03(); const s = g.state;
  jouerSoir(g, { rideau: false, fuite: false, fin: () => Boolean(s.quests.flags.leakStarted) }); assert.equal(s.t, H(18, 26));
  jouerSoir(g, { rideau: false }); assert.ok(s.t >= H(19)); assert.equal(g.objective().step, 'pc');
});

test('R4 : sans cabine WC installée, aucune fuite : ni le rideau ni Q05 ne restent bloqués', async () => {
  const g = await etatApresQ03(); const s = g.state;
  assert.equal(g.pickUp(s.items.find((i) => i.def === 'wc').id).ok, true);
  jouerSoir(g, { servir: congedier }); assert.equal(Boolean(s.quests.flags.leakStarted), false);
  jourSuivant(g); assert.ok(s.quests.done.Q05, 'la mission de la fuite ne retient pas la partie');
});

// ---------- R7 : reporter ----------

test('R7 : « Reporter » fait revenir le client le lendemain, une seule fois', async () => {
  const g = await etatApresQ03(); const s = g.state;
  jouerSoir(g, { rideau: false, fin: () => Boolean(g.waitingDecision()) });
  const w = g.waitingDecision(); const v = s.visits[w.id]; const besoin = w.decisionInfo.need;
  assert.equal(g.intervene(w.id, 'defer').ok, true); pas(g);
  assert.deepEqual(s.callbacks, [{ personId: v.personId, day: 2, t: v.t0, free: false, need: besoin }], 'un rappel, dans la forme existante');
  jouerSoir(g); jourSuivant(g);
  assert.equal(s.schedule.filter((a) => a.personId === v.personId).length, 1, 'une seule venue');
  jouerSoir(g); assert.equal(Object.values(s.visits).filter((x) => x.personId === v.personId && x.day === 2).length, 1, 'il est revenu');
  jourSuivant(g); assert.equal((s.callbacks ?? []).some((c) => c.personId === v.personId), false, 'le report est soldé');
});

test('R7 : un essai déjà prévu le même jour n’est pas doublé par un report', async () => {
  const { comeBackTomorrow } = await EV(); const s = { day: 4, callbacks: [{ personId: 'a', day: 5, t: H(18), free: true, retryOf: 'v1', need: 'run' }] };
  comeBackTomorrow(s, { personId: 'a', t0: H(18, 5) }, 'bench'); assert.equal(s.callbacks.length, 1);
  comeBackTomorrow(s, { personId: 'b', t0: H(18, 5) }, 'bench'); comeBackTomorrow(s, { personId: 'b', t0: H(18, 5) }, 'bench'); assert.equal(s.callbacks.length, 2);
});

// ---------- Anciennes parties ----------

// Emploi du temps de l'ancienne règle : arrivées de 17 h à 19 h, portes fermées à 20 h.
async function anciennePartie(t, phase = 'open') {
  const { Game } = await S('game.js'); const g = await clubAuJour(4); const s = copie(JSON.parse(g.serialize()));
  s.schedule.forEach((a, i) => { a.t = H(17) + i * 1500; }); s.schedule = s.schedule.filter((a) => a.t > t); s.t = t; s.phase = phase;
  return Game.restore(JSON.stringify(s), { dev: true });
}
test('partie commencée avec les anciens horaires : chargée à 17 h 02, 18 h 40 ou 19 h 50, elle continue sans blocage', async () => {
  for (const [t, phase] of [[H(17, 2), 'open'], [H(18, 40), 'open'], [H(19, 50), 'open'], [H(20, 1), 'closing']]) {
    const g = await anciennePartie(t, phase); const prevus = g.state.schedule.length;
    jouerSoir(g); if (t < H(18)) assert.ok(prevus > 0 && g.state.dayStats[4].entered > 0, 'les clients prévus sont venus');
    jourSuivant(g); assert.equal(g.state.t, H(17, 30), `reprise à ${t} : jour suivant aux nouvelles heures`); jouerSoir(g); jourSuivant(g); assert.equal(g.cashCheck(), true);
  }
});
test('ancienne partie du premier soir, chargée après 19 h à l’étape « close » : Q06 se termine', async () => {
  const { Game } = await S('game.js'); const a = await etatApresQ03();
  jouerSoir(a, { rideau: false, fin: () => a.state.t >= H(18, 50) });
  const g = Game.restore(a.serialize(), { dev: true }); assert.equal(g.objective().step, 'close');
  jouerSoir(g, { rideau: false }); assert.equal(g.closeCash().ok, true); assert.equal(g.interact('ticket').ok, true); assert.ok(g.state.quests.done.Q06);
});

// ---------- Sauvegarde ----------

const CHAMPS = new Set('v seed rng day t phase clubName cashCents ledger items inventory orders nextUid people contracts visitors visits promises thoughts reviews calls messes queue reservations dayStats closedDays quests flags scenario eventsLog eventSeq paint nextDueDay activeMembers objective ledgerSeq layoutVersion schedule report callbacks purchaseSeq seq renov parcels body hero longue'.split(' '));
const CHAMPS_RAPPEL = new Set(['personId', 'day', 't', 'free', 'retryOf', 'need', 'request']);
const CHAMPS_ARRIVEE = new Set(['t', 'personId', 'fixed', 'callback']);
const CHAMPS_PENSEE = ['cause', 'day', 'id', 'need', 'personId', 't', 'text', 'visitId'];
const CHAMPS_VISITE = new Set(('id personId day t0 state x z path pathI timeline steps stepIdx waitSec cleanSamples service noLocker member trial badge callback stationId lockerId leaveBy timer counterWait decision closed willing promiseId reserved '
  + 'score scoreParts willingToSign contractSigned askPlayer decisionInfo target queuedAt left deferTo showWait retryOf promiseResult').split(' '));
const CHAMPS_PERSONNE = new Set('id name limitMin patienceMin refMin acceptAlt rotate budgetCents fidelity writes steps status contractId memory causes thoughts visits archetype motiveOpen fixedVerified freq lastVisitDay declineCard lastIntent cancelReason'.split(' '));

test('aucun champ nouveau dans la sauvegarde : premier niveau, visites, personnes, rappels, arrivées, pensées, drapeaux', async () => {
  const g = await etatApresQ03(); const s = g.state; const drapeaux = new Set();
  jouerSoir(g, { rideau: false, fin: () => Boolean(g.waitingDecision()) }); g.intervene(g.waitingDecision().id, 'defer');
  const verifier = (ou) => {
    const j = JSON.parse(g.serialize()); const inconnus = (o, permis) => Object.keys(o).filter((k) => !permis.has(k));
    assert.deepEqual(inconnus(j, CHAMPS), [], ou);
    for (const v of Object.values(j.visits)) assert.deepEqual(inconnus(v, CHAMPS_VISITE), [], `${ou} : visite ${v.id}`);
    for (const p of Object.values(j.people)) assert.deepEqual(inconnus(p, CHAMPS_PERSONNE), [], `${ou} : ${p.id}`);
    for (const c of j.callbacks ?? []) assert.deepEqual(inconnus(c, CHAMPS_RAPPEL), [], `${ou} : rappel`);
    for (const a of j.schedule ?? []) assert.deepEqual(inconnus(a, CHAMPS_ARRIVEE), [], `${ou} : arrivée`);
    for (const th of j.thoughts) assert.deepEqual(Object.keys(th).sort(), CHAMPS_PENSEE, `${ou} : pensée`);
    assert.ok(['preopen', 'open', 'closing', 'closed'].includes(j.phase)); for (const k of Object.keys(j.quests.flags)) drapeaux.add(k);
  };
  for (let jour = 1; jour <= 5; jour += 1) { jouerSoir(g, { servir: jour === 3 ? congedier : accueillir }); verifier(`soir ${jour}`); jourSuivant(g); verifier(`matin ${jour + 1}`); }
  assert.equal(s.day, 6);
  assert.deepEqual([...drapeaux].filter((k) => /rideau|down|evening|empty/i.test(k)), [], '« rideau baissé » se lit dans la phase');
});

test('même graine, mêmes choix : même partie, rideau et rechargement compris', async () => {
  const { Game } = await S('game.js'); const a = await clubAuJour(3); const b = Game.restore(a.serialize(), { dev: true });
  for (let k = 0; k < 2; k += 1) for (const g of [a, b]) { jouerSoir(g); jourSuivant(g); }
  assert.equal(b.serialize(), a.serialize());
});

// ---------- R10 : durée réelle minimale ----------

const JOUR_MIN = 150;               // le serveur en exige 120 (GL_TYCOON_DAY_MIN_MS)
const DT = 0.05;
// Journée la plus courte possible : tout le monde refusé dès l'arrivée, « Calme » quand il est permis, ×2 sinon, rideau aussitôt.
function dureeReelleMin(g) {
  let n = 0;
  while (g.state.phase !== 'closed') {
    const vite = g.calmAllowed() ? 'calm' : 'fast'; if (g.speed !== vite) g.setSpeed(vite);
    g.advance(DT); n += 1; congedier(g); reglerFuite(g);
    if (g.curtain().ready) g.interact('curtain_down');
    assert.ok(n < 60000, 'journée sans fin');
  }
  return n * DT;
}

test('R10 : la journée la plus courte dure au moins 150 s réelles (30 graines, jours 2 à 21), rideau et vitesses comprises', async () => {
  const { CFG } = await S('data/config.js');
  assert.ok((CFG.open.dayCurtain - CFG.open.dayStart) / Math.max(...Object.values(CFG.speeds)) >= JOUR_MIN, 'garantie par les réglages, quelle que soit la graine');
  let min = Infinity;
  for (let seed = 1; seed <= 30; seed += 1) {
    const g = await clubEquipe({ seed }); g.state.quests.flags.clockRunning = true; const { beginDay } = await S('sim/day.js'); beginDay(g.state); dureeReelleMin(g); jourSuivant(g);
    while (g.state.day <= 21) { min = Math.min(min, dureeReelleMin(g)); jourSuivant(g); }
  }
  assert.ok(min >= JOUR_MIN, `journée la plus courte : ${min.toFixed(1)} s`);
});

// Le premier soir commence à 18 h : sa soirée suffit à elle seule, sans compter la préparation (Q01 à Q03).
test('R10 : la soirée du jour 1 aussi dure au moins 150 s réelles, sans la préparation (30 graines)', async () => {
  let min = Infinity; for (let seed = 1; seed <= 30; seed += 1) min = Math.min(min, dureeReelleMin(await etatApresQ03({ seed })));
  assert.ok(min >= JOUR_MIN, `${min.toFixed(1)} s`);
});

// ---------- Textes ----------

test('horaires : plus aucun texte ne parle de 17 h à 20 h ni d’une fermeture à 19 h', async () => {
  const { INTERACTIONS } = await S('sim/interactions.js'); const { QUESTS } = await S('sim/quests.js'); const { CALLS } = await S('data/calls.js'); const { STEPS } = await S('data/steps.js');
  const s = { quests: { flags: {} } }; const panneau = INTERACTIONS.hours.run(s).message;
  assert.equal(panneau, 'Ouvert tous les jours de 17 h 30 à 19 h 30.');
  const textes = JSON.stringify([QUESTS, CALLS, STEPS]).replace(/\u00a0/g, ' ');
  assert.doesNotMatch(textes, /\b(?:17|19|20) h(?! ?30)|dix-neuf heures|vingt heures/);
  assert.match(STEPS.Q06.close.title, /rideau/i); assert.deepEqual(STEPS.Q06.close.target, { actions: ['curtain_down'], when: 'empty' });
});
