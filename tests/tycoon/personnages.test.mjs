// Personnages : fichiers dans les budgets, mouvements complets, calculs purs (pièces de machine, vitesse, variété).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIENTS, FITTED, FREE, HERO, PEOPLE, moveName } from '../../static/jeux/gym-tycoon/js/ui/people-data.js';
import { createMoves, sampleAt } from '../../static/jeux/gym-tycoon/js/ui/people-moves.js';
import { MOVE_OF, syncMachine } from '../../static/jeux/gym-tycoon/js/ui/people-machines.js';
import { checkAll } from '../../tools/gens-check.mjs';

const STAND = 'portage-arret';

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const PEOPLE_DIR = `${RACINE}/static/jeux/gym-tycoon/assets/people`;
const donnees = JSON.parse(readFileSync(`${PEOPLE_DIR}/mouvements.json`, 'utf8')); const tardifs = JSON.parse(readFileSync(`${PEOPLE_DIR}/mouvements-lot1.json`, 'utf8')).mouvements;      // gestes livrés à part (LATE_MOVES)
const tous = () => { const m = createMoves(donnees); m.add(tardifs); return m; };

test('les fichiers des personnages respectent budgets, squelette, formes et licence', () => {
  const { people, moves, faults } = checkAll();
  assert.deepEqual(faults, []); assert.equal(people.length, Object.keys(PEOPLE).length); assert.equal(moves.clips, Object.keys(donnees.mouvements).length * 2);
});

test('la distribution reste variée : huit clients au moins, des femmes et des hommes, un héros à part', () => {
  assert.ok(CLIENTS.length >= 8); assert.ok(!CLIENTS.includes(HERO));
  for (const sexe of ['f', 'h']) assert.ok(CLIENTS.filter((id) => PEOPLE[id].sexe === sexe).length >= 4, sexe);
});

test('sampleAt interpole, boucle, borne et accepte les listes', () => {
  assert.equal(sampleAt([0, 10, 20], 0.5, 2), 5); assert.equal(sampleAt([0, 10, 20], 2.5, 2), 5); assert.equal(sampleAt([0, 10, 20], 9, 2, false), 20); assert.equal(sampleAt([0, 10, 20], -1, 2, false), 0);
  assert.deepEqual(sampleAt([[0, 1], [2, 3]], 1, 2), [1, 2]); assert.equal(sampleAt([], 1, 2), null); assert.equal(sampleAt(undefined, 1, 2), null); assert.equal(sampleAt([4], 1, 2), 4); assert.equal(sampleAt([1, 2], Number.NaN, 2), 1);
});

test('chaque machine du catalogue a son mouvement pour les deux squelettes', () => {
  const moves = tous();
  for (const [machine, name] of Object.entries(MOVE_OF)) for (const sexe of ['h', 'f']) { const m = moves.info(name, sexe); assert.ok(m?.duree > 0.5, `${machine} : ${moveName(name, sexe)}`); assert.equal(m.boucle, true); assert.equal(moves.place(name, sexe).length, 4); }
  assert.equal(moves.info('inconnu', 'h'), null); assert.equal(moves.info('constructor', 'h'), null); assert.equal(moves.part('inconnu', 'h', 'bras', 0), null);
});

test('un mouvement est libre ou calé sur un meuble, jamais les deux', () => {
  const { names } = tous(); for (const n of [...FREE, ...FITTED]) assert.ok(names.includes(n) || n === STAND, n);      // STAND : tiré de deux autres au chargement
  assert.deepEqual(FREE.filter((n) => FITTED.includes(n)), []);
});

test('la cadence suit la vitesse du jeu : à 1,4 m/s la marche se joue presque à vitesse normale', () => {
  const moves = createMoves(donnees); for (const sexe of ['h', 'f']) { const pace = moves.pace('marche', sexe, 1.4); assert.ok(pace > 0.95 && pace < 1.1, String(pace)); }
  assert.equal(moves.pace('marche', 'h', 0), 0); assert.equal(moves.pace('attente', 'h', 1.4), 1); assert.ok(moves.pace('marche', 'h', 1.4, 1.05) < moves.pace('marche', 'h', 1.4));
});

test('les pièces de machine reviennent à leur départ et restent dans leur débattement', () => {
  const { mouvements } = donnees; const limits = { pecs: ['bras', 0, 1.25], tirage: ['bras', -0.7, 0], legcurl: ['bras', -1.6, 0] };
  for (const [name, [part, low, high]] of Object.entries(limits)) for (const sexe of ['h', 'f']) { const s = mouvements[name][sexe].pieces[part]; assert.ok(s.every((v) => v >= low && v <= high), name); assert.ok(Math.abs(s[0] - s.at(-1)) < 1e-3, name); }
  for (const sexe of ['h', 'f']) { const bar = mouvements.developpe[sexe].pieces.barre; assert.ok(bar.every(([y]) => y > 0.68 && y < 1.2)); assert.ok(Math.max(...bar.map(([y]) => y)) > 0.975, 'la barre passe au-dessus des crochets'); }
});

test('syncMachine fait tourner les pièces nommées et ignore les absentes', () => {
  const piece = () => ({ rotation: { x: 0, y: 0 }, position: { x: 0, y: 1, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } }, scale: { y: 1 }, userData: {} }); const parts = { bras_d: piece(), bras_g: piece(), pile_mobile: piece(), barre: piece() };
  const group = { userData: {}, getObjectByName: (n) => parts[n] ?? null };
  syncMachine('pecs', group, (n) => ({ bras: 0.5, pile: 0.1 })[n]); assert.equal(parts.bras_d.rotation.y, 0.5); assert.equal(parts.bras_g.rotation.y, -0.5); assert.ok(Math.abs(parts.pile_mobile.position.y - 1.1) < 1e-9);
  syncMachine('pecs', group, (n) => ({ bras: 0, pile: 0 })[n]); assert.equal(parts.pile_mobile.position.y, 1);
  syncMachine('developpe', group, () => [0.8, -0.1]); assert.deepEqual([parts.barre.position.y, parts.barre.position.z], [0.8, -0.1]);
  assert.doesNotThrow(() => { syncMachine('marche', group, () => null); syncMachine('constructor', group, () => null); });
});
