import test from 'node:test';
import assert from 'node:assert/strict';
import { S } from './helpers.mjs';
import { installFakeDocument } from './helpers/fake-dom.mjs';

const I = () => S('fp/indicators.js');
const CAM = Object.freeze({ x: 6, y: 1.65, z: 2, yaw: 0, pitch: 0, fov: 75 });
const VP = Object.freeze({ width: 1600, height: 900 });
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

test('projection : un point droit devant tombe au centre de l’écran', async () => {
  const { projectPoint } = await I();
  const p = projectPoint({ x: 6, z: 6, y: 1.65 }, CAM, VP);
  assert.equal(p.onScreen, true);
  assert.ok(near(p.x, 800) && near(p.y, 450));
  assert.ok(near(p.depth, 4));
  assert.ok(Object.isFrozen(p));
});

test('projection : à droite et plus haut, en perspective (champ vertical, rapport d’aspect)', async () => {
  const { projectPoint } = await I();
  const p = projectPoint({ x: 7, z: 6, y: 2.2 }, CAM, VP);
  const tanV = Math.tan((37.5 * Math.PI) / 180); const tanH = tanV * (1600 / 900);
  assert.equal(p.onScreen, true);
  assert.ok(near(p.x, 800 + (1 / (4 * tanH)) * 800, 1e-6));
  assert.ok(near(p.y, 450 - (0.55 / (4 * tanV)) * 450, 1e-6));
  const q = projectPoint({ x: 7, z: 6, y: 2.2 }, { ...CAM, aspect: 1 }, VP);
  assert.ok(q.x > p.x, 'aspect imposé : la même scène paraît plus large');
});

test('projection : le cap et le tangage de la caméra sont suivis', async () => {
  const { projectPoint } = await I();
  const right = projectPoint({ x: 10, z: 2, y: 1.65 }, { ...CAM, yaw: Math.PI / 2 }, VP);
  assert.equal(right.onScreen, true, 'cap π/2 : regard vers +x');
  assert.ok(near(right.x, 800, 1e-6) && near(right.y, 450, 1e-6));
  const down = projectPoint({ x: 6, z: 6, y: 1.65 }, { ...CAM, pitch: -0.3 }, VP);
  assert.ok(down.onScreen && down.y < 450, 'regard vers le bas : le point à hauteur d’œil remonte');
  const up = projectPoint({ x: 6, z: 6, y: 1.65 }, { ...CAM, pitch: 0.3 }, VP);
  assert.ok(up.onScreen && up.y > 450);
});

test('hors champ devant à droite : point sur le bord droit, flèche vers la droite', async () => {
  const { projectPoint, EDGE_MARGIN } = await I();
  const p = projectPoint({ x: 11, z: 2.5, y: 1.6 }, CAM, VP);
  assert.equal(p.onScreen, false);
  assert.equal(p.edge, 'right');
  assert.equal(p.behind, false);
  assert.ok(near(p.x, 1600 - EDGE_MARGIN));
  assert.ok(p.y > EDGE_MARGIN && p.y < 900 - EDGE_MARGIN);
  assert.ok(Math.abs(p.angle) < 0.2, 'flèche orientée vers la droite');
  const top = projectPoint({ x: 6, z: 2.5, y: 9 }, CAM, VP);
  assert.equal(top.edge, 'top');
  assert.ok(near(top.y, EDGE_MARGIN));
  assert.ok(near(top.angle, -Math.PI / 2, 0.05), 'flèche vers le haut');
});

test('derrière le joueur : toujours sur un bord, côté du demi-tour ; pile derrière : en bas', async () => {
  const { projectPoint, EDGE_MARGIN } = await I();
  const left = projectPoint({ x: 4, z: -3, y: 1.6 }, CAM, VP);
  assert.equal(left.behind, true);
  assert.equal(left.edge, 'left');
  assert.ok(near(left.x, EDGE_MARGIN));
  const right = projectPoint({ x: 8, z: -3, y: 1.6 }, CAM, VP);
  assert.equal(right.edge, 'right');
  assert.ok(right.angle > 0 && right.angle < Math.PI / 2, 'vers la droite, un peu vers le bas');
  const back = projectPoint({ x: 6, z: -3, y: 1.6 }, CAM, VP);
  assert.equal(back.edge, 'bottom');
  assert.ok(near(back.x, 800) && near(back.y, 900 - EDGE_MARGIN));
});

test('projection : entrées invalides refusées (écran vide, coordonnées absentes), champ borné', async () => {
  const { projectPoint } = await I();
  assert.equal(projectPoint({ x: 1, z: 1 }, CAM, { width: 0, height: 900 }), null);
  assert.equal(projectPoint({ x: Number.NaN, z: 1 }, CAM, VP), null);
  assert.equal(projectPoint({ x: 1, z: 1 }, { yaw: 0 }, VP), null);
  const p = projectPoint({ x: 6, z: 6 }, { ...CAM, fov: 5000 }, VP);
  assert.ok(p && Number.isFinite(p.x) && Number.isFinite(p.y), 'champ de vision aberrant borné');
});

// Espace insécable entre un nombre et son unité : « 1 min 35 s » ne se coupe jamais en fin de ligne.
const NB = '\u00a0';

test('format des signaux : texte de liste et texte court, durées lisibles en français', async () => {
  const { formatSignal, formatMinutes, formatSecondsLeft, URGENT_SECONDS } = await I();
  // Décision : temps réel restant (realSecondsLeft, la décision force ×1), jamais les secondes de jeu (secondsLeft).
  const d = formatSignal({ kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 540, realSecondsLeft: 90, x: 3, z: 5 });
  assert.equal(d.key, 'decision:v3');
  assert.equal(d.text, `Nora demande le banc · encore 1${NB}min${NB}30${NB}s`);
  assert.equal(d.short, `Nora · 1${NB}min${NB}30${NB}s`);
  assert.equal(d.urgent, false);
  assert.ok(Object.isFrozen(d));
  assert.equal(URGENT_SECONDS, 10, 'urgent à 10 s réelles de la fin');
  assert.equal(formatSignal({ kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 72, realSecondsLeft: 12 }).urgent, false);
  assert.equal(formatSignal({ kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 60, realSecondsLeft: 10 }).urgent, true);
  assert.equal(formatSignal({ kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 12 }).text, 'Nora demande le banc',
    'sans temps réel : pas de décompte trompeur');
  assert.equal(formatSignal({ kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 12 }).urgent, false);
  assert.equal(formatSignal({ kind: 'counter', id: 'v4', name: 'Malik', minutes: 3 }).text, `Malik attend au comptoir · 3${NB}min`);
  assert.equal(formatSignal({ kind: 'counter', id: 'v4', name: 'Malik', minutes: 0.4 }).short, `Malik · moins d’1${NB}min`);
  assert.equal(formatSignal({ kind: 'counter', id: 'v4', name: 'Malik', returning: true, label: 'revient pour s’inscrire', minutes: 2 }).text,
    `Malik revient pour s’inscrire · 2${NB}min`, 'libellé du comptoir fourni par game.signals()');
  assert.equal(formatSignal({ kind: 'call', id: 'c1', callId: 'marc_intro', name: 'Marc', label: 'le téléphone du bureau', minutes: 0.5 }).text, 'Appel de Marc au bureau');
  assert.equal(formatSignal({ kind: 'unhappy', id: 'v5', name: 'Lucie', label: 'un vélo', minutes: 4.6 }).text, `Lucie attend un vélo · 4${NB}min`);
  assert.equal(formatSignal({ kind: 'call', id: 'marc_intro', name: 'Marc' }).text, 'Appel de Marc au bureau');
  assert.equal(formatSignal({ kind: 'call', id: 'c1' }).text, 'Le téléphone sonne au bureau');
  assert.equal(formatSignal({ kind: 'call', id: 'c1' }).short, 'Téléphone');
  // Près du téléphone (bureau, ou 2,5 m), la ligne d'appel rappelle la touche qui décroche (D5).
  assert.equal(formatSignal({ kind: 'call', id: 'c1', name: 'Marc', pickUpKey: 'T' }).text, 'Appel de Marc au bureau · T pour décrocher');
  assert.equal(formatSignal({ kind: 'call', id: 'c1', pickUpKey: 'T' }).text, 'Le téléphone sonne au bureau · T pour décrocher');
  assert.equal(formatSignal({ kind: 'call', id: 'c1', name: 'Marc', pickUpKey: '' }).text, 'Appel de Marc au bureau', 'loin : rien');
  assert.equal(formatSignal({ kind: 'call', id: 'c1', name: 'Marc', pickUpKey: 'x'.repeat(40) }).text.length < 60, true, 'libellé de touche borné');
  assert.equal(formatSignal({ kind: 'counter', id: 'v6', minutes: 2 }).name, 'Un client');
  assert.equal(formatSignal({ kind: 'decision', id: 'v7', name: 'Sami', realSecondsLeft: 30 }).text, `Sami demande un poste · encore 30${NB}s`);
  assert.equal(formatSignal({ kind: 'inconnu', id: 1 }), null);
  assert.equal(formatSignal(null), null);
  assert.equal(formatSignal({ kind: 'counter', name: 'Sans id', minutes: 1 }), null, 'sans identifiant');
  assert.equal(formatSignal({ kind: 'counter', id: 'v8', name: 'x'.repeat(200), minutes: 1 }).name.length <= 40, true, 'prénom borné');
  assert.equal(formatMinutes(Number.NaN), `moins d’1${NB}min`);
  assert.equal(formatMinutes(12.7), `12${NB}min`);
  assert.equal(formatSecondsLeft(45), `45${NB}s`);
  assert.equal(formatSecondsLeft(120), `2${NB}min`);
  assert.equal(formatSecondsLeft(95), `1${NB}min${NB}35${NB}s`, 'aucune espace sécable dans une durée');
  assert.equal(formatSecondsLeft(59.2), `1${NB}min`);
  assert.equal(formatSecondsLeft(0), `0${NB}s`);
  assert.equal(formatSecondsLeft(-3), `0${NB}s`);
});

const SIGNALS = Object.freeze([
  { kind: 'unhappy', id: 'v5', name: 'Lucie', label: 'un vélo', minutes: 4, x: 9, z: 8 },
  { kind: 'counter', id: 'v4', name: 'Malik', minutes: 1, x: 2.8, z: 1 },
  { kind: 'counter', id: 'v6', name: 'Inès', minutes: 3, x: 2.8, z: 1.6 },
  { kind: 'decision', id: 'v3', name: 'Nora', label: 'le banc', secondsLeft: 480, realSecondsLeft: 80, x: 3, z: 6 },
  { kind: 'call', id: 'c1', name: 'Marc', x: 1.2, z: 3.9 },
  { kind: 'decision', id: 'v2', name: 'Sami', label: 'des haltères', secondsLeft: 48, realSecondsLeft: 8, x: 8, z: 6 },
]);

test('liste « En attente » : au plus 4 lignes ; décisions (les plus pressées d’abord), appel, comptoir, mécontents', async () => {
  const { waitingLines, sortSignals, WAITING_MAX_LINES } = await I();
  assert.equal(WAITING_MAX_LINES, 4);
  assert.deepEqual(sortSignals(SIGNALS).map((s) => s.id), ['v2', 'v3', 'c1', 'v6', 'v4', 'v5']);
  const all = waitingLines(SIGNALS);
  assert.equal(all.lines.length, 4);
  assert.deepEqual(all.lines.slice(0, 3).map((l) => l.key), ['decision:v2', 'decision:v3', 'call:c1']);
  assert.equal(all.more, 3);
  assert.equal(all.lines[3].text, '+ 3 autres en attente');
  assert.equal(all.lines[0].urgent, true);
  const four = waitingLines(SIGNALS.slice(0, 4));
  assert.equal(four.lines.length, 4);
  assert.equal(four.more, 0);
  assert.equal(waitingLines(SIGNALS.slice(0, 5)).lines[3].text, '+ 2 autres en attente');
  assert.equal(waitingLines([...SIGNALS, { kind: 'x' }], 5).lines[4].text, '+ 2 autres en attente', 'entrée invalide ignorée, maximum réglable');
  assert.equal(waitingLines(SIGNALS.slice(0, 5)).more, 2);
  assert.deepEqual(waitingLines(null).lines, []);
});

test('indicateurs en bord d’écran : seulement ceux hors du champ, écartés quand ils se chevauchent', async () => {
  const { placeIndicators, EDGE_GAP } = await I();
  const list = [
    { kind: 'counter', id: 'a', name: 'Malik', minutes: 2, x: 11, z: 2.5 },
    { kind: 'counter', id: 'b', name: 'Inès', minutes: 3, x: 11, z: 2.52 },
    { kind: 'decision', id: 'c', name: 'Nora', label: 'le banc', secondsLeft: 360, realSecondsLeft: 60, x: 6, z: 7 },
    { kind: 'unhappy', id: 'd', name: 'Lucie', minutes: 5, x: 4, z: -3 },
    { kind: 'counter', id: 'e', name: 'Sans position', minutes: 1 },
  ];
  const out = placeIndicators(list, CAM, VP);
  assert.deepEqual(out.map((i) => i.key).sort(), ['counter:a', 'counter:b', 'unhappy:d'], 'le client devant est visible : pas d’indicateur');
  const a = out.find((i) => i.key === 'counter:a'); const b = out.find((i) => i.key === 'counter:b');
  assert.equal(a.edge, 'right'); assert.equal(b.edge, 'right');
  assert.ok(Math.abs(a.y - b.y) >= EDGE_GAP - 1e-9, 'deux indicateurs ne se recouvrent pas');
  assert.equal(a.name, 'Malik'); assert.equal(a.time, `2${NB}min`);
  const d = out.find((i) => i.key === 'unhappy:d');
  assert.equal(d.behind, true); assert.equal(d.edge, 'left');
  assert.ok(Object.isFrozen(out));
  const crowd = Array.from({ length: 12 }, (_, i) => ({ kind: 'counter', id: `p${i}`, name: `P${i}`, minutes: i, x: 11, z: 2.5 }));
  const capped = placeIndicators(crowd, CAM, VP, { max: 5 });
  assert.equal(capped.length, 5, 'nombre borné');
  assert.ok(capped.every((i) => i.y >= 0 && i.y <= VP.height), 'restent dans l’écran');
  assert.deepEqual(placeIndicators(null, CAM, VP), []);
  assert.deepEqual(placeIndicators(list, CAM, { width: 0, height: 0 }), []);
});

test('rendu des indicateurs : flèche orientée, prénom, minutes ; éléments réutilisés ; masqués aux lecteurs d’écran', async () => {
  const env = installFakeDocument();
  try {
    const { createIndicatorView, placeIndicators } = await I();
    const view = createIndicatorView();
    assert.equal(view.el.getAttribute('aria-hidden'), 'true', 'doublon visuel de la liste « En attente »');
    view.update([]);
    assert.equal(view.el.hidden, true);
    const placed = placeIndicators([{ kind: 'counter', id: 'a', name: '<i>Malik</i>', minutes: 2, x: 11, z: 2.5 }], CAM, VP);
    view.update(placed);
    assert.equal(view.el.hidden, false);
    const node = view.el.querySelector('.fp-edge');
    assert.equal(node.dataset.kind, 'counter');
    assert.equal(node.dataset.edge, 'right');
    assert.match(node.style.transform, /^translate\(\d+(\.\d+)?px, \d+(\.\d+)?px\)/);
    assert.match(node.querySelector('.fp-edge-arrow').style.transform, /^rotate\(-?\d+(\.\d+)?deg\)$/);
    assert.equal(node.querySelector('.fp-edge-name').textContent, '<i>Malik</i>');
    assert.equal(view.el.querySelectorAll('i').length, 0);
    assert.equal(node.querySelector('.fp-edge-time').textContent, `2${NB}min`);
    view.update(placeIndicators([{ kind: 'counter', id: 'a', name: 'Malik', minutes: 3, x: 11, z: 2.5 }], CAM, VP));
    assert.equal(view.el.querySelector('.fp-edge'), node, 'même élément pour le même client');
    assert.equal(node.querySelector('.fp-edge-time').textContent, `3${NB}min`);
    view.update([]);
    assert.equal(view.el.querySelectorAll('.fp-edge').length, 0);
    assert.equal(view.el.hidden, true);
  } finally {
    env.restore();
  }
});

test('rendu de la liste « En attente » : titre, lignes, urgence, annonce des nouveaux seulement', async () => {
  const env = installFakeDocument();
  try {
    const { createWaitingView } = await I();
    const view = createWaitingView();
    view.update([]);
    assert.equal(view.el.hidden, true, 'rien en attente : pas de panneau');
    view.update(SIGNALS.slice(3, 5));
    assert.equal(view.el.hidden, false);
    assert.equal(view.el.querySelector('.fp-waiting-title').textContent, 'En attente');
    const rows = view.el.querySelectorAll('li');
    assert.deepEqual(rows.map((r) => r.textContent), [`Nora demande le banc · encore 1${NB}min${NB}20${NB}s`, 'Appel de Marc au bureau']);
    assert.equal(rows[0].dataset.kind, 'decision');
    assert.equal(view.live.getAttribute('aria-live'), 'polite');
    assert.match(view.live.textContent, /Nora demande le banc/);
    assert.match(view.live.textContent, /Appel de Marc/);
    view.update([{ ...SIGNALS[3], secondsLeft: 474, realSecondsLeft: 79 }, SIGNALS[4]]);
    assert.match(view.live.textContent, /Nora/, 'le temps qui passe n’annonce rien de neuf');
    assert.equal(view.el.querySelectorAll('li')[0].textContent, `Nora demande le banc · encore 1${NB}min${NB}19${NB}s`);
    view.update([SIGNALS[3], SIGNALS[4], SIGNALS[5]]);
    assert.equal(view.live.textContent, `Nouveau : Sami demande des haltères · encore 8${NB}s`);
    assert.equal(view.el.querySelectorAll('li')[0].dataset.urgent, 'true');
    view.update(SIGNALS);
    assert.equal(view.el.querySelectorAll('li').length, 4);
    assert.equal(view.el.querySelectorAll('li')[3].classList.contains('fp-waiting-more'), true);
    view.update([]);
    assert.equal(view.el.hidden, true);
  } finally {
    env.restore();
  }
});
