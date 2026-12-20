// Aides communes aux tests de la simulation Gym Tycoon.
export const S = (p) => import(new URL(`../../static/jeux/gym-tycoon/js/${p}`, import.meta.url).href);

// Première soirée : achats guidés, pose, ouverture, puis une politique de caisse donnée.
export async function firstEvening({ sellTo = ['nora', 'malik', 'lucie', 'sami'], placement } = {}) {
  const st = await S('sim/state.js'); const day = await S('sim/day.js'); const ctr = await S('sim/counter.js'); const vis = await S('sim/visits.js');
  vis.resetPathCache?.();
  const state = st.createState({ seed: 1812 });
  state.quests.flags.tutorialShop = 'all';
  const buy = (id) => { const r = st.buyOffer(state, id); if (!r.ok) throw new Error(`achat ${id} : ${r.message}`); };
  buy('bench_kit'); buy('lot_force'); buy('lockers_mod'); buy('wc_kit');
  const place = placement ?? [['bench', 3, 5, 0], ['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]];
  for (const [def, x, z, rot] of place) {
    const it = def === 'bench' ? state.items.find((i) => i.def === 'bench') : null;
    const inv = def === 'bench' ? null : state.inventory.find((i) => i.def === def);
    const r = st.placeItem(state, it ? { itemId: it.id, x, z, rot } : { uid: inv.uid, x, z, rot });
    if (!r.ok) throw new Error(`pose ${def} : ${r.message}`);
  }
  day.beginDay(state);
  const served = [];
  let guard = 0;
  while (state.phase !== 'closed' && guard++ < 20000) {
    day.tick(state, 1);
    for (const v of vis.visitorsAtCounter(state)) {
      const key = `${v.id}:${v.state}`;
      if (served.includes(key)) continue;
      served.push(key);
      if (v.state === 'counter_return') { ctr.serve(state, v.id, sellTo.includes(v.personId) ? { type: 'sell', payment: 'card' } : { type: 'dismiss' }); continue; }
      // Les personnes à qui on ne vend pas sont invitées à essayer : elles entrent (consommables) sans signer à l'arrivée.
      if (sellTo.includes(v.personId)) ctr.serve(state, v.id, { type: 'sell', payment: 'card' });
      else ctr.serve(state, v.id, { type: 'trial' });
    }
  }
  return { state, day, ctr, st };
}

// Scène isolée : un club équipé à la main, des personnes déjà abonnées (elles passent par le portique), arrivées à l'heure voulue.
let seq = 0;
export async function scene({ items = [], people = [], day = 2, guided = false } = {}) {
  const st = await S('sim/state.js'); const dayM = await S('sim/day.js'); const vis = await S('sim/visits.js'); const con = await S('sim/contracts.js'); const { DEFS } = await S('data/catalog.js'); const cfg = await S('data/config.js');
  vis.resetPathCache?.();
  const state = st.createState({ seed: 99 });
  state.flags.guided = guided; state.day = day; state.phase = 'open'; state.t = cfg.CFG.open.dayStart;
  state.dayStats[day] = { visits: 0, entered: 0, before_badge: 0, sales: 0, trials: 0 };
  state.items = items.map(([def, x, z, rot], i) => ({ id: `t${i + 1}`, def, stored: false, serviceable: true, x, z, rot, level: 1, wear: 0, dirt: 0.05, status: 'ok' }));
  for (const it of state.items) if (!DEFS[it.def]) throw new Error(`référence inconnue ${it.def}`);
  state.people = {}; state.schedule = [];
  const specs = people.map((sp, i) => { seq += 1; return { id: sp.id ?? `q${seq}`, name: sp.name ?? `Q${seq}`, limitMin: 60, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: false, ...sp }; });
  const visits = [];
  for (const sp of specs) {
    const p = vis.makePerson(sp); state.people[p.id] = p; con.signContract(state, p);
    state.schedule.push({ t: state.t + (sp.arriveIn ?? 0), personId: p.id });
  }
  state.schedule.sort((a, b) => a.t - b.t);
  return { state, day: dayM, vis, visits, run: (sec) => dayM.advanceSeconds(state, sec), visitOf: (id) => Object.values(state.visits).find((v) => v.personId === id) };
}
