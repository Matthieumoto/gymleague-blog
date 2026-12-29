// Équipe à l'écran : l'application du PC (ui/pc/apps/team.js), les nouvelles en haut de l'écran (ui/leavenotes.js), les corps dans la salle (ui/staff.js).
import test from 'node:test'; import assert from 'node:assert/strict';
import { S, clubEquipe } from './helpers.mjs'; import { bureau } from './helpers/bureau.mjs';
const [{ createStaff }, { createLeaveNotes }, { accessPoint }, { DEFS }] = await Promise.all(['ui/staff.js', 'ui/leavenotes.js', 'sim/geometry.js', 'data/catalog.js'].map(S));
async function club() { const g = await clubEquipe({ seed: 5 }); g.devSkipTo(9); g.state.quests.done.Q08 ??= 9; g.state.flags.catalogOpen = true; g.state.cashCents = 100000; return g; }

test('application Équipe : fermée avant Q08, puis embauche, bonus et départ confirmé', async () => {
  const g = await club(); const q = g.state.quests.done.Q08; delete g.state.quests.done.Q08;
  await bureau(g, (t) => {
    t.dockIcone('team').click(); assert.match(t.win('team').textContent, /premier essai offert/); assert.equal(t.bouton('team', 'Embaucher'), undefined);
    g.state.quests.done.Q08 = q; t.pc.draw(); const libres = () => t.win('team').querySelectorAll('button').filter((b) => b.textContent.includes('Embaucher')).length; assert.equal(libres(), 12);
    t.bouton('team', 'Embaucher').click(); assert.equal(g.state.equipe.gens.length, 1); assert.equal(libres(), 9); assert.equal(t.log.dit.at(-1)[1], true); const { name } = g.team().jobs[0].people[0]; assert.match(t.win('team').textContent, /Équipe : 1 sur 4/);
    t.bouton('team', 'Prendre quelqu’un de plus').click(); assert.equal(libres(), 11, 'les deux autres candidats du jour'); assert.ok(t.win('team').textContent.includes(name));
    g.state.equipe.gens[0].niveau = 2; t.pc.draw(); t.bouton('team', 'Choisir').click(); assert.equal(g.state.equipe.gens[0].bonus.length, 1); assert.equal(t.bouton('team', 'Choisir'), undefined);
    t.bouton('team', 'Se séparer').click(); assert.equal(g.state.equipe.gens.length, 1, 'une confirmation d’abord'); t.bouton('team', 'Garder').click(); t.bouton('team', 'Se séparer').click(); t.bouton('team', 'Confirmer').click(); assert.equal(g.state.equipe.gens.length, 0); assert.equal(libres(), 12);
    g.state.cashCents = 100; t.pc.draw(); assert.equal(libres(), 0); assert.match(t.win('team').textContent, /Il te manque/);
  });
});

test('nouvelles de l’équipe : toutes dites, une à la fois, dans l’ordre, même après un long écran', async () => {
  const dit = []; const hud = { flashEl: { hidden: true }, flash(text) { dit.push(text); this.flashEl.hidden = true; } }; const n = createLeaveNotes({ game: await club(), hud });
  n.events([{ type: 'StaffNews', text: 'a' }, { type: 'DemoReturned' }, { type: 'StaffNews', text: 'b' }]); n.update(0, { busy: true }); n.update(60000, { busy: true }); assert.deepEqual(dit, []);
  for (let i = 0; i < 5; i += 1) n.update(60001 + i, {}); assert.equal(dit.length, 3); assert.equal(dit[0], 'a'); assert.equal(dit[2], 'b');
});

test('corps : l’agent va à la machine de sa tâche, le caissier reste au comptoir ; congé et départ les retirent', async () => {
  const g = await club(); const s = g.state; assert.ok(g.hire('cleaner', 1, 'a').ok); assert.ok(g.hire('cashier', 1, 'b').ok); const vus = new Map(); let retires = 0;
  const people3d = { createPerson: (id) => ({ id }), updatePerson: (m, v) => vus.set(m.id, v), disposePerson: () => { retires += 1; } }; const e = createStaff({ add() {} }, { people3d }); const [a, c] = s.equipe.gens; const avance = (n) => { for (let i = 0; i < n; i += 1) e.update(s, 0.1); };
  avance(5); const attente = e.at[a.id]; const it = s.items.find((i) => i.def === 'bench' && !i.stored); a.tache = { item: it.id, fin: s.t + 200 }; s.phase = 'open'; avance(400); const but = accessPoint(DEFS[it.def], it.x, it.z, it.rot); assert.ok(Math.hypot(e.at[a.id].x - but.x, e.at[a.id].z - but.z) < 0.06, JSON.stringify([e.at[a.id], but]));
  assert.ok([...vus.values()].some((v) => v.pose === 'comptoir')); s.phase = 'closed'; avance(400); assert.deepEqual(e.at[a.id], attente, 'rideau baissé : il retourne attendre'); assert.equal(e.at[c.id].x, 3.03);
  c.conge = true; avance(1); assert.equal(retires, 1); assert.equal(e.at[c.id], undefined); g.letGo(a.id); avance(1); assert.equal(retires, 2); assert.deepEqual(e.at, {});
});
