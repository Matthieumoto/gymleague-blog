// Règles serveur 9 à 15 et 18 du contrat (docs/jeux/etat-v2.md §4) : la simulation honnête ne produit jamais un état que le serveur refuse.
// Chaque contrôle renvoie la liste des écarts (vide = conforme) ; un auto-test vérifie qu'il voit chaque entorse.
import { sansCloture } from './helpers/allegee.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, firstEvening, etatApresQ03, clubEquipe, menage } from './helpers.mjs';

const numero = (id) => Number(/(\d+)$/.exec(id)?.[1] ?? 0);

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
// Règle 18 : zones de la salle abandonnée ; true : 0 ou 100 seulement (drap, toile).
const ZONES = { sheet_counter: true, sheet_mirror: true, sheet_kiosk: true, web_1: true, web_2: true, web_3: true, web_4: true, web_5: true, web_6: true, glass_left: false, glass_right: false, floor_desk: false, floor_entry: false, floor_left: false, floor_right: false };
const DEMO_SOUS = 16000;        // démonstration seulement si la caisse courante est sous 16 000 (tableau du registre)
// Règle 14 : champs d'identité d'un contrat et transitions de statut admises (même statut compris).
const IDENTITE = ['id', 'personId', 'formula', 'priceCents', 'startDay', 'payment'];
const TOUS = ['active', 'ask', 'cancelling', 'ended'];
const TRANSITIONS = { active: TOUS, ask: TOUS, cancelling: TOUS, ended: ['ended'] };   // ended terminal, les autres se composent librement

const compter = (liste, cle) => liste.reduce((m, x) => m.set(cle(x), (m.get(cle(x)) ?? 0) + 1), new Map());
const meme = (a, b) => JSON.stringify(a) === JSON.stringify(b);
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
  if (!s.renov || Object.values(s.renov.zones).some((p) => p !== 0)) e.push(`salle abandonnée : ${JSON.stringify(s.renov)}`);
  return e;
}

// Règle 18 : absent, null, ou { v: 1, zones } avec les 15 zones, ni plus ni moins, en entiers de 0 à 100 (drap et toile : 0 ou 100).
function ecartsRenov(s) {
  if (s.renov === undefined || s.renov === null) return [];
  const { v, zones, ...reste } = s.renov; const e = [];
  if (v !== 1 || Object.keys(reste).length || Object.keys(zones ?? {}).sort().join() !== Object.keys(ZONES).sort().join()) return [`renov : ${JSON.stringify(s.renov)}`];
  for (const [id, p] of Object.entries(zones)) if (!Number.isInteger(p) || p < 0 || p > 100 || (ZONES[id] && p % 100 !== 0)) e.push(`${id} : ${p}`);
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

// Règle 12 : exemplaires présents (hors démonstration) ≤ livraisons des achats et des cadeaux + banc de départ − reventes ; une démonstration au plus,
// un tapis, seulement si l'achat existe ; forme de chaque objet posé ou rangé. Livraisons : OFFERS[].delivers tel quel (le test de
// parité le compare à GL_TYCOON_OFFER_DELIVERS du serveur). Démonstration comme le serveur : l'achat treadmill_demo ne livre aucun
// exemplaire possédé ; un objet est une démonstration s'il est marqué demo === true OU s'il vient de l'offre treadmill_demo.
const estDemo = (o) => o?.demo === true || o?.offer === OFFRE_DEMO;
function ecartsEquipement(s, { DEFS, OFFERS }) {
  const e = [];
  const possedes = new Map(Object.entries(DEPART));
  const ajoute = (def, n) => possedes.set(def, (possedes.get(def) ?? 0) + n);
  for (const x of s.ledger) {
    if (x.type === 'purchase' && x.offer !== OFFRE_DEMO) for (const def of OFFERS[x.offer]?.delivers ?? []) ajoute(def, 1);
    if (x.type === 'gift') ajoute(x.def, 1);      // règle 21 : une machine offerte par la frise compte comme une livraison
    if (x.type === 'resale') ajoute(x.def, -1);
  }
  const tous = [...s.items, ...s.inventory, ...s.orders];
  for (const [def, n] of compter(tous.filter((x) => !estDemo(x)), (x) => x.def)) if (n > (possedes.get(def) ?? 0)) e.push(`${def} : ${n} présent(s), ${possedes.get(def) ?? 0} possédé(s)`);
  const demos = tous.filter(estDemo);
  if (demos.length > 1) e.push(`${demos.length} démonstrations`);
  if (demos.length && !s.ledger.some((x) => x.type === 'purchase' && x.offer === OFFRE_DEMO)) e.push('démonstration sans achat treadmill_demo');
  for (const d of demos) if (!(OFFERS[OFFRE_DEMO]?.delivers ?? []).includes(d.def)) e.push(`démonstration ${d.id ?? d.uid} : ${d.def}, pas un tapis`);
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

// Tableau du registre et règle 14 (état seul) : 0 ≤ période ≤ floor((jour − 1) / 30), jour de l'écriture ; la période p ≥ 1 exige
// l'écriture de la période p − 1 du même contrat, plus tôt dans le registre ; chaque période de paidPeriods a son écriture
// subscription et chaque écriture subscription a sa période dans paidPeriods.
function ecartsPeriodes(s) {
  const e = [];
  const ecrites = new Set();
  for (const x of s.ledger.filter((l) => l.type === 'subscription')) {
    const p = x.period; const borne = Math.floor((x.day - 1) / PERIODE);
    if (!Number.isInteger(p) || p < 0 || p > borne) e.push(`${x.id} : période ${p} hors de 0..${borne} (jour ${x.day})`);
    if (p >= 1 && !ecrites.has(`${x.ref}:${p - 1}`)) e.push(`${x.id} : période ${p} sans écriture de la période ${p - 1}`);
    if (!(p < (s.contracts[x.ref]?.paidPeriods?.length ?? 0))) e.push(`${x.id} : période ${p} absente de paidPeriods`);
    ecrites.add(`${x.ref}:${p}`);
  }
  for (const c of Object.values(s.contracts)) for (let p = 0; p < (c.paidPeriods?.length ?? 0); p += 1) if (!ecrites.has(`${c.id}:${p}`)) e.push(`${c.id} : paidPeriods[${p}] sans écriture subscription`);
  return e;
}

// Règle 15 et tableau du registre : un achat treadmill_demo au plus, seulement si la caisse courante (somme des écritures qui
// précèdent) est sous 16 000 ; un objet de démonstration n'est admis que le jour de cet achat.
function ecartsDemo(s) {
  const e = [];
  const achats = s.ledger.filter((x) => x.type === 'purchase' && x.offer === OFFRE_DEMO);
  if (achats.length > 1) e.push(`${achats.length} achats treadmill_demo`);
  let caisse = 0;
  for (const x of s.ledger) {
    if (x.type === 'purchase' && x.offer === OFFRE_DEMO && !(caisse < DEMO_SOUS)) e.push(`${x.id} : démonstration achetée avec ${caisse} en caisse`);
    caisse += x.cents;
  }
  const demos = [...s.items, ...s.inventory, ...s.orders].filter(estDemo);
  if (demos.length && !achats.some((x) => x.day === s.day)) e.push(`règle 15 : démonstration au jour ${s.day}, achat treadmill_demo du jour ${achats.map((x) => x.day).join(', ') || '(aucun)'}`);
  return e;
}

// Ce que le serveur détient déjà (état enregistré) : jour, registre, contrats.
const enregistre = (s) => ({ renov: copie(s.renov ?? null), day: s.day, n: s.ledger.length, ledger: JSON.stringify(s.ledger), contracts: copie(s.contracts) });

// Règles 1, 13, 14 et 18 entre l'état enregistré `a` et l'état reçu `s` : la salle ne se resalit pas, null reste null ; registre en ajout seul ; aucune nouvelle écriture ni aucun
// nouveau contrat antérieur au jour enregistré ; chaque contrat subsiste (identité, paidPeriods prolongé, terminé intact,
// transition admise).
function ecartsSuccession(a, s) {
  const e = [];
  if (s.day < a.day) e.push(`jour ${a.day} → ${s.day}`);
  if (Boolean(a.renov) !== Boolean(s.renov)) e.push('règle 18 : salle abandonnée apparue ou disparue');
  else for (const [id, p] of Object.entries(a.renov?.zones ?? {})) if (!(s.renov.zones[id] >= p)) e.push(`règle 18 : ${id} ${p} → ${s.renov.zones[id]}`);
  if (JSON.stringify(s.ledger.slice(0, a.n)) !== a.ledger) e.push('règle 1 : registre déjà enregistré modifié');
  for (const x of s.ledger.slice(a.n)) if (!(x.day >= a.day)) e.push(`règle 13 : ${x.id} daté du jour ${x.day}, état enregistré au jour ${a.day}`);
  for (const [id, c] of Object.entries(s.contracts)) if (!a.contracts[id] && !(c.startDay >= a.day)) e.push(`règle 13 : contrat ${id} commencé le jour ${c.startDay}, état enregistré au jour ${a.day}`);
  for (const [id, v] of Object.entries(a.contracts)) {
    const c = s.contracts[id];
    if (!c) { e.push(`règle 14 : contrat ${id} disparu`); continue; }
    for (const k of IDENTITE) if (!meme(c[k], v[k])) e.push(`règle 14 : ${id}.${k} ${v[k]} → ${c[k]}`);
    if (!Array.isArray(c.paidPeriods) || !meme(c.paidPeriods.slice(0, v.paidPeriods.length), v.paidPeriods)) e.push(`règle 14 : ${id}.paidPeriods ${JSON.stringify(v.paidPeriods)} → ${JSON.stringify(c.paidPeriods)}`);
    if (v.status === 'ended' && !meme(c, v)) e.push(`règle 14 : contrat terminé ${id} modifié`);
    if (!(TRANSITIONS[v.status] ?? []).includes(c.status)) e.push(`règle 14 : ${id} ${v.status} → ${c.status}`);
  }
  return e;
}

// Suit une partie et compare chaque état qu'une synchronisation peut envoyer à l'état enregistré juste avant (règles 13 à 15),
// et vérifie chaque état seul. Un état est pris à chaque pas où le registre ou l'équipement change, au plus tard toutes les
// 20 minutes de jeu, et à chaque appel explicite (commande, clôture, jour suivant). Un client resté longtemps sans synchroniser
// envoie un état bien plus récent que l'état enregistré : chaque état est aussi comparé à un état ancien, renouvelé tous les
// 10 jours (les champs d'identité, paidPeriods et le statut terminal doivent tenir aussi depuis cet état ancien).
const ECART_ANCIEN_JOURS = 10;
function suivreSynchros(cat) {
  let avant = null; let ancien = null; let jourVu = 0; let t = -Infinity; let sig = '';
  const r = { etats: 0, jours: new Set(), ecarts: [] };
  const signature = (st) => `${st.day}:${st.ledger.length}:${st.items.length}:${st.inventory.length}:${st.orders.length}`;
  const prendre = (state, ou) => {
    // Lecture seule et synchrone : les contrôles lisent l'état vivant ; seuls les états enregistrés sont copiés (ils survivent à la suite).
    const s = { renov: state.renov, day: state.day, ledger: state.ledger, contracts: state.contracts, items: state.items, inventory: state.inventory, orders: state.orders };
    const ecarts = [...ecartsRenov(s), ...ecartsContrats(s), ...ecartsInscriptions(s), ...ecartsEquipement(s, cat), ...ecartsPeriodes(s), ...ecartsDemo(s),
      ...(avant ? ecartsSuccession(avant, s) : []), ...(ancien ? ecartsSuccession(ancien, s).map((x) => `depuis J${ancien.day} : ${x}`) : [])];
    for (const x of ecarts) if (r.ecarts.length < 20) r.ecarts.push(`J${state.day} ${Math.round(state.t)} (${ou}) : ${x}`);
    avant = enregistre(s); r.etats += 1; r.jours.add(state.day); t = state.t; jourVu = state.day; sig = signature(state);
    if (!ancien || state.day - ancien.day >= ECART_ANCIEN_JOURS) ancien = avant;
  };
  const observer = (state, ou = 'pas') => {
    if (ou !== 'pas' || signature(state) !== sig || state.day !== jourVu || state.t - t >= 1200) prendre(state, ou);
  };
  return { observer, prendre, r };
}

async function ecartsServeur(state) {
  const cat = await S('data/catalog.js');
  const s = copie(state);   // ce que le serveur reçoit : l'état sérialisé
  return [...ecartsRenov(s), ...ecartsContrats(s), ...ecartsInscriptions(s), ...ecartsEquipement(s, cat), ...ecartsPeriodes(s), ...ecartsDemo(s)];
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

test('§4 règles 10 à 12 : devSkipTo jusqu’à J91 (échéances J31 et J61 comprises) respecte les règles serveur à chaque étape', () => sansCloture(async () => {
  const g = await clubEquipe();
  let renouvellements = 0;
  for (const n of [2, 31, 32, 33, 34, 61, 62, 91]) {
    assert.equal(g.devSkipTo(n).ok, true);
    assert.deepEqual(await ecartsServeur(g.state), [], `devSkipTo(${n})`);
    renouvellements = g.state.ledger.filter((e) => e.type === 'subscription' && e.period > 0).length;
  }
  assert.ok(renouvellements > 0, 'des renouvellements ont eu lieu : la règle 10 est exercée au-delà de la période 0');
}));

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

// --- Règles 13 à 15 : états successifs, pris à chaque synchronisation possible ---------------------------------------

test('§4 règles 13 à 15 : première soirée (quatre ventes), états pris pendant la soirée, à la clôture et au jour suivant', async () => {
  const cat = await S('data/catalog.js');
  const suivi = suivreSynchros(cat);
  const { state, day } = await firstEvening({ onSync: suivi.observer });
  assert.equal(day.closeDay(state).ok, true); suivi.prendre(state, 'cloture');
  assert.equal(state.cashCents, 38600, 'oracle de caisse inchangé : 386 € avec quatre ventes');
  assert.equal(day.nextDay(state).ok, true); suivi.prendre(state, 'jour');
  assert.deepEqual(suivi.r.ecarts, []);
  assert.ok(suivi.r.etats >= 10, `${suivi.r.etats} états comparés`);
  assert.deepEqual([...suivi.r.jours], [1, 2]);
});

test('§4 règle 15 : démonstration achetée et posée en fin de journée (caisse sous 160 €), clôturée, reprise au jour suivant', async () => {
  const cat = await S('data/catalog.js'); const st = await S('sim/state.js');
  const suivi = suivreSynchros(cat);
  const { state, day } = await firstEvening({ sellTo: [], onSync: suivi.observer });
  assert.equal(state.phase, 'closed', 'portes fermées, derniers clients sortis');
  state.flags.catalogOpen = true;
  assert.equal(st.buyOffer(state, 'treadmill_demo').ok, false, 'caisse à 235 € : pas de démonstration');
  assert.ok(st.buyOffer(state, 'bench_2').ok); suivi.prendre(state, 'commande');
  assert.ok(state.cashCents < DEMO_SOUS);
  assert.ok(st.buyOffer(state, 'treadmill_demo').ok); suivi.prendre(state, 'commande');
  assert.ok(st.placeItem(state, { uid: state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 }).ok); suivi.prendre(state, 'commande');
  assert.equal(day.closeDay(state).ok, true); suivi.prendre(state, 'cloture');
  assert.equal(state.cashCents, 21800 - 15000, 'oracle de caisse inchangé : 218 € sans vente, moins le deuxième banc');
  assert.ok(state.items.some((i) => i.demo), 'clôturée, la démonstration reste jusqu’au jour suivant (même jour que l’achat)');
  assert.equal(day.nextDay(state).ok, true); suivi.prendre(state, 'jour');
  assert.equal([...state.items, ...state.inventory, ...state.orders].some((i) => i.demo || i.offer === OFFRE_DEMO), false);
  assert.deepEqual(suivi.r.ecarts, []);
});

test('§4 règles 13 à 15 : soirée par la façade après Q03, démonstration en cours de soirée, devSkipTo(3) suivi pas à pas', async () => {
  const cat = await S('data/catalog.js');
  const g = await etatApresQ03();
  const suivi = suivreSynchros(cat);
  suivi.prendre(g.state, 'chargement');
  assert.equal(g.state.cashCents, 23500, 'oracle de caisse inchangé : 235 € après Q01 à Q03');
  assert.ok(g.buy('bench_2').ok); suivi.prendre(g.state, 'commande');
  assert.ok(g.buy('treadmill_demo').ok); suivi.prendre(g.state, 'commande');
  assert.ok(g.place({ uid: g.state.inventory.find((i) => i.def === 'treadmill').uid, x: 9.5, z: 8, rot: 0 }).ok); suivi.prendre(g.state, 'commande');
  assert.equal(g.devSkipTo(3, { onSync: suivi.observer }).ok, true);
  assert.deepEqual(suivi.r.ecarts, []);
  assert.deepEqual([...suivi.r.jours], [1, 2, 3]);
  assert.equal([...g.state.items, ...g.state.inventory].some((i) => i.demo), false);
});

test('§4 règles 13 à 15 : devSkipTo jusqu’à J91, renouvellements « à demander » répondus en retard au PC, états pris pendant chaque journée', () => sansCloture(async () => {
  const cat = await S('data/catalog.js'); const con = await S('sim/contracts.js'); const { CFG } = await S('data/config.js');
  const g = await clubEquipe();
  const suivi = suivreSynchros(cat);
  suivi.prendre(g.state, 'chargement');
  const n = { hesitants: 0, renouveles: 0, liberes: 0, sansReponse: 0 };
  let jourRepondu = 0;
  // Politique de test : à la clôture de la veille d'une échéance, un abonné sur trois hésite (intention 60, fidélité moyenne).
  // Le dernier jour pour répondre, une heure après l'ouverture, le joueur répond au PC : renouveler, laisser partir, ou rien.
  const politique = (state, ou) => {
    if (ou === 'cloture') {
      const dus = Object.values(state.contracts).filter((c) => c.status === 'active' && con.dueDay(c) === state.day + 1).sort((a, b) => numero(a.id) - numero(b.id));
      for (const c of dus.filter((_, i) => i % 3 === 0)) { Object.assign(state.people[c.personId], { memory: 60, fidelity: 'moyen', motiveOpen: null, fixedVerified: false }); n.hesitants += 1; }
    }
    if (ou === 'pas' && state.t >= CFG.open.dayStart + 3600 && jourRepondu !== state.day) {
      jourRepondu = state.day;
      for (const c of Object.values(state.contracts)) {
        if (c.status !== 'ask' || con.answerByDay(c) !== state.day) continue;
        const choix = ['renew', 'release', null][numero(c.id) % 3];
        if (!choix) { n.sansReponse += 1; continue; }
        assert.equal(con.resolveRenewal(state, c.id, choix).ok, true, `${c.id} : ${choix}`);
        n[choix === 'renew' ? 'renouveles' : 'liberes'] += 1;
        suivi.prendre(state, `PC ${choix}`);
      }
    }
    suivi.observer(state, ou);
  };
  assert.equal(g.devSkipTo(91, { onSync: politique }).ok, true);
  assert.deepEqual(suivi.r.ecarts, []);
  assert.equal(suivi.r.jours.size, 91, 'des états de chaque journée');
  assert.ok(suivi.r.etats > 91 * 4, `${suivi.r.etats} états comparés : plusieurs par journée`);
  assert.ok(n.renouveles > 0 && n.liberes > 0 && n.sansReponse > 0, JSON.stringify(n));
  const tard = g.state.ledger.filter((e) => e.type === 'subscription' && e.period > 0 && e.day > g.state.contracts[e.ref].paidPeriods[e.period]);
  assert.ok(tard.length > 0, 'des renouvellements écrits après leur échéance (réponse tardive au PC)');
}));

test('§4 règle 18 : ménage suivi geste par geste, avec des retours en arrière du chiffon, puis trois journées : jamais refusé', async () => {
  const cat = await S('data/catalog.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); const suivi = suivreSynchros(cat); suivi.prendre(g.state, 'création');
  for (const p of [12.4, 40, 31, 96.9]) for (const id of Object.keys(ZONES)) { g.cleanZone(id, p); suivi.prendre(g.state, `${id} ${p}`); }
  assert.ok(Object.values(g.state.renov.zones).every((p) => p === 0 || p === 96)); menage(g); suivi.prendre(g.state, 'ménage fini'); assert.equal(g.photoReady(), true);
  assert.equal(g.devSkipTo(3, { onSync: suivi.observer }).ok, true); assert.deepEqual(suivi.r.ecarts, []);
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
    'démonstration non marquée sans achat': [(s) => ecartsEquipement(s, cat), (s) => { s.inventory.push({ uid: 'inv99', def: 'treadmill', offer: OFFRE_DEMO }); }],
    'démonstration qui n’est pas un tapis': [(s) => ecartsEquipement(s, cat), (s) => { s.ledger.push({ id: 'purchase:d', type: 'purchase', offer: OFFRE_DEMO, cents: 0, day: 1 }); s.inventory.push({ uid: 'inv99', def: 'bench', demo: true }); }],
    'tapis de démonstration compté comme possédé': [(s) => ecartsEquipement(s, cat), (s) => { s.ledger.push({ id: 'purchase:d', type: 'purchase', offer: OFFRE_DEMO, cents: 0, day: 1 }); s.inventory.push({ uid: 'inv99', def: 'treadmill', offer: 'treadmill_refurb' }); }],
    'revente non retirée': [(s) => ecartsEquipement(s, cat), (s) => { s.ledger.push({ id: 'resale:i1', type: 'resale', ref: 'i1', def: 'bench', cents: 6000, day: 1 }); }],
    'rotation hors bornes': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].rot = 4; }],
    'objet hors salle': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].x = 12.5; }],
    'statut d’objet inconnu': [(s) => ecartsEquipement(s, cat), (s) => { s.items[0].status = 'cassé'; }],
    'zone en trop': [ecartsRenov, (s) => { s.renov.zones.bureau = 0; }],
    'zone manquante': [ecartsRenov, (s) => { delete s.renov.zones.web_1; }],
    'zone à moitié d’entier': [ecartsRenov, (s) => { s.renov.zones.floor_left = 50.5; }],
    'zone au-delà de 100': [ecartsRenov, (s) => { s.renov.zones.floor_left = 101; }],
    'drap à moitié retiré': [ecartsRenov, (s) => { s.renov.zones.sheet_mirror = 50; }],
  };
  for (const [nom, [controle, abime]] of Object.entries(entorses)) {
    assert.deepEqual(controle(copie(base)), [], `${nom} : état de base conforme`);
    const x = copie(base); abime(x);
    assert.notDeepEqual(controle(x), [], nom);
  }
  const periodes = {
    'période 1 sans période 0': (s) => { s.ledger.push({ id: `subscription:${cid}:2`, type: 'subscription', ref: cid, period: 2, day: 61, cents: PRIX }); s.contracts[cid].paidPeriods.push(31, 61); },
    'période au-delà de la borne': (s) => { s.ledger.push({ id: `subscription:${cid}:1`, type: 'subscription', ref: cid, period: 1, day: 30, cents: PRIX }); s.contracts[cid].paidPeriods.push(31); },
    'paidPeriods sans écriture': (s) => { s.contracts[cid].paidPeriods.push(31); },
    'écriture hors de paidPeriods': (s) => { s.ledger.push({ id: `subscription:${cid}:1`, type: 'subscription', ref: cid, period: 1, day: 31, cents: PRIX }); },
  };
  for (const [nom, abime] of Object.entries(periodes)) { assert.deepEqual(ecartsPeriodes(copie(base)), []); const x = copie(base); abime(x); assert.notDeepEqual(ecartsPeriodes(x), [], nom); }
  // Démonstration achetée sous le seuil : un deuxième banc (−150 €) après les achats guidés ramène la caisse courante à 85 €.
  const sousSeuil = (s, day) => s.ledger.splice(5, 0, { id: 'purchase:b2', type: 'purchase', offer: 'bench_2', cents: -15000, day: 1 }, { id: 'purchase:d', type: 'purchase', offer: OFFRE_DEMO, cents: 0, day });
  assert.equal(base.ledger.slice(0, 5).reduce((a, x) => a + x.cents, 0), 23500, 'caisse courante après les achats guidés');
  const demos = {
    'démonstration achetée avec 16 000 ou plus en caisse': (s) => { s.ledger.push({ id: 'purchase:d', type: 'purchase', offer: OFFRE_DEMO, cents: 0, day: s.day }); },
    'démonstration d’un jour passé': (s) => { sousSeuil(s, 1); s.day = 2; s.items.push({ id: 'i99', def: 'treadmill', demo: true }); },
    'démonstration non marquée d’un jour passé': (s) => { sousSeuil(s, 1); s.day = 2; s.inventory.push({ uid: 'inv99', def: 'treadmill', offer: OFFRE_DEMO }); },
    'deux achats treadmill_demo': (s) => { sousSeuil(s, 1); s.ledger.splice(7, 0, { id: 'purchase:d2', type: 'purchase', offer: OFFRE_DEMO, cents: 0, day: 1 }); },
  };
  for (const [nom, abime] of Object.entries(demos)) { assert.deepEqual(ecartsDemo(copie(base)), []); const x = copie(base); abime(x); assert.notDeepEqual(ecartsDemo(x), [], nom); }
  const admise = copie(base); sousSeuil(admise, admise.day); admise.items.push({ id: 'i99', def: 'treadmill', demo: true });
  assert.deepEqual(ecartsDemo(admise), [], 'démonstration achetée sous 16 000, présente le jour de l’achat : admise');
  const lendemain = copie(base); lendemain.day = 2;
  const succ = {
    'écriture antidatée': (s) => { s.ledger.push({ id: 'fixed_costs:club:d1b', type: 'fixed_costs', ref: 'club', day: 1, cents: -1500 }); },
    'contrat antidaté': (s) => { s.contracts.z9 = { ...s.contracts[cid], id: 'z9', startDay: 1 }; },
    'contrat disparu': (s) => { delete s.contracts[cid]; },
    'identité changée': (s) => { s.contracts[cid].payment = 'cash'; },
    'paidPeriods raccourci': (s) => { s.contracts[cid].paidPeriods = []; },
    'paidPeriods réécrit': (s) => { s.contracts[cid].paidPeriods = [2, 31]; },
    'transition ended → ask': [(a) => { a.contracts[cid].status = 'ended'; }, (s) => { s.contracts[cid].status = 'ask'; }],
    'contrat terminé rouvert': [(a) => { a.contracts[cid].status = 'ended'; }, (s) => { s.contracts[cid].status = 'active'; }],
    'contrat terminé modifié': [(a) => { a.contracts[cid].status = 'ended'; }, (s) => { s.contracts[cid].status = 'ended'; s.contracts[cid].cancelAt = 40; }],
    'registre réécrit': (s) => { s.ledger[1].cents -= 1; },
    'zone resalie': [(a) => { a.renov.zones.floor_left = 40; }, (s) => { s.renov.zones.floor_left = 39; }],
    'salle abandonnée effacée': (s) => { s.renov = null; },
    'salle abandonnée apparue': [(a) => { a.renov = null; }, (s) => { s.renov = copie(base.renov); }],
  };
  for (const [nom, f] of Object.entries(succ)) {
    const [avantAbime, apresAbime] = Array.isArray(f) ? f : [() => {}, f];
    const a = copie(lendemain); avantAbime(a);
    const x = copie(a); apresAbime(x);
    assert.deepEqual(ecartsSuccession(enregistre(a), a), [], `${nom} : succession identique conforme`);
    assert.notDeepEqual(ecartsSuccession(enregistre(a), x), [], nom);
  }
  for (const [de, vers] of [['active', 'ask'], ['active', 'cancelling'], ['active', 'ended'], ['ask', 'active'], ['ask', 'ended'], ['cancelling', 'ended'], ['cancelling', 'active'], ['ask', 'cancelling'], ['cancelling', 'ask']]) {
    const a = copie(lendemain); a.contracts[cid].status = de; const x = copie(a); x.contracts[cid].status = vers;
    assert.deepEqual(ecartsSuccession(enregistre(a), x), [], `${de} → ${vers} admise`);
  }
  // Le suivi pas à pas voit une entorse entre deux états pris, et aussi depuis l'état ancien (transitions composées).
  const suivi = suivreSynchros(cat);
  const vivant = copie(base); vivant.contracts[cid].status = 'ask';
  suivi.prendre(vivant, 'a');
  Object.assign(vivant, { day: 5, t: vivant.t + 1 }); vivant.contracts[cid].status = 'active'; suivi.prendre(vivant, 'b');
  assert.deepEqual(suivi.r.ecarts, [], 'ask → active : admise');
  Object.assign(vivant, { day: 12 }); vivant.contracts[cid].status = 'cancelling'; suivi.prendre(vivant, 'c');
  assert.deepEqual(suivi.r.ecarts, [], 'ask → active → cancelling : admise, y compris depuis l’état ancien (transitions composées)');
  Object.assign(vivant, { day: 13 }); vivant.contracts[cid].payment = 'cash'; suivi.prendre(vivant, 'd');
  assert.ok(suivi.r.ecarts.some((x) => new RegExp(`depuis J\\d+ : règle 14 : ${cid}\\.payment`).test(x)), `identité changée vue depuis l’état ancien : ${suivi.r.ecarts.join(' | ')}`);
  const neuve = copie(Game.fresh().state);
  for (const abime of [(s) => { s.day = 2; }, (s) => { s.contracts.c1 = {}; }, (s) => { s.items[0].stored = false; }, (s) => { s.inventory.push({}); }, (s) => { s.ledger.push({ type: 'purchase' }); }]) {
    const x = copie(neuve); abime(x); assert.notDeepEqual(ecartsCreation(x), []);
  }
});
