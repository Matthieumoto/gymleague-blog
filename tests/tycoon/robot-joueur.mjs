// Robot joueur en première personne (aide de test, pas un test) : il ne se déplace que par game.stepPlayer, le long des chemins
// de game.playerPath, à la vitesse de marche (1,5 m/s réels), et fait avancer le temps par game.advance à petits pas réels.
// Il ne lit que ce que voit le joueur : game.signals() (appel, décisions, comptoir, rideau), les points d'action disponibles
// (game.interactions()) et l'objectif. Il agit par game.interactAt depuis l'endroit où il se tient : comptoir depuis le passage,
// téléphone et PC depuis le bureau, décisions après avoir rejoint le client, rideau en façade quand plus personne n'est attendu. Les écrans (PC, comptoir, appel) gèlent le temps :
// le robot y joue d'un coup, sans faire avancer l'horloge. Chaque pas vérifie aussi que chaque pensée émise est dans le flux.
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';

export const DT = 0.1;              // s réelles par pas
const MAX_TICKS = 120000;           // garde-fou : environ 3 h 20 réelles de partie
const ARRIVE = 1e-6;

export async function creerRobot(g) {
  const { CFG } = await S('data/config.js'); const { circleHitsBox, PLAYER_ACCESS, roomAt } = await S('sim/geometry.js');
  const { hotspotOf } = await S('data/hotspots.js'); const { actionTarget } = await S('sim/reach.js');
  const P = CFG.player; const access = (id) => PLAYER_ACCESS.find((a) => a.id === id);
  const r = {
    g, pos: { x: g.spawn().x, z: g.spawn().z }, ticks: 0, walked: 0, maxStep: 0, lastSeq: 0,
    journal: [], thoughts: 0, decisions: [], served: [], calls: [], counterRooms: new Set(), speedsDuringDecision: new Set(),
  };
  const eye = () => ({ x: r.pos.x, y: P.eyeHeight, z: r.pos.z });
  const note = (quoi, extra = {}) => r.journal.push({ quoi, day: g.state.day, t: Math.round(g.state.t), ...extra });

  // Pensées : chaque ThoughtCreated drainé doit figurer, dans l'ordre, dans le flux game.thoughtsSince(curseur).
  function verifierPensees() {
    const ev = g.events().filter((e) => e.type === 'ThoughtCreated');
    if (!ev.length) return;
    const feed = g.thoughtsSince(r.lastSeq);
    assert.equal(feed.length, ev.length, `pensées du flux (${feed.length}) et émises (${ev.length}) au pas ${r.ticks}`);
    feed.forEach((th, i) => assert.deepEqual([th.personId, th.visitId, th.cause], [ev[i].person, ev[i].visit, ev[i].cause], 'pensée du flux'));
    assert.ok(feed.every((th) => typeof th.text === 'string' && th.text.length > 0 && th.name));
    r.lastSeq = feed.at(-1).seq; r.thoughts += feed.length;
  }
  // Un pas réel : l'horloge avance (sauf écran ouvert), le robot marche s'il a un chemin.
  function tick(path = null) {
    r.ticks += 1;
    if (r.ticks > MAX_TICKS) throw new Error(`robot : partie trop longue (${JSON.stringify(r.journal.slice(-5))})`);
    if (g.decisionPending) r.speedsDuringDecision.add(g.effectiveSpeed);
    g.advance(DT);
    if (path?.length) marcher(path, P.walkSpeed * DT);
    verifierPensees();
  }
  function marcher(path, budget) {
    let left = budget;
    while (left > ARRIVE && path.length) {
      const q = path[0]; const d = Math.hypot(q.x - r.pos.x, q.z - r.pos.z);
      if (d < ARRIVE) { path.shift(); continue; }
      const k = Math.min(1, left / d);
      const next = g.stepPlayer(r.pos, { x: (q.x - r.pos.x) * k, z: (q.z - r.pos.z) * k });
      const moved = Math.hypot(next.x - r.pos.x, next.z - r.pos.z);
      assert.ok(moved > ARRIVE, `robot bloqué en (${r.pos.x.toFixed(2)}, ${r.pos.z.toFixed(2)}) vers (${q.x}, ${q.z})`);
      r.pos = { x: next.x, z: next.z }; left -= moved; r.walked += moved;
      if (Math.hypot(q.x - r.pos.x, q.z - r.pos.z) < 1e-4) path.shift();
    }
    const step = budget - left;
    r.maxStep = Math.max(r.maxStep, step);
    assert.ok(!g.playerSolids().some((b) => circleHitsBox(r.pos, P.radius - 1e-6, b)), 'le robot ne traverse rien');
  }
  // Marche jusqu'au point (chemin lissé de la façade), le temps tourne pendant ce temps.
  function allerA(goal) {
    const path = g.playerPath(r.pos, goal);
    assert.ok(path, `chemin vers (${goal.x}, ${goal.z}) depuis (${r.pos.x.toFixed(2)}, ${r.pos.z.toFixed(2)})`);
    const p = path.map((q) => ({ ...q }));
    while (p.length) tick(p);
  }
  // E sur une cible depuis la position courante ; échec bruyant si la façade refuse.
  function e(id, attendu) {
    const res = g.interactAt(id, r.pos);
    assert.equal(res.ok, true, `interactAt(${id}) depuis (${r.pos.x.toFixed(2)}, ${r.pos.z.toFixed(2)}) : ${res.code ?? ''} ${res.message ?? ''}`);
    if (attendu) assert.equal(res.open, attendu, `interactAt(${id}) ouvre ${attendu}`);
    return res;
  }

  // --- Gestes du joueur -----------------------------------------------------------------------
  function decider(sig) {
    allerA({ x: sig.x, z: sig.z });
    const v = g.state.visitors[sig.id];
    if (!v || v.state !== 'wait_decision') { note('decision_partie', { id: sig.id }); return; }
    const res = e(sig.id, 'decision');
    const vue = g.decisionView(res.id);
    const choix = vue.choices.some((c) => c.id === 'rotate') ? 'rotate' : 'wait';
    assert.equal(g.intervene(res.id, choix).ok, true);
    r.decisions.push({ id: res.id, name: vue.name, choix, secondsLeft: vue.secondsLeft });
    note('decision', { id: res.id, choix });
  }
  // Vendre quand la personne peut signer (premier soir, ou retour d'un essai), sinon la faire essayer, sinon la laisser partir.
  const OFFRES = Object.freeze({ direct: 'sell', sign: 'sell', try_first: 'trial' });
  function servir() {
    allerA(access('counter'));
    r.counterRooms.add(roomAt(r.pos));
    for (const sig of g.signals().filter((s) => s.kind === 'counter')) {
      const res = e(sig.id, 'counter');
      const info = g.counterInfo(res.id);
      const type = OFFRES[info.offer]; const action = type === 'sell' && info.wouldSign ? { type, payment: 'card' } : info.trialPossible ? { type: 'trial' } : { type: 'dismiss' };
      if (info.offer === 'try_first') assert.ok(info.line && !info.wouldSign, `${sig.name} demande à essayer`);
      if (info.offer === 'sign') assert.equal(info.line, info.reason.text, `${sig.name} dit pourquoi il signe`);
      let out = g.serve(res.id, action);
      if (!out.ok && out.declined) out = g.serve(res.id, { type: 'sell', payment: 'cash', givenCents: info.formula.priceCents, changeCents: 0 });
      if (!out.ok && out.refused) out = g.serve(res.id, info.trialPossible ? { type: 'trial' } : { type: 'dismiss' });
      assert.equal(out.ok, true, `service de ${sig.name} : ${out.message ?? ''}`);
      r.served.push({ day: g.state.day, name: sig.name, type: action.type, returning: sig.returning });
    }
  }
  function decrocher() {
    allerA(access('pc'));
    assert.equal(g.canPickUpPhone(r.pos), true, 'T décroche depuis le bureau');
    const res = e('phone', 'call');
    const vue = g.callView(g.state.calls.find((c) => c.id === res.id));
    assert.equal(g.answerCall(res.id, vue.answers[0].id).ok, true);
    r.calls.push(vue.callId); note('appel', { callId: vue.callId });
  }
  function auPc(fn) { allerA(access('pc')); e('pc', 'pc'); return fn(); }
  // Point d'action (fuite, ticket) : on marche vers son point d'appui, ou sous le point visé s'il n'en a pas.
  function agir(id) {
    const t = actionTarget(g.state, id);
    const stand = hotspotOf(id)?.stand ?? { x: t.point.x, z: t.point.z };
    allerA(stand);
    e(id); note('action', { id });
  }

  // Avis visé par la mission, comme l'écran Avis : le plus récent à qui il a manqué quelque chose (ui/pc/apps/reviews.js, goalOf).
  function avisVise() { const l = g.state.reviews.filter((x) => x.visitId).reverse(); return l.find((x) => x.need && x.cause !== 'OK') ?? l[0] ?? null; }
  // Q08 : inviter la personne, puis comparer son dernier retour. Un essai raté (poste pris à la pointe) se propose à nouveau.
  function mission8() {
    const s = g.state; const enAttente = (id) => [...(s.callbacks ?? []), ...(s.schedule ?? []).map((a) => a.callback)].some((c) => c?.retryOf === id);
    r.invite ??= avisVise(); if (!r.invite) return null;
    const retour = Object.values(s.visits).findLast((v) => v.retryOf === r.invite.visitId);
    if (retour && !retour.closed) return null;
    if (retour && retour.id !== r.compare) return () => auPc(() => { r.compare = retour.id; r.comparison = g.compare(r.invite.id); note('comparaison', { mieux: r.comparison.comparison?.improved }); });
    return enAttente(r.invite.visitId) ? null : () => auPc(() => { assert.equal(g.proposeTrial(r.invite.id).ok, true); note('essai offert'); });
  }

  // --- Ce que le joueur ferait maintenant (null : rien, on attend au comptoir) ---------------------------------
  function prochainGeste() {
    const s = g.state; const sig = g.signals();
    const call = sig.find((x) => x.kind === 'call'); const dec = sig.find((x) => x.kind === 'decision');
    const review = avisVise(); const inv = (def) => s.inventory.find((x) => x.def === def);
    if (dec) return () => decider(dec);
    if (sig.some((x) => x.kind === 'counter')) return servir;
    const leak = g.interactions().find((a) => a.id.startsWith('leak_'));
    if (leak) return () => agir(leak.id);
    if (call) return decrocher;
    if (sig.some((x) => x.kind === 'curtain')) return () => agir('curtain_down');
    if (s.phase === 'closed' && !s.closedDays.includes(s.day)) return () => auPc(() => { assert.equal(g.closeCash().ok, true); r.closeCash ??= { cents: s.cashCents, sales: Object.values(s.contracts).filter((c) => c.startDay === 1).length, cashCheck: g.cashCheck() }; note('cloture'); });
    if (g.interactions().some((a) => a.id === 'ticket')) return () => agir('ticket');
    if (s.day >= 2 && review && !review.read) return () => auPc(() => g.readReview(review.id));
    if (s.day >= 2 && s.quests.active.includes('Q07') && !s.items.some((x) => x.def === 'treadmill') && !inv('treadmill')) return () => auPc(() => assert.equal(g.buy('treadmill_refurb').ok, true));
    if (inv('treadmill')) return () => auPc(() => assert.equal(g.place({ uid: inv('treadmill').uid, x: 9, z: 2.5, rot: 0, player: r.pos }).ok, true));
    const invitation = s.quests.active.includes('Q08') ? mission8() : null; if (invitation) return invitation;
    if (s.phase === 'closed' && s.closedDays.includes(s.day)) return () => auPc(() => assert.equal(g.nextDay().ok, true));
    return null;
  }
  // Joue jusqu'à ce que fin() soit vrai : un geste à la fois, sinon attente au comptoir (le temps tourne).
  r.jouer = (fin) => {
    while (!fin(g.state)) {
      const geste = prochainGeste();
      if (geste) { geste(); continue; }
      if (Math.hypot(r.pos.x - access('counter').x, r.pos.z - access('counter').z) > 0.05) allerA(access('counter'));
      else tick();
    }
    return r;
  };
  r.eye = eye;
  return r;
}
