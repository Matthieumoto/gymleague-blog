// Employés (sim/staff.js) : embauche, travail, paie, niveaux ; l'éclaireur voit la même partie ; sans équipe, rien ne change ; le vrai serveur accepte.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { copie, refus, suite, allege } from './helpers/allegee.mjs';
const [{ STAFF, CANDIDATES, LEVEL_AT, WORK }, staff, { covered }, day, { serve }, { loadState }, { createScout, someoneComing }, { signalsOf }, { Game }, { OFFERS }] = await Promise.all(['data/staff.js', 'sim/staff.js', 'sim/duty.js', 'sim/day.js', 'sim/counter.js', 'sim/state.js', 'sim/rush.js', 'sim/signals.js', 'game.js', 'data/catalog.js'].map(S));
const regle = async (on, f) => { const avant = STAFF.on; STAFF.on = on; try { return await f(); } finally { STAFF.on = avant; } };
const allume = (f) => () => regle(true, f);
// Une salle après Q08, avec de l'argent ; les métiers voulus sont pourvus.
async function club({ seed = 5, jour = 9, metiers = [], cand = 1 } = {}) {
  const g = await clubEquipe({ seed }); g.devSkipTo(jour); g.state.quests.done.Q08 ??= jour; g.state.flags.catalogOpen = true; crediter(g.state, 100000);
  for (const m of metiers) { const r = g.hire(m, cand, `e${m}`); assert.ok(r.ok, r.message); } return g;
}
const crediter = (s, cents) => { s.cashCents += cents; s.ledger.push({ id: `subscription:test${s.ledger.length}`, type: 'subscription', ref: 'test', period: null, day: s.day, t: 0, cents, note: '' }); };
const gens = (g) => g.state.equipe.gens; const avance = (s, fin, chaque = () => {}) => { while (!fin(s)) { day.tick(s, 1); chaque(s); if (s.t > 88000) throw new Error('soirée sans fin'); } };
const soiree = (s, chaque) => { avance(s, (x) => x.phase === 'closed', chaque); assert.ok(day.closeDay(s).ok); };
const lendemain = (s) => { soiree(s); assert.ok(day.nextDay(s).ok); };
const net = (s) => { const { pendingEvents: _, ...reste } = s; return JSON.parse(JSON.stringify(reste)); };
const mouvement = (s, type) => s.ledger.filter((e) => e.type === type && e.day === s.day);

test('embauche : après Q08 seulement, payée une fois, trois candidats stables', allume(async () => {
  const g = await club(); const s = g.state; assert.equal(s.equipe, undefined); const trois = staff.candidates(s, 'cleaner'); assert.deepEqual(trois, staff.candidates(s, 'cleaner'));
  assert.equal(new Set(trois.map((c) => c.name)).size, 3); trois.forEach((c, i) => { assert.equal(c.pay, CANDIDATES[i].pay); assert.ok(c.speed * 100 >= CANDIDATES[i].from && c.speed * 100 <= CANDIDATES[i].to); });
  const q = s.quests.done.Q08; delete s.quests.done.Q08; assert.equal(g.hire('cleaner', 0, 'x').ok, false); s.quests.done.Q08 = q;
  const avant = s.cashCents; const r = g.hire('cleaner', 2, 'x'); assert.ok(r.ok); assert.match(r.message, new RegExp(trois[2].name)); assert.equal(avant - s.cashCents, OFFERS.hire_cleaner.priceCents);
  assert.equal(g.hire('cleaner', 2, 'x').duplicate, true); assert.equal(g.hire('cleaner', 2, 'y').ok, false, 'la même personne, une seule fois'); assert.equal(avant - s.cashCents, 12000); assert.equal(gens(g).length, 1); assert.equal(s.seq.staff, undefined);
  assert.deepEqual(gens(g)[0], { id: 's1', metier: 'cleaner', cand: 2, depuis: s.day, soirs: 0, niveau: 1, bonus: [], conge: false, tache: null });
  assert.equal(g.buy('hire_cashier', 'z').ok, false, 'jamais en boutique'); for (const [m, c] of [['chef', 0], ['cashier', 3], ['cashier', undefined], [null, 0]]) assert.equal(g.hire(m, c, 'w').ok, false);
  s.cashCents = 100; assert.equal(g.hire('cashier', 0, 'v').ok, false); assert.equal(gens(g).length, 1);
}));
test('éteint : personne à embaucher, mais une équipe déjà là travaille et se fait payer', async () => {
  const g = await regle(true, () => club({ metiers: ['cleaner'] })); await regle(false, async () => {
    assert.equal(g.team().open, false); assert.equal(g.hire('cashier', 0, 'n').ok, false); g.devSkipTo(g.state.day + 1); assert.equal(gens(g)[0].soirs, 1); });
});
test('sans équipe : la partie est la même au caractère près, employés allumés ou non', async () => {
  const joue = async () => { const g = await clubEquipe({ seed: 8 }); g.devSkipTo(14); return g.serialize(); }; const a = await regle(false, joue); const b = await regle(true, joue); assert.equal(a, b); assert.equal(JSON.parse(a).equipe, undefined);
});
test('agent : il essuie le plus sale, sans hasard ni évènement, et laisse la machine que le joueur a en main', allume(async () => {
  const g = await club({ metiers: ['cleaner'] }); const s = g.state; s.schedule = []; const [a, b] = s.items.filter((i) => ['bench', 'dumbbell_rack'].includes(i.def) && !i.stored); for (const i of s.items) i.dirt = 0; a.dirt = 0.5; b.dirt = 0.3;
  const { rng, eventSeq } = s; day.tick(s, 1); assert.equal(gens(g)[0].tache.item, a.id); day.tick(s, 1, { held: [a.id] }); assert.equal(gens(g)[0].tache.item, b.id, 'le joueur passe avant');
  avance(s, () => a.dirt === 0 && b.dirt === 0); assert.deepEqual([s.rng, s.eventSeq], [rng, eventSeq]); a.dirt = WORK.dirt; for (let i = 0; i < 300; i += 1) day.tick(s, 1); assert.equal(a.dirt, WORK.dirt, 'trop peu pour lui');
  gens(g)[0].bonus = ['soigneux']; for (let i = 0; i < 300; i += 1) day.tick(s, 1); assert.equal(a.dirt, 0);
}));
test('agent : client installé, machine rangée ou déjà essuyée, la tâche s’abandonne ; le joueur essuie toujours', allume(async () => {
  const g = await club({ metiers: ['cleaner'] }); const s = g.state; s.schedule = []; const it = s.items.find((i) => i.def === 'bench' && !i.stored); const prend = () => { for (const i of s.items) i.dirt = 0; it.dirt = 0.5; it.occ = null; gens(g)[0].tache = null; day.tick(s, 1); assert.equal(gens(g)[0].tache?.item, it.id); };
  prend(); it.occ = 'v1'; day.tick(s, 1); assert.equal(gens(g)[0].tache, null); it.occ = null;
  prend(); assert.equal(g.wipe(it.id).ok, true, 'le joueur peut toujours l’essuyer'); for (const p of g.wipe(it.id).pieces) assert.ok(g.wipePiece(it.id, p.id).ok); day.tick(s, 1); assert.equal(gens(g)[0].tache, null);
  prend(); it.stored = true; day.tick(s, 1); assert.equal(gens(g)[0].tache, null); it.stored = false;
  prend(); s.phase = 'closed'; assert.ok(day.closeDay(s).ok); assert.equal(gens(g)[0].tache, null, 'rideau baissé : plus de tâche'); assert.equal(g.wipe(it.id).ok, true);
}));
test('le joueur qui essuie ou s’entraîne est connu de la façade, et l’éclaireur repart', allume(async () => {
  const g = await club({ metiers: ['cleaner'] }); let oublis = 0; const vrai = g.scout.forget; g.scout.forget = () => { oublis += 1; vrai(); }; g.hold('i1'); g.hold('i1'); assert.deepEqual(g.hands(), { held: ['i1'] }); assert.equal(oublis, 1); g.set = { itemId: 'i3' }; g.hold(null); assert.deepEqual(g.hands(), { held: ['i3'] }); assert.equal(oublis, 2);
}));
test('caissier : la soirée tourne sans joueur, chacun essaie puis signe, et personne n’appelle le joueur', allume(async () => {
  const seul = await club({ seed: 6 }); const aide = await club({ seed: 6, metiers: ['cashier'], cand: 2 }); let appels = 0; const bilan = (g, vu) => { const d = g.state.day; soiree(g.state, vu); return g.state.dayStats[d]; };
  const sans = bilan(seul); const avec = bilan(aide, (s) => { appels += signalsOf(s).filter((x) => x.kind === 'counter').length; });
  assert.ok(avec.entered > sans.entered, `${avec.entered} entrées contre ${sans.entered}`); assert.equal(appels, 0); let ventes = 0; for (let i = 0; i < 4; i += 1) { assert.ok(day.nextDay(aide.state).ok); soiree(aide.state); ventes += mouvement(aide.state, 'subscription').length; } assert.ok(ventes > 0, 'des inscriptions');
}));
test('caissier : le joueur sert avant lui ; un client qui attend trop appelle aussi le joueur ; en congé, il ne couvre rien', allume(async () => {
  const g = await club({ seed: 6, metiers: ['cashier'], cand: 0 }); const s = g.state; const p = gens(g)[0]; avance(s, () => p.tache); const id = p.tache.item; const v = s.visitors[id];
  assert.equal(covered(s, v), true); assert.equal(someoneComing(s), false); v.counterWait = WORK.called; assert.equal(covered(s, v), false); assert.equal(signalsOf(s).some((x) => x.kind === 'counter' && x.id === id), true); v.counterWait = 1; p.conge = true; assert.equal(covered(s, v), false); p.conge = false;
  assert.ok(serve(s, id, { type: v.state === 'counter_return' ? 'sell' : 'trial', payment: 'card' }).ok); day.tick(s, 1); assert.notEqual(p.tache?.item, id);
}));
test('caissier : carte refusée puis reprise ; vingt inscriptions dans la journée, le client part et un message le dit', allume(async () => {
  const g = await club({ seed: 6, metiers: ['cashier'], cand: 2 }); const s = g.state; const p = gens(g)[0]; const retour = () => { p.tache = null; avance(s, () => p.tache && s.visitors[p.tache.item]?.state === 'counter_return'); return s.visitors[p.tache.item]; };
  let v = retour(); s.people[v.personId].declineCard = true; const n = mouvement(s, 'subscription').length; avance(s, () => v.state !== 'counter_return'); assert.equal(v.contractSigned, true); assert.equal(mouvement(s, 'subscription').length, n + 1);
  const { canSign } = await S('sim/contracts.js'); while (s.phase !== 'open' || !Object.values(s.visitors).some((x) => x.state === 'counter_return')) { if (s.phase === 'closed') { day.closeDay(s); day.nextDay(s); } day.tick(s, 1); }
  v = Object.values(s.visitors).find((x) => x.state === 'counter_return'); let k = 0; while (canSign(s, 'card').ok && k < 40) { s.contracts[`c9${k}`] = { ...copie(Object.values(s.contracts)[0]), id: `c9${k}`, startDay: s.day, signedDay: s.day, day: s.day }; s.ledger.push({ id: `subscription:c9${k}:1`, type: 'subscription', ref: `c9${k}`, period: 1, day: s.day, t: 0, cents: 0, note: '' }); k += 1; }
  assert.equal(canSign(s, 'card').ok, false, 'plafond atteint'); avance(s, () => v.state !== 'counter_return'); assert.notEqual(v.contractSigned, true); assert.ok(s.pendingEvents.some((e) => e.type === 'StaffNews' && e.news === 'refused'));
}));
test('éclaireur : il voit exactement la partie qui vient, avec agent et caissier, même rechargée en pleine tâche', allume(async () => {
  const g = await club({ seed: 6, metiers: ['cleaner', 'cashier'] }); const s = g.state; avance(s, () => gens(g).every((p) => p.tache), () => { for (const i of s.items) if (i.dirt < 0.2) i.dirt = 0.4; }); let devant = null;
  const scout = createScout({ step: (x) => { devant = x; day.tick(x, 1); }, needs: () => false }); let sur = 0; for (let i = 0; i < 40; i += 1) sur = scout.look(s); const recharge = loadState(JSON.stringify(net(s))); assert.ok(sur > 100);
  for (let i = 0; i < sur; i += 1) { day.tick(s, 1); day.tick(recharge, 1); } assert.deepEqual(net(devant), net(s)); assert.deepEqual(net(recharge), net(s));
}));
test('paie : une écriture par soir, au centime ; caisse trop courte, ni dette ni soir compté, et un message', allume(async () => {
  const g = await club({ metiers: ['cleaner', 'cashier'], cand: 0 }); const s = g.state; const [a, b] = gens(g); b.cand = 2; soiree(s); const e = mouvement(s, 'salary'); assert.equal(e.length, 1); assert.deepEqual([e[0].id, e[0].cents], [`salary:equipe:d${s.day}`, -2200]); assert.equal(s.report[s.day].salaries, -2200);
  assert.equal(s.report[s.day].closing, s.cashCents); assert.deepEqual([a.soirs, b.soirs], [1, 1]); const r = s.report[s.day]; assert.equal(r.opening + r.purchases + r.collected + r.fixed + r.consumables + r.salaries + (r.vending ?? 0), r.closing);
  for (const [caisse, total, soirs] of [[0, 0, [0, 0]], [799, 0, [0, 0]], [800, -800, [1, 0]], [2199, -800, [1, 0]], [2200, -2200, [1, 1]]]) {
    const x = { ...s, cashCents: caisse, ledger: [], equipe: { v: 1, gens: [{ ...a, soirs: 0 }, { ...b, soirs: 0 }] } }; assert.equal(staff.payStaff(x), total); assert.deepEqual(x.equipe.gens.map((p) => p.soirs), soirs); assert.equal(x.ledger.length, total ? 1 : 0); assert.equal(x.pendingEvents?.filter((n) => n.news === 'unpaid').length ?? 0, soirs.filter((n) => !n).length); }
}));
test('matin : la caisse ne suffit pas, il prend sa soirée sans travailler ni être payé, puis revient', allume(async () => {
  const g = await club({ metiers: ['cleaner'], cand: 0 }); const s = g.state; soiree(s); const reste = s.cashCents; s.cashCents = 0; const p = gens(g)[0]; const { soirs } = p; staff.staffMorning(s); assert.equal(p.conge, true); assert.ok(s.pendingEvents.some((e) => e.news === 'off')); assert.equal(staff.payStaff(s), 0); assert.equal(p.soirs, soirs); s.cashCents = reste; staff.staffMorning(s); assert.equal(p.conge, false);
}));
test('niveaux à 5, 12, 25 et 45 soirs ; le bonus se choisit, « soigneux » une seule fois ; le caissier n’a qu’un choix, pris d’office', allume(async () => {
  const g = await club({ metiers: ['cleaner', 'cashier'], cand: 0 }); const s = g.state; const [a, b] = gens(g); const base = staff.speedOf(s, a); assert.equal(g.chooseBonus(a.id, 'vite').ok, false);
  for (let n = 1; n <= 46; n += 1) { s.day += 1; s.cashCents = 100000; staff.payStaff(s); assert.equal(a.niveau, 1 + LEVEL_AT.filter((x) => x <= n).length); assert.ok(b.bonus.length < b.niveau && b.bonus.length === b.niveau - 1); }
  assert.ok(g.chooseBonus(a.id, 'soigneux').ok); assert.equal(g.chooseBonus(a.id, 'soigneux').ok, false); assert.equal(g.chooseBonus(a.id, 'chef').ok, false); for (let i = 0; i < 3; i += 1) assert.ok(g.chooseBonus(a.id, 'vite').ok); assert.equal(g.chooseBonus(a.id, 'vite').ok, false); assert.ok(Math.abs(staff.speedOf(s, a) - base * 1.3) < 1e-9);
}));
test('au revoir : il part avec un message, le poste se reprend, l’autre garde sa place', allume(async () => {
  const g = await club({ metiers: ['cleaner', 'cashier'] }); const { name } = g.team().jobs[0].people[0]; const r = g.letGo('s1'); assert.ok(r.ok); assert.match(r.message, new RegExp(name)); assert.equal(g.letGo('s1').ok, false); assert.ok(g.hire('cleaner', 0, 'encore').ok); assert.deepEqual(gens(g).map((p) => p.id), ['s2', 's3']);
}));
test('sauvegarde : l’équipe revient telle quelle ; une version inconnue est refusée', allume(async () => {
  const g = await club({ metiers: ['cleaner', 'cashier'] }); const json = g.serialize(); assert.deepEqual(Game.restore(json, { dev: true }).state.equipe, g.state.equipe); const neuf = JSON.parse(json); neuf.equipe.v = 2; assert.throws(() => Game.restore(JSON.stringify(neuf)), /plus récente/);
}));
test('soixante jours avec l’équipe : le vrai serveur accepte chaque envoi, mois clos compris ; il refuse un salaire inventé', () => allege(allume(async () => {
  const g = await clubEquipe({ seed: 4 }); g.devSkipTo(10); g.state.quests.done.Q08 ??= 9; g.state.flags.catalogOpen = true; const etats = [g.serialize()]; for (let j = 12; j <= 60; j += 3) { for (const m of ['cleaner', 'cashier']) if (g.state.cashCents > 25000 && !g.state.equipe?.gens.some((p) => p.metier === m)) assert.ok(g.hire(m, 1, `h${m}`).ok); g.devSkipTo(j); etats.push(g.serialize()); }
  assert.equal(gens(g).length, 2); assert.ok(gens(g).some((p) => p.niveau >= 3)); assert.deepEqual(refus(suite(etats)), []);
  const jour = g.state.closedDays.at(-1); for (const cents of [0, 500, -30001]) { const t = JSON.parse(etats.at(-1)); const e = t.ledger.find((x) => x.type === 'salary' && x.day === jour); t.cashCents += cents - e.cents; e.cents = cents; assert.equal(refus(suite([etats.at(-2), JSON.stringify(t)])).length, 1, `${cents}`); }
})));
test('accueil : quelqu’un au comptoir, le service ressenti monte ; en congé ou sans caissier, rien ne change', allume(async () => {
  const { greeting } = await S('sim/duty.js'); const { GREETED } = await S('data/staff.js'); const g = await club({ metiers: ['cashier'] });
  assert.equal(greeting(g.state, 0.8), GREETED); assert.equal(greeting(g.state, 0.99), 0.99, 'jamais moins'); gens(g)[0].conge = true; assert.equal(greeting(g.state, 0.8), 0.8);
  assert.equal(greeting({ equipe: undefined }, 0.8), 0.8); assert.equal(greeting({ equipe: { v: 1, gens: [{ metier: 'cleaner', conge: false }] } }, 0.8), 0.8);
}));
