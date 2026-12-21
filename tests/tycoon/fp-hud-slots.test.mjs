import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { S } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

const VIEW = Object.freeze({ play: { reticle: true, veil: null, pause: false }, pause: { reticle: false, veil: null, pause: true },
  cursor: { reticle: false, veil: null, pause: false }, resume: { reticle: false, veil: 'resume', pause: false } });
const CAM = Object.freeze({ x: 6, y: 1.65, z: 2, yaw: 0, pitch: 0, fov: 75 });
const VP = Object.freeze({ width: 1600, height: 900 });

async function setup(extra = {}) {
  const env = installFakeDocument();
  const { createHud } = await S('fp/hud.js');
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const root = env.doc.createElement('div');
  const timers = fakeTimers();
  const log = { stand: 0 };
  const hud = createHud({ root, settings: DEFAULT_SETTINGS, keyLabel: (c) => c.replace(/^Key/, ''), timers, onStand: () => { log.stand += 1; }, ...extra });
  return { env, hud, root, timers, log, DEFAULT_SETTINGS, $: (sel) => root.querySelector(sel), done: () => { hud.dispose(); env.restore(); } };
}

const SLOTS = ['.fp-radial', '.fp-edges', '.fp-waiting', '.fp-hold', '.fp-clean', '.fp-tool', '.fp-monitor', '.fp-place'];

test('HUD J1b : emplacements présents, tous masqués au départ, sous le voile et le menu pause', async () => {
  const t = await setup();
  for (const sel of SLOTS) {
    assert.ok(t.$(sel), `${sel} présent`);
    assert.equal(t.$(sel).hidden, true, `${sel} masqué au départ`);
  }
  const kids = t.$('.fp-hud').children;
  const at = (cls) => kids.findIndex((k) => k.classList.contains(cls));
  for (const sel of SLOTS) assert.ok(at(sel.slice(1)) < at('fp-veil'), `${sel} sous le voile`);
  t.done();
});

test('HUD J1b : choix en cercle visible en jeu seulement ; région annoncée hors du cercle (toujours présente)', async () => {
  const t = await setup();
  const { openRadial, radialMove, CLOSED_RADIAL } = await S('fp/radial.js');
  const s = openRadial({ visitId: 'v3', name: 'Nora', need: 'le banc', canRotate: true });
  t.hud.show(VIEW.play);
  t.hud.setRadial(s);
  assert.equal(t.$('.fp-radial').hidden, false);
  const live = t.$('.fp-radial-live');
  assert.ok(live && !t.$('.fp-radial').contains(live), 'zone annoncée persistante');
  assert.match(live.textContent, /Nora attend le banc/);
  assert.match(t.$('.fp-radial-hint').textContent, /clic ou E/);
  assert.match(t.$('.fp-radial-hint').textContent, /clic droit pour annuler$/, 'annuler sans libérer la souris (JOU-02)');
  t.hud.show(VIEW.pause);
  assert.equal(t.$('.fp-radial').hidden, true, 'menu pause : masqué');
  t.hud.show(VIEW.play);
  assert.equal(t.$('.fp-radial').hidden, false, 'reprise : de retour');
  t.hud.setRadial(radialMove(s, 40, 30));
  assert.equal(t.root.querySelectorAll('.fp-radial-sector').find((n) => n.dataset.choice === 'wait').dataset.active, 'true');
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, keys: { ...t.DEFAULT_SETTINGS.keys, interact: 'KeyF' } });
  assert.match(t.$('.fp-radial-hint').textContent, /clic ou F/, 'touche d’interaction suivie');
  t.hud.setKeyLabel((c) => (c === 'KeyF' ? 'Ф' : c));
  assert.match(t.$('.fp-radial-hint').textContent, /clic ou Ф/);
  t.hud.setRadial(CLOSED_RADIAL);
  assert.equal(t.$('.fp-radial').hidden, true);
  t.hud.setRadial(null);
  assert.equal(t.$('.fp-radial').hidden, true);
  t.done();
});

test('HUD J1b : indicateurs et liste « En attente » en jeu ; masqués en pause et sous le voile', async () => {
  const t = await setup();
  const { placeIndicators } = await S('fp/indicators.js');
  const signals = [{ kind: 'counter', id: 'v4', name: 'Malik', minutes: 2, x: 11, z: 2.5 }, { kind: 'call', id: 'c1', name: 'Marc', x: 1.2, z: 3.9 }];
  t.hud.show(VIEW.play);
  t.hud.setIndicators(placeIndicators(signals, CAM, VP));
  t.hud.setWaiting(signals);
  assert.equal(t.$('.fp-edges').hidden, false);
  assert.equal(t.root.querySelectorAll('.fp-edge').length, 2);
  assert.equal(t.$('.fp-waiting').hidden, false);
  assert.deepEqual(t.$('.fp-waiting').querySelectorAll('li').map((l) => l.textContent), ['Appel de Marc au bureau', 'Malik attend au comptoir · 2\u00a0min']);
  t.hud.show(VIEW.resume);
  assert.equal(t.$('.fp-edges').hidden, true);
  assert.equal(t.$('.fp-waiting').hidden, true);
  t.hud.show(VIEW.play);
  assert.equal(t.$('.fp-waiting').hidden, false);
  t.hud.setIndicators([]); t.hud.setWaiting([]);
  assert.equal(t.$('.fp-edges').hidden, true);
  assert.equal(t.$('.fp-waiting').hidden, true);
  t.done();
});

// JOU-04 : en vue plan, la salle vit (le temps court) ; la liste « En attente » reste visible, avec la touche pour revenir en
// main et servir. Les indicateurs en bord d'écran restent propres à la première personne.
test('HUD J1b : en vue plan, liste « En attente » visible avec « Tab : revenir en main pour servir »', async () => {
  const t = await setup();
  const signals = [{ kind: 'counter', id: 'v4', name: 'Nora', label: 'attend au comptoir', minutes: 1, x: 2.8, z: 1 }];
  t.hud.show(VIEW.cursor);
  t.hud.setWaiting(signals);
  assert.equal(t.$('.fp-waiting').hidden, true, 'sous un écran en première personne : masquée');
  t.hud.setPlanView(true);
  assert.equal(t.$('.fp-waiting').hidden, false, 'vue plan : visible');
  assert.deepEqual(t.$('.fp-waiting').querySelectorAll('li').map((l) => l.textContent), ['Nora attend au comptoir · 1\u00a0min']);
  assert.equal(t.$('.fp-waiting-hint').hidden, false);
  assert.equal(t.$('.fp-waiting-hint').textContent, 'Tab : revenir en main pour servir');
  t.hud.setIndicators([{ key: 'counter:v4', kind: 'counter', id: 'v4', name: 'Nora', text: 'Nora', x: 10, y: 10, angle: 0, behind: false, urgent: false }]);
  assert.equal(t.$('.fp-edges').hidden, true, 'pas d’indicateur de bord en vue plan');
  t.hud.setWaiting([]);
  assert.equal(t.$('.fp-waiting').hidden, true, 'rien en attente : masquée');
  t.hud.setWaiting(signals);
  t.hud.setPlanView(false); t.hud.show(VIEW.play);
  assert.equal(t.$('.fp-waiting').hidden, false);
  assert.equal(t.$('.fp-waiting-hint').hidden, true, 'en main : pas d’aide de retour');
  t.done();
  const r = await setup({ settings: { ...t.DEFAULT_SETTINGS, keys: { ...t.DEFAULT_SETTINGS.keys, plan: 'KeyV' } } });
  r.hud.setPlanView(true); r.hud.setWaiting(signals);
  assert.equal(r.$('.fp-waiting-hint').textContent, 'V : revenir en main pour servir', 'touche réaffectée');
  r.done();
});

test('HUD J1b : anneau de maintien (barre de progression 0 à 100, libellé), masqué au repos', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setHold({ progress: 0.5, label: 'Retirer le drap' });
  const ring = t.$('.fp-hold');
  assert.equal(ring.hidden, false);
  assert.equal(ring.getAttribute('role'), 'progressbar');
  assert.equal(ring.getAttribute('aria-valuenow'), '50');
  assert.equal(ring.getAttribute('aria-label'), 'Retirer le drap');
  assert.equal(ring.style['--fp-progress'] ?? ring.style.getPropertyValue?.('--fp-progress'), '0.5');
  t.hud.setHold({ progress: 7, label: 'x' });
  assert.equal(ring.getAttribute('aria-valuenow'), '100', 'borné');
  t.hud.setHold({ progress: Number.NaN });
  assert.equal(ring.getAttribute('aria-valuenow'), '0');
  t.hud.setHold(null);
  assert.equal(ring.hidden, true);
  t.done();
});

test('HUD J1b : pourcentage de nettoyage (arrondi vers le bas, 100 % seulement à la fin), barre', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setClean({ label: 'Banc', percent: 42.7 });
  const c = t.$('.fp-clean');
  assert.equal(c.hidden, false);
  assert.match(c.querySelector('.fp-clean-label').textContent, /^Banc\s:\s42\s%$/u);
  assert.equal(c.getAttribute('aria-valuenow'), '42');
  assert.equal(c.querySelector('.fp-clean-bar').style.width, '42%');
  t.hud.setClean({ label: 'Banc', percent: 99.6 });
  assert.match(c.querySelector('.fp-clean-label').textContent, /99\s%/u, 'jamais 100 % avant la fin');
  t.hud.setClean({ label: 'Banc', percent: 100, done: true });
  assert.match(c.querySelector('.fp-clean-label').textContent, /^Banc propre$/u);
  assert.equal(c.dataset.done, 'true');
  t.hud.setClean({ label: '<b>x</b>', percent: -5 });
  assert.equal(c.getAttribute('aria-valuenow'), '0');
  assert.equal(t.root.querySelectorAll('b').length, 0);
  t.hud.setClean(null);
  assert.equal(c.hidden, true);
  t.done();
});

test('HUD J1b : outil en main (chiffon) : icône, texte, réticule changé', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setTool('cloth');
  assert.equal(t.$('.fp-tool').hidden, false);
  assert.equal(t.$('.fp-tool-text').textContent, 'Chiffon en main');
  assert.equal(t.$('.fp-reticle').dataset.tool, 'cloth');
  t.hud.show(VIEW.pause);
  assert.equal(t.$('.fp-tool').hidden, true);
  t.hud.show(VIEW.play);
  t.hud.setTool('marteau');
  assert.equal(t.$('.fp-tool').hidden, true, 'outil inconnu : rien');
  assert.equal(t.$('.fp-reticle').dataset.tool, 'none');
  t.hud.setTool(null);
  assert.equal(t.$('.fp-reticle').dataset.tool, 'none');
  t.done();
});

test('HUD J1b : cadre d’écran du PC assis : écran où monter les onglets, « Se lever », focus', async () => {
  const t = await setup();
  t.hud.show(VIEW.cursor);
  const m = t.$('.fp-monitor');
  t.hud.setMonitor({ open: true, title: 'PC du bureau' });
  assert.equal(m.hidden, false, 'visible avec la souris libre');
  assert.equal(m.getAttribute('role'), 'dialog');
  assert.match(m.getAttribute('aria-label'), /PC du bureau/);
  assert.equal(t.$('.fp-monitor-title').textContent, 'PC du bureau');
  assert.ok(m.contains(t.hud.monitorScreen) && t.hud.monitorScreen.classList.contains('fp-monitor-screen'));
  assert.equal(t.env.doc.activeElement, t.hud.monitorScreen, 'focus dans l’écran');
  const stand = t.$('.fp-monitor-stand');
  assert.equal(stand.getAttribute('type'), 'button');
  assert.match(stand.textContent, /Se lever/);
  stand.click();
  assert.equal(t.log.stand, 1);
  t.hud.setMonitor({ open: true, title: 'PC du bureau' });
  assert.equal(t.log.stand, 1);
  t.hud.setMonitor({ open: false });
  assert.equal(m.hidden, true);
  t.hud.setMonitor(null);
  assert.equal(m.hidden, true);
  t.done();
});

test('HUD J1b : pose en main : message de validatePlacement, ton, hachures ; visible aussi en vue plan', async () => {
  const t = await setup();
  const { ghostLook } = await S('fp/placement.js');
  t.hud.show(VIEW.cursor);
  t.hud.setPlacement(ghostLook({ ok: false, message: 'Superposition avec Banc bleu.' }, { step: 0.5 }));
  const p = t.$('.fp-place');
  assert.equal(p.hidden, false);
  assert.equal(p.dataset.tone, 'refused');
  assert.equal(p.dataset.hatched, 'true');
  assert.equal(p.querySelector('.fp-place-msg').textContent, 'Superposition avec Banc bleu.');
  assert.match(p.querySelector('.fp-place-hint').textContent, /R pour pivoter/);
  assert.equal(p.getAttribute('aria-live'), 'polite');
  t.hud.setPlacement(ghostLook({ ok: true }, { step: 0.25 }));
  assert.equal(p.dataset.tone, 'ok');
  t.hud.setPlacement(null);
  assert.equal(p.hidden, true);
  t.done();
});

test('HUD J1b : dispose retire tout, aucun minuteur ; styles des emplacements présents dans hud.css', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setTool('cloth'); t.hud.setHold({ progress: 0.2, label: 'x' });
  t.hud.dispose();
  assert.equal(t.root.children.length, 0);
  assert.equal(t.timers.size, 0);
  t.env.restore();
  const css = readFileSync(new URL('../../static/jeux/gym-tycoon/js/fp/hud.css', import.meta.url), 'utf8');
  for (const sel of [...SLOTS, '.fp-radial-sector', '.fp-edge', '.fp-sr', '.fp-reticle[data-tool="cloth"]', '.fp-monitor-screen', '.fp-place[data-hatched="true"]']) {
    assert.ok(css.includes(sel), `style ${sel}`);
  }
  assert.match(css, /prefers-reduced-motion/);
});

test('HUD J1b : le choix en cercle prend le centre ; anneau et nettoyage s’effacent tant qu’il est ouvert', async () => {
  const t = await setup();
  const { openRadial, radialCancel } = await S('fp/radial.js');
  t.hud.show(VIEW.play);
  t.hud.setHold({ progress: 0.3, label: 'Retirer le drap' });
  t.hud.setClean({ label: 'Banc', percent: 10 });
  assert.equal(t.$('.fp-hold').hidden, false);
  assert.equal(t.$('.fp-clean').hidden, false);
  const open = openRadial({ visitId: 'v1', name: 'Nora', need: 'le banc', canRotate: true });
  t.hud.setRadial(open);
  assert.equal(t.$('.fp-radial').hidden, false);
  assert.equal(t.$('.fp-hold').hidden, true, 'anneau effacé sous le cercle');
  assert.equal(t.$('.fp-clean').hidden, true, 'nettoyage effacé sous le cercle');
  t.hud.setHold({ progress: 0.5, label: 'Retirer le drap' });
  assert.equal(t.$('.fp-hold').hidden, true, 'reste effacé si on le met à jour');
  t.hud.setRadial(radialCancel(open));
  assert.equal(t.$('.fp-hold').hidden, false, 'revient à la fermeture');
  assert.equal(t.$('.fp-clean').hidden, false);
  t.done();
});
