// Aides communes aux tests de la simulation Gym Tycoon.
export const S = (p) => import(new URL(`../../static/jeux/gym-tycoon/js/${p}`, import.meta.url).href);
// Une sauvegarde sous sa forme entière, pour lire ses fiches, visites, contrats et écritures (elle s'écrit serrée : sim/pack.js).
const { unpackState } = await S('sim/pack.js');
export const lire = (json) => unpackState(JSON.parse(json));

// Ménage de la salle abandonnée (étapes « sheets » et « room » de Q01), zone par zone, par la vraie commande : sur un état, ou par la façade.
export async function salleNettoyee(state) {
  const { zonesLeft, cleanZone } = await S('sim/cleaning.js');
  for (const z of zonesLeft(state)) { const r = cleanZone(state, z.id, 100); if (!r.ok || !r.done) throw new Error(`ménage ${z.id} : ${r.message}`); }
  return state;
}
export function menage(g) {
  for (const z of g.renov().zones.filter((x) => x.percent < 100)) { const r = g.cleanZone(z.id, 100); if (!r.ok || !r.done) throw new Error(`ménage ${z.id} : ${r.message}`); }
  return g;
}

// Première soirée : achats guidés, pose, ouverture, puis une politique de caisse donnée.
// onSync(state, moment) : appelé après chaque seconde de jeu ('pas') et chaque décision au comptoir ('comptoir') : synchronisations possibles.
// flags : drapeaux de la partie posés avant l'ouverture (par exemple { fpWalk: true }), aucun par défaut.
export async function firstEvening({ sellTo = ['nora', 'malik', 'lucie', 'sami'], placement, onSync = null, flags = {} } = {}) {
  const st = await S('sim/state.js'); const day = await S('sim/day.js'); const ctr = await S('sim/counter.js'); const vis = await S('sim/visits.js');
  vis.resetPathCache?.();
  const state = st.createState({ seed: 1812 });
  Object.assign(state.flags, flags);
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
    day.tick(state, 1); onSync?.(state, 'pas');
    for (const v of vis.visitorsAtCounter(state)) {
      const key = `${v.id}:${v.state}`;
      if (served.includes(key)) continue;
      served.push(key);
      if (v.state === 'counter_return') { ctr.serve(state, v.id, sellTo.includes(v.personId) ? { type: 'sell', payment: 'card' } : { type: 'dismiss' }); onSync?.(state, 'comptoir'); continue; }
      // Les personnes à qui on ne vend pas sont invitées à essayer : elles entrent (consommables) sans signer à l'arrivée.
      if (sellTo.includes(v.personId)) ctr.serve(state, v.id, { type: 'sell', payment: 'card' });
      else ctr.serve(state, v.id, { type: 'trial' });
      onSync?.(state, 'comptoir');
    }
  }
  return { state, day, ctr, st };
}

// Pose de la première soirée (banc, haltères, casiers, WC), partagée par l'intro jouée et la donnée de test.
export const POSE_SOIREE = Object.freeze([['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]]);

// Donnée de test : l'état juste après Q03 (18 h 00, caisse 235 €), construit par l'API de la simulation sans jouer l'intro.
// Les conditions de Q01 à Q03 sont posées dans l'état, puis le moteur de quêtes les reconnaît d'office et démarre l'horloge.
export async function etatApresQ03({ seed = 1812, dev = true } = {}) {
  const { Game } = await S('game.js'); const st = await S('sim/state.js'); const q = await S('sim/quests.js'); const vis = await S('sim/visits.js');
  vis.resetPathCache?.();
  const doit = (r, quoi) => { if (!r?.ok) throw new Error(`etatApresQ03, ${quoi} : ${r?.message ?? ''}`); return r; };
  const state = await salleNettoyee(st.createState({ seed }));
  const F = state.quests.flags;
  Object.assign(F, { curtain: true, power: true, chassisOut: true, tutorialShop: 'all' });
  for (const o of ['bench_kit', 'lot_force', 'lockers_mod', 'wc_kit']) doit(st.buyOffer(state, o), `achat ${o}`);
  doit(st.placeItem(state, { itemId: 'i1', x: 3, z: 5, rot: 0 }), 'pose du banc');
  for (const [def, x, z, rot] of POSE_SOIREE) doit(st.placeItem(state, { uid: state.inventory.find((i) => i.def === def).uid, x, z, rot }), `pose ${def}`);
  Object.assign(state.items.find((i) => i.def === 'wc'), { water: true, dirt: 0.05 });   // eau ouverte, cuvette et lavabo nettoyés
  Object.assign(F, { water: true, cleanWc: true, cleanSink: true, painted: true, named: true, hours: true });
  state.paint = { color: '#ff6a13', name: 'Les Forges' }; state.clubName = 'Les Forges';
  q.initQuests(state);
  const call = state.calls.find((c) => c.callId === 'marc_intro');
  doit(q.answerCall(state, call.id, 'equipped'), 'appel de Marc');
  const g = new Game(state, { dev });
  const attendu = { cash: 23500, t: 18 * 3600, quete: 'Q04' };
  if (state.cashCents !== attendu.cash || state.t !== attendu.t || state.quests.active[0] !== attendu.quete) throw new Error(`etatApresQ03 incohérent : ${JSON.stringify({ cash: state.cashCents, t: state.t, active: state.quests.active })}`);
  return g;
}

// Club neuf équipé par la façade (kit, lot Force, casiers, WC posés), prêt pour devSkipTo. Même graine, même partie.
export async function clubEquipe({ seed = 5 } = {}) {
  const { Game } = await S('game.js'); const vis = await S('sim/visits.js');
  vis.resetPathCache?.();
  const doit = (r, quoi) => { if (!r?.ok) throw new Error(`clubEquipe, ${quoi} : ${r?.message ?? ''}`); return r; };
  const g = Game.fresh({ seed, dev: true });
  g.state.quests.flags.tutorialShop = 'all';
  for (const o of ['bench_kit', 'lot_force', 'lockers_mod', 'wc_kit']) doit(g.buy(o, `r_${o}`), `achat ${o}`);
  g.interact('trolley');
  doit(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'pose du banc');
  for (const [def, x, z, rot] of POSE_SOIREE) doit(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }), `pose ${def}`);
  return g;
}

// Partie neuve menée par ses vraies commandes jusqu'à l'ouverture (Q01 à Q03, 18 h, 235 €) : aucun drapeau posé à la main.
export function ouvrirParFacade(g) {
  const doit = (r, quoi) => { if (!r?.ok) throw new Error(`ouverture, ${quoi} : ${r?.message ?? ''}`); };
  for (const id of ['curtain', 'breaker']) doit(g.interact(id), id);
  for (const c of g.state.calls.filter((x) => x.status === 'ringing')) g.answerCall(c.id, g.callView(c).answers[0].id);
  menage(g); doit(g.interact('trolley'), 'chariot'); doit(g.buy('bench_kit'), 'kit'); doit(g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }), 'banc');
  for (const o of ['lot_force', 'lockers_mod', 'wc_kit']) doit(g.buy(o), o);
  for (const [def, x, z, rot] of POSE_SOIREE) doit(g.place({ uid: g.state.inventory.find((i) => i.def === def).uid, x, z, rot }), def);
  for (const id of ['water', 'clean_wc', 'clean_sink']) doit(g.interact(id), id);
  doit(g.paint('#ff6a13', 'Les Forges'), 'peinture'); doit(g.interact('hours'), 'horaires'); return g;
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
