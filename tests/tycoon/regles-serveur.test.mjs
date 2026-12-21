// Règles serveur 9 à 12 du contrat (docs/jeux/etat-v2.md §4) : la simulation honnête ne produit jamais un état que le serveur refuse.
// Chaque contrôle renvoie la liste des écarts (vide = conforme) ; un auto-test vérifie qu'il voit chaque entorse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, firstEvening, etatApresQ03, clubEquipe } from './helpers.mjs';

const copie = (o) => JSON.parse(JSON.stringify(o));

// Valeurs du contrat (§4), recopiées ici : le test compare la simulation au texte, pas à elle-même.
const CLES_CONTRAT = ['cancelAt', 'formula', 'id', 'paidPeriods', 'payment', 'personId', 'priceCents', 'startDay', 'status'];
const STATUTS = new Set(['active', 'ask', 'cancelling', 'ended']);
const PAIEMENTS = new Set(['card', 'cash']);
const PRIX = 4200;
const PERIODE = 30;
const INSCRIPTIONS_MAX = 20;
const SALLE = { x: 12, z: 10 };
const STATUTS_OBJET = new Set(['ok', 'broken']);
const DEPART = { bench: 1 };
const OFFRE_DEMO = 'treadmill_demo';

const compter = (liste, cle) => liste.reduce((m, x) => m.set(cle(x), (m.get(cle(x)) ?? 0) + 1), new Map());
const croissante = (l) => Array.isArray(l) && l.every((n, i) => Number.isInteger(n) && (i === 0 || n > l[i - 1]));

// Règle 9 : une création est forcément une partie neuve.
function ecartsCreation(s) {
  const e = [];
  if (s.day !== 1) e.push(`jour ${s.day}`);
  if (s.ledger.length !== 1 || s.ledger[0].type !== 'opening_float') e.push(`registre : ${s.ledger.map((x) => x.type).join(', ')}`);
  if (Object.keys(s.contracts).length) e.push('contrats non vides');
  const [banc, ...autres] = s.items;
  if (autres.length || banc?.id !== 'i1' || banc?.def !== 'bench' || banc?.stored !== true) e.push(`objets : ${JSON.stringify(s.items.map((i) => [i.id, i.def, i.stored]))}`);
  if (s.inventory.length) e.push('stock non vide');
  if (s.orders.length) e.push('commandes non vides');
  return e;
}

// Règle 10 : forme des contrats ; une écriture subscription de période p exige paidPeriods[p] = startDay + 30 p, au plus le jour de l'écriture.
function ecartsContrats(s) {
  const e = [];
  for (const [cle, c] of Object.entries(s.contracts)) {
    const cles = Object.keys(c).sort();
    if (cles.join() !== CLES_CONTRAT.join()) e.push(`${cle} : champs ${cles.join(', ')}`);
    if (c.id !== cle) e.push(`${cle} : id ${c.id}`);
    if (typeof c.personId !== 'string' || !c.personId) e.push(`${cle} : personId ${c.personId}`);
    if (c.formula !== 'libre' || c.priceCents !== PRIX) e.push(`${cle} : formule ${c.formula} ${c.priceCents}`);
    if (!Number.isInteger(c.startDay) || c.startDay < 1 || c.startDay > s.day) e.push(`${cle} : startDay ${c.startDay} hors de 1..${s.day}`);
    if (!croissante(c.paidPeriods)) e.push(`${cle} : paidPeriods ${JSON.stringify(c.paidPeriods)}`);
    if (!STATUTS.has(c.status)) e.push(`${cle} : statut ${c.status}`);
    if (!PAIEMENTS.has(c.payment)) e.push(`${cle} : paiement ${c.payment}`);
    if (c.cancelAt !== null && !Number.isInteger(c.cancelAt)) e.push(`${cle} : cancelAt ${c.cancelAt}`);
  }
  for (const x of s.ledger.filter((l) => l.type === 'subscription')) {
    const c = s.contracts[x.ref]; const p = x.period;
    if (!c) { e.push(`${x.id} : contrat ${x.ref} absent`); continue; }
    const jour = c.paidPeriods?.[p];
    if (jour !== c.startDay + PERIODE * p) e.push(`${x.id} : paidPeriods[${p}] = ${jour}, attendu ${c.startDay + PERIODE * p}`);
    if (!(jour <= x.day)) e.push(`${x.id} : paidPeriods[${p}] = ${jour} après le jour de l’écriture (${x.day})`);
    if (p === 0 && x.day !== c.startDay) e.push(`${x.id} : période 0 écrite le jour ${x.day}, startDay ${c.startDay}`);
  }
  return e;
}

// Règle 11 : au plus 20 écritures subscription de période 0 par jour, au plus 20 contrats de même startDay.
function ecartsInscriptions(s) {
  const e = [];
  for (const [jour, n] of compter(s.ledger.filter((x) => x.type === 'subscription' && x.period === 0), (x) => x.day)) if (n > INSCRIPTIONS_MAX) e.push(`jour ${jour} : ${n} inscriptions`);
  for (const [jour, n] of compter(Object.values(s.contracts), (c) => c.startDay)) if (n > INSCRIPTIONS_MAX) e.push(`startDay ${jour} : ${n} contrats`);
  return e;
}

// Règle 12 : exemplaires présents (hors démonstration) ≤ livraisons des achats + banc de départ − reventes ; une démonstration au plus,
// seulement si l'achat existe ; forme de chaque objet posé ou rangé.
function ecartsEquipement(s, { DEFS, OWNED_DELIVERS }) {
  const e = [];
  const possedes = new Map(Object.entries(DEPART));
  const ajoute = (def, n) => possedes.set(def, (possedes.get(def) ?? 0) + n);
  for (const x of s.ledger) {
    if (x.type === 'purchase') for (const def of OWNED_DELIVERS[x.offer] ?? []) ajoute(def, 1);
    if (x.type === 'resale') ajoute(x.def, -1);
  }
  const tous = [...s.items, ...s.inventory, ...s.orders];
  for (const [def, n] of compter(tous.filter((x) => !x.demo), (x) => x.def)) if (n > (possedes.get(def) ?? 0)) e.push(`${def} : ${n} présent(s), ${possedes.get(def) ?? 0} possédé(s)`);
  const demos = tous.filter((x) => x.demo);
  if (demos.length > 1) e.push(`${demos.length} démonstrations`);
  if (demos.length && !s.ledger.some((x) => x.type === 'purchase' && x.offer === OFFRE_DEMO)) e.push('démonstration sans achat treadmill_demo');
  for (const it of s.items) {
    const nom = `objet ${it.id}`;
    if (typeof it.id !== 'string' || !it.id) e.push(`${nom} : id`);
    if (!DEFS[it.def]) e.push(`${nom} : def ${it.def}`);
    if (!(it.x >= 0 && it.x <= SALLE.x) || !(it.z >= 0 && it.z <= SALLE.z)) e.push(`${nom} : position ${it.x}, ${it.z}`);
    if (!Number.isInteger(it.rot) || it.rot < 0 || it.rot > 3) e.push(`${nom} : rot ${it.rot}`);
    if (typeof it.stored !== 'boolean') e.push(`${nom} : stored ${it.stored}`);
    if (!STATUTS_OBJET.has(it.status)) e.push(`${nom} : statut ${it.status}`);
  }
  return e;
}

async function ecartsServeur(state) {
  const cat = await S('data/catalog.js');
  const s = copie(state);   // ce que le serveur reçoit : l'état sérialisé
  return [...ecartsContrats(s), ...ecartsInscriptions(s), ...ecartsEquipement(s, cat)];
}

test('§4 règle 9 : une partie neuve (Game.fresh, état envoyé à la création) est une création valide', async () => {
  const { Game } = await S('game.js');
  const g = Game.fresh();
  assert.deepEqual(ecartsCreation(copie(g.state)), []);
  assert.deepEqual(ecartsCreation(JSON.parse(g.serialize())), []);
  assert.deepEqual(await ecartsServeur(g.state), []);
});

test('§4 règles 10 à 12 : la première soirée (quatre ventes puis clôture) respecte les règles serveur', async () => {
  const { state, day } = await firstEvening();
  assert.deepEqual(await ecartsServeur(state), []);
  assert.equal(day.closeDay(state).ok, true);
  assert.deepEqual(await ecartsServeur(state), []);
  assert.equal(Object.keys(state.contracts).length, 4, 'le contrôle porte bien sur quatre contrats');
});

test('§4 règles 10 à 12 : la soirée jouée par la façade jusqu’au jour 2 respecte les règles serveur', async () => {
  const g = await etatApresQ03();
  assert.equal(g.devSkipTo(2).ok, true);
  assert.deepEqual(await ecartsServeur(g.state), []);
});

test('§4 règles 10 à 12 : devSkipTo jusqu’à J91 (échéances J31 et J61 comprises) respecte les règles serveur à chaque étape', async () => {
  const g = await clubEquipe();
  let renouvellements = 0;
  for (const n of [2, 31, 32, 33, 34, 61, 62, 91]) {
    assert.equal(g.devSkipTo(n).ok, true);
    assert.deepEqual(await ecartsServeur(g.state), [], `devSkipTo(${n})`);
    renouvellements = g.state.ledger.filter((e) => e.type === 'subscription' && e.period > 0).length;
  }
  assert.ok(renouvellements > 0, 'des renouvellements ont eu lieu : la règle 10 est exercée au-delà de la période 0');
});

// Abonné de fidélité moyenne dont l'intention (60) tombe entre askAt et keepAt : « à demander » à l'échéance J31.
async function abonneHesitant() {
  const st = await S('sim/state.js'); const c = await S('sim/contracts.js'); const vis = await S('sim/visits.js');
  const state = st.createState();
  const p = vis.makePerson({ id: 'x', name: 'Test', limitMin: 40, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: [{ need: 'bench', required: true }] });
  state.people.x = p; assert.ok(c.signContract(state, p).ok);
  p.memory = 60;
  return { c, state, contrat: state.contracts[p.contractId] };
}

test('§4 règle 10 : renouvellement obtenu au PC deux jours après l’échéance : paidPeriods[1] = startDay + 30, forme du contrat intacte', async () => {
  const { c, state, contrat } = await abonneHesitant();
  state.day = 31; c.processDue(state);
  assert.equal(contrat.status, 'ask');
  assert.deepEqual(ecartsContrats(copie(state)), [], 'contrat « à demander » : forme exacte');
  state.day = 33;
  assert.equal(c.resolveRenewal(state, contrat.id, 'renew').ok, true);
  assert.deepEqual(contrat.paidPeriods, [1, 31]);
  assert.equal(state.ledger.at(-1).day, 33, 'l’écriture est datée du jour de la réponse');
  assert.deepEqual(ecartsContrats(copie(state)), []);
  state.day = 61; c.processDue(state);
  assert.equal(contrat.status, 'ask', 'échéance suivante calculée depuis startDay');
});

test('§4 règle 10 : sans réponse, départ à l’issue du délai de grâce ; résiliation : forme exacte du contrat à chaque statut', async () => {
  const { c, state, contrat } = await abonneHesitant();
  state.day = 31; c.processDue(state); state.day = 33; c.processDue(state);
  assert.equal(contrat.status, 'ask', 'toujours en attente le dernier jour du délai');
  state.day = 34; c.processDue(state);
  assert.equal(contrat.status, 'ended');
  assert.deepEqual(ecartsContrats(copie(state)), []);
  const b = await abonneHesitant();
  assert.equal(b.c.requestCancellation(b.state, 'x', 'price').ok, true);
  assert.equal(b.contrat.status, 'cancelling');
  assert.deepEqual(ecartsContrats(copie(b.state)), []);
  b.state.day = 31; b.c.processDue(b.state);
  assert.equal(b.contrat.status, 'ended');
  assert.deepEqual(ecartsContrats(copie(b.state)), []);
  const fin = b.state.eventsLog.findLast((e) => e.type === 'SubscriptionCancelled');
  assert.equal(fin.reason, 'price', 'le motif de résiliation reste connu');
});

test('§4 règle 10 : une sauvegarde aux contrats d’ancienne forme (askedDay, reason) se recharge à la forme exacte, sans rien perdre', async () => {
  const { Game } = await S('game.js');
  const g = await clubEquipe();
  g.devSkipTo(2);
  const s = JSON.parse(g.serialize());
  const [id] = Object.keys(s.contracts);
  const c = s.contracts[id];
  Object.assign(c, { status: 'cancelling', cancelAt: 31, reason: 'price', askedDay: 1 });
  const r = Game.restore(JSON.stringify(s), { dev: true });
  assert.deepEqual(Object.keys(r.state.contracts[id]).sort(), CLES_CONTRAT);
  assert.equal(r.state.people[c.personId].cancelReason, 'price');
  assert.deepEqual(ecartsContrats(copie(r.state)), []);
});

test('§4 règle 10 : un paiement inconnu est refusé au comptoir, aucun contrat créé', async () => {
  const st = await S('sim/state.js'); const vis = await S('sim/visits.js'); const ctr = await S('sim/counter.js'); const { SCRIPTED } = await S('data/people.js');
  const state = st.createState();
  const p = vis.makePerson(SCRIPTED[0]); state.people[p.id] = p;
  const v = vis.spawnVisit(state, p); v.state = 'counter_wait'; state.queue.push(v.id);
  const r = ctr.serve(state, v.id, { type: 'sell', payment: 'cheque' });
  assert.equal(r.ok, false); assert.ok(r.message.length > 5);
  assert.deepEqual(state.contracts, {});
});

test('§4 règle 11 : au-delà de 20 inscriptions le même jour, la suivante est refusée (aucun contrat, aucun débit)', async () => {
  const st = await S('sim/state.js'); const c = await S('sim/contracts.js'); const vis = await S('sim/visits.js');
  const state = st.createState();
  const personne = (i) => { const p = vis.makePerson({ id: `n${i}`, name: `N${i}`, limitMin: 40, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, steps: [{ need: 'bench', required: true }] }); state.people[p.id] = p; return p; };
  for (let i = 0; i < INSCRIPTIONS_MAX; i += 1) assert.equal(c.signContract(state, personne(i)).ok, true, `inscription ${i + 1}`);
  const cash = state.cashCents;
  const r = c.signContract(state, personne(99));
  assert.equal(r.ok, false); assert.ok(r.message.length > 10);
  assert.equal(state.cashCents, cash);
  assert.equal(Object.keys(state.contracts).length, INSCRIPTIONS_MAX);
  assert.deepEqual(ecartsInscriptions(copie(state)), []);
  state.day = 2;
  assert.equal(c.signContract(state, personne(99)).ok, true, 'le lendemain, les inscriptions reprennent');
});

test('§4 règle 12 : la pose refuse une rotation ou une position invalide (rien n’est posé, le stock reste)', async () => {
  const st = await S('sim/state.js');
  const state = st.createState(); state.quests.flags.tutorialShop = 'all';
  assert.ok(st.buyOffer(state, 'lot_force').ok);
  const uid = state.inventory[0].uid;
  for (const [x, z, rot] of [[8, 6, 1.5], [8, 6, 4], [8, 6, -1], [8, 6, '1'], [Number.NaN, 6, 0], [8, undefined, 0]]) {
    const r = st.placeItem(state, { uid, x, z, rot });
    assert.equal(r.ok, false, `x=${x} z=${z} rot=${rot}`);
  }
  assert.equal(state.inventory.length, 1); assert.equal(state.items.length, 1);
  assert.ok(st.placeItem(state, { uid, x: 8, z: 6, rot: 0 }).ok);
  assert.deepEqual(await ecartsServeur(state), []);
});

test('règles serveur : chaque contrôle voit l’entorse qu’il vise', async () => {
  const cat = await S('data/catalog.js'); const { Game } = await S('game.js');
  const { state, day } = await firstEvening(); day.closeDay(state);
  const base = copie(state);
  const [cid] = Object.keys(base.contracts);
  const entorses = {
    'champ en trop': [ecartsContrats, (s) => { s.contracts[cid].askedDay = 3; }],
    'paidPeriods décalé': [ecartsContrats, (s) => { s.contracts[cid].paidPeriods = [2]; }],
    'statut inconnu': [ecartsContrats, (s) => { s.contracts[cid].status = 'paused'; }],
    'paiement inconnu': [ecartsContrats, (s) => { s.contracts[cid].payment = 'cheque'; }],
    'startDay futur': [ecartsContrats, (s) => { s.contracts[cid].startDay = s.day + 1; }],
    'abonnement sans contrat': [ecartsContrats, (s) => { delete s.contracts[cid]; }],
    'trop d’inscriptions': [ecartsInscriptions, (s) => { for (let i = 0; i < 21; i += 1) s.ledger.push({ id: `subscription:z${i}:0`, type: 'subscription', ref: `z${i}`, period: 0, day: 1, cents: PRIX }); }],
    'trop de contrats le même jour': [ecartsInscriptions, (s) => { for (let i = 0; i < 21; i += 1) s.contracts[`z${i}`] = { ...s.contracts[cid], id: `z${i}` }; }],
    'tapis non acheté': [(s) => ecartsEquipement(s, cat), (s) => { s.inventory.push({ uid: 'inv99', def: 'treadmill', offer: 'treadmill_refurb' }); }],
    'démonstration sans achat': [(s) => ecartsEquipement(s, cat), (s) => { s.inventory.push({ uid: 'inv99', def: 'treadmill', offer: OFFRE_DEMO, demo: true }); }],
    'revente non retirée': [(s) => ecartsEquipement(s, cat), (s) => { s.ledger.push({ id: 'resale:i1', type: 'resale', ref: 'i1', def: 'bench', cents: 6000, day: 1 }); }],
    'rotation hors bornes': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].rot = 4; }],
    'objet hors salle': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].x = 12.5; }],
    'statut d’objet inconnu': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].status = 'cassé'; }],
  };
  for (const [nom, [controle, abime]] of Object.entries(entorses)) {
    assert.deepEqual(controle(copie(base)), [], `${nom} : état de base conforme`);
    const x = copie(base); abime(x);
    assert.notDeepEqual(controle(x), [], nom);
  }
  const neuve = copie(Game.fresh().state);
  for (const abime of [(s) => { s.day = 2; }, (s) => { s.contracts.c1 = {}; }, (s) => { s.items[0].stored = false; }, (s) => { s.inventory.push({}); }, (s) => { s.ledger.push({ type: 'purchase' }); }]) {
    const x = copie(neuve); abime(x); assert.notDeepEqual(ecartsCreation(x), []);
  }
});
