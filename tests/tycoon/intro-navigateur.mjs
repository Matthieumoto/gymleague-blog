// L'intro et la première nuit dans un vrai navigateur (contrat docs/jeux/J3B-HISTOIRE.md, lot 5), sans compte, au clavier réel.
// 1. Partie neuve : « Commencer », les trois gestes, 80 s d'intro, puis la nuit jusqu'à la fin de Q01 : rideau, rue, courant, appel de l'inconnu,
//    prénom écrit, ménage (la façade, sauf la dernière toile), photo, lendemain, bonnet et mot de Marc, page du carnet. Puis la page est rechargée.
// 2. Partie neuve passée dès l'écran d'avant, puis passée en route : la phrase, la même salle. Sans compte, une page rechargée est toujours une partie
//    neuve : ce que devient une vraie sauvegarde se vérifie dans tests/e2e-compte/tycoon-e2e.mjs.
// 3. « Revoir l'intro » : en entier avant le rideau, en noir après. La partie est la même au caractère près.
// La souris capturée est jouée par la page (un navigateur sans écran la refuse). Rapport JSON, code de sortie 1 au moindre écart ou
// à la moindre erreur écrite par le jeu (« Gym Tycoon : … »).
//   GL_PORT=8164 GL_SHOTS_DIR=/chemin node tests/tycoon/intro-navigateur.mjs      (GL_HEADLESS=0 : avec écran)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { allowCapture, createCleaningRobot, nextMorning } from './robot-menage.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const STATIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../static'); const PORT = Number(process.env.GL_PORT ?? 8164); const BASE = `http://127.0.0.1:${PORT}/jeux/gym-tycoon/?local=1`;
const SHOTS = process.env.GL_SHOTS_DIR ?? mkdtempSync(path.join(tmpdir(), 'tycoon-intro-')); mkdirSync(SHOTS, { recursive: true }); const EYE = 1.65; const SLOW_MS = 25; const NEXT = 'Le lendemain. Tu as dormi dans le bureau.';

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', STATIC], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ headless: process.env.GL_HEADLESS !== '0', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const report = { intro: {}, nuit: {}, passer: {}, revoir: {}, captures: SHOTS, ecarts: [], erreurs: [] }; const check = (yes, what, more = '') => { if (!yes) report.ecarts.push(`${what}${more === '' ? '' : ` : ${typeof more === 'string' ? more : JSON.stringify(more)}`}`); return Boolean(yes); };

let page = null; let shot = 0;
const pause = (ms) => page.waitForTimeout(ms); const mode = () => page.evaluate(() => window.__tycoon.fp.mode()); const game = (fn, arg = null) => page.evaluate(`(${fn.toString()})(window.__tycoon.game, ${JSON.stringify(arg)})`);
const shown = (sel) => page.evaluate((s) => { const e = document.querySelector(s); return e && !e.hidden ? e.textContent.trim() : null; }, sel); const capture = async (name) => { shot += 1; await page.screenshot({ path: path.join(SHOTS, `intro-${String(shot).padStart(2, '0')}-${name}.png`) }); };
async function until(test, maxMs, stepMs = 60) { const end = Date.now() + maxMs; for (;;) { const v = await test(); if (v) return v; if (Date.now() > end) return null; await pause(stepMs); } }
const look = (x, z, t) => page.evaluate(([a, b, c, eye]) => { const dx = c.x - a; const dz = c.z - b; window.__tycoon.fp.teleport(a, b, Math.atan2(dx, dz), Math.atan2(c.y - eye, Math.hypot(dx, dz))); }, [x, z, t, EYE]);
const playing = async () => (await mode()).story.intro === null && (await mode()).input === 'play'; const loaded = () => page.waitForFunction(() => window.__tycoon && !document.querySelector('.load') && document.getElementById('gate').hidden, null, { timeout: 60000 });
// Clarté (0 à 1) de la fenêtre de Marc et de ses deux voisines, vues du comptoir à travers la vitre sale.
async function panes() {
  await look(3.6, 2.9, { x: 4.15, y: 5.6, z: -11.93 }); await pause(400);
  return page.evaluate(() => { const { renderer } = window.__tycoon; renderer.draw(); const from = renderer.stage.renderer.domElement; const c = document.createElement('canvas'); c.width = from.width; c.height = from.height; const g = c.getContext('2d'); g.drawImage(from, 0, 0); const k = from.width / from.getBoundingClientRect().width;
    const clear = (x) => { let sum = 0; let n = 0; for (const y of [5.6, 5.9, 6.2]) for (const dx of [-0.3, -0.2, 0.2, 0.3]) { const p = renderer.screenOf(x + dx, -12, y); const [r, v, b] = g.getImageData(Math.round(p.x * k), Math.round(p.y * k), 1, 1).data; sum += (0.2126 * r + 0.7152 * v + 0.0722 * b) / 255; n += 1; } return Math.round((sum / n) * 1000) / 1000; }; return { marc: clear(4.15), voisines: [clear(6.65), clear(1.65)] }; });
}
async function open(query = '') {
  await page?.close(); page = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await allowCapture(page);
  page.on('pageerror', (e) => report.erreurs.push(`exception : ${e.message}`)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) report.erreurs.push(`${m.type()} : ${m.text()}`); });
  await page.goto(`${BASE}${query}`); await loaded(); await pause(400);
}
const openPause = async () => { await page.evaluate(() => document.exitPointerLock()); return until(async () => (await mode()).input === 'pause', 2000); };

// --- 1. L'intro entière, puis la nuit ---
async function playIntro() {
  const out = report.intro; out.avant = await shown('.intro-panel p'); out.focus = await page.evaluate(() => document.activeElement?.textContent ?? null); check(/bousculade/.test(out.avant ?? '') && out.focus === 'Commencer', 'écran d’avant', out); check((await mode()).paused, 'le temps du jeu court pendant l’intro');
  await page.evaluate(() => { window.__frames = []; let last = performance.now(); const f = (t) => { if (!window.__frames) return; window.__frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); }); await page.keyboard.press('Enter'); const t0 = Date.now(); const lines = []; const asked = []; let held = null;
  while ((await mode()).story.intro && Date.now() - t0 < 200000) {
    const [line, ask] = [await shown('.intro-line'), await shown('.intro-ask-text') && await shown('.intro-ask')]; if (line && line !== lines.at(-1)) { lines.push(line); if ([3, 6, 9, 13, 17].includes(lines.length)) await capture(`texte-${lines.length}`); }
    if (ask && !asked.includes(ask)) { asked.push(ask); if (/bonnet/.test(ask)) await page.keyboard.press('KeyE'); else { held = ask; await page.keyboard.down('KeyE'); } } else if (held && !ask) { await page.keyboard.up('KeyE'); held = null; } await pause(70);
  }
  await page.keyboard.up('KeyE'); const frames = await page.evaluate(() => { const f = window.__frames.slice(10); window.__frames = null; return f.sort((a, b) => a - b); }); Object.assign(out, { secondes: Math.round((Date.now() - t0) / 100) / 10, textes: lines.length, gestes: asked.length, image: { mediane: Math.round(frames[frames.length >> 1] * 10) / 10, pire: Math.round(frames.at(-1) * 10) / 10 } });
  const { pos } = await mode(); out.pose = [pos.x, pos.z, pos.yaw, pos.pitch].map((v) => Math.round(v * 1000) / 1000); check(JSON.stringify(out.pose) === JSON.stringify([5.536, 2.65, 2.094, -0.2]), 'pose de fin', out.pose); check(await playing(), 'le joueur n’a pas la main après l’intro', await mode()); check(out.secondes > 79 && out.secondes < 95, 'durée', out.secondes); check(lines.length >= 18 && asked.length === 3, 'textes et gestes', out); check(out.image.pire < SLOW_MS, 'image lente', out.image);
  check(await until(async () => /Regarde s’ils sont partis/.test(await shown('#objective') ?? ''), 3000), 'la carte de mission n’arrive pas'); await capture('premiere-nuit');
}
async function playNight() {
  const out = report.nuit; const robot = createCleaningRobot({ page, hold: () => page.keyboard.down('KeyE'), release: () => page.keyboard.up('KeyE') }); check(await shown('.fp-status') === null, 'la pilule devrait être vide', await shown('.fp-status'));
  await look(9, 0.65, { x: 9, y: 1.3, z: 0.03 }); await pause(150); await page.keyboard.press('KeyE'); check(await until(() => game((g) => g.state.quests.flags.curtain === true), 1500), 'rideau'); await pause(1200); await look(6, 1, { x: 6, y: 1.6, z: -6 }); await page.keyboard.down('KeyW'); out.rue = await until(() => shown('.fp-flash'), 6000); await page.keyboard.up('KeyW'); check(out.rue === 'Pas tout de suite.' && (await mode()).pos.z >= 0.29, 'vers la rue', out.rue); await capture('rue-vide');
  await look(0.625, 0.625, { x: 0.03, y: 1.5, z: 0.5 }); await pause(150); await page.keyboard.press('KeyE'); check(await until(() => game((g) => g.ringing()?.callId === 'marc_intro'), 1500), 'le téléphone ne sonne pas'); check(await until(() => page.evaluate(() => window.__tycoon.renderer.story.window?.visible === true), 4000), 'la fenêtre d’en face ne s’allume pas'); out.fenetre = await panes(); check(out.fenetre.marc > Math.max(...out.fenetre.voisines) + 0.03, 'la fenêtre de Marc se fond dans la façade', out.fenetre); await until(async () => /Le téléphone sonne au bureau/.test(await shown('.fp-waiting') ?? ''), 2000); out.attente = await shown('.fp-waiting');
  await look(1.6, 0.6, { x: 1.6, y: 1.2, z: 2 }); await page.keyboard.press('KeyT'); await page.locator('#sheet [role=dialog]').waitFor({ timeout: 3000 }); await pause(500); out.inconnu = await shown('#sheet .talk-who'); check(/Quelqu’un/.test(out.inconnu ?? '') && !/Marc/.test(out.inconnu), 'l’inconnu a un nom', out.inconnu); await capture('appel'); await page.keyboard.press('Digit1'); await pause(450); await page.keyboard.press('Enter'); await pause(300); const reste = await page.evaluate(() => ({ appel: !document.getElementById('sheet').hidden, vu: [...document.querySelectorAll('#sheet .talk-said p, #sheet .talk-name')].map((e) => Number(getComputedStyle(e).opacity)) })); check(reste.appel && reste.vu.length === 4 && reste.vu.every((o) => o === 1), 'Entrée trop tôt : tout se montre, l’appel reste ouvert', reste); await pause(1900); await page.keyboard.type('Zoé'); await capture('prenom'); await page.keyboard.press('Enter'); check(await until(async () => (await mode()).sheet === null, 2000) && await game((g) => g.state.hero?.name) === 'Zoé', 'prénom', await game((g) => g.state.hero)); check(/600,00/.test(await shown('.fp-status') ?? ''), 'la caisse paraît après l’appel');
  await game((g) => { for (const z of g.renov().zones) if (z.id !== 'web_1') g.cleanZone(z.id, 100); }); await pause(300); const web = await robot.holdOn('web_1'); check(web.ok, 'dernière toile', web); check(await until(async () => (await mode()).story.locked, 3000), 'la nuit finit'); await page.keyboard.press('KeyT'); check((await mode()).sheet === null && await shown('.fp-flash') === null, 'T pendant la fête'); await page.keyboard.press('Tab'); await page.locator('#pc').click({ timeout: 1500 }).catch(() => {}); check((await mode()).sheet === null, 'PC ouvert depuis la vue plan avant le lendemain', await mode()); if ((await mode()).view === 'plan') { await page.keyboard.press('Escape'); await pause(300); }
  const photo = await robot.photo({ day: 1, during: () => capture('photo') }); check(photo.ok, 'photo', photo); const matin = nextMorning(page); await until(() => page.evaluate(() => document.querySelector('.nextday')?.dataset.step === 'dark'), 20000); await page.keyboard.press('Tab'); await pause(100); check((await mode()).view === 'fp', 'Tab dans le noir : la vue plan s’ouvre', await mode()); out.lendemain = await matin; check(out.lendemain === NEXT, 'lendemain', out.lendemain); await until(async () => !(await mode()).story.locked, 5000); await pause(1500); await capture('bonnet'); const { pos } = await mode(); check(Math.abs(pos.x - 6) < 0.01 && Math.abs(pos.z - 2.4) < 0.01, 'place du matin', pos); check((await mode()).prompt === 'Ramasser ton bonnet', 'bonnet visé sans bouger', await mode());
  await page.keyboard.press('KeyE'); await pause(200); out.mot = await shown('.fp-subtitle'); check(/Ouvre ce soir si tu veux, Zoé\. Tu me diras/.test(out.mot ?? ''), 'mot de Marc', out.mot); check((await page.evaluate(() => window.__tycoon.fp.aim()?.id)) !== 'cap', 'le bonnet se vise encore'); out.page = await until(async () => { const f = await shown('.fp-flash'); return /carnet/.test(f ?? '') ? f : null; }, 15000); check(out.page === 'Le carnet : une page de plus.', 'page du carnet', out.page); check(/Sors le banc bleu/.test(await shown('#objective') ?? '') && /Avant l’ouverture/.test(await shown('.fp-status') ?? ''), 'jour 1, avant l’ouverture', await shown('.fp-status'));
}

// --- 2. Passer ---
async function skipping() {
  const out = report.passer; await open(); await page.locator('.intro-choices button', { hasText: 'Passer l’intro' }).click(); await pause(900); out.phrase = await shown('.intro-told'); check(/deux garçons t’ont barré le trottoir/.test(out.phrase ?? ''), 'phrase', out.phrase); const t0 = Date.now(); check(await until(playing, 9000), 'passée dès l’écran d’avant', await mode()); out.lecture = Math.round((Date.now() - t0) / 100) / 10; const neuf = await game((g) => g.serialize()); const pose = (await mode()).pos; await capture('passee');
  await open(); await page.keyboard.press('Enter'); await until(async () => (await mode()).story.intro === 'play', 8000); await pause(5000); await page.keyboard.press('Space'); await page.mouse.click(300, 300); await pause(300); check((await mode()).story.intro === 'play', 'Espace et un clic ne passent jamais'); await page.reload(); await loaded(); check((await mode()).story.intro === 'ask', 'page rechargée : l’écran d’avant', (await mode()).story); await pause(300);
  await page.keyboard.press('Enter'); await until(async () => (await mode()).story.intro === 'play', 8000); await pause(3000); await page.keyboard.press('Enter'); await pause(1200); await page.keyboard.press('Enter'); check(await until(playing, 3000), 'passée en route', await mode()); check(await game((g) => g.serialize()) === neuf && JSON.stringify((await mode()).pos) === JSON.stringify(pose), 'passer donne toujours le même état et la même place');
}
// --- 3. Revoir ---
async function replaying() {
  const out = report.revoir; const again = async () => { check(await openPause(), 'menu pause'); await page.locator('[data-action="intro"]').click(); return until(async () => (await mode()).story.intro === 'play', 8000); };
  const before = await game((g) => g.serialize()); check(await again(), 'revoir, avant le rideau'); await pause(3000); check(await page.evaluate(() => { document.exitPointerLock(); return true; }) && await until(() => page.locator('.intro-panel').isVisible(), 2000) && !await page.locator('.fp-pause').isVisible(), 'Échap : la pause de l’intro, pas le menu'); await page.locator('.intro-panel button', { hasText: 'Reprendre' }).click(); await pause(1000); await page.keyboard.press('Enter'); check(await until(playing, 3000), 'revue puis passée', await mode()); check(await game((g) => g.serialize()) === before, 'partie changée par « Revoir »');
  await game((g) => { g.interact('curtain'); }); const lifted = await game((g) => g.serialize()); check(await again(), 'revoir, après le rideau'); const t0 = Date.now(); check(await until(async () => Number(await page.evaluate(() => document.querySelector('.intro-black')?.style.opacity)) === 1 && Date.now() - t0 > 45000, 60000), 'l’image devrait s’arrêter à 51 s'); check(await shown('.intro-ask') === null, 'aucun geste à faire dans le noir'); await capture('revoir-noir'); check(await until(playing, 30000, 100), 'fin en noir', await mode()); out.noir = Math.round((Date.now() - t0) / 1000); check(out.noir > 65 && out.noir < 80, 'durée en noir', out.noir); check(await game((g) => g.serialize()) === lifted, 'partie changée par « Revoir » en noir');
}

try { await open(); await playIntro(); await playNight(); await skipping(); await replaying(); } catch (e) { report.ecarts.push(`exception du robot : ${e.message}`); await capture('exception').catch(() => {}); } finally {
  report.erreurs = report.erreurs.filter((e) => !/Failed to load resource/.test(e)).slice(0, 20); console.log(JSON.stringify(report, null, 2)); process.exitCode = report.ecarts.length || report.erreurs.some((e) => e.startsWith('exception') || /Gym Tycoon/.test(e)) ? 1 : 0; await browser.close(); server.kill();
}
