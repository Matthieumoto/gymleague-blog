import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { S } from './helpers.mjs';
import { installFakeDocument, fakeTimers } from './helpers/fake-dom.mjs';

const VIEW = { play: { reticle: true, veil: null, pause: false, movement: true }, start: { reticle: false, veil: 'start', pause: false, movement: false },
  resume: { reticle: false, veil: 'resume', pause: false, movement: false }, pause: { reticle: false, veil: null, pause: true, movement: false } };
const AZERTY = { KeyW: 'Z', KeyA: 'Q', KeyS: 'S', KeyD: 'D', KeyE: 'E', Escape: 'Échap', KeyF: 'F', Tab: 'Tab', ShiftLeft: 'Maj gauche' };

async function setup(extra = {}) {
  const env = installFakeDocument();
  const { createHud } = await S('fp/hud.js');
  const { DEFAULT_SETTINGS } = await S('fp/settings.js');
  const root = env.doc.createElement('div');
  const timers = fakeTimers();
  const log = { resume: 0, changes: [], rebinds: [], resets: 0 };
  const hud = createHud({ root, settings: DEFAULT_SETTINGS, keyLabel: (c) => AZERTY[c] ?? c, timers,
    onResume: () => { log.resume += 1; }, onSettingChange: (n, v) => log.changes.push([n, v]),
    onRebind: (a, c) => { log.rebinds.push([a, c]); return c === 'KeyX' ? { ok: false, message: 'Refusé.' } : { ok: true, message: '' }; },
    onResetKeys: () => { log.resets += 1; }, ...extra });
  return { env, hud, root, timers, log, DEFAULT_SETTINGS, $: (sel) => root.querySelector(sel), done: () => { hud.dispose(); env.restore(); } };
}

test('HUD : réticule de taille réglable, masqué hors du jeu', async () => {
  const t = await setup();
  const ret = t.$('.fp-reticle');
  assert.equal(ret.getAttribute('aria-hidden'), 'true');
  assert.equal(ret.dataset.size, 'medium');
  t.hud.show(VIEW.start);
  assert.equal(ret.hidden, true);
  t.hud.show(VIEW.play);
  assert.equal(ret.hidden, false);
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, reticle: 'large' });
  assert.equal(ret.dataset.size, 'large');
  t.done();
});

test('HUD : voile de départ puis « Clique pour reprendre », le clic appelle onResume tout de suite', async () => {
  const t = await setup();
  t.hud.show(VIEW.start);
  const veil = t.$('.fp-veil');
  assert.equal(veil.hidden, false);
  assert.match(veil.textContent, /Clique pour jouer/);
  assert.match(veil.textContent, /Z Q S D/, 'touches selon la disposition du clavier');
  assert.equal(t.env.doc.activeElement, t.$('.fp-veil-btn'), 'focus clavier sur le voile');
  t.$('.fp-veil-btn').click();
  assert.equal(t.log.resume, 1);
  t.hud.show(VIEW.resume);
  assert.match(veil.textContent, /Clique pour reprendre/);
  t.hud.show(VIEW.play);
  assert.equal(veil.hidden, true);
  t.done();
});

test('HUD : invite d’interaction « E  Lever le rideau à moitié », touche selon le réglage', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setPrompt({ text: 'Lever le rideau à moitié' });
  const p = t.$('.fp-prompt');
  assert.equal(p.hidden, false);
  assert.equal(p.querySelector('kbd').textContent, 'E');
  assert.equal(p.querySelector('.fp-prompt-text').textContent, 'Lever le rideau à moitié');
  assert.equal(t.$('.fp-reticle').dataset.target, 'on');
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, keys: { ...t.DEFAULT_SETTINGS.keys, interact: 'KeyF' } });
  assert.equal(p.querySelector('kbd').textContent, 'F');
  t.hud.setPrompt({ text: 'Retirer le drap', hold: true });
  assert.equal(p.querySelector('.fp-prompt-text').textContent, 'Retirer le drap (maintenir)');
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, holdMode: 'toggle' });
  assert.equal(p.querySelector('.fp-prompt-text').textContent, 'Retirer le drap');
  t.hud.setPrompt(null);
  assert.equal(p.hidden, true);
  assert.equal(t.$('.fp-reticle').dataset.target, 'off');
  t.hud.setPrompt({ text: 'Caché' });
  t.hud.show(VIEW.pause);
  assert.equal(p.hidden, true, 'pas d’invite hors du jeu');
  t.done();
});

test('HUD : texte toujours inséré comme texte (jamais interprété)', async () => {
  const t = await setup();
  t.hud.show(VIEW.play);
  t.hud.setPrompt({ text: '<img src=x onerror=alert(1)>' });
  assert.equal(t.$('.fp-prompt-text').textContent, '<img src=x onerror=alert(1)>');
  assert.equal(t.root.querySelectorAll('img').length, 0);
  t.hud.flash('<b>gras</b>');
  assert.equal(t.root.querySelectorAll('b').length, 0);
  t.done();
});

test('aucun innerHTML ni console.log dans la couche fp/', () => {
  const dir = new URL('../../static/jeux/gym-tycoon/js/fp/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    const code = src.replace(/^\s*\/\/.*$/gm, '');
    assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|eval\(|new Function/.test(code), false, f);
    assert.equal(/console\.log/.test(code), false, f);
    assert.ok(src.split('\n').length <= 400, `${f} : 400 lignes au plus`);
  }
});

test('HUD : heure de jeu et caisse, mises à jour seulement quand elles changent', async () => {
  const t = await setup();
  assert.equal(t.$('.fp-status').hidden, true, 'pas de panneau vide avant la première valeur');
  t.hud.setStatus({ clock: '17 h 30', cash: '386,00 €' });
  assert.equal(t.$('.fp-status').hidden, false);
  assert.equal(t.$('.fp-clock').textContent, '17 h 30');
  assert.equal(t.$('.fp-cash').textContent, '386,00 €');
  const node = t.$('.fp-clock').firstChild;
  t.hud.setStatus({ clock: '17 h 30', cash: '386,00 €' });
  assert.equal(t.$('.fp-clock').firstChild, node, 'pas de réécriture à chaque image');
  t.hud.setStatus({ cash: '0,00 €' });
  assert.equal(t.$('.fp-clock').textContent, '17 h 30');
  assert.equal(t.$('.fp-cash').textContent, '0,00 €');
  t.done();
});

test('HUD : message bref annoncé puis masqué', async () => {
  const { FLASH_MS } = await S('fp/hud.js');
  const t = await setup();
  t.hud.flash('Rideau levé à moitié.');
  const f = t.$('.fp-flash');
  assert.equal(f.getAttribute('role'), 'status');
  assert.equal(f.hidden, false);
  assert.equal(f.textContent, 'Rideau levé à moitié.');
  t.timers.run(FLASH_MS - 10);
  t.hud.flash('Courant rétabli.');
  t.timers.run(20);
  assert.equal(f.hidden, false, 'un nouveau message relance le délai');
  t.timers.run(FLASH_MS);
  assert.equal(f.hidden, true);
  t.done();
});

test('HUD : sous-titres des sons seulement si le réglage est activé, dédoublonnés et bornés', async () => {
  const { CAPTION_MS, MAX_CAPTIONS } = await S('fp/hud.js');
  const t = await setup();
  t.hud.caption({ text: 'Clochette du comptoir' });
  assert.equal(t.root.querySelectorAll('.fp-caption').length, 0);
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, captions: true });
  t.hud.caption({ text: 'Clochette du comptoir' });
  t.hud.caption({ text: 'Pas sur le parquet', minor: true });
  t.hud.caption({ text: 'Pas sur le parquet', minor: true });
  const items = t.root.querySelectorAll('.fp-caption');
  assert.equal(items.length, 2);
  assert.equal(items[1].classList.contains('fp-minor'), true);
  assert.equal(items[0].textContent, '[Clochette du comptoir]');
  for (let i = 0; i < MAX_CAPTIONS + 2; i += 1) t.hud.caption({ text: `Son ${i}` });
  assert.equal(t.root.querySelectorAll('.fp-caption').length, MAX_CAPTIONS);
  t.timers.run(CAPTION_MS);
  assert.equal(t.root.querySelectorAll('.fp-caption').length, 0);
  t.hud.caption('Tiroir-caisse');
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, captions: false });
  assert.equal(t.root.querySelectorAll('.fp-caption').length, 0, 'désactiver efface');
  t.done();
});

test('menu pause : visible en pause, focus sur Reprendre, Reprendre appelle onResume', async () => {
  const t = await setup();
  const menu = t.$('.fp-pause');
  assert.equal(menu.hidden, true);
  t.hud.show(VIEW.pause);
  assert.equal(menu.hidden, false);
  assert.equal(menu.getAttribute('role'), 'dialog');
  assert.equal(menu.getAttribute('aria-modal'), 'true');
  assert.equal(t.$('.fp-beta').textContent, 'Bêta', 'la bêta se dit dans le menu pause');
  const resume = t.$('.fp-resume');
  assert.equal(resume.textContent, 'Reprendre');
  assert.equal(t.env.doc.activeElement, resume);
  resume.click();
  assert.equal(t.log.resume, 1);
  t.done();
});

test('menu pause : chaque curseur, case et liste a une étiquette accessible', async () => {
  const t = await setup();
  const controls = [...t.root.querySelectorAll('input'), ...t.root.querySelectorAll('select')];
  assert.ok(controls.length >= 8);
  for (const c of controls) {
    const id = c.getAttribute('id');
    assert.ok(id, 'identifiant présent');
    assert.ok(t.root.querySelector(`label[for="${id}"]`), `étiquette pour ${id}`);
  }
  for (const r of t.root.querySelectorAll('input[type="range"]')) {
    for (const k of ['min', 'max', 'step']) assert.ok(r.getAttribute(k) !== null, `${r.id} ${k}`);
  }
  t.done();
});

test('menu pause : modifier un réglage appelle onSettingChange avec une valeur typée', async () => {
  const t = await setup();
  const fov = t.$('#fp-set-fov'); fov.value = '90'; fov.fire('input');
  const vol = t.$('#fp-set-volume'); vol.value = '50'; vol.fire('input');
  const sens = t.$('#fp-set-sensitivity'); sens.value = '2.5'; sens.fire('input');
  const cap = t.$('#fp-set-captions'); cap.checked = true; cap.fire('change');
  const inv = t.$('#fp-set-invertY'); inv.checked = true; inv.fire('change');
  const ret = t.$('#fp-set-reticle'); ret.value = 'large'; ret.fire('change');
  const hold = t.$('#fp-set-holdMode'); hold.value = 'toggle'; hold.fire('change');
  assert.deepEqual(t.log.changes, [['fov', 90], ['volume', 0.5], ['sensitivity', 2.5], ['captions', true], ['invertY', true], ['reticle', 'large'], ['holdMode', 'toggle']]);
  t.done();
});

test('menu pause : les contrôles reflètent les réglages, avec des valeurs lisibles', async () => {
  const t = await setup();
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, fov: 92, volume: 0.35, sensitivity: 1.5, headBob: false, reticle: 'small' });
  assert.equal(t.$('#fp-set-fov').value, '92');
  assert.equal(t.$('#fp-set-volume').value, '35');
  assert.equal(t.$('#fp-set-headBob').checked, false);
  assert.equal(t.$('#fp-set-reticle').value, 'small');
  assert.equal(t.$('#fp-out-fov').textContent, '92°');
  assert.match(t.$('#fp-out-volume').textContent, /^35\s%$/u);
  assert.equal(t.$('#fp-out-sensitivity').textContent, '1,5');
  t.done();
});

test('menu pause : réaffecter une touche au clavier, Échap annule sans fermer le menu', async () => {
  const t = await setup();
  const btn = t.$('.fp-rebind[data-action="forward"]');
  assert.equal(btn.textContent, 'Z');
  assert.match(btn.getAttribute('aria-label'), /Avancer : Z/);
  btn.click();
  assert.match(btn.textContent, /Appuie sur une touche/);
  const esc = btn.fire('keydown', { code: 'Escape' });
  assert.equal(esc.stopped, true, 'Échap ne remonte pas jusqu’à la pause');
  assert.deepEqual(t.log.rebinds, []);
  assert.equal(btn.textContent, 'Z');
  btn.click();
  const tab = btn.fire('keydown', { code: 'Tab' });
  assert.equal(tab.defaultPrevented, true, 'Tab peut être choisie');
  assert.deepEqual(t.log.rebinds, [['forward', 'Tab']]);
  btn.click();
  btn.fire('keydown', { code: 'KeyX' });
  assert.match(t.$('.fp-menu-msg').textContent, /Refusé/);
  btn.fire('keydown', { code: 'KeyY' });
  assert.equal(t.log.rebinds.length, 2, 'hors capture, une touche ne réaffecte rien');
  btn.click(); btn.fire('blur');
  assert.equal(btn.textContent, 'Z', 'perte du focus : capture annulée');
  t.$('.fp-reset-keys').click();
  assert.equal(t.log.resets, 1);
  t.done();
});

test('HUD : libellés de touches mis à jour quand la carte du clavier arrive', async () => {
  const t = await setup({ keyLabel: (c) => c.replace(/^Key/, '') });
  t.hud.show(VIEW.start);
  assert.match(t.$('.fp-veil').textContent, /W A S D/);
  t.hud.setKeyLabel((c) => AZERTY[c] ?? c);
  assert.match(t.$('.fp-veil').textContent, /Z Q S D/);
  assert.equal(t.$('.fp-rebind[data-action="forward"]').textContent, 'Z');
  t.done();
});

test('HUD : dispose retire l’interface et annule les minuteurs', async () => {
  const t = await setup();
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, captions: true });
  t.hud.flash('x'); t.hud.caption({ text: 'y' });
  t.hud.dispose();
  assert.equal(t.root.children.length, 0);
  assert.equal(t.timers.size, 0);
  t.env.restore();
});

test('menu pause : actions supplémentaires fournies par la page (vue plan, quitter), chacune un vrai bouton', async () => {
  const log = [];
  const t = await setup({ menuActions: [{ id: 'plan', label: 'Vue plan', onClick: () => log.push('plan') }, { id: 'quit', label: 'Sauvegarder et quitter', onClick: () => log.push('quit') }] });
  const buttons = t.root.querySelectorAll('.fp-menu-action');
  assert.deepEqual(buttons.map((b) => b.textContent), ['Vue plan', 'Sauvegarder et quitter']);
  assert.ok(buttons.every((b) => b.getAttribute('type') === 'button'));
  buttons[1].click(); buttons[0].click();
  assert.deepEqual(log, ['quit', 'plan']);
  t.done();
});

test('HUD : message bref de durée réglable (avis important, lu plus longtemps)', async () => {
  const t = await setup();
  const { FLASH_MS } = await S('fp/hud.js');
  t.hud.flash('Nouveau plan du local', { ms: FLASH_MS * 3 });
  t.timers.run(FLASH_MS + 1);
  assert.equal(t.$('.fp-flash').hidden, false, 'encore affiché après la durée ordinaire');
  t.timers.run(FLASH_MS * 2);
  assert.equal(t.$('.fp-flash').hidden, true);
  t.hud.flash('Bref'); t.timers.run(FLASH_MS + 1);
  assert.equal(t.$('.fp-flash').hidden, true, 'durée ordinaire par défaut');
  t.done();
});

test('accessibilité : invite et sous-titres annoncés aux lecteurs d’écran (zones vivantes polies)', async () => {
  const t = await setup();
  const p = t.$('.fp-prompt');
  assert.equal(p.getAttribute('role'), 'status'); assert.equal(p.getAttribute('aria-live'), 'polite');
  const c = t.$('.fp-captions');
  assert.equal(c.getAttribute('role'), 'log'); assert.equal(c.getAttribute('aria-live'), 'polite');
  t.done();
});

test('accessibilité : le menu pause garde le focus (Tab et Maj+Tab bouclent) et le rend à la fermeture', async () => {
  const t = await setup();
  const stage = t.env.doc.createElement('canvas'); t.root.append(stage); stage.focus();
  t.hud.show(VIEW.play); t.hud.show(VIEW.pause);
  const menu = t.$('.fp-pause'); const resume = t.$('.fp-resume');
  assert.equal(t.env.doc.activeElement, resume);
  t.$('#fp-tab-keys').click();   // J1c : réglages par rubrique, « Touches par défaut » est le dernier bouton de Touches
  const last = t.$('.fp-reset-keys');
  last.focus();
  const ev = last.fire('keydown', { key: 'Tab', code: 'Tab' });
  assert.equal(ev.defaultPrevented, true);
  assert.equal(t.env.doc.activeElement.classList.contains('fp-resume'), true, 'Tab sur le dernier revient au premier');
  const back = resume.fire('keydown', { key: 'Tab', code: 'Tab', shiftKey: true });
  assert.equal(back.defaultPrevented, true);
  assert.equal(t.env.doc.activeElement, last, 'Maj+Tab sur le premier va au dernier');
  const volume = t.$('#fp-set-volume'); volume.focus();
  const mid = volume.fire('keydown', { key: 'Tab', code: 'Tab' });
  assert.equal(mid.defaultPrevented, false, 'au milieu, le navigateur avance normalement');
  assert.ok(menu.contains(t.env.doc.activeElement));
  t.hud.show(VIEW.play);
  assert.equal(t.env.doc.activeElement, stage, 'focus rendu à l’élément d’avant la pause');
  t.hud.show(VIEW.pause); t.hud.show(VIEW.resume);
  assert.equal(t.env.doc.activeElement, t.$('.fp-veil-btn'), 'vers le voile : focus sur le voile');
  t.done();
});

test('accessibilité : le menu pause propose les sous-titres tant qu’ils sont coupés', async () => {
  const t = await setup();
  const tip = t.$('.fp-menu-tip');
  assert.equal(tip.hidden, false);
  assert.match(tip.textContent, /Sous-titres des sons/);
  t.hud.setSettings({ ...t.DEFAULT_SETTINGS, captions: true });
  assert.equal(tip.hidden, true);
  t.done();
});

test('HUD : une page de plus dans le carnet se marque six secondes à côté de l’heure, sans un mot ; lue, la marque s’en va tout de suite', async () => {
  const { PAGE_MS } = await S('fp/hud.js'); const t = await setup(); const e = t.$('.fp-page'); assert.equal(e.hidden, true); assert.equal(e.getAttribute('aria-hidden'), 'true'); assert.equal(e.textContent, ''); assert.equal(e.parentNode, t.hud.statusEl);
  t.hud.markPage(); assert.equal(e.hidden, false); t.timers.run(PAGE_MS - 100); assert.equal(e.hidden, false); t.hud.markPage(); t.timers.run(PAGE_MS - 100); assert.equal(e.hidden, false, 'une seconde page relance le délai'); t.timers.run(200); assert.equal(e.hidden, true); t.hud.markPage(); t.hud.markPage(false); assert.equal(e.hidden, true); t.done();
});
