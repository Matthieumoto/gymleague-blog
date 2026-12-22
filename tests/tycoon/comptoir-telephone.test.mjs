// J1b, le comptoir et le téléphone comme lieux (D4, D5) : on ne sert que depuis l'arrière du comptoir (pièce « passage ») ;
// un client qui arrive au comptoir sonne la clochette (déduite des signaux, une fois par arrivée, sans évènement sauvegardé) ;
// le téléphone fixe
// est posé sur le bureau du bureau, on le décroche avec E en le visant ou avec T depuis le bureau (ou à moins de 2,5 m).
import test from 'node:test';
import assert from 'node:assert/strict';
import { S, etatApresQ03 } from './helpers.mjs';

const G = async () => (await S('game.js')).Game;
const geo = () => S('sim/geometry.js');
const EYE = 1.65;
const WRONG_SIDE = Object.freeze({ ok: false, code: 'wrong_side', message: 'Passe derrière le comptoir pour servir.' });
const toward = (eye, p) => { const dx = p.x - eye.x; const dy = p.y - eye.y; const dz = p.z - eye.z; const d = Math.hypot(dx, dy, dz); return { x: dx / d, y: dy / d, z: dz / d }; };
const centre = (b) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 });

// Avance la soirée jusqu'à ce qu'un client attende au comptoir (arrivé à sa place).
function jusquauComptoir(g, max = 6 * 3600) {
  for (let i = 0; i < max; i += 1) {
    g.advance(1 / 6);
    const v = g.atCounter().find((x) => x.state === 'counter_wait');
    if (v) return v;
  }
  return null;
}

test('roomAt : pièce du personnel où se tient le joueur (passage, bureau, réserve), null dans la salle', async () => {
  const { roomAt } = await geo();
  assert.equal(roomAt({ x: 2.75, z: 2.4 }), 'passage');
  assert.equal(roomAt({ x: 1, z: 1 }), 'office');
  assert.equal(roomAt({ x: 1, z: 3 }), 'reserve');
  assert.equal(roomAt({ x: 6, z: 5 }), null);
  assert.equal(roomAt({ x: 3.6, z: 3.7 }), null, 'portillon : pas encore derrière le comptoir');
  assert.equal(roomAt(null), null); assert.equal(roomAt({ x: Number.NaN, z: 3 }), null);
  const g = await etatApresQ03();
  assert.equal(g.roomAt({ x: 1, z: 1 }), 'office', 'la façade relaie roomAt');
});

test('comptoir : refusé côté salle (« wrong_side »), ouvert depuis le passage, trop loin reste « too_far »', async () => {
  const g = await etatApresQ03();
  assert.deepEqual(g.interactAt('counter', { x: 4.6, z: 2.4 }), WRONG_SIDE);
  assert.deepEqual(g.interactAt('counter', { x: 2.75, z: 2.4 }), { ok: true, message: '', open: 'counter' });
  assert.equal(g.interactAt('counter', { x: 9, z: 8 }).code, 'too_far');
  assert.equal(g.interactAt('counter', { x: 3.6, z: 3.7 }).open, 'counter', 'dans le portillon : côté personnel (J1B-3)');
});

// J1B-3 : le portillon du personnel (dans l'alignement du comptoir) compte comme côté personnel pour servir.
test('portillon du personnel : côté personnel (behindCounterAt), le comptoir s’y sert ; un pas devant, côté salle', async () => {
  const { behindCounterAt, OPENINGS } = await geo();
  const gate = OPENINGS.find((o) => o.id === 'staff_gate');
  assert.equal(behindCounterAt({ x: 2.75, z: 2.4 }), true, 'passage');
  assert.equal(behindCounterAt({ x: 3.6, z: 3.5 }), true, 'dans le portillon, collé au comptoir');
  assert.equal(behindCounterAt({ x: 3.8, z: 3.7 }), true);
  assert.equal(behindCounterAt({ x: gate.x1, z: gate.z0 }), true, 'bord du portillon');
  assert.equal(behindCounterAt({ x: 4.4, z: 3.7 }), false, 'devant le portillon : salle');
  assert.equal(behindCounterAt({ x: 4.6, z: 2.4 }), false, 'devant le comptoir : salle');
  assert.equal(behindCounterAt({ x: 1, z: 1 }), false, 'bureau');
  assert.equal(behindCounterAt({ x: 3.6, z: 4.6 }), false, 'derrière le mur du fond de l’aile : salle');
  assert.equal(behindCounterAt(null), false); assert.equal(behindCounterAt({ x: Number.NaN, z: 1.8 }), false);
  const g = await etatApresQ03();
  assert.equal(g.behindCounter({ x: 3.6, z: 3.5 }), true, 'la façade relaie behindCounterAt');
  assert.deepEqual(g.interactAt('counter', { x: 3.6, z: 3.5 }), { ok: true, message: '', open: 'counter' }, 'servi depuis le portillon');
  assert.deepEqual(g.interactAt('counter', { x: 4.4, z: 3.7 }), WRONG_SIDE, 'un pas devant : côté salle');
});

test('client qui attend au comptoir : visé depuis le passage, il ouvre le comptoir ; côté salle, « wrong_side »', async () => {
  const g = await etatApresQ03(); const { PLAYER_ACCESS } = await geo();
  const v = jusquauComptoir(g);
  assert.ok(v, 'un client attend au comptoir');
  const passage = PLAYER_ACCESS.find((a) => a.id === 'counter');
  assert.deepEqual(g.interactAt(v.id, passage), { ok: true, message: '', open: 'counter', id: v.id });
  assert.deepEqual(g.interactAt(v.id, { x: v.x, z: Math.max(0.35, v.z - 0.6) }), WRONG_SIDE);
  const ailleurs = { id: 'v900', personId: v.personId, x: 6, z: 3, state: 'approach' };
  g.state.visitors.v900 = ailleurs;
  assert.deepEqual(g.interactAt('v900', { x: 6, z: 1.5 }), { ok: true, message: '', open: 'person', id: 'v900' }, 'un client ailleurs ouvre sa fiche');
  delete g.state.visitors.v900;
});

test('clochette : une seule par arrivée (première venue, puis retour pour s’inscrire), déduite des signaux du comptoir', async () => {
  const g = await etatApresQ03();
  const { cueSnapshot, cuesBetween } = await S('fp/cues.js');
  const sonneries = [];
  let avant = null;
  for (let i = 0; i < 40000 && g.state.phase !== 'closed'; i += 1) {
    g.advance(1 / 6);
    const comptoir = g.signals().filter((x) => x.kind === 'counter');
    const releve = cueSnapshot({ counterIds: comptoir.map((x) => x.id) });
    for (const c of cuesBetween(avant, releve)) {
      if (c.cue !== 'bell') continue;
      const v = g.state.visits[c.id];
      const signal = comptoir.find((x) => x.id === c.id);
      assert.ok(['counter_wait', 'counter_return'].includes(v.state), `${c.id} est au comptoir quand la clochette sonne`);
      assert.equal(signal.returning, v.state === 'counter_return');
      sonneries.push({ visit: c.id, returning: signal.returning, t: g.state.t });
      g.serve(v.id, signal.returning ? { type: 'sell', payment: 'card' } : { type: 'trial' });   // on sert dès la clochette
    }
    avant = cueSnapshot({ counterIds: g.signals().filter((x) => x.kind === 'counter').map((x) => x.id) });
  }
  assert.ok(sonneries.length >= 4, `${sonneries.length} sonneries`);
  for (const v of Object.values(g.state.visits)) {
    const premiere = sonneries.filter((e) => e.visit === v.id && !e.returning);
    const retour = sonneries.filter((e) => e.visit === v.id && e.returning);
    const arrivee = v.timeline.find((x) => x.ev === 'counter');
    assert.equal(premiere.length, arrivee ? 1 : 0, `${v.personId} : une clochette à la première arrivée`);
    if (arrivee) assert.equal(premiere[0].t, arrivee.t, 'au moment même où il prend place');
    assert.equal(retour.length, v.timeline.some((x) => x.ev === 'to_counter') ? 1 : 0, `${v.personId} : une clochette au retour`);
  }
  assert.ok(sonneries.some((e) => e.returning), 'au moins un client revient s’inscrire après l’essai');
  assert.equal(g.state.eventsLog.filter((e) => e.type === 'CounterArrived').length, 0, 'aucun évènement de clochette dans le journal sauvegardé');
});

// D11 : J1b n'ajoute rien aux données sauvegardées. Même graine, même déroulé qu'avant J1b : compteur d'évènements (eventSeq,
// qui numérote aussi les pensées et choisit le texte des avis) et journal (eventsLog) identiques, caisse comprise.
// Jour 1 (ligne « jour: 2 ») : inchangé depuis. Jours suivants : valeurs refaites avec les soirées de 17 h 30 à 19 h 30 et « on essaie
// d'abord, on signe après » (arrivées déplacées, essai puis retour au comptoir, raison dite en partant).
test('déterminisme : graine 1812, 4 journées, eventSeq et journal d’évènements figés, premier soir identique à avant J1b', async () => {
  const { Game, devFastForward } = await S('game.js'); const vis = await S('sim/visits.js');
  vis.resetPathCache?.();
  const g = Game.fresh({ seed: 1812, dev: true });
  const vu = [];
  for (let jour = 2; jour <= 5; jour += 1) {
    devFastForward(g.state, jour);
    vu.push({ jour: g.state.day, seq: g.state.eventSeq, journal: g.state.eventsLog.length, caisse: g.state.cashCents });
  }
  assert.deepEqual(vu, [
    { jour: 2, seq: 53, journal: 52, caisse: 75100 },
    { jour: 3, seq: 118, journal: 117, caisse: 73300 },
    { jour: 4, seq: 175, journal: 174, caisse: 71500 },
    { jour: 5, seq: 236, journal: 235, caisse: 69750 },
  ]);
  assert.equal(g.state.eventsLog.some((e) => e.type === 'CounterArrived'), false);
});

test('PHONE : téléphone fixe posé sur le bureau, à droite du PC, sans toucher au PC ni à l’accès du joueur', async () => {
  const { PHONE, PC, FURNITURE, ROOMS, PLAYER_ACCESS, playerGrid, reachableCells, cellReached, PLAYER_SPAWN } = await geo();
  const desk = FURNITURE.find((f) => f.id === 'desk'); const office = ROOMS.find((r) => r.id === 'office');
  assert.equal(PHONE.id, 'phone');
  assert.equal(PHONE.y0, desk.y1, 'posé sur le plateau');
  assert.ok(PHONE.x0 >= desk.x0 && PHONE.x1 <= desk.x1 && PHONE.z0 >= desk.z0 && PHONE.z1 <= desk.z1, 'sur le bureau');
  assert.ok(PHONE.x0 >= office.x0 && PHONE.x1 <= office.x1 && PHONE.z0 >= office.z0 && PHONE.z1 <= office.z1, 'dans le bureau');
  assert.ok(PHONE.x0 >= PC.x1, 'à droite du PC, sans le recouvrir');
  assert.ok(PHONE.y1 - PHONE.y0 < 0.2, 'un combiné bas');
  const seen = reachableCells(playerGrid([]), PLAYER_SPAWN);
  for (const a of PLAYER_ACCESS) assert.equal(cellReached(seen, a), true, `${a.id} toujours atteint`);
  const g = await etatApresQ03();
  assert.equal(g.plan().phone, PHONE, 'le plan de la façade donne le téléphone');
});

test('visée : le téléphone est une cible depuis le PC ; il ne cache pas le PC', async () => {
  const { aimAt, findTarget } = await S('sim/reach.js'); const { PHONE, PC, PLAYER_ACCESS } = await geo();
  const g = await etatApresQ03();
  const stand = PLAYER_ACCESS.find((a) => a.id === 'pc'); const eye = { x: stand.x, y: EYE, z: stand.z };
  const phone = aimAt(g.state, eye, toward(eye, centre(PHONE)));
  assert.deepEqual([phone?.id, phone?.kind, phone?.label], ['phone', 'phone', 'Téléphone du bureau']);
  assert.equal(aimAt(g.state, eye, toward(eye, centre(PC))).id, 'pc');
  assert.ok(findTarget(g.state, 'phone'));
});

test('interactAt(« phone ») : décroche l’appel qui sonne (open « call »), sinon « Le téléphone ne sonne pas. »', async () => {
  const g = await etatApresQ03(); const { PLAYER_ACCESS } = await geo(); const { ring } = await S('sim/quests.js');
  const stand = PLAYER_ACCESS.find((a) => a.id === 'pc');
  assert.deepEqual(g.interactAt('phone', stand), { ok: false, code: 'silent', message: 'Le téléphone ne sonne pas.' });
  assert.equal(g.interactAt('phone', { x: 9, z: 8 }).code, 'too_far');
  const c = ring(g.state, 'marc_axial');
  assert.deepEqual(g.interactAt('phone', stand), { ok: true, message: '', open: 'call', id: c.id });
  assert.equal(g.ringing().id, c.id, 'décrocher ouvre l’appel ; la réponse reste au dialogue');
});

test('touche T : canPickUpPhone depuis le bureau ou à moins de 2,5 m ; pickUpPhone ouvre l’appel ou dit où il sonne', async () => {
  const g = await etatApresQ03(); const { ring } = await S('sim/quests.js'); const { CFG } = await S('data/config.js');
  assert.equal(CFG.phoneReach, 2.5);
  assert.equal(g.canPickUpPhone({ x: 0.4, z: 2.4 }), true, 'dans le bureau');
  assert.equal(g.canPickUpPhone({ x: 2.6, z: 3.2 }), true, 'dans le passage, à moins de 2,5 m');
  assert.equal(g.canPickUpPhone({ x: 3.9, z: 3.9 }), false, 'au fond du passage, trop loin');
  assert.equal(g.canPickUpPhone({ x: 6, z: 1 }), false, 'dans la salle');
  assert.equal(g.canPickUpPhone(null), false); assert.equal(g.canPickUpPhone({ x: 1, z: Number.NaN }), false);
  assert.deepEqual(g.pickUpPhone({ x: 0.4, z: 2.4 }), { ok: false, code: 'silent', message: 'Le téléphone ne sonne pas.' });
  const c = ring(g.state, 'marc_axial');
  assert.deepEqual(g.pickUpPhone({ x: 6, z: 1 }), { ok: false, code: 'not_here', message: 'Le téléphone sonne au bureau.' });
  assert.deepEqual(g.pickUpPhone({ x: 0.4, z: 2.4 }), { ok: true, message: '', open: 'call', id: c.id });
  assert.equal(g.pickUpPhone(undefined).code, 'bad_position');
});

test('Q01 : l’objectif envoie au téléphone du bureau', async () => {
  const { QUEST_BY_ID } = await S('sim/quests.js');
  assert.match(QUEST_BY_ID.Q01.steps.find((s) => s.id === 'call').text, /bureau/);
});
