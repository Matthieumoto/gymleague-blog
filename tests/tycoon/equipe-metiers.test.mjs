// Plusieurs employés par métier, coach, technicien : places, partage du travail, effets bornés, éclaireur, vrai serveur, corps dans la salle.
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { refus, suite, allege } from './helpers/allegee.mjs'; import { constantes } from './helpers/serveur.mjs';
const [{ JOBS, JOB_IDS, BONUSES, PLACES, COACH, TUNE, CANDIDATES }, staff, { tuned }, day, { loadState }, { createScout }, { createStaff }, { TERRAIN }, { closeVisit }] = await Promise.all(['data/staff.js', 'sim/staff.js', 'sim/duty.js', 'sim/day.js', 'sim/state.js', 'sim/rush.js', 'ui/staff.js', 'data/terrain.js', 'sim/visits.js'].map(S));
const crediter = (s, cents) => { s.cashCents += cents; s.ledger.push({ id: `subscription:test${s.ledger.length}`, type: 'subscription', ref: 'test', period: null, day: s.day, t: 0, cents, note: '' }); };
async function club({ seed = 5, jour = 9, metiers = [], riche = 900000 } = {}) {
  const g = await clubEquipe({ seed }); g.devSkipTo(jour); g.state.quests.done.Q08 ??= jour; g.state.flags.catalogOpen = true; crediter(g.state, riche);
  for (const [i, m] of metiers.entries()) { const cand = metiers.slice(0, i).filter((x) => x === m).length; const r = g.hire(m, cand, `e${i}`); assert.ok(r.ok, r.message); } return g;
}
const gens = (g) => g.state.equipe.gens; const net = (s) => { const { pendingEvents: _, ...reste } = s; return JSON.parse(JSON.stringify(reste)); };
const avance = (s, fin, chaque = () => {}) => { while (!fin(s)) { if (s.phase === 'closed') { assert.ok(day.closeDay(s).ok); assert.ok(day.nextDay(s).ok); } day.tick(s, 1); chaque(s); assert.ok(s.day < 40, 'jamais arrivé'); } };

test('places : quatre, une de plus par parcelle, dix au plus ; chaque métier a sa limite', async () => {
  const g = await club({ riche: 1500000 }); const s = g.state; assert.equal(g.team().places, PLACES.base); for (let i = 0; i < 3; i += 1) assert.ok(g.hire('cleaner', i, `c${i}`).ok);
  assert.equal(new Set(g.team().jobs[0].people.map((p) => p.name)).size, 3); assert.equal(g.team().jobs[0].block, 'jobFull'); assert.deepEqual(g.team().jobs[0].candidates, []);
  const avant = s.cashCents; assert.equal(g.hire('cleaner', 0, 'c9').code ?? 'jobFull', 'jobFull'); assert.ok(g.hire('coach', 0, 'k0').ok); assert.equal(avant - s.cashCents, 18000); assert.equal(g.hire('technician', 0, 't0').ok, false, 'équipe complète'); assert.ok(g.team().jobs.every((j) => j.block === 'full'));
  for (const [i, lot] of ['d1', 'a1', 'a2', 'd2', 'b1', 'b2'].entries()) { assert.ok(g.buyParcel(lot, `p${i}`).ok); assert.equal(g.team().places, PLACES.base + i + 1); } for (const [m, c] of [['technician', 0], ['technician', 1], ['cashier', 0], ['cashier', 1], ['coach', 1], ['coach', 2]]) assert.ok(g.hire(m, c, `${m}${c}`).ok);
  assert.equal(gens(g).length, PLACES.most); assert.ok(g.team().jobs.every((j) => j.block === 'max' && !j.candidates.length)); assert.equal(g.hire('coach', 1, 'k9').ok, false); assert.equal(new Set(gens(g).map((p) => p.id)).size, 10); assert.equal(Object.values(JOBS).reduce((n, j) => n + j.most, 0), PLACES.most, 'chaque métier peut être au complet');
});
test('le même jour, on ne reprend pas la même personne ; le lendemain, d’autres candidats', async () => {
  const g = await club({ metiers: ['cleaner'] }); assert.deepEqual(staff.candidates(g.state, 'cleaner').map((c) => c.cand), [1, 2]); g.devSkipTo(g.state.day + 1); assert.equal(staff.candidates(g.state, 'cleaner').length, CANDIDATES.length);
});
test('à plusieurs, jamais la même machine ni le même client, et tout est propre plus vite', async () => {
  const propre = async (metiers) => { const g = await club({ metiers }); const s = g.state; s.schedule = []; for (const i of s.items) i.dirt = 0.5; const debut = s.t; avance(s, () => s.items.every((i) => i.stored || i.dirt <= 0.1 || !['bench', 'dumbbell_rack', 'treadmill', 'bike_upright'].includes(i.def)), () => { const t = gens(g).flatMap((p) => (p.tache ? [p.tache.item] : [])); assert.equal(new Set(t).size, t.length); }); return s.t - debut; };
  const [un, trois] = [await propre(['cleaner']), await propre(['cleaner', 'cleaner', 'cleaner'])]; assert.ok(trois < un * 0.6, `${trois} s à trois contre ${un} s`);
  const g = await club({ seed: 6, metiers: ['cashier', 'cashier', 'coach', 'coach'] }); let ensemble = 0; const fin = g.state.day + 4; avance(g.state, (s) => s.day >= fin, () => { for (const m of ['cashier', 'coach']) { const t = gens(g).flatMap((p) => (p.metier === m && p.tache ? [p.tache.item] : [])); assert.equal(new Set(t).size, t.length); ensemble += t.length > 1 ? 1 : 0; } }); assert.ok(ensemble > 0, 'ils travaillent en même temps');
});
test('coach : qui attend trop longtemps d’abord ; il oublie de l’attente, une machine de remplacement compte comme la bonne', async () => {
  const g = await club({ metiers: ['coach'] }); const s = g.state; const p = gens(g)[0]; avance(s, () => Object.values(s.visitors).some((v) => v.state === 'use')); const v = Object.values(s.visitors).find((x) => x.state === 'use'); const pas = v.steps[v.stepIdx];
  const seul = () => { s.schedule = []; s.visitors = { [v.id]: v }; p.tache = null; };
  seul(); pas.alt = 'bench'; v.service = 0.95; staff.staffTick(s); assert.equal(p.tache.item, v.id); s.t = p.tache.fin; staff.staffTick(s); assert.equal(pas.alt, null); assert.equal(v.service, COACH.service); assert.equal(p.tache, null, 'plus rien à lui apprendre');
  const manque = { need: 'bench', required: true, min: 10, status: 'missed', cause: 'FULL', waitSec: 0 }; v.steps.push(manque); staff.staffTick(s); s.t = p.tache.fin; staff.staffTick(s); assert.deepEqual([manque.status, manque.cause], ['alt', null]); Object.assign(manque, { status: 'missed', cause: 'MISSING' }); staff.staffTick(s); assert.equal(p.tache, null, 'une machine absente reste à acheter'); v.steps.pop();
  v.service = 0.6; staff.staffTick(s); assert.equal(p.tache, null, 'un souci de WC ne s’efface pas');
  v.state = 'queued'; v.waitSec = COACH.from - 1; staff.staffTick(s); assert.equal(p.tache, null); v.waitSec = 300; staff.staffTick(s); s.t = p.tache.fin; staff.staffTick(s); assert.equal(v.waitSec, 300 - COACH.calm);
  p.tache = null; p.bonus = ['patient']; v.waitSec = 300; staff.staffTick(s); s.t = p.tache.fin; staff.staffTick(s); assert.equal(v.waitSec, 0, 'jamais moins que rien'); v.waitSec = 300; staff.staffTick(s); assert.ok(p.tache); v.state = 'leaving'; staff.staffTick(s); assert.equal(p.tache, null, 'il est parti');
});
test('technicien : la plus usée d’abord, jamais occupée ni en main ; bien réglée, la séance raccourcit ; sans lui, rien', async () => {
  const g = await club({ metiers: ['technician'] }); const s = g.state; const p = gens(g)[0]; s.schedule = []; s.visitors = {}; for (const i of s.items) { i.wear = 0; i.occ = null; i.queue = []; } const [a, b] = s.items.filter((i) => ['bench', 'dumbbell_rack'].includes(i.def) && !i.stored);
  a.wear = 0.5; b.wear = 0.3; staff.staffTick(s); assert.equal(p.tache.item, a.id); staff.staffTick(s, { held: [a.id] }); assert.equal(p.tache.item, b.id); a.occ = 'v1'; s.t = p.tache.fin; staff.staffTick(s, { held: [a.id] }); assert.equal(b.wear, 0); assert.equal(p.tache, null);
  assert.equal(tuned(s, b), TUNE.faster); b.wear = TUNE.good; assert.equal(tuned(s, b), 1); p.bonus = ['precis']; assert.equal(tuned(s, b), TUNE.faster); p.conge = true; assert.equal(tuned(s, b), 1); assert.equal(tuned({ equipe: undefined }, b), 1);
  p.conge = false; a.occ = null; a.wear = 1; a.status = 'broken'; staff.staffTick(s); s.t = p.tache.fin; staff.staffTick(s); assert.notEqual(a.status, 'broken', 'il répare');
});
test('éclaireur et rechargement : même partie, équipe de quatre métiers, tâches en cours', async () => {
  const g = await club({ seed: 6, metiers: JOB_IDS }); const s = g.state; avance(s, () => gens(g).filter((p) => p.tache).length >= 3, () => { for (const i of s.items) if (i.dirt < 0.2) i.dirt = 0.4; }); let devant = null;
  const scout = createScout({ step: (x) => { devant = x; day.tick(x, 1); }, needs: () => false }); let sur = 0; for (let i = 0; i < 40; i += 1) sur = scout.look(s); const recharge = loadState(JSON.stringify(net(s))); assert.ok(sur > 100);
  for (let i = 0; i < sur; i += 1) { day.tick(s, 1); day.tick(recharge, 1); } assert.deepEqual(net(devant), net(s)); assert.deepEqual(net(recharge), net(s));
});
test('serveur : mêmes métiers et bonus, dix places ; une équipe de dix et six parcelles sont acceptées, une onzième personne non', () => allege(async () => {
  const c = constantes(['GL_TYCOON_STAFF_JOBS', 'GL_TYCOON_STAFF_BONUSES', 'GL_TYCOON_STAFF_MAX']); assert.deepEqual(c.GL_TYCOON_STAFF_JOBS, JOB_IDS); assert.deepEqual(c.GL_TYCOON_STAFF_BONUSES, Object.keys(BONUSES)); assert.equal(c.GL_TYCOON_STAFF_MAX, PLACES.most); assert.equal(TERRAIN.on, true);
  const g = await club({ seed: 4, riche: 1500000 }); const s = g.state; s.ledger.at(-1).type = 'resale'; s.ledger.at(-1).id = 'subscription:essai:p0'; const etats = [g.serialize()]; const garde = () => { etats.push(g.serialize()); }; for (const [i, lot] of ['d1', 'a1', 'a2', 'd2', 'b1', 'b2'].entries()) { assert.ok(g.buyParcel(lot, `p${i}`).ok); garde(); }
  for (const j of Object.values(JOBS)) for (let i = 0; i < j.most; i += 1) { assert.ok(g.hire(j.id, i, `${j.id}${i}`).ok); garde(); } for (let j = 12; j <= 48; j += 3) { g.devSkipTo(j); for (const p of g.team().jobs.flatMap((x) => x.people)) for (const b of p.choices.slice(-1)) g.chooseBonus(p.id, b); garde(); }
  assert.equal(gens(g).length, 10); assert.ok(gens(g).some((p) => p.bonus.includes('patient')) && gens(g).some((p) => p.bonus.includes('precis'))); assert.deepEqual(refus(suite(etats)), []);
  const t = JSON.parse(etats.at(-1)); t.equipe.gens.push({ ...t.equipe.gens[0], id: 's99' }); assert.equal(refus(suite([etats.at(-1), JSON.stringify(t)])).length, 1);
}));
test('corps : dix personnes, dix places distinctes ; le coach se met à côté de son client, sans le toucher', async () => {
  const g = await club({ riche: 1500000 }); const s = g.state; for (const [i, lot] of ['d1', 'a1', 'a2', 'd2', 'b1', 'b2'].entries()) g.buyParcel(lot, `p${i}`); for (const j of Object.values(JOBS)) for (let i = 0; i < j.most; i += 1) assert.ok(g.hire(j.id, i, `${j.id}${i}`).ok);
  const people3d = { createPerson: (id) => ({ id }), updatePerson() {}, disposePerson() {} }; const e = createStaff({ add() {} }, { people3d }); const joue = (n) => { for (let i = 0; i < n; i += 1) e.update(s, 0.1); }; joue(3);
  const ici = Object.values(e.at); assert.equal(ici.length, 10); for (const [i, a] of ici.entries()) for (const b of ici.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.5, JSON.stringify([a, b]));
  avance(s, () => Object.values(s.visitors).some((v) => v.state === 'use')); const v = Object.values(s.visitors).find((x) => x.state === 'use'); const coach = gens(g).find((p) => p.metier === 'coach'); for (const p of gens(g)) p.tache = null; coach.tache = { item: v.id, fin: s.t + 99 }; joue(600); const d = Math.hypot(e.at[coach.id].x - v.x, e.at[coach.id].z - v.z); assert.ok(d > 0.5 && d < 1, `${d} m`);
});
test('coach et promesse : un exercice promis pour ce soir se juge sans lui ; rompue reste rompue, même à heure limite ; toute autre promesse le laisse faire', async () => {
  const promesse = (v, s, extra = {}) => ({ id: 'pr1', personId: v.personId, need: 'bench', text: '', thresholdSec: 300, day: s.day, status: 'open', kind: 'reserve', ...extra });
  const scene = async () => { const g = await club({ metiers: ['coach'] }); const s = g.state; const p = gens(g)[0]; avance(s, () => Object.values(s.visitors).some((x) => x.state === 'use')); const v = Object.values(s.visitors).find((x) => x.state === 'use'); s.schedule = []; s.visitors = { [v.id]: v }; s.promises = {}; p.tache = null; v.service = COACH.service; return { s, p, v }; };
  const seance = (s, p) => { staff.staffTick(s); const pris = p.tache !== null; if (pris) { s.t = p.tache.fin; staff.staffTick(s); } return pris; };
  const manque = async (extra) => { const { s, p, v } = await scene(); const pas = { need: 'bench', required: true, min: 10, status: 'missed', cause: 'FULL', waitSec: 100 }; v.steps = [{ ...v.steps[v.stepIdx], need: 'run', alt: null, required: false }, pas]; v.stepIdx = 0; if (extra) s.promises.pr1 = promesse(v, s, extra(s)); const pris = seance(s, p); closeVisit(s, v); return { pris, pas: pas.status, cause: pas.cause, promesse: s.promises.pr1?.status }; };
  assert.deepEqual(await manque(() => ({})), { pris: false, pas: 'missed', cause: 'FULL', promesse: 'broken' });
  assert.deepEqual(await manque(() => ({ thresholdSec: 99999, deadlineT: 90000, kind: 'alt' })), { pris: false, pas: 'missed', cause: 'FULL', promesse: 'broken' });
  for (const extra of [null, (s) => ({ day: s.day + 1 }), () => ({ personId: 'autre' }), () => ({ need: 'run' }), () => ({ status: 'broken' })]) { const r = await manque(extra); assert.deepEqual([r.pris, r.pas, r.cause], [true, 'alt', null], String(extra)); }
  // Heure limite : le banc remplacé reste un remplacement, même quand le coach vient pour autre chose.
  for (const service of [COACH.service, 0.95]) { const { s, p, v } = await scene(); const pas = Object.assign(v.steps[v.stepIdx], { need: 'bench', alt: 'dumbbells' }); v.service = service; s.promises.pr1 = promesse(v, s, { thresholdSec: 99999, deadlineT: 90000, kind: 'alt' }); assert.equal(seance(s, p), service < COACH.service); assert.equal(pas.alt, 'dumbbells'); assert.equal(v.service, COACH.service); assert.equal(p.tache, null, 'il ne tourne pas en rond');
    pas.status = 'alt'; s.promises.pr1.deadlineT = s.t; day.tick(s, 1); assert.equal(s.promises.pr1.status, 'broken'); }
});
