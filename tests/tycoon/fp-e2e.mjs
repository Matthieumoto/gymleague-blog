// E2e de la première personne (J1b) : un vrai Chromium, avec écran si possible, en mode local sans compte.
// 1. Capture réelle de la souris par un vrai clic (document.pointerLockElement). Si elle est refusée (écran verrouillé,
//    navigateur sans écran), la raison exacte est notée et la suite continue en capture simulée ; GL_REQUIRE_LOCK=1 : échec.
// 2. Marche au clavier réel (W maintenue), mur non traversé ; regard à la souris réelle (le cap change) ; E réel sur le PC, une
//    fenêtre déplacée à la souris, un tour au clavier, puis Échap pour se lever.
// 3. Soirées : fin du premier soir au rideau (E réel maintenu en façade, lames qui descendent), clôture, puis un jour 2 entier : un
//    client envoyé essayer, son retour et sa raison, la signature, un autre qui repart en disant pourquoi, le rideau, la clôture.
// 4. État préparé (juste après Q03, avance de développement jusqu'au jour 2), puis Q07 et Q08 jouées en première personne :
//    téléphone (touche T), PC (E, icônes, Dock et fenêtres du bureau), achat, pose en main (fantôme refusé puis valide, clic réel), essai
//    gratuit, deuxième visite (avance de développement), comparaison. La caisse reste égale au registre.
// 5. Salle abandonnée (?apercu=salle, robot-menage.mjs) : draps à la touche E réelle, balai au clic et à la souris réels, toile, réglage
//    « Nettoyage assisté » coché dans la pause puis vitre finie sans bouger, photo enregistrée puis rouverte depuis Style, enfin une machine
//    salie par ses clients, essuyée pièce par pièce. Après la photo, l'écran du lendemain passe ; il ne part jamais d'un état préparé. Ni la caisse, ni le hasard ne bougent ; aucun programme de rendu n'est compilé en jeu.
// Captures 1280 × 720 dans GL_SHOTS_DIR (dossier temporaire par défaut), rapport JSON, code de sortie 1 au moindre écart.
//   GL_PORT=8164 GL_SHOTS_DIR=/chemin node tests/tycoon/fp-e2e.mjs      (GL_HEADLESS=1 : sans écran)
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createCleaningRobot, nextMorning } from './robot-menage.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, '../../static');
const PORT = Number(process.env.GL_PORT ?? 8164);
const SHOTS = process.env.GL_SHOTS_DIR ?? mkdtempSync(path.join(tmpdir(), 'tycoon-fp-e2e-'));
mkdirSync(SHOTS, { recursive: true });
const HEADLESS = process.env.GL_HEADLESS === '1';
const REQUIRE_LOCK = process.env.GL_REQUIRE_LOCK === '1';
const BASE = `http://127.0.0.1:${PORT}/jeux/gym-tycoon/`;
const EYE = 1.65;
const CENTER = { x: 640, y: 360 };

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', STATIC], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ headless: HEADLESS, args: ['--use-angle=metal', '--window-size=1300,860'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`exception : ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} : ${m.text()}`); });

const report = { headless: HEADLESS, capture: null, marche: null, regard: null, toucheE: null, pc: null, soirees: {}, q07: {}, q08: {}, menage: {}, captures: [], ecarts: [] };
const miss = (x) => report.ecarts.push(x);
const pause = (ms) => page.waitForTimeout(ms);
const fp = (name, ...args) => page.evaluate(([n, a]) => window.__tycoon.fp[n](...a), [name, args]);
const mode = () => fp('mode');
let shot = 0;
async function capture(label) {
  shot += 1;
  const file = path.join(SHOTS, `fp-${String(shot).padStart(2, '0')}-${label}.png`);
  await page.screenshot({ path: file }); report.captures.push(file);
  return file;
}
async function until(check, maxMs, stepMs = 80) {
  const end = Date.now() + maxMs;
  for (;;) { const v = await check(); if (v) return v; if (Date.now() > end) return null; await pause(stepMs); }
}
// Se placer (crochet local) puis viser un point : le cap et l'inclinaison visent la cible depuis l'œil.
function lookFrom(ex, ez, t) {
  const d = Math.hypot(t.x - ex, t.z - ez);
  return fp('teleport', ex, ez, Math.atan2(t.x - ex, t.z - ez), Math.atan2((t.y ?? 0) - EYE, Math.max(1e-3, d)));
}
const flashText = () => page.evaluate(() => { const f = document.querySelector('.fp-flash'); return f && !f.hidden ? f.textContent.trim() : null; });
// Capture de la souris simulée : le bandeau « La souris n'a pas pu être capturée » gênerait la capture d'écran.
const noLockFlash = () => until(async () => !/souris n’a pas pu/.test((await flashText()) ?? ''), 4000);
// Lecture ou avance de développement par la façade : fn(game, arg) évaluée dans la page.
const game = (fn, arg = null) => page.evaluate(`(${fn.toString()})(window.__tycoon.game, ${JSON.stringify(arg)})`);
async function openGame(query) {
  await page.goto(`${BASE}?${query}&intro=non`);      // l'intro a son propre robot (intro-navigateur.mjs)
  await page.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  await page.bringToFront();
}

// --- capture de la souris ---
let realLock = false;
function screenLocked() {
  try { return /"CGSSessionScreenIsLocked"\s*=\s*Yes/.test(execFileSync('ioreg', ['-n', 'Root', '-d1'], { encoding: 'utf8' })); } catch { return null; }
}
async function tryRealLock() {
  await page.evaluate(() => { window.__lockErr = null; document.addEventListener('pointerlockerror', () => { window.__lockErr = 'pointerlockerror'; }, { once: true }); });
  await page.mouse.click(CENTER.x, CENTER.y);
  return Boolean(await until(() => page.evaluate(() => document.pointerLockElement?.tagName === 'CANVAS'), 1500));
}
// Reprendre la main après un écran (voile « Clique pour reprendre ») : vrai clic si la capture réelle marche, sinon simulée.
async function resume() {
  if ((await mode()).input === 'play') return true;
  if (realLock) { await page.mouse.click(CENTER.x, CENTER.y); return Boolean(await until(async () => (await mode()).input === 'play', 2000)); }
  await fp('aim'); return (await mode()).input === 'play';
}
async function lockPhase() {
  realLock = await tryRealLock();
  const info = await page.evaluate(() => ({ element: document.pointerLockElement?.tagName ?? null, erreur: window.__lockErr, focus: document.hasFocus(), visible: document.visibilityState, input: window.__tycoon.fp.mode().input }));
  report.capture = { reelle: realLock, ...info };
  if (!realLock) {
    const locked = screenLocked();
    report.capture.raison = HEADLESS ? 'navigateur sans écran (GL_HEADLESS=1) : la capture réelle est impossible'
      : locked ? 'session macOS verrouillée (ioreg CGSSessionScreenIsLocked = Yes) : Chromium refuse la capture (WrongDocumentError)'
        : `capture refusée par Chromium (${info.erreur ?? 'aucun évènement'}, focus ${info.focus})`;
    if (REQUIRE_LOCK) miss(`capture réelle exigée : ${report.capture.raison}`);
    await fp('aim');
  }
  if ((await mode()).input !== 'play') miss(`mode après capture : ${(await mode()).input}`);
}

// --- marche, regard, touche E ---
async function walkPhase() {
  const room = await game((g) => g.plan().room);
  const wall = room.w - 0.3;
  await fp('teleport', 9.5, 5, Math.PI / 2, 0); await resume();
  await page.keyboard.down('KeyW');
  const reached = await until(async () => { const p = (await mode()).pos; return p.x >= wall - 1e-3 ? p : null; }, 8000, 50);
  await pause(400);
  await page.keyboard.up('KeyW');
  const p = (await mode()).pos;
  report.marche = { depart: 9.5, arrivee: Number(p.x.toFixed(3)), mur: wall, atteint: Boolean(reached) };
  if (!(p.x > 10)) miss(`marche au clavier : position inchangée (${p.x})`);
  if (p.x > wall + 1e-6) miss(`mur traversé : x = ${p.x}`);
}
async function lookPhase() {
  await fp('teleport', 6, 5, 0, 0); await resume();
  const before = (await mode()).pos.yaw;
  await page.mouse.move(CENTER.x, CENTER.y);
  await page.mouse.move(CENTER.x + 160, CENTER.y, { steps: 8 });
  await pause(150);
  const after = (await mode()).pos.yaw;
  report.regard = { avant: Number(before.toFixed(3)), apres: Number(after.toFixed(3)), souris: realLock ? 'réelle (capturée)' : 'réelle (capture simulée)' };
  if (!(after > before + 0.01)) miss(`regard à la souris : cap inchangé (${before} → ${after})`);
}
const pcTarget = () => game((g) => { const p = g.plan().pc; return { x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, z: p.z0 }; });
async function sitAtPc() {
  await lookFrom(1.625, 1.125, await pcTarget()); await resume(); await pause(150);
  const aimed = await fp('aim');
  await page.keyboard.press('KeyE');
  const seated = await until(async () => { const m = await mode(); return m.seat === 'seated' && m.sheet === 'pc' ? m : null; }, 4000);
  return { aimed: aimed?.id ?? null, seated: Boolean(seated), paused: seated?.paused ?? null };
}
async function standUp() {
  await page.locator('.fp-monitor-stand').click();
  await until(async () => (await mode()).seat === 'standing', 4000);
  return resume();
}
// PC (J1c) : une application s'ouvre par son icône, ou par le Dock quand une fenêtre couvre le bureau.
async function openApp(id) {
  const windows = await page.locator('.pc-win:visible').count();
  await page.locator(`${windows ? '.pc-dock' : '.pc-desk'} .pc-icon[data-app="${id}"]`).click();
  await page.locator(`.pc-win[data-app="${id}"][data-active="true"][data-move="none"]`).waitFor({ timeout: 4000 });
}
const pcButton = (app, label, row = null) => {
  const win = page.locator(`.pc-win[data-app="${app}"]`); const scope = row ? win.locator('li', { hasText: row }) : win;
  return scope.locator('button', { hasText: label }).first();
};
async function ePhase() {
  await game((g) => g.interact('breaker').ok);      // sans courant, le PC reste noir (sim/places.js pcAccess)
  const r = await sitAtPc();
  report.toucheE = r;
  if (r.aimed !== 'pc' || !r.seated) miss(`touche E sur le PC : ${JSON.stringify(r)}`);
  if (r.paused !== true) miss('le temps court devant le PC');
  // Le bureau couvre la page ; une fenêtre suit la souris et reste à l'écran.
  await page.locator('.fp-monitor[data-state="open"]').waitFor({ timeout: 4000 });
  const full = await page.locator('.fp-monitor').boundingBox();
  await openApp('money'); const win = page.locator('.pc-win[data-app="money"]'); const from = await win.boundingBox();
  await page.mouse.move(from.x + 220, from.y + 24); await page.mouse.down(); await page.mouse.move(from.x + 420, from.y + 60, { steps: 6 }); const to = await win.boundingBox();
  await page.mouse.move(5000, 5000, { steps: 3 }); await page.mouse.up(); const far = await win.boundingBox();
  // Au clavier : Tab reste dans le PC, Échap se lève même avec une fenêtre ouverte.
  const inside = []; for (let k = 0; k < 12; k += 1) { await page.keyboard.press('Tab'); inside.push(await page.evaluate(() => Boolean(document.activeElement?.closest('.fp-monitor')))); }
  await capture('pc-fenetre-deplacee');
  report.pc = { page: [full.width, full.height], deplacement: [Math.round(to.x - from.x), Math.round(to.y - from.y)], bornee: far.x + far.width <= 1280 && far.y + far.height <= 720, clavier: inside.every(Boolean) };
  if (full.width < 1279 || full.height < 719) miss(`le PC ne prend pas toute la page : ${JSON.stringify(full)}`);
  if (Math.abs(to.x - from.x - 200) > 2 || Math.abs(to.y - from.y - 36) > 2 || !report.pc.bornee) miss(`fenêtre déplacée : ${JSON.stringify(report.pc)}`);
  if (!report.pc.clavier) miss('Tab sort du PC');
  await page.keyboard.press('Escape');
  if (!await until(async () => (await mode()).seat === 'standing' && await page.locator('.fp-monitor').isHidden(), 4000)) miss(`Échap ne fait pas se lever : ${JSON.stringify(await mode())}`);
  if (!await resume()) miss('reprise après Échap impossible');
}

// --- état préparé : juste après Q03 (comme etatApresQ03 des tests), au jour 2 avec le ticket accroché ---
const prepare = ({ day, buy }) => page.evaluate(async ({ day, buy }) => {
  const base = '/jeux/gym-tycoon/js/';
  const st = await import(`${base}sim/state.js`); const q = await import(`${base}sim/quests.js`); const { Game } = await import(`${base}game.js`);
  const { scriptedEvents } = await import(`${base}sim/interactions.js`);
  const state = st.createState({ seed: 1812 }); const F = state.quests.flags; for (const id of Object.keys(state.renov.zones)) state.renov.zones[id] = 100;      // salle déjà nettoyée
  Object.assign(F, { curtain: true, power: true, chassisOut: true, tutorialShop: 'all' });
  for (const o of ['bench_kit', 'lot_force', 'lockers_mod', 'wc_kit']) st.buyOffer(state, o);
  st.placeItem(state, { itemId: 'i1', x: 3, z: 5, rot: 0 });
  for (const [def, x, z, rot] of [['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]]) st.placeItem(state, { uid: state.inventory.find((i) => i.def === def).uid, x, z, rot });
  Object.assign(state.items.find((i) => i.def === 'wc'), { water: true, dirt: 0.05 });
  Object.assign(F, { water: true, cleanWc: true, cleanSink: true, painted: true, named: true, hours: true });
  state.paint = { color: '#ff6a13', name: 'Les Forges' }; state.clubName = 'Les Forges';
  q.initQuests(state);
  q.answerCall(state, state.calls.find((c) => c.callId === 'marc_intro').id, 'equipped');
  const g = window.__tycoon.game;
  g.state = new Game(state, { dev: true }).state;
  const after03 = { cash: g.state.cashCents, quest: g.objective()?.quest ?? null };
  // Le ticket se trouve après la clôture du jour 1 (évènement scripté de la seconde suivante), puis s'accroche au mur.
  if (day > 1) { g.devSkipTo(day); scriptedEvents(g.state); g.interact('ticket'); }
  if (buy) g.buy(buy, 'e2e-achat');
  return { after03, day: g.state.day, quest: g.objective()?.quest ?? null, step: g.objective()?.step ?? null, ringing: g.ringing()?.callId ?? null };
}, { day, buy });
// État remplacé d'un coup : l'écran du lendemain ne part pas (il attend un évènement, pas une comparaison).
async function noNextDay(where) { await pause(400); const s = (await mode()).story; const shown = await page.evaluate(() => !document.querySelector('.nextday').hidden); if (s.locked || shown) miss(`${where} : l'écran du lendemain part d'un état préparé`); }
const quest = () => game((g) => ({ quest: g.objective()?.quest ?? null, step: g.objective()?.step ?? null, done: Object.keys(g.state.quests.done), day: g.state.day, cashOk: g.cashCheck(), flags: { reviewRead: Boolean(g.state.quests.flags.reviewRead) } }));

// --- soirées ---
// Avance le temps par la façade jusqu'à 'counter' (nouveau client au comptoir), 'back' (retour d'essai), 'left' (départ expliqué) ou
// 'curtain' (le rideau peut se baisser). Sauf pour 'counter', les autres clients sont servis, la fuite et les décisions réglées.
function playUntil(g, stop) {
  const s = g.state; const waiting = (state) => g.atCounter().find((v) => v.state === state && (state === 'counter_wait' || v.counterWait > 0));
  const hits = { counter: () => waiting('counter_wait'), back: () => waiting('counter_return'), left: () => Object.values(s.visitors).find((v) => v.state === 'leaving' && s.day > 1 && g.visitReason(v.id)?.kind === 'leave'), curtain: () => g.curtain().ready };
  const serve = (v) => { const o = g.counterInfo(v.id).offer; if (stop !== 'counter' && !(stop === 'back' && o === 'sign')) g.serve(v.id, { type: o === 'try_first' ? 'trial' : 'sell', payment: 'card' }); };
  g.setSpeed('fast');
  for (let k = 0; k < 20000 && !hits[stop]() && s.phase !== 'closed'; k += 1) {
    for (const v of g.atCounter()) serve(v);
    if (s.quests.flags.leakStarted && !s.quests.flags.leakFixed) for (const id of ['leak_close', 'leak_clean', 'leak_open']) g.interact(id);
    const w = g.waitingDecision(); if (w) g.intervene(w.id, w.decisionInfo?.canRotate ? 'rotate' : 'wait');
    g.advance(0.25);
  }
  g.setSpeed('normal'); const hit = hits[stop](); return hit ? hit.id ?? true : null;
}
const COUNTER = { x: 2.75, z: 2.4, top: { x: 3.6, y: 1.05, z: 2.4 } };
// E réel derrière le comptoir : { dit, boutons, attendu (phrase de la simulation) } du panneau ouvert, ou null.
async function openCounter() {
  await lookFrom(COUNTER.x, COUNTER.z, COUNTER.top); await resume(); await pause(200); await page.keyboard.press('KeyE');
  if (!await until(() => page.locator('#sheet [role=dialog]').isVisible(), 3000)) return null;
  const said = await page.locator('#sheet .talk-said p').allTextContents(); const buttons = await page.locator('#sheet .actions button').allTextContents();
  return { dit: said[0], boutons: buttons, attendu: await game((g) => g.counterInfo((g.atDesk() ?? g.atCounter()[0]).id).line) };
}
const clickPanel = async (label) => { await page.locator('#sheet .actions button', { hasText: label }).click(); await pause(150); await resume(); };
// Rideau : la carte et la flèche le disent, l'invite demande de maintenir ; E réel tenu jusqu'au bout, puis les lames descendent.
async function lowerCurtain(label) {
  await playUntilReady(); await fp('teleport', 6.5, 6, Math.PI, -0.12); await resume(); await until(() => page.evaluate(() => /Baisse le rideau/.test(document.getElementById('objective').textContent)), 4000); await noLockFlash();
  const out = { carte: (await page.locator('#objective').textContent()).trim(), fleche: await until(async () => (await mode()).guide?.id === 'curtain_down', 3000) }; await capture(`rideau-disponible-${label}`);
  const c = await game((g) => { const t = g.curtain().target; return { x: t.x, y: t.y, z: t.z, sx: t.stand.x, sz: t.stand.z }; });
  await lookFrom(c.sx, c.sz, c); await pause(250); out.invite = (await mode()).prompt; const before = await game((g) => g.state.phase);
  await page.keyboard.down('KeyE'); await pause(450); out.anneau = await page.evaluate(() => { const r = document.querySelector('.fp-hold'); return r && !r.hidden ? Number(r.getAttribute('aria-valuenow')) : null; }); out.pendant = await game((g) => g.state.phase) === before; await capture(`rideau-maintenu-${label}`);
  out.baisse = Boolean(await until(() => game((g) => g.state.phase === 'closed'), 4000)); await page.keyboard.up('KeyE');
  await fp('teleport', 7.6, 3.2, Math.PI + 0.45, 0); await pause(400); await capture(`rideau-descend-${label}`); await pause(3500); await capture(`rideau-baisse-${label}`);
  if (!/Baisse le rideau/.test(out.carte) || !out.fleche || out.invite !== 'Baisser le rideau (maintenir)' || !(out.anneau > 5 && out.anneau < 90) || !out.pendant || !out.baisse) miss(`rideau, ${label} : ${JSON.stringify(out)}`);
  return out;
}
const playUntilReady = () => game(playUntil, 'curtain');
// Clôture au PC, dans Aujourd'hui, puis le jour suivant : le PC se referme et le joueur se lève.
async function closeAtPc({ next }) {
  const seat = await sitAtPc(); if (!seat.seated) miss(`clôture : pas assis au PC ${JSON.stringify(seat)}`);
  await openApp('today'); await pcButton('today', 'Clôturer la caisse').click(); await pause(1100);
  const out = await game((g) => ({ caisse: g.state.cashCents, clos: [...g.state.closedDays], juste: g.cashCheck() }));
  if (!next) { await standUp(); return out; }
  await pcButton('today', 'Passer au jour suivant').click(); await until(async () => (await mode()).seat === 'standing', 4000); await resume(); out.jour = await game((g) => g.state.day);
  return out;
}
async function eveningsPhase() {
  await openGame('local=1'); realLock = realLock && await tryRealLock(); await prepare({ day: 1, buy: null }); const r = report.soirees; await resume(); await noNextDay('premier soir préparé');
  // Premier soir : quatre ventes (façade), la fuite réglée, puis le rideau à la main. Soldes figés : 386 € à la clôture.
  r.rideau1 = await lowerCurtain('j1'); await game((g) => { g.interact('ticket'); }); r.cloture1 = await closeAtPc({ next: false });
  if (r.cloture1.caisse !== 38600 || !r.cloture1.juste) miss(`clôture du premier soir : ${JSON.stringify(r.cloture1)}`);
  await game((g) => { g.interact('ticket'); }); const seat = await sitAtPc(); if (seat.seated) { await openApp('today'); await pcButton('today', 'Passer au jour suivant').click(); await until(async () => (await mode()).seat === 'standing', 4000); } await resume();
  if (await game((g) => g.state.day) !== 2) miss('jour 2 non commencé'); await fp('teleport', 6.5, 7, Math.PI, -0.05); await pause(2500); await noLockFlash(); await capture('rideau-releve-j2');
  // Jour 2 : essai demandé, envoyé dans la salle.
  await game(playUntil, 'counter'); r.essai = await openCounter(); await capture('comptoir-essayer'); const avant = await game((g) => Object.keys(g.state.contracts).length);
  if (!r.essai || r.essai.dit !== r.essai.attendu || r.essai.boutons[0] !== 'L’envoyer essayer' || r.essai.boutons.some((b) => /Encaisser/.test(b))) miss(`essayer d'abord : ${JSON.stringify(r.essai)}`);
  if (r.essai) await clickPanel('L’envoyer essayer');
  // Départ expliqué et retour signé, dans l'ordre où ils arrivent.
  for (let k = 0; k < 12 && (!r.depart || !r.retour); k += 1) {
    const left = r.depart ? null : await game((g) => Object.values(g.state.visitors).find((v) => v.state === 'leaving' && g.visitReason(v.id)?.kind === 'leave')?.id ?? null);
    if (left) { r.depart = await seeDeparture(left); continue; }
    const id = await game(playUntil, r.depart ? 'back' : 'left'); if (!id) break;
    if (r.depart) { r.retour = await openCounter(); await capture('comptoir-retour-signe'); if (r.retour) await clickPanel('Encaisser'); }
  }
  if (!r.depart) miss('jour 2 : aucun départ expliqué'); r.signe = await game((g, n) => Object.keys(g.state.contracts).length > n, avant);
  if (!r.retour || r.retour.dit !== r.retour.attendu || r.retour.boutons[0] !== 'Encaisser et donner le badge' || !r.signe) miss(`retour signé : ${JSON.stringify({ ...r.retour, signe: r.signe })}`);
  r.rideau2 = await lowerCurtain('j2'); r.cloture2 = await closeAtPc({ next: true }); if (JSON.stringify(r.cloture2.clos) !== '[1,2]' || !r.cloture2.juste || r.cloture2.jour !== 3) miss(`clôture du jour 2 : ${JSON.stringify(r.cloture2)}`);
}
// Deux images : la page montre alors l'état que la façade vient d'avancer d'un coup.
const frames = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
// Client qui s'en va sans signer : la raison de sa visite, en bulle au-dessus de lui (à l'écran) et en une ligne en haut.
async function seeDeparture(id) {
  await game((g) => { g.pause('e2e'); }); await resume(); await frames(); const at = await page.evaluate((v) => { const T = window.__tycoon; const a = T.renderer.anchorOf(v) ?? T.game.state.visitors[v]; return a ? { x: a.x, z: a.z } : null; }, id);
  if (!at) { await game((g) => { g.resume('e2e'); }); return null; }
  const spot = await page.evaluate((p) => { const g = window.__tycoon.game; const { x, z } = p; const grid = g.playerGrid(); const free = (a, b) => { const i = Math.floor(a / grid.cell); const j = Math.floor(b / grid.cell); return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && !grid.blocked[j * grid.cols + i]; }; for (const d of [3, 2.5, 3.5, 2]) for (let k = 0; k < 16; k += 1) { const a = (k * Math.PI) / 8; if (free(x + Math.sin(a) * d, z + Math.cos(a) * d)) return { x: x + Math.sin(a) * d, z: z + Math.cos(a) * d }; } return null; }, at);
  if (spot) await lookFrom(spot.x, spot.z, { ...at, y: 1.5 }); await noLockFlash(); await until(() => page.evaluate(() => document.querySelector('.fp-flash:not([hidden])')?.dataset.tone === 'leave'), 4000);
  const out = await page.evaluate((v) => { const g = window.__tycoon.game; const n = document.querySelector(`.name[data-id="${v}"]`); const b = n?.querySelector('.thought'); const f = document.querySelector('.fp-flash'); const r = b?.getBoundingClientRect(); const seen = Boolean(r) && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; return { attendu: g.visitReason(v).text, prenom: g.state.people[g.state.visits[v].personId].name, bulle: n && !n.hidden && !b.hidden && seen ? b.textContent : null, message: f && !f.hidden && f.dataset.tone === 'leave' ? f.textContent.trim() : null }; }, id);
  await capture('depart-explique'); await game((g) => { g.resume('e2e'); });
  if (out.bulle !== out.attendu || !out.message?.startsWith(out.prenom)) miss(`départ expliqué : ${JSON.stringify(out)}`);
  return out;
}

async function answerPhoneWithT() {
  await fp('teleport', 1.6, 0.6, 0, 0); await resume(); await pause(150);
  await page.keyboard.press('KeyT');
  const opened = await until(() => page.locator('#sheet [role=dialog]').isVisible(), 3000);
  if (opened) await capture('telephone-decroche');
  for (let k = 0; k < 4 && await page.locator('#sheet [role=dialog]').isVisible(); k += 1) {
    await page.locator('#sheet [role=dialog] button').first().click(); await pause(150);
  }
  await resume();
  return Boolean(opened);
}

async function placeTreadmill() {
  await openApp('stock');
  await pcButton('stock', 'Placer', 'Tapis').click();
  const placing = await until(async () => { const m = await mode(); return m.place ? m : null; }, 2000);
  if (!placing) return { ok: false, raison: 'pose non lancée' };
  if (!realLock) await fp('aim');
  await until(async () => (await mode()).input === 'play', 2000);
  // Refus d'abord (superposition avec le support d'haltères) : fantôme rouge hachuré et message.
  await lookFrom(6, 3.4, { x: 8, z: 6 }); await pause(350); await noLockFlash();
  const refused = (await mode()).place;
  await capture('pose-refusee');
  // Puis la place de la soirée (9 ; 2,5) : fantôme vert, clic réel, la fabrication bleue joue.
  await lookFrom(7, 0.9, { x: 9, z: 2.5 }); await pause(350); await noLockFlash();
  const valid = (await mode()).place;
  await capture('pose-valide');
  await page.mouse.down(); await page.mouse.up();
  const placed = await until(() => game((g) => g.state.items.find((i) => i.def === 'treadmill' && !i.stored) ?? null), 2000);
  await pause(350); await capture('pose-fabrication');
  return { ok: Boolean(placed), refuse: refused, valide: valid, pose: placed ? { x: placed.x, z: placed.z, rot: placed.rot } : null };
}

async function questsPhase() {
  await openGame('local=1');
  realLock = realLock && await tryRealLock();
  const prep = await prepare({ day: 2, buy: null });
  report.q07.depart = prep; await noNextDay('jour 2 préparé');
  if (prep.after03.cash !== 23500 || prep.after03.quest !== 'Q04') miss(`état après Q03 : ${JSON.stringify(prep.after03)}`);
  if (prep.quest !== 'Q07') miss(`quête au jour 2 : ${JSON.stringify(prep)}`);
  // Q07 : Marc appelle (le téléphone sonne au bureau) ; T décroche depuis le bureau.
  if (prep.ringing) report.q07.telephone = await answerPhoneWithT();
  // Avis puis Catalogue, assis au PC (E) ; la pose suit en main.
  const seat = await sitAtPc();
  if (!seat.seated) miss(`Q07 : pas assis au PC ${JSON.stringify(seat)}`);
  await openApp('reviews'); await pcButton('reviews', 'Ouvrir').click(); await pause(150);
  const afterReview = await quest();
  report.q07.avis = afterReview;
  if (!afterReview.flags.reviewRead) miss(`Q07 : avis non lu ${JSON.stringify(afterReview)}`);
  await openApp('catalog'); await pcButton('catalog', 'Acheter', 'Tapis reconditionné').click(); await pause(150);
  const afterBuy = await quest();
  report.q07.achat = afterBuy;
  if (!afterBuy.done.includes('Q07')) miss(`Q07 non terminée après l'achat : ${JSON.stringify(afterBuy)}`);
  report.q07.pose = await placeTreadmill();
  if (!report.q07.pose.ok) miss(`pose en main : ${JSON.stringify(report.q07.pose)}`);
  else if (report.q07.pose.refuse?.tone !== 'refused' || report.q07.pose.valide?.tone !== 'ok') miss(`fantôme : ${JSON.stringify(report.q07.pose)}`);
  // Q08 : essai gratuit proposé dans Avis, puis deuxième visite et comparaison.
  const seat2 = await sitAtPc();
  if (!seat2.seated) miss(`Q08 : pas assis au PC ${JSON.stringify(seat2)}`);
  await openApp('reviews'); await pcButton('reviews', 'Proposer un essai gratuit').click(); await pause(150);
  report.q08.essai = await quest();
  if (report.q08.essai.step !== 'recover') miss(`Q08 : essai non proposé ${JSON.stringify(report.q08.essai)}`);
  await standUp();
  // Le retour a lieu le lendemain : l'avance de développement joue la journée, puis « Comparer » dans Avis, assis au PC.
  report.q08.essais = [];
  for (let day = 3; day <= 5; day += 1) {
    const reached = await game((g, d) => { g.devSkipTo(d); return g.state.day; }, day);
    const s = await sitAtPc();
    if (!s.seated) { miss(`J${reached} : pas assis au PC`); break; }
    await openApp('reviews');
    const compare = pcButton('reviews', 'Comparer');
    if (await compare.count()) {
      await compare.click(); await pause(250);
      const q = await quest();
      report.q08.essais.push({ jour: reached, message: await flashText(), fini: q.done.includes('Q08') });
      if (q.done.includes('Q08')) { await capture('q08-comparaison'); await standUp(); break; }
    } else report.q08.essais.push({ jour: reached, bouton: false });
    await standUp();
  }
  const end = await quest();
  report.q08.fin = end;
  if (!end.done.includes('Q08')) miss(`Q08 non terminée : ${JSON.stringify(end)}`);
  if (!end.cashOk) miss('caisse différente du registre');
}

// --- salle abandonnée, photo, machine ---
const robot = createCleaningRobot({ page, hold: () => page.keyboard.down('KeyE'), release: () => page.keyboard.up('KeyE') });
const programs = () => page.evaluate(() => window.__tycoon.renderer.stage.renderer.info.programs.map((p) => `${p.id} ${p.name || p.type}`));
const luck = () => game((g) => ({ cash: g.state.cashCents, rng: JSON.stringify(g.state.rng), ledger: g.state.ledger.length }));
// Balai au bouton gauche, tête tournée par de vrais mouvements de souris : le pourcentage monte pendant le geste et reste en le lâchant.
async function sweepByMouse() {
  await robot.aim({ x: 8.2, z: 2.6 }, { x: 7.2, y: 0, z: 4 }); await resume(); await page.mouse.move(CENTER.x, CENTER.y); await page.mouse.down(); await pause(120); const tool = (await mode()).clean;
  for (let k = 0; k < 5; k += 1) { await page.mouse.move(CENTER.x + (k % 2 ? 0 : 420), CENTER.y + k * 14, { steps: 14 }); if (k === 2) await capture('balai-souris'); } await page.mouse.up(); await pause(150);
  const percent = await robot.percent('floor_entry'); return { outil: tool.tool, tenu: tool.holding, percent, ok: tool.tool === 'broom' && tool.holding && percent > 3 && !(await mode()).clean.holding };
}
// Réglage « Nettoyage assisté », coché dans le menu pause ; ensuite la vitre se finit la touche tenue, le regard immobile.
async function assistedGlass() {
  await page.keyboard.press('Escape'); if ((await mode()).input !== 'pause') await fp('keyDown', 'Escape'); await until(async () => (await mode()).input === 'pause', 2000);
  const tab = page.getByRole('tab', { name: /Souris|Commandes/ }).first(); if (await tab.count()) await tab.click();
  const box = page.getByLabel('Nettoyage assisté').first(); await box.scrollIntoViewIfNeeded(); await box.click(); await pause(100); await capture('reglage-assiste'); await page.locator('.fp-resume').click(); await resume();
  const z = await robot.zone('glass_left'); const seen = await robot.aim(z.stand, { x: 4.2, y: 1.4, z: 0 }); const start = Date.now(); await page.keyboard.down('KeyE'); await pause(3500); await capture('vitre-assistee'); const done = await until(async () => (await robot.percent('glass_left')) === 100, 20000); await page.keyboard.up('KeyE');
  return { vise: seen.id, regle: await page.evaluate(() => JSON.parse(localStorage.getItem('gl.tycoon.fp.settings.v1') ?? '{}').assist ?? null), secondes: Math.round((Date.now() - start) / 100) / 10, ok: seen.id === 'glass_left' && Boolean(done) };
}
// Photo rouverte depuis l'application Style : elle passe devant le PC et le laisse ouvert en se fermant.
async function photoFromPc() {
  await sitAtPc(); await openApp('style'); await pcButton('style', 'Photo avant / après').click(); const card = page.locator('.photo-card'); const shown = await card.locator('.photo-img').waitFor({ state: 'visible', timeout: 15000 }).then(() => true, () => false); await capture('photo-depuis-style');
  await page.keyboard.press('Escape'); const closed = await card.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false); const pc = (await mode()).sheet === 'pc'; await standUp(); return { image: shown, echap: closed, pcReste: pc, ok: shown && closed && pc };
}
async function renovationPhase() {
  await openGame('local=1&apercu=salle'); realLock = realLock && await tryRealLock(); await resume(); await until(() => page.evaluate(() => !document.querySelector('.load')), 8000); await noLockFlash(); await capture('salle-abandonnee'); const compiled = await programs(); const before = await luck(); const out = report.menage; const check = (nom, r) => { out[nom] = r; if (!r.ok) miss(`${nom} : ${JSON.stringify(r)}`); };
  for (const id of ['sheet_counter', 'sheet_kiosk', 'sheet_mirror']) check(id, await robot.holdOn(id, { during: () => capture(id) }));
  await pause(500); await capture('miroir-heros'); if (!(await mode()).clean.quiet) miss('le miroir se découvre : l’affichage devrait se taire'); await until(async () => !(await mode()).clean.quiet, 5000);
  check('balai', await sweepByMouse()); check('floor_desk', await robot.rub('floor_desk', await robot.lines('floor_desk', 0.55), { finish: true })); check('web_3', await robot.holdOn('web_3', { during: () => capture('toile') })); check('vitre', await assistedGlass());
  await game((g) => { for (const z of g.renov().zones) if (z.percent < 100 && z.id !== 'web_1') g.cleanZone(z.id, 100); }); check('web_1', await robot.holdOn('web_1'));
  out.programmes = (await programs()).filter((p) => !compiled.includes(p) && !/rue-gens/.test(p)); if (out.programmes.length) miss(`compilé pendant le ménage : ${out.programmes.join(' ; ')}`);
  check('photo', await robot.photo({ day: 1, during: () => capture('photo') })); const after = await luck(); if (JSON.stringify(after) !== JSON.stringify(before)) miss(`le ménage a touché la caisse ou le hasard : ${JSON.stringify([before, after])}`);
  out.lendemain = await nextMorning(page); if (out.lendemain !== 'Le lendemain. Tu as dormi dans le bureau.') miss(`lendemain : ${out.lendemain}`); await until(async () => !(await mode()).story.locked, 5000); await capture('matin'); await resume();
  const q = await quest(); if (!q.done.includes('Q01') || q.step !== 'chassis') miss(`Q01 après le ménage : ${JSON.stringify(q)}`); check('style', await photoFromPc());
  // Deux soirées plus tard, les machines ont servi : la plus sale s'essuie à la touche E.
  await prepare({ day: 3, buy: null }); await game((g) => g.pause('e2e')); await pause(1200); const dirty = await game((g) => g.state.items.filter((i) => g.wipe(i.id).ok).sort((a, b) => b.dirt - a.dirt)[0]?.id ?? null);
  if (!dirty) miss('aucune machine sale au jour 3'); else check('machine', await robot.wipeMachine(dirty, { during: () => capture('machine-essuyee') })); await game((g) => g.resume('e2e'));
}

const t0 = Date.now();
try {
  await openGame('local=1');
  await lockPhase();
  await walkPhase();
  await lookPhase();
  await ePhase();
  await eveningsPhase();
  await questsPhase();
  await renovationPhase();
} catch (e) {
  miss(`exception du test : ${e.message}`);
} finally {
  report.secondes = Math.round((Date.now() - t0) / 1000);
  report.erreurs = errors.filter((e) => !/Failed to load resource/.test(e)).slice(0, 20);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = report.ecarts.length || errors.some((e) => e.startsWith('exception')) ? 1 : 0;
  await browser.close();
  server.kill();
}
