// J1c : vues neuves du HUD (icônes SVG, barre chargée, carte d'objectif, heure et caisse, balise, effets). Faux DOM.
import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

const NB = '\u00a0';
async function dom(fn) { const env = installFakeDocument(); try { return await fn(env); } finally { env.restore(); } }
const o = (quest, step, index, count, title) => ({ quest, step, index, count, title, text: 'Texte.' });

test('icônes : SVG construites en code, décoratives, couleur du texte ; nom inconnu : rien', () => dom(async () => {
  const { icon, ICONS } = await S('fp/icons.js'); const { BEACONS } = await S('data/steps.js');
  const NS = 'http://www.w3.org/2000/svg';
  for (const name of Object.keys(ICONS)) {
    const n = icon(name); assert.equal(n.namespaceURI, NS, name); assert.equal(n.getAttribute('aria-hidden'), 'true');
    assert.ok(n.children.length > 0 && n.children.every((c) => c.namespaceURI === NS), `${name} : formes`);
    for (const c of n.children) for (const [k, v] of c.attrs) assert.ok(!/NaN|undefined/.test(v), `${name} ${k}`);
  }
  assert.equal(icon('inconnue'), null); assert.equal(icon('constructor'), null);
  for (const [id, b] of Object.entries(BEACONS)) assert.ok(Object.hasOwn(ICONS, b.icon), `balise ${id} : icône ${b.icon}`);
}));

test('barre chargée : un disque de chaque côté par étape, faits, en cours, à venir ; lisible par un lecteur d’écran', () => dom(async () => {
  const { createLoadBar } = await S('fp/loadbar.js');
  const b = createLoadBar(); assert.equal(b.el.hidden, true, 'aucune étape : pas de barre');
  b.set(1, 3, { fresh: 1 });
  const states = b.el.querySelectorAll('.plate').map((n) => n.dataset.state);
  assert.deepEqual(states, ['next', 'now', 'done', 'done', 'now', 'next'], 'symétrique, les premiers près du centre');
  assert.deepEqual(b.el.querySelectorAll('.plate').map((n) => n.dataset.new), ['false', 'false', 'true', 'true', 'false', 'false']);
  assert.equal(b.el.getAttribute('role'), 'img'); assert.equal(b.el.getAttribute('aria-label'), '1 étape sur 3 terminée');
  assert.equal(b.el.dataset.many, 'false'); assert.equal(b.el.querySelectorAll('.tip').length, 0, '« tip » est l’infobulle des machines'); b.set(6, 8); assert.equal(b.el.dataset.many, 'true'); assert.equal(b.el.getAttribute('aria-label'), '6 étapes sur 8 terminées');
}));

async function card(env) {
  const { createObjectiveCard, CARD } = await S('fp/objective-card.js');
  const el = env.doc.createElement('section'); const timers = fakeTimers(); const log = [];
  const c = createObjectiveCard({ el, timers, onStep: (x) => log.push(['step', x.step]), onQuest: (x) => log.push(['quest', x.title]) });
  return { c, el, timers, log, CARD, title: () => el.querySelector('.goal-title-text').textContent };
}

test('carte d’objectif : mission, étape, détail, rang ; journée libre sans barre', () => dom(async (env) => {
  const t = await card(env);
  t.c.update(o('Q01', 'breaker', 2, 3, 'Les clés'), { plan: { rooms: [] }, point: { x: 4, z: 0 } });
  assert.deepEqual([t.el.querySelector('.goal-mission').textContent, t.title(), t.el.querySelector('.goal-detail').textContent, t.el.querySelector('.goal-count').textContent],
    ['Les clés', 'Cherche de la lumière', 'Au tableau électrique, dans la salle.', 'Étape 2 sur 3']);
  assert.deepEqual(t.log, [], 'premier affichage : aucune fête');
  const j = await card(env); j.c.update(null);
  assert.deepEqual([j.title(), j.el.querySelector('.goal-foot').hidden, j.el.querySelector('.goal-mission').hidden], ['Journée libre', true, true]);
  const seule = await card(env); seule.c.update(o('Q04', 'nora', 1, 1, '18 h 12'));
  assert.equal(seule.el.querySelector('.goal-count').textContent, '', 'une seule étape : pas de compteur');
}));

test('carte d’objectif : étape finie → coche et disque, puis l’étape suivante', () => dom(async (env) => {
  const t = await card(env); const tick = t.el.querySelector('.goal-tick');
  t.c.update(o('Q01', 'curtain', 1, 3, 'Les clés')); t.c.update(o('Q01', 'breaker', 2, 3, 'Les clés'));
  assert.deepEqual([t.title(), tick.hidden, t.el.dataset.state, t.c.phase], ['Regarde s’ils sont partis', false, 'done', 'step']);
  assert.equal(t.el.querySelectorAll('.plate').filter((n) => n.dataset.new === 'true').length, 2);
  assert.deepEqual(t.log, [['step', 'curtain']]);
  t.c.update(o('Q01', 'breaker', 2, 3, 'Les clés')); assert.equal(t.title(), 'Regarde s’ils sont partis', 'tenue pendant la fête');
  t.timers.run(t.CARD.holdMs + 1);
  assert.deepEqual([t.title(), tick.hidden, t.c.phase], ['Cherche de la lumière', true, 'idle']);
}));

test('carte d’objectif : mission finie → grande barre, « Ensuite », puis la mission suivante ; coupée par un écran', () => dom(async (env) => {
  const t = await card(env);
  t.c.update(o('Q01', 'call', 3, 3, 'Les clés')); t.c.update(o('Q02', 'chassis', 1, 3, 'Le banc bleu'));
  assert.deepEqual([t.c.banner.hidden, t.el.dataset.out, t.c.banner.querySelector('.fp-done-name').textContent], [false, 'true', 'Les clés']);
  assert.match(t.c.banner.textContent, /Mission terminée/); assert.match(t.c.banner.textContent, /Ensuite : Le banc bleu/);
  assert.equal(t.c.banner.querySelectorAll('i').length, 10, 'cinq disques de chaque côté, un par étape');
  t.c.update(o('Q02', 'kit', 2, 3, 'Le banc bleu')); assert.equal(t.c.phase, 'quest', 'la mission prime sur l’étape');
  t.timers.run(t.CARD.outMs + 1); assert.equal(t.title(), 'Achète le kit du banc', 'la carte cachée porte déjà la suite');
  t.timers.run(t.CARD.bannerMs); assert.deepEqual([t.c.banner.hidden, t.el.dataset.out], [true, 'false']);
  t.c.update(o('Q03', 'lot', 1, 8, 'Ouvrir à l’heure')); assert.equal(t.c.banner.hidden, false);
  t.c.update(o('Q03', 'lot', 1, 8, 'Ouvrir à l’heure'), { hold: true }); assert.deepEqual([t.c.banner.hidden, t.el.dataset.out, t.title()], [true, 'false', 'Choisis ta spécialité']);
  t.c.update(null); assert.equal(t.c.banner.querySelector('.fp-done-next').hidden, true, 'dernière mission : pas de suite');
  t.c.dispose(); assert.equal(t.timers.size, 0);
}));

test('plusieurs missions d’un coup : seule la dernière finie se fête', async () => {
  const { objectiveChange } = await S('fp/steps.js');
  const c = objectiveChange(o('Q01', 'curtain', 1, 3, 'Les clés'), o('Q03', 'lockers', 2, 8, 'Ouvrir à l’heure'));
  assert.deepEqual([c.title, c.next, c.count], ['Le banc bleu', 'Ouvrir à l’heure', 3]);
});

test('heure et caisse : le montant paraît quand la caisse bouge, le chiffre défile, le solde final est exact', () => dom(async () => {
  const { createStatusView } = await S('fp/status.js'); const timers = fakeTimers();
  const v = createStatusView({ timers }); const cash = v.el.querySelector('.fp-cash');
  assert.equal(v.el.hidden, true);
  v.set({ clock: '17 h 30', cashCents: 60000, now: 0, day: 1, share: 0.25, stopped: false });
  assert.deepEqual([cash.textContent, v.amount.hidden, v.el.hidden], [`600,00${NB}€`, true, false], 'première valeur : sans montant');
  v.set({ cashCents: 42000, now: 100 });
  assert.deepEqual([v.amount.hidden, v.amount.textContent, v.amount.dataset.sign], [false, `−180,00${NB}€`, 'minus']);
  assert.equal(v.live.textContent, `180,00${NB}€ dépensés`);
  v.set({ cashCents: 42000, now: 300 }); const mi = cash.textContent; assert.notEqual(mi, `420,00${NB}€`); assert.notEqual(mi, `600,00${NB}€`);
  v.set({ cashCents: 46200, now: 350 }); assert.equal(v.amount.textContent, `−138,00${NB}€`, 'montants proches additionnés');
  v.set({ cashCents: 46200, now: 2000 }); assert.equal(cash.textContent, `462,00${NB}€`);
  timers.run(1900); assert.equal(v.amount.hidden, true);
  v.set({ cashCents: 50400, now: 5000 }); assert.deepEqual([v.amount.textContent, v.amount.dataset.sign], [`+42,00${NB}€`, 'plus']);
  v.dispose(); assert.equal(timers.size, 0);
  const fixe = createStatusView({ timers, still: () => true }); fixe.set({ cashCents: 1000, now: 0 }); fixe.set({ cashCents: 2000, now: 10 });
  assert.equal(fixe.el.querySelector('.fp-cash').textContent, `20,00${NB}€`, 'animations réduites : le chiffre ne défile pas');
}));

test('jour : « J2 », pause quand le temps est arrêté, lu en toutes lettres', () => dom(async () => {
  const { createStatusView } = await S('fp/status.js'); const v = createStatusView({ timers: fakeTimers() });
  v.set({ clock: '18 h 00', day: 2, share: 7, stopped: true });
  assert.match(v.el.textContent, /Temps arrêté, jour 2/); assert.equal(v.el.querySelector('.fp-day-pause').hidden, false); assert.equal(v.el.querySelector('.fp-day').dataset.share, '1', 'part bornée');
  v.set({ day: 2, share: 0.5, stopped: false }); assert.match(v.el.textContent, /Jour 2/); assert.equal(v.el.querySelector('.fp-day-pause').hidden, true);
}));

test('balise : nom et distance, rond seul de près, dans l’écran et hors des panneaux', () => dom(async () => {
  const { createBeaconView, beaconSpot, distanceText } = await S('fp/beacon.js'); const vp = { width: 1280, height: 720 };
  assert.equal(distanceText(4.6), `5${NB}m`); assert.equal(distanceText(0.2), `1${NB}m`);
  const size = { width: 200, height: 44 };
  assert.deepEqual(beaconSpot({ x: 640, y: 300 }, size, vp), { x: 640, y: 300, moved: false });
  const coin = beaconSpot({ x: -50, y: 10 }, size, vp); assert.ok(coin.x >= 100 && coin.y >= 44 && coin.moved);
  const carte = { x0: 20, x1: 388, y0: 20, y1: 180 };
  const libre = (q, r) => q.x + 100 <= r.x0 || q.x - 100 >= r.x1 || q.y <= r.y0 || q.y - 44 >= r.y1;
  const evite = beaconSpot({ x: 330, y: 60 }, size, vp, [carte]); assert.ok(libre(evite, carte) && evite.moved, 'hors de la carte');
  const sous = beaconSpot({ x: 150, y: 175 }, size, vp, [carte]); assert.ok(sous.y - 44 > carte.y1 && sous.x === 150, 'juste dessous quand c’est le plus court');
  const deux = beaconSpot({ x: 150, y: 175 }, size, vp, [carte, { x0: 50, x1: 250, y0: 192, y1: 236 }]); assert.ok(libre(deux, carte) && libre(deux, { x0: 50, x1: 250, y0: 192, y1: 236 }), 'deux étiquettes ne se couvrent pas');
  const plein = beaconSpot({ x: 640, y: 300 }, size, vp, [{ x0: 0, x1: 1280, y0: 0, y1: 720 }]); assert.deepEqual([plein.x, plein.y], [640, 300], 'aucune place libre : on reste sur la cible');
  const pilule = { x0: 1000, x1: 1260, y0: 20, y1: 72 }; const g = beaconSpot({ x: 1100, y: 80 }, size, vp, [pilule]); assert.ok(libre(g, pilule), 'hors de l’heure');
  assert.equal(beaconSpot(null, size, vp), null); assert.equal(beaconSpot({ x: 1, y: 1 }, size, { width: 0, height: 0 }), null);
  const v = createBeaconView(); assert.equal(v.el.hidden, true);
  v.update({ label: 'Rideau', icon: 'shutter', distance: 5.2, x: 640, y: 300 }, { viewport: vp });
  assert.deepEqual([v.el.hidden, v.el.querySelector('.fp-beacon-name').textContent, v.el.querySelector('.fp-beacon-far').textContent, v.el.dataset.close], [false, 'Rideau', `5${NB}m`, 'false']);
  assert.match(v.el.style.transform, /translate\(640px, 300px\)/);
  v.update({ label: 'Rideau', icon: 'shutter', distance: 1.6, x: 640, y: 300 }, { viewport: vp }); assert.equal(v.el.querySelector('.fp-beacon-name').hidden, true);
  assert.equal(v.el.dataset.side, 'none');
  v.update({ label: 'Rideau', icon: 'shutter', distance: 1.6, x: 0, y: 300, side: 'left' }, { viewport: vp }); assert.deepEqual([v.el.dataset.side, v.el.dataset.close], ['left', 'false'], 'hors du champ : une pointe dit de quel côté tourner, le nom reste');
  v.update(null); assert.equal(v.el.hidden, true);
}));

test('effets : halo et coche projetés sur l’objet, retirés d’office, bornés', () => dom(async () => {
  const { createEffectsView, EFFECT_MS, STILL_MS } = await S('fp/effects.js'); const timers = fakeTimers();
  const v = createEffectsView({ timers });
  assert.equal(v.burst('inconnu', { x: 0, z: 0 }), false); assert.equal(v.burst('halo', null), false);
  v.burst('halo', { x: 1, y: 1.6, z: 2 }); const n = v.el.querySelector('.fp-effect'); assert.equal(n.hidden, true, 'placé à l’image suivante');
  const seen = []; v.frame((p) => { seen.push(p); return { x: 100.4, y: 50.6, visible: true }; });
  assert.deepEqual(seen[0], { x: 1, y: 1.6, z: 2 }); assert.equal(n.hidden, false); assert.equal(n.style.transform, 'translate(100px, 51px)');
  v.frame(() => ({ x: 0, y: 0, visible: false })); assert.equal(n.hidden, true, 'derrière le joueur : caché');
  timers.run(EFFECT_MS.halo + 1); assert.equal(v.size, 0);
  for (let i = 0; i < 9; i += 1) v.burst('check', { x: i, z: 0 }); assert.equal(v.size, 4);
  v.dispose(); assert.equal(timers.size, 0);
  const s = createEffectsView({ timers, still: () => true }); s.burst('check', { x: 0, z: 0 }); timers.run(STILL_MS + 1); assert.equal(s.size, 0);
}));

test('focus : Tab boucle dans un panneau, depuis le panneau lui-même aussi', () => dom(async (env) => {
  const { trapTab, focusables } = await S('fp/focus.js'); const { h } = await S('ui/dom.js');
  const a = h('button', {}); const b = h('input', {}); const caché = h('button', {}); caché.hidden = true; const hors = h('button', { tabindex: '-1' });
  const panel = h('div', {}, a, h('p', {}, b), caché, hors);
  assert.deepEqual(focusables(panel), [a, b]);
  const tab = (shiftKey = false) => { const e = { key: 'Tab', shiftKey, prevented: false, preventDefault() { this.prevented = true; } }; trapTab(panel, e); return e.prevented; };
  panel.focus(); assert.equal(tab(), true); assert.equal(env.doc.activeElement, a);
  assert.equal(tab(true), true); assert.equal(env.doc.activeElement, b); assert.equal(tab(true), false); assert.equal(tab(), true); assert.equal(env.doc.activeElement, a);
}));

test('place des panneaux : mesurée quatre fois par seconde au plus, repères entre la carte et la liste', async () => {
  const { createHudLayout, lanesOf, MEASURE_MS } = await S('ui/hudlayout.js'); let reads = 0;
  const el = (r, hidden = false) => ({ hidden, getBoundingClientRect: () => { reads += 1; return { left: r[0], right: r[1], top: r[2], bottom: r[3], width: r[1] - r[0], height: r[3] - r[2] }; } });
  const els = { card: el([20, 388, 20, 180]), waiting: el([20, 388, 600, 700]), status: el([1000, 1260, 20, 72]), amount: el([0, 0, 0, 0], true) };
  const l = createHudLayout({ els, rootSize: () => 16 }); const vp = { width: 1280, height: 720 };
  const a = l.measure(1000, vp); assert.equal(a.avoid.length, 3, 'un panneau caché ne prend aucune place'); assert.equal(reads, 3);
  assert.equal(l.measure(1000 + MEASURE_MS - 1, vp), a); assert.equal(reads, 3); assert.notEqual(l.measure(1000 + MEASURE_MS, vp), a);
  const [top, bottom] = a.edges.lanes.left; assert.ok(top > 180 && bottom < 600 && top < bottom);
  const goutte = { hidden: false, children: [el([1204, 1268, 540, 604]), el([1140, 1205, 552, 584]), el([0, 0, 0, 0])] };
  const e = createHudLayout({ els: { ...els, edges: { hidden: false, children: [goutte, { hidden: true, children: [] }] } }, rootSize: () => 16 }).measure(0, vp);
  assert.deepEqual(e.avoid.at(-1), { x0: 1140, x1: 1268, y0: 540, y1: 604 }, 'la balise évite aussi les repères de bord d’écran'); assert.equal(e.avoid.length, 4);
  const seul = lanesOf({ card: null, waiting: null, status: null }, vp, 16); assert.ok(seul.left[0] < seul.left[1] && seul.top[0] < seul.top[1]);
});

test('réponse à une action : effet sur l’objet, son, rien d’écrit ; un refus parle et ne laisse pas traîner l’ancien', () => dom(async () => {
  const { createTell } = await S('ui/tell.js'); const { Game } = await S('game.js'); const g = Game.fresh({ dev: true });
  const log = { bursts: [], plays: [], heard: [], flash: [], cleared: 0 };
  const hud = { effects: { burst: (k, p) => log.bursts.push([k, p]) }, announce: (t) => log.heard.push(t), flash: (t, o) => log.flash.push([t, o.tone]), clearFlash: () => { log.cleared += 1; } };
  const tell = createTell({ game: g, hud, audio: { play: (s, o) => log.plays.push([s, o.at]) } });
  const r = tell(g.interact('curtain'), 'curtain'); assert.equal(r.ok, true);
  assert.equal(log.bursts[0][0], 'halo'); assert.equal(log.plays[0][0], 'shutter'); assert.deepEqual(log.flash, []); assert.equal(log.heard.length, 1); assert.equal(log.cleared, 1);
  tell({ ok: true, message: '' }, 'place', { point: { x: 3, z: 5 } }); assert.deepEqual([log.bursts[1][0], log.bursts[1][1].x, log.bursts[1][1].y > 0], ['check', 3, true]);
  tell({ ok: false, message: 'Pas assez en caisse.' }, 'buy'); assert.deepEqual(log.flash, [['Pas assez en caisse.', 'refusal']]);
}));

test('voile : au premier affichage, pas de contour bleu avant la première touche ; après Échap, il est là', () => dom(async (env) => {
  const { createHud } = await S('fp/hud.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const hud = createHud({ root: env.doc.body, settings: DEFAULT_SETTINGS, timers: fakeTimers() }); const b = hud.el.querySelector('.fp-veil-btn');
  hud.show({ reticle: false, veil: 'start', pause: false }); assert.equal(env.doc.activeElement, b, 'Entrée lance le jeu'); assert.equal(b.dataset.calm, 'true');
  b.fire('keydown', { key: 'Shift' }); assert.equal(b.dataset.calm, 'false');
  hud.show({ reticle: true, veil: null, pause: false }); hud.show({ reticle: false, veil: 'resume', pause: false }); assert.equal(b.dataset.calm, 'false');
}));
