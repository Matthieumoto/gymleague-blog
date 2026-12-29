// Sauvegarde serrée (docs/jeux/etat-v2.md §4 règle 26, sim/pack.js) : la même partie, écrite en bien moins d'octets. Rien ne se perd, les anciennes formes
// se relisent, et la vraie validation PHP juge les lignes serrées comme les entières. Lancer avec GL_APP_DIR=<dépôt de l'app>.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, lire } from './helpers.mjs';
import { juger } from './helpers/serveur.mjs';
import { allege, copie, partie, refus, sansCloture, suite } from './helpers/allegee.mjs';

const octets = (x) => Buffer.byteLength(typeof x === 'string' ? x : JSON.stringify(x));
const entiere = (g) => { const { pendingEvents: _transitoire, ...s } = g.state; return copie(s); };
// Ce que la forme serrée laisse tomber : le déroulé d'une visite finie, client parti (trajet, chronologie), que la purge du lendemain retire de toute façon.
async function sansDeroule(s) {
  const { TRANSIENT } = await S('sim/purge.js'); const fini = (v) => v.closed && v.state === 'gone' && !s.visitors[v.id];
  return { ...s, visits: Object.fromEntries(Object.entries(s.visits).map(([id, v]) => [id, fini(v) ? Object.fromEntries(Object.entries(v).filter(([k]) => !TRANSIENT.has(k))) : v])) };
}
const soiree = async (g, jour, pas, f) => { const { devFastForward } = await S('game.js'); let n = 0; devFastForward(g.state, jour, { onSync: () => { n += 1; if (n % pas === 0) f(); } }); };

test('en pleine soirée comme à la fermeture : la sauvegarde relue est la partie, et la suite est la même', () => allege(async () => {
  const { Game, devFastForward } = await S('game.js'); const { g } = await partie(1812, 40); const vus = [];
  await soiree(g, 41, 700, () => vus.push([g.serialize(), entiere(g)])); assert.ok(vus.length > 5); assert.ok(vus.some(([, s]) => Object.keys(s.visitors).length > 3), 'du monde en salle');
  for (const [json, s] of vus) { assert.deepEqual(lire(json), await sansDeroule(s)); const relue = Game.restore(json, { dev: true }); for (const id of Object.keys(relue.state.visitors)) assert.equal(relue.state.visitors[id], relue.state.visits[id], 'présent et visite : le même objet'); }
  const [json] = vus.find(([, s]) => Object.keys(s.visitors).length > 3); const a = Game.restore(json, { dev: true }); const b = Game.restore(json, { dev: true }); devFastForward(a.state, 43); devFastForward(b.state, 43);
  assert.equal(a.serialize(), b.serialize()); for (const k of ['rng', 'cashCents', 'eventSeq', 'seq', 'ledger', 'contracts', 'people', 'reviews', 'schedule']) { devFastForward(g.state, 43); assert.deepEqual(copie(a.state[k]), copie(g.state[k]), `suite : ${k}`); }
}));

test('bien plus légère, et les phrases, prénoms et étapes ne s’écrivent qu’une fois', () => allege(async () => {
  const { g } = await partie(5, 60); const json = g.serialize(); const s = entiere(g);
  assert.ok(octets(json) < 0.45 * octets(s), `${octets(json)} octets contre ${octets(s)}`); const brut = JSON.parse(json);
  const { m, ...gens } = brut.people; assert.equal(m.m, 2); assert.equal(new Set(m.mots.map((x) => JSON.stringify(x))).size, m.mots.length); assert.ok(Object.values(gens).filter(Array.isArray).length > 0.9 * Object.keys(gens).length);
  assert.ok(Object.values(brut.contracts).filter(Array.isArray).length > 0.9 * Object.keys(brut.contracts).length); assert.ok(brut.ledger.some(Array.isArray));
}));

test('anciennes formes : entière, fiches « m: 1 », serrée, chacune se relit pareil ; l’interrupteur éteint réécrit la forme entière', () => allege(async () => {
  const { Game } = await S('game.js'); const { shortCards, CARDS } = await S('sim/cards.js'); const { g } = await partie(3, 40); const s = entiere(g); const serree = g.serialize();
  const formes = { entiere: JSON.stringify(s), courte: JSON.stringify({ ...s, people: shortCards(s) }), serree }; const relues = Object.values(formes).map((j) => entiere(Game.restore(j, { dev: true })));
  assert.deepEqual(relues[1], relues[0]); assert.deepEqual(relues[2], relues[0]);
  CARDS.on = false; const ecrite = Game.restore(serree, { dev: true }).serialize(); CARDS.on = true; assert.deepEqual(JSON.parse(ecrite), relues[0]); assert.equal(JSON.parse(ecrite).people.m, undefined);
  for (const base of Object.values(formes)) for (const etat of Object.values(formes)) assert.deepEqual(refus([{ sorte: 'base', etat: base }, { sorte: 'envoi', etat }]), []);
}));

test('ce qui n’a pas la forme attendue reste écrit en entier, et se relit à l’identique', () => allege(async () => {
  const { packState, unpackState } = await S('sim/pack.js'); const { g } = await partie(5, 30); const s = entiere(g); const [a, b, c] = Object.keys(s.contracts); const gens = Object.keys(s.people).filter((id) => s.people[id].archetype); const finies = Object.keys(s.visits).filter((id) => s.visits[id].closed);
  s.contracts[a].paidPeriods = [1, 32]; s.contracts[b].priceCents = 100; s.contracts[c].status = 'ended'; delete s.people[gens[0]].memory; s.people[gens[1]].surnom = 'Zed'; s.people[gens[2]].thoughts.push({ id: 'x', text: 'libre' }); s.people[gens[3]].budgetCents = 1;
  s.people[gens[4]].contractId = 'autre'; delete s.visits[finies[0]].service; s.visits[finies[1]].left = 12; s.thoughts.push({ id: 'th9', text: 'sans cause' }); s.ledger.find((e) => e.type === 'subscription').cents = 1;
  const p = copie(packState(s)); assert.deepEqual(unpackState(p), s); assert.ok(!Array.isArray(p.contracts[a]) && !Array.isArray(p.contracts[b]) && Array.isArray(p.contracts[c]) && !Array.isArray(p.people[gens[0]]) && !Array.isArray(p.visits[finies[0]]));
  const bizarre = JSON.parse(g.serialize()); const t = entiere(g); const casse = { memory: null, freq: null, lastVisitDay: null, lastIntent: null, causes: null, contractId: 7 }; Object.entries(casse).forEach(([k, v], i) => { t.people[gens[i]][k] = v; });
  const libres = Object.keys(t.visits).filter((id) => Array.isArray(bizarre.visits[id])); Object.entries({ cleanSamples: [null], score: 'dix', day: null, personId: null, service: null, lockerId: 4 }).forEach(([k, v], i) => { t.visits[libres[i]][k] = v; });
  const q = copie(packState(t)); assert.deepEqual(unpackState(q), await sansDeroule(t)); assert.equal(juger([{ sorte: 'base', etat: JSON.stringify(q) }, { sorte: 'envoi', etat: JSON.stringify(q) }])[1], null, 'une valeur abîmée ne bloque pas l’enregistrement');
  const neuve = (await S('game.js')).Game.fresh(); assert.deepEqual(JSON.parse(neuve.serialize()), entiere(neuve), 'personne à décrire : rien ne change');
}));

test('tarif, durée et bornes : les mêmes dans le jeu, au serveur et dans la forme figée', async () => {
  const { CFG } = await S('data/config.js'); const { constantes } = await import('./helpers/serveur.mjs'); const noms = ['GL_TYCOON_PACK_CENTS', 'GL_TYCOON_PACK_PERIOD_DAYS', 'GL_TYCOON_PACK_VERSION', 'GL_TYCOON_PACK_LIST_MAX', 'GL_TYCOON_PACK_PERIODS_MAX', 'GL_TYCOON_PACK_PERIODS_TOTAL', 'GL_TYCOON_SUBSCRIPTION_CENTS', 'GL_TYCOON_PERIOD_DAYS'];
  const { PACK, LIST_MAX, PERIODS, PERIODS_TOTAL } = await S('sim/pack.js'); const { priceCents } = CFG.formulas.libre; assert.deepEqual(Object.values(constantes(noms)), [priceCents, CFG.periodDays, PACK, LIST_MAX, PERIODS, PERIODS_TOTAL, priceCents, CFG.periodDays]);
});

test('format ou type de client inconnu : rien ne s’ouvre', () => allege(async () => {
  const { readSaveVersion } = await S('sim/migrate.js'); const { g } = await partie(5, 20); const json = g.serialize(); assert.equal(readSaveVersion(json), 2); const { knownCards } = await S('sim/cards.js');
  const essai = (f) => { const x = JSON.parse(json); f(x.people.m, x); assert.throws(() => readSaveVersion(JSON.stringify(x)), { code: 'save_version' }); };
  essai((m) => { m.m = 3; }); essai((m) => { m.mots = null; }); essai((m, x) => { m.mots[Object.values(x.people).find(Array.isArray)[0]] = 'nageur'; });
  assert.equal(knownCards({ p1: JSON.parse(json).people.m }), false, 'le contrôle des fiches courtes, seul présent dans les jeux d’avant, refuse la fiche repère');
}));

test('le serveur suit une partie serrée jour après jour, soirées comprises, et l’interrupteur dans les deux sens', () => allege(async () => {
  const { CARDS } = await S('sim/cards.js'); const { g, etats } = await partie(1812, 65); const soir = []; await soiree(g, 66, 700, () => soir.push(g.serialize()));
  CARDS.on = false; const longue = g.serialize(); CARDS.on = true; assert.deepEqual(refus(suite([...etats, ...soir, longue, g.serialize()])), []);
}));

test('une ligne serrée ne triche pas : argent, abonnements, séances, lexique, tailles', () => sansCloture(async () => {
  const { CARDS } = await S('sim/cards.js'); CARDS.on = true; const { Game, devFastForward } = await S('game.js'); const { g } = await partie(5, 40); const base = g.serialize(); devFastForward(g.state, 42); const juste = g.serialize();
  const envois = (f) => { const x = JSON.parse(juste); f(x); return JSON.stringify(x); }; const ligne = (map) => Object.keys(map).find((k) => Array.isArray(map[k])); const abo = (x) => x.ledger.filter(Array.isArray).at(-1); const { priceCents } = Object.values(Game.restore(juste).state.contracts)[0];
  const triches = {
    'mois payé en trop': (x) => { x.contracts[ligne(x.contracts)][2] += 1; }, 'contrat inventé': (x) => { x.contracts.c9999 = ['nora', 1, 1]; }, 'périodes sans fin': (x) => { x.contracts[ligne(x.contracts)][2] = 1e9; },
    'statut inconnu': (x) => { x.contracts[ligne(x.contracts)][3] = 'roi'; }, 'premier jour futur': (x) => { x.contracts[ligne(x.contracts)][1] = 900; }, 'contrat trop long': (x) => { x.contracts[ligne(x.contracts)].push('active', null, 'card', 1); },
    'abonnement répété': (x) => { x.ledger.push(abo(x)); x.cashCents += priceCents; }, 'abonnement d’un contrat absent': (x) => { x.ledger.push([9999, 0, x.day, 0, 'x']); x.cashCents += priceCents; }, 'caisse gonflée': (x) => { x.cashCents += 1; },
    'écriture ancienne changée': (x) => { x.ledger.find(Array.isArray)[4] = 'autre'; }, 'écriture ancienne retirée': (x) => { x.ledger.splice(x.ledger.findIndex(Array.isArray), 1); x.cashCents -= priceCents; }, 'écriture trop courte': (x) => { x.ledger.find(Array.isArray).pop(); }, 'numéro en texte': (x) => { x.ledger.find(Array.isArray)[0] = '1:2'; },
    'rang hors lexique': (x) => { x.people[ligne(x.people)][1] = 99999; }, 'fiche trop longue': (x) => { x.people[ligne(x.people)].push(1); }, 'visite d’un jour futur': (x) => { x.visits[ligne(x.visits)][1] = x.day + 1; }, 'étape coupée': (x) => { x.visits[ligne(x.visits)][3].pop(); },
    'pensée sans phrase': (x) => { x.thoughts.find(Array.isArray)[4] = 0; }, 'repère absent': (x) => { delete x.people.m; }, 'repère d’une autre version': (x) => { x.people.m.m = 3; }, 'champ en plus sur le repère': (x) => { x.people.m.bonus = 1; }, 'phrase énorme': (x) => { x.people.m.mots.push('a'.repeat(5000)); },
    'trop de contrats': (x) => { for (let i = 0; i < 3001; i += 1) x.contracts[`c${20000 + i}`] = ['nora', 1, 400]; },
  };
  const noms = Object.keys(triches); const rep = juger([{ sorte: 'base', etat: base }, ...noms.map((n) => ({ sorte: 'envoi', etat: envois(triches[n]) })), { sorte: 'envoi', etat: juste }]);
  noms.forEach((n, i) => assert.match(String(rep[i + 1]), /^4\d\d /, n)); assert.equal(rep.at(-1), null, 'la partie juste passe');
}));
test('garde-fous : périodes en trop refusées, phrase trop longue écrite en entier, ancienne partie jamais bloquée', () => allege(async () => {
  const { packState, WORDS } = await S('sim/pack.js'); const { g } = await partie(5, 20); const json = g.serialize(); const s = JSON.parse(json);
  const gonfle = { ...s, contracts: { ...s.contracts, ...Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`c${900000 + i}`, ['v1', 1, 400]])) } };
  assert.match(juger([{ sorte: 'base', etat: json }, { sorte: 'envoi', etat: JSON.stringify(gonfle) }])[1], /^400 serre/);
  const partieLongue = entiere(g); const id = Object.keys(partieLongue.people).find((k) => Array.isArray(s.people[k])); assert.ok(id, 'une personne écrite en ligne'); partieLongue.people[id].name = 'é'.repeat(WORDS.text + 1); assert.equal(packState(partieLongue), partieLongue); partieLongue.people[id].name = 'é'.repeat(WORDS.text); const ecrite = packState(partieLongue); assert.equal(ecrite.people.m.m, 2);
  assert.deepEqual(refus([{ sorte: 'base', etat: json }, { sorte: 'envoi', etat: JSON.stringify(ecrite) }]), []);
  const periodes = (n) => ({ ...entiere(g), contracts: Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i + 1}`, { paidPeriods: Array(400).fill(1), startDay: 1, personId: 'v1' }])) }); const trop = periodes(251); assert.equal(packState(trop), trop); assert.equal(packState(periodes(250)).people.m.m, 2);
  const ancienne = { ...entiere(g) }; ancienne.people = { ...ancienne.people, v999999: [1, 2] }; assert.deepEqual(refus([{ sorte: 'base', etat: JSON.stringify(ancienne) }, { sorte: 'envoi', etat: json }]), []);
}));
