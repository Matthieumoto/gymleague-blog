// Tenues : liste fermée, déblocage par la progression, choix refusé si verrouillé, sauvegarde, rendu des matériaux.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OUTFITS, OUTFIT_IDS, DEFAULT_OUTFIT, outfitById, isOutfitUnlocked, unlockedOutfitIds, newlyUnlockedOutfits,
  chooseOutfit, validOutfit, unlockText,
} from '../../static/jeu/js/outfits.js';
import { applyLook, LOOK_PARTS } from '../../static/jeu/js/scene-outfit.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { serialize, parse, loadGame } from '../../static/jeu/js/save.js';
import { createController } from '../../static/jeu/js/controller.js';
import { SAVE_KEY, LEGACY_SAVE_KEY, SAVE_VERSION } from '../../static/jeu/js/config.js';
import { CHAPTER_KG } from '../../static/jeu/js/story.js';
import { rankThreshold, RANK_NAMES } from '../../static/jeu/js/ranks.js';

const base = (extra = {}) => ({ ...createInitialState(0), ...extra });
const HEX = /^#[0-9a-f]{6}$/i;

test('10 tenues, identifiants uniques, la première est la tenue par défaut', () => {
  assert.equal(OUTFITS.length, 10);
  assert.equal(new Set(OUTFIT_IDS).size, 10);
  assert.equal(DEFAULT_OUTFIT, OUTFITS[0].id);
  assert.equal(OUTFITS[0].id, 'basique');
  assert.deepEqual(OUTFIT_IDS, OUTFITS.map((o) => o.id));
  assert.ok(Object.isFrozen(OUTFITS));
});

test('chaque tenue a un nom, une description, des couleurs hex valides et une condition lisible', () => {
  OUTFITS.forEach((o) => {
    assert.ok(o.name.length > 0 && o.blurb.length > 0, o.id);
    ['shirt', 'trim', 'shorts', 'stripe', 'sock'].forEach((k) => assert.match(o.look[k], HEX, `${o.id}.${k}`));
    ['sockStripe', 'chest', 'cap', 'capBand'].forEach((k) => { if (o.look[k] != null) assert.match(o.look[k], HEX, `${o.id}.${k}`); });
    assert.ok(unlockText(o).length > 0);
  });
  assert.deepEqual(OUTFITS.map((o) => o.name), ['Basique', 'Débardeur orange', 'Old school', 'Compétition', 'Nuit', 'Doré', 'Flamme', 'Glacier', 'Néon', 'Galaxie']);
});

test('aucune marque ni personnage : noms et descriptions sans références protégées', () => {
  const text = OUTFITS.map((o) => `${o.name} ${o.blurb}`).join(' ').toLowerCase();
  ['nike', 'adidas', 'puma', 'roblox', 'under armour', 'gymshark', 'reebok'].forEach((w) => assert.ok(!text.includes(w), w));
});

test('outfitById : trouve une tenue, renvoie null sinon (jamais de prototype)', () => {
  assert.equal(outfitById('doré'), null);
  assert.equal(outfitById('dore').name, 'Doré');
  assert.equal(outfitById('constructor'), null);
  assert.equal(outfitById('__proto__'), null);
  assert.equal(outfitById(undefined), null);
  assert.equal(outfitById(42), null);
});

test('la première tenue est disponible dès le départ, les autres non', () => {
  const s = base();
  assert.equal(isOutfitUnlocked(s, 'basique'), true);
  assert.deepEqual(unlockedOutfitIds(s), ['basique']);
  OUTFIT_IDS.slice(1).forEach((id) => assert.equal(isOutfitUnlocked(s, id), false, id));
});

test('déblocages : lieu, rang, Rebirth, jusqu’au Panthéon pour la tenue dorée', () => {
  const at = (extra) => unlockedOutfitIds(base(extra));
  assert.ok(at({ stage: 1 }).includes('orange'));
  assert.ok(!at({ stage: 0 }).includes('orange'));
  assert.ok(at({ totalKg: rankThreshold(RANK_NAMES.indexOf('Titan')) }).includes('oldschool'));
  assert.ok(!at({ totalKg: rankThreshold(RANK_NAMES.indexOf('Titan')) - 1 }).includes('oldschool'));
  assert.ok(at({ stage: 5 }).includes('competition'));
  assert.ok(!at({ stage: 4 }).includes('competition'));
  assert.ok(at({ rebirths: 5 }).includes('nuit'));
  assert.ok(!at({ rebirths: 4 }).includes('nuit'));
  assert.ok(at({ stage: 9 }).includes('dore'));
  assert.ok(!at({ stage: 8 }).includes('dore'));
  assert.equal(at({ stage: 9, rebirths: 5, totalKg: CHAPTER_KG[9] }).length, 6);
});

test('le déblocage ne dépend que de valeurs qui ne reculent jamais : un Rebirth n’en retire aucune', () => {
  const before = base({ stage: 6, rebirths: 5, totalKg: 1e13, kg: 1e12, seasonKg: 1e12, trophies: 4 });
  const after = { ...before, kg: 0, seasonKg: 0, trophies: 9, rebirths: 6 };
  unlockedOutfitIds(before).forEach((id) => assert.ok(isOutfitUnlocked(after, id), id));
});

test('newlyUnlockedOutfits : seulement les nouvelles, une fois', () => {
  const s0 = base();
  const known = new Set(unlockedOutfitIds(s0));
  assert.deepEqual(newlyUnlockedOutfits(known, s0), []);
  const s1 = base({ stage: 1 });
  assert.deepEqual(newlyUnlockedOutfits(known, s1).map((o) => o.id), ['orange']);
  unlockedOutfitIds(s1).forEach((id) => known.add(id));
  assert.deepEqual(newlyUnlockedOutfits(known, s1), []);
  const s9 = base({ stage: 9, rebirths: 5, totalKg: CHAPTER_KG[9] });
  assert.deepEqual(newlyUnlockedOutfits(known, s9).map((o) => o.id), ['oldschool', 'competition', 'nuit', 'dore']);
});

test('chooseOutfit : tenue débloquée acceptée, état neuf renvoyé', () => {
  const s = base({ stage: 1 });
  const next = chooseOutfit(s, 'orange');
  assert.notEqual(next, s);
  assert.equal(next.outfit, 'orange');
  assert.equal(s.outfit, DEFAULT_OUTFIT, 'l’ancien état n’est pas modifié');
  assert.ok(Object.isFrozen(next));
});

test('chooseOutfit : verrouillée, inconnue ou absurde refusées (même état)', () => {
  const s = base();
  ['dore', 'nuit', 'inconnue', '', null, undefined, 3, {}, '__proto__'].forEach((id) => assert.equal(chooseOutfit(s, id), s, String(id)));
});

test('chooseOutfit : remettre la tenue portée ne change rien', () => {
  const s = base();
  assert.equal(chooseOutfit(s, 'basique'), s);
});

test('validOutfit : id valide et débloqué gardé, sinon tenue par défaut', () => {
  const s = base({ stage: 9 });
  assert.equal(validOutfit(s, 'dore'), 'dore');
  assert.equal(validOutfit(base(), 'dore'), DEFAULT_OUTFIT, 'verrouillée');
  assert.equal(validOutfit(s, 'inconnue'), DEFAULT_OUTFIT);
  assert.equal(validOutfit(s, undefined), DEFAULT_OUTFIT);
  assert.equal(validOutfit(s, { id: 'dore' }), DEFAULT_OUTFIT);
});

test('état initial : tenue par défaut', () => {
  assert.equal(createInitialState(0).outfit, DEFAULT_OUTFIT);
});

// --- Sauvegarde

test('sauvegarde : la tenue portée fait l’aller-retour', () => {
  const s = Object.freeze({ ...base({ stage: 9, totalKg: CHAPTER_KG[9], kg: 5 }), outfit: 'dore' });
  const { state, status } = parse(serialize(s, 100), 200);
  assert.equal(status, 'ok');
  assert.equal(state.outfit, 'dore');
  assert.equal(JSON.parse(serialize(s, 100)).outfit, 'dore');
});

test('sauvegarde : ancienne sauvegarde sans tenue → tenue par défaut, rien d’autre n’est perdu', () => {
  const old = JSON.parse(serialize({ ...base({ stage: 2, totalKg: 1e8, kg: 7, reps: 12 }) }, 100));
  delete old.outfit;
  const { state, status } = parse(JSON.stringify(old), 200);
  assert.equal(status, 'ok');
  assert.equal(state.outfit, DEFAULT_OUTFIT);
  assert.equal(state.reps, 12);
  assert.ok(state.totalKg >= 1e8);
});

test('sauvegarde : identifiant inconnu ou de mauvais type → tenue par défaut', () => {
  ['inconnue', 42, null, { a: 1 }, ['dore'], '__proto__', 'constructor'].forEach((bad) => {
    const raw = JSON.parse(serialize(base({ stage: 9, totalKg: CHAPTER_KG[9] }), 100));
    raw.outfit = bad;
    assert.equal(parse(JSON.stringify(raw), 200).state.outfit, DEFAULT_OUTFIT, JSON.stringify(bad));
  });
});

test('sauvegarde : tenue valide mais pas encore débloquée (fichier trafiqué) → tenue par défaut', () => {
  const raw = JSON.parse(serialize(base(), 100));
  raw.outfit = 'dore';
  assert.equal(parse(JSON.stringify(raw), 200).state.outfit, DEFAULT_OUTFIT);
});

test('sauvegarde : la version et les clés ne changent pas (ancien code en cache non écrasé)', () => {
  assert.equal(SAVE_VERSION, 2);
  assert.equal(SAVE_KEY, 'gl-clicker-v2');
  assert.equal(LEGACY_SAVE_KEY, 'gl-clicker-v1');
  assert.equal(JSON.parse(serialize(base(), 1)).v, 2);
});

test('sauvegarde v1 lue à défaut : tenue par défaut', () => {
  const v1 = JSON.stringify({ v: 1, kg: 5, totalKg: 50, reps: 2, repFrac: 0, levels: {}, lastSeen: 0, muted: false });
  const storage = { getItem: (k) => (k === LEGACY_SAVE_KEY ? v1 : null), setItem() {}, removeItem() {} };
  assert.equal(loadGame(storage, 1000).state.outfit, DEFAULT_OUTFIT);
});

// --- Contrôleur

test('contrôleur : changer de tenue débloquée marche, une verrouillée est refusée', () => {
  const ctrl = createController({ state: base({ stage: 1 }), rng: () => 0.3 });
  assert.equal(ctrl.chooseOutfit('dore'), false);
  assert.equal(ctrl.state.outfit, DEFAULT_OUTFIT);
  assert.equal(ctrl.chooseOutfit('orange'), true);
  assert.equal(ctrl.state.outfit, 'orange');
  assert.equal(ctrl.chooseOutfit('orange'), false, 'déjà portée : rien à faire');
});

test('contrôleur : un Rebirth garde la tenue portée', () => {
  const s = base({ stage: 5, totalKg: 8e13, kg: 8e13, trophies: 0, outfit: 'competition' });
  const ctrl = createController({ state: s, rng: () => 0.3 });
  assert.ok(ctrl.rebirth());
  assert.equal(ctrl.state.outfit, 'competition');
});

// --- Rendu : matériaux réutilisés, rien de fantôme d’une tenue à l’autre

const fakeMaterial = () => ({
  color: { value: null, set(v) { this.value = v; } }, emissive: { value: '#000000', set(v) { this.value = v; } },
  metalness: 0, roughness: 0.78, emissiveIntensity: 0,
});
const fakeMaterials = () => Object.fromEntries(LOOK_PARTS.map((k) => [k, fakeMaterial()]));

test('applyLook : couleurs posées sur les matériaux existants, indicateurs de visibilité renvoyés', () => {
  const M = fakeMaterials();
  const flags = applyLook(M, outfitById('oldschool').look);
  assert.equal(M.shirt.color.value, '#f4f4f2');
  assert.equal(M.shorts.color.value, '#2b5fd0');
  assert.equal(flags.sleeves, false);
  assert.equal(flags.sockHigh, true);
  assert.equal(flags.sockStripes, true);
  assert.equal(flags.cap, false);
  assert.equal(flags.chest, true);
  assert.equal(applyLook(M, outfitById('basique').look).sleeves, true);
});

test('applyLook : passer de Doré à Basique efface le métal et l’éclat', () => {
  const M = fakeMaterials();
  applyLook(M, outfitById('dore').look);
  assert.ok(M.shirt.metalness > 0.5);
  applyLook(M, outfitById('nuit').look);
  assert.ok(M.stripe.emissiveIntensity > 0, 'bandes réfléchissantes de la tenue Nuit');
  applyLook(M, outfitById('basique').look);
  LOOK_PARTS.forEach((k) => {
    assert.equal(M[k].metalness, 0, `${k} métal`);
    assert.equal(M[k].emissiveIntensity, 0, `${k} éclat`);
    assert.equal(M[k].emissive.value, '#000000');
    assert.equal(M[k].roughness, 0.78);
  });
});

test('applyLook : toutes les tenues s’appliquent sans exception et ne créent aucun matériau', () => {
  const M = fakeMaterials();
  const keys = Object.keys(M).join();
  OUTFITS.forEach((o) => applyLook(M, o.look));
  assert.equal(Object.keys(M).join(), keys);
});

test('tenues vues : une nouvelle tenue est non vue jusqu’à l’ouverture, markOutfitsSeen est stable', async () => {
  const { createInitialState } = await import('../../static/jeu/js/economy.js');
  const { unseenOutfits, markOutfitsSeen } = await import('../../static/jeu/js/outfits.js');
  const start = createInitialState(0);
  assert.deepEqual(unseenOutfits(start), []);
  const later = { ...start, stage: 1 };
  assert.deepEqual(unseenOutfits(later), ['orange']);
  const seen = markOutfitsSeen(later);
  assert.deepEqual(unseenOutfits(seen), []);
  assert.equal(markOutfitsSeen(seen), seen);
});
