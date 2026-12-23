// Robot de jeu : joue la première soirée (Q01 à Q08) dans un vrai navigateur, en mode local sans compte, puis vérifie les
// renouvellements à demander au PC (application Aujourd'hui) à la première échéance (J31).
// La salle est d'abord nettoyée (Q01, robot-menage.mjs) : trois draps, un bout de sol, le sol de l'accueil, une toile et une vitre par de vrais
// gestes, le reste par la façade, la dernière toile à la main ; puis la photo avant / après est enregistrée, l'écran du lendemain passe et le bonnet
// est ramassé. L'intro, elle, est coupée (intro=non) : intro-navigateur.mjs la joue. Un soir, une machine sale est essuyée.
// Dès le jour 2, il fait essayer chaque nouveau client, encaisse ceux qui reviennent signer (la raison dite est celle de leur visite)
// et regarde repartir ceux qui ne signent pas (bulle et message). Chaque soirée finit au rideau : E maintenu en façade les deux
// premiers soirs, la pastille de la vue plan ensuite ; puis la clôture au PC.
// Aucune feuille ne s'ouvre seule (J1b) : le robot suit les signaux (game.signals()) et rejoint chaque lieu par les crochets
// locaux (window.__tycoon.fp) : téléportation près du lieu, puis visée et interaction réelles. Téléphone : E en le visant,
// puis touche T ; comptoir : depuis le passage ; main levée : choix en cercle (souris, puis touches 1/2/3).
// Il clique les pastilles en vue plan. Au PC (J1c) il s'assoit, ouvre l'application par son icône (ou par le Dock si une fenêtre
// couvre le bureau) et clique les boutons des fenêtres : achats, nom de la salle, clôture, avis, essai, comparaison, jour suivant.
// « Placer » referme le PC : il pose la machine en main, au réticule. La façade ne sert plus qu'à lire l'état et à avancer l'heure.
// Une capture par étape, les captures des lieux en 1280 × 720, les erreurs de la console, le temps réel et un rapport final.
//   node tests/tycoon/soiree-navigateur.mjs            (captures dans le dossier temporaire du système)
//   GL_SHOTS_DIR=/chemin GL_PORT=8099 node tests/tycoon/soiree-navigateur.mjs
//   GL_GPU=1 : rendu par la carte graphique (macOS), plus rapide que le rendu logiciel par défaut ; GL_DEADLINE_MS : temps réel accordé.
import { spawn } from 'node:child_process';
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
const PORT = Number(process.env.GL_PORT ?? 8099);
const SHOTS = process.env.GL_SHOTS_DIR ?? mkdtempSync(path.join(tmpdir(), 'tycoon-soiree-'));
mkdirSync(SHOTS, { recursive: true });
const URL_GAME = `http://127.0.0.1:${PORT}/jeux/gym-tycoon/?local=1&intro=non&qualite=bas`;      // rendu logiciel : qualité basse, admise en mode local seulement
const STEP_LIMIT = 4000;
const LAST_DAY = 7;                  // un essai raté à la pointe se propose à nouveau : quelques jours de marge
const DEADLINE_MS = Number(process.env.GL_DEADLINE_MS ?? 600000);      // deux ou trois soirées entières, essais et retours compris

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', STATIC], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const RENDER = process.env.GL_GPU === '1' ? ['--use-angle=metal'] : ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: RENDER });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const errors = [];
page.on('pageerror', (e) => errors.push(`exception : ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()} : ${m.text()}`); });

const t0 = Date.now();
const timeline = [];
const findings = new Set();
let shot = 0;
const capture = async (label) => {
  shot += 1;
  const file = path.join(SHOTS, `${String(shot).padStart(2, '0')}-${label.replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.png`);
  await page.screenshot({ path: file });
  return file;
};
const state = () => page.evaluate(() => {
  const g = window.__tycoon.game; const s = g.state; const o = g.objective();
  return { day: s.day, t: s.t, phase: s.phase, cash: s.cashCents, quest: o?.quest ?? null, step: o?.step ?? null, text: o?.text ?? null,
    done: Object.keys(s.quests.done), closed: [...s.closedDays], sheet: !document.getElementById('sheet').hidden, hots: document.querySelectorAll('#hots .hot').length,
    visitors: Object.keys(s.visitors).length, cashOk: g.cashCheck(), view: window.__tycoon.fp.mode().view, pc: window.__tycoon.fp.mode().sheet === 'pc', serving: window.__tycoon.fp.mode().sheet === 'counter',
    sig: g.signals().filter((x) => x.kind !== 'unhappy').map((x) => ({ kind: x.kind, id: x.id, x: x.x, z: x.z, name: x.name })) };
});
// Clique un bouton d'une feuille ouverte, en préférant une réponse précise si elle existe.
const clickSheet = async (prefer = []) => {
  for (const label of prefer) {
    const b = page.locator('#sheet button', { hasText: label }).first();
    if (await b.count() && await b.isVisible()) { await b.click(); return label; }
  }
  for (const sel of ['#sheet .actions button', '#sheet button']) {
    const b = page.locator(sel).first();
    if (await b.count() && await b.isVisible()) { const txt = (await b.textContent()).trim(); await b.click(); return txt; }
  }
  return null;
};
// Lecture ou avance du temps par la façade : fn(game, arg) évaluée dans la page.
const facade = (fn, arg) => page.evaluate(([src, a]) => (0, eval)(`(${src})`)(window.__tycoon.game, a), [fn.toString(), arg]);

// Ce que ferait le joueur au PC pour l'étape en cours : { app, key } (bouton d'une fenêtre), { app, offer } (carte du catalogue),
// { app, place, at } (« Placer », puis pose en main) ou null si rien n'est à faire. Avis : key 'orange', le bouton que l'étape
// met en avant (le premier avis, puis la personne concernée, puis « Comparer »). libre : utile, mais l'étape demande autre chose.
// compares : retours déjà comparés ; un retour qui n'a rien amélioré se propose à nouveau.
function nextPcMove(g, compares) {
  const s = g.state; const F = s.quests.flags; const inv = (def) => s.inventory.find((x) => x.def === def); const o = g.objective();
  const review = s.day >= 2 && s.reviews.some((x) => x.visitId);
  if (F.chassisOut && !s.scenario.bought_bench_kit) return { app: 'catalog', offer: 'bench_kit' };
  if (s.scenario.bought_bench_kit && s.items.find((x) => x.id === 'i1').stored) return { app: 'stock', place: 'i1', at: [3, 5, 0] };
  if (s.quests.done.Q02 && F.tutorialShop && !s.scenario.lot) return { app: 'catalog', offer: 'lot_force' };
  if (s.scenario.lot && !s.scenario.bought_lockers_mod) return { app: 'catalog', offer: 'lockers_mod' };
  if (s.scenario.lot && !s.scenario.bought_wc_kit) return { app: 'catalog', offer: 'wc_kit' };
  for (const [def, x, z, rot] of [['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0], ['treadmill', 9, 2.5, 0]]) if (inv(def)) return { app: 'stock', place: inv(def).uid, at: [x, z, rot], libre: def === 'treadmill' };
  if (o?.quest === 'Q03' && o.step === 'paint') return { app: 'style', key: 'save' };
  const retours = o?.quest === 'Q08' && o.step === 'recover' ? Object.values(s.visits).filter((v) => v.retryOf && v.closed) : [];
  if (s.phase === 'closed' && !s.closedDays.includes(s.day)) return { app: 'today', key: 'close-cash' };      // rideau baissé : la caisse passe devant la mission
  if (review && retours.length > compares) return { app: 'reviews', key: 'orange' };
  if (review && o?.quest === 'Q07' && o.step === 'review') return { app: 'reviews', key: 'orange' };
  if (o?.quest === 'Q07' && o.step === 'buy') return { app: 'catalog', offer: 'treadmill_refurb' };
  if (review && o?.quest === 'Q08' && o.step === 'propose') return { app: 'reviews', key: 'orange' };
  const invite = retours.length ? s.reviews.find((x) => x.visitId === retours[0].retryOf) : null;
  const prevu = invite && [...(s.callbacks ?? []), ...(s.schedule ?? []).map((a) => a.callback)].some((c) => c?.retryOf === invite.visitId) || Object.values(s.visitors).some((v) => v.retryOf);
  if (invite && !prevu) return { app: 'reviews', key: `trial:${invite.id}` };      // comparé sans mieux : la mission repropose un essai
  if (s.phase === 'closed' && s.closedDays.includes(s.day) && !g.ringing() && !g.interactions().length) return { app: 'today', key: 'next-day' };
  return null;
}

// --- PC : s'asseoir, ouvrir une application, cliquer ---------------------------------------
const pcSteps = [];
const pcOpen = () => page.evaluate(() => window.__tycoon.fp.mode().sheet === 'pc');
async function sitAtPc() {
  if (await pcOpen()) return true;
  await ensureView('fp');
  const pc = await page.evaluate(() => { const p = window.__tycoon.game.plan().pc; return { x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, z: p.z0 }; });
  await lookFrom(1.625, 1.125, pc); await pause(120); await fp('interact');
  return Boolean(await until(pcOpen, 6000));
}
async function standUp() {
  if (!await pcOpen()) return;
  await page.locator('.fp-monitor-stand').click();
  await until(async () => (await fp('mode')).seat === 'standing' && await page.locator('.fp-monitor').isHidden(), 6000);
}
// Icône du bureau tant qu'aucune fenêtre ne la couvre, sinon le Dock, toujours devant.
async function openApp(id) {
  const windows = await page.locator('.pc-win:visible').count();
  await page.locator(`${windows ? '.pc-dock' : '.pc-desk'} [data-app="${id}"]`).click({ timeout: 5000 });
  await page.locator(`.pc-win[data-app="${id}"][data-active="true"][data-move="none"]`).waitFor({ timeout: 6000 });
  return windows ? 'dock' : 'icône';
}
// Pose en main : se placer autour du point visé jusqu'à ce que le fantôme soit exactement là et vert, puis clic.
async function placeInHand([x, z, rot]) {
  await fp('aim');
  if (!await until(async () => (await fp('mode')).place, 3000)) return { ok: false, raison: 'pose non lancée' };
  const press = async (code) => { await fp('keyDown', code); await fp('keyUp', code); };
  for (let k = 0; k < 4 && (await fp('mode')).place?.rot !== rot; k += 1) { await press('KeyR'); await pause(60); }
  const fine = (v) => Math.abs(v * 2 - Math.round(v * 2)) > 1e-6; const step = fine(x) || fine(z) ? 0.25 : 0.5;
  if ((await fp('mode')).place?.step !== step) { await press('KeyM'); await pause(60); }
  const spots = await page.evaluate(([tx, tz]) => {
    const grid = window.__tycoon.game.playerGrid(); const out = [];
    const free = (a, b) => { const i = Math.floor(a / grid.cell); const j = Math.floor(b / grid.cell); return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && !grid.blocked[j * grid.cols + i]; };
    for (const d of [2.4, 3, 1.9, 3.4]) for (let k = 0; k < 16; k += 1) { const a = (k * Math.PI) / 8; const px = tx + Math.sin(a) * d; const pz = tz + Math.cos(a) * d; if (free(px, pz)) out.push([px, pz]); }
    return out;
  }, [x, z]);
  // Là où l'aimant pose la machine pour ce point visé : bord contre bord si un mur ou une voisine est à moins de 20 cm (sim/magnet.js).
  const at = await page.evaluate(([tx, tz, r, def, step2]) => window.__tycoon.game.settle(def, { x: tx, z: tz }, r, { step: step2 }), [x, z, rot, (await fp('mode')).place?.def, step]);
  let seen = null;
  for (const [px, pz] of spots) {
    await lookFrom(px, pz, { x, y: 0, z });
    await frames();
    seen = (await fp('mode')).place;
    if (!seen || Math.abs(seen.x - at.x) > 1e-6 || Math.abs(seen.z - at.z) > 1e-6 || seen.tone !== 'ok') continue;
    await fp('click'); await pause(60);
    if (!(await fp('mode')).place) return { ok: true };
  }
  await press('Backspace');
  return { ok: false, raison: `aucune place pour viser (${JSON.stringify(seen)})` };
}
async function doPcMove(m) {
  const where = `${m.app}:${m.offer ?? m.place ?? m.key}`;
  if (!await sitAtPc()) { findings.add(`PC : pas assis pour ${where} ${JSON.stringify(await fp('mode'))}`); return false; }
  const goal = await page.evaluate(() => document.querySelector('.pc-desk .pc-icon[data-goal="true"]')?.dataset.app ?? null);
  const by = await openApp(m.app); const win = page.locator(`.pc-win[data-app="${m.app}"]`);
  const button = m.offer ? win.locator(`[data-offer="${m.offer}"] button`) : m.place ? win.locator(`[data-key="place:${m.place}"]`) : m.key === 'orange' ? win.locator('.goal-btn') : win.locator(`[data-key="${m.key}"]`);
  const label = (await button.first().textContent({ timeout: 4000 }).catch(() => null))?.trim() ?? null;
  if (!label) { findings.add(`PC : bouton absent pour ${where}`); await standUp(); return false; }
  await shotOnce(`pc-${m.app}`, `pc-${m.app}`);
  await button.first().click({ timeout: 5000 });
  let ok = true;
  if (m.place) { const r = await placeInHand(m.at); ok = r.ok; if (!ok) findings.add(`pose de ${m.place} : ${r.raison}`); }
  // « Passer au jour suivant » referme le PC : la caméra se lève avant que le joueur ne reprenne la main.
  else if (m.key === 'next-day' && !await until(async () => (await fp('mode')).seat === 'standing', 4000)) { ok = false; findings.add('PC : jour suivant, le joueur ne se lève pas'); }
  pcSteps.push({ app: m.app, bouton: label, par: by, repere: m.libre ? null : goal, ok });
  return ok;
}

// « Renouvellements à demander » (PC, application Aujourd'hui), depuis la vue plan. L'avance de développement mène à la première échéance (J31) ;
// à la clôture de J30, les abonnés dont l'échéance tombe le lendemain hésitent (intention 60, fidélité moyenne : « à demander »).
// Puis on répond dans la fenêtre comme le joueur : « Renouveler » pour le premier, « Laisser partir » pour le deuxième.
// Le jeu reste en pause (« robot ») pendant la vérification : aucune arrivée ne vient déranger.
async function checkRenewals() {
  const out = { ok: false, attendus: [], vus: 0, renouvele: null, parti: null };
  const prep = await facade((g) => {
    g.pause('robot');
    const hesite = (st, moment) => {
      if (moment !== 'cloture' || st.day !== 30) return;
      for (const c of Object.values(st.contracts)) if (c.status === 'active' && c.startDay + 30 * c.paidPeriods.length === 31) Object.assign(st.people[c.personId], { memory: 60, fidelity: 'moyen', motiveOpen: null, fixedVerified: false });
    };
    const r = g.devSkipTo(31, { onSync: hesite });
    return { ok: r.ok, day: g.state.day, pending: g.pendingRenewals() };
  });
  out.attendus = prep.pending.map((x) => ({ contrat: x.contractId, dernierJour: x.lastDay }));
  if (!prep.ok || prep.day !== 31 || prep.pending.length < 2) { findings.add(`renouvellements : préparation incomplète ${JSON.stringify(prep).slice(0, 200)}`); return out; }
  // Une feuille restée ouverte (appel, décision) est d'abord fermée par sa réponse, comme le ferait le joueur.
  for (let k = 0; k < 5 && !(await page.locator('#sheet').isHidden()); k += 1) await clickSheet(['Raccrocher', 'Lui demander d’attendre', 'Continuer', 'Fermer', 'OK']);
  await ensureView('plan');
  await page.locator('#pc').click();
  if (!await until(pcOpen, 3000)) findings.add('renouvellements : le PC ne s’ouvre pas depuis la vue plan');
  await openApp('today');
  const items = page.locator('.pc-win[data-app="today"] ul[aria-label="Renouvellements à demander"] > li');
  await items.first().waitFor({ timeout: 5000 });
  out.vus = await items.count();
  const [a, b] = prep.pending;
  const ligne = (id) => page.locator(`.pc-win li[data-contract="${id}"]`);
  const texteA = await ligne(a.contractId).textContent();
  await capture('renouvellements-a-demander');
  await ligne(a.contractId).getByRole('button', { name: 'Renouveler' }).click();
  await ligne(b.contractId).getByRole('button', { name: 'Laisser partir' }).click();
  const apres = await facade((g, ids) => {
    const s = g.state; const ca = s.contracts[ids[0]]; const cb = s.contracts[ids[1]];
    const e = s.ledger.find((x) => x.id === `subscription:${ids[0]}:1`);
    return { a: [ca.status, ca.paidPeriods.length, e?.day ?? null], b: [cb.status, s.ledger.some((x) => x.id === `subscription:${ids[1]}:1`)], restants: g.pendingRenewals().length, cashOk: g.cashCheck() };
  }, [a.contractId, b.contractId]);
  const restantsVus = await items.count();
  out.renouvele = apres.a; out.parti = apres.b;
  const ecarts = [];
  if (out.vus !== prep.pending.length) ecarts.push(`${out.vus} ligne(s) affichée(s) pour ${prep.pending.length} attendue(s)`);
  if (!texteA.includes(`jour ${a.lastDay}`)) ecarts.push(`dernier jour ${a.lastDay} absent de « ${texteA.trim().slice(0, 80)} »`);
  if (JSON.stringify(apres.a) !== JSON.stringify(['active', 2, 31])) ecarts.push(`« Renouveler » : ${JSON.stringify(apres.a)}`);
  if (JSON.stringify(apres.b) !== JSON.stringify(['ended', false])) ecarts.push(`« Laisser partir » : ${JSON.stringify(apres.b)}`);
  if (apres.restants !== prep.pending.length - 2 || restantsVus !== apres.restants) ecarts.push(`restants : ${apres.restants} attendu(s) ${prep.pending.length - 2}, ${restantsVus} affiché(s)`);
  if (!apres.cashOk) ecarts.push('caisse différente du registre');
  for (const x of ecarts) findings.add(`renouvellements : ${x}`);
  await page.locator('.fp-monitor-stand').click();
  if (!await until(async () => page.locator('.fp-monitor').isHidden(), 3000)) findings.add('renouvellements : « Se lever » ne ferme pas le PC en vue plan');
  await facade((g) => g.resume('robot'));
  out.ok = ecarts.length === 0;
  return out;
}

// Courte partie en première personne (crochets window.__tycoon.fp du mode local : pas de vraie capture de la souris
// dans un navigateur sans tête). Viser le rideau, lire l'invite, interagir ; marcher sans traverser de mur ; entrer au
// bureau par sa porte et ouvrir le PC en le visant. Puis Tab : la vue plan reprend le parcours habituel du robot.
const fp = (name, ...args) => page.evaluate(([n, a]) => window.__tycoon.fp[n](...a), [name, args]);
const pause = (ms) => page.waitForTimeout(ms);
// Attend qu'une condition (asynchrone) renvoie une valeur vraie, ou null au délai (le rendu logiciel peut être lent).
async function until(check, maxMs, stepMs = 80) {
  const start = Date.now();
  for (;;) { const v = await check(); if (v) return v; if (Date.now() - start > maxMs) return null; await pause(stepMs); }
}
// Deux images : ce que la page affiche suit alors l'état de la partie.
const frames = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
const ensureView = async (v) => { if ((await fp('mode')).view !== v) await fp('view', v); };
// Se place en (x, z) et vise le point (tx, ty, tz) : cap et tangage calculés comme sim/reach.js (yaw 0 = vers +z).
const lookFrom = (x, z, t) => { const eye = 1.65; const dx = t.x - x; const dz = t.z - z; return fp('teleport', x, z, Math.atan2(dx, dz), Math.atan2(t.y - eye, Math.hypot(dx, dz))); };
// Marche touche tenue jusqu'à la condition ou au délai (le rendu logiciel peut être lent : on mesure, on n'attend pas un temps fixe).
async function walk(code, until, maxMs) {
  await fp('keyDown', code); const start = Date.now(); let m = await fp('mode');
  while (!until(m.pos) && Date.now() - start < maxMs) { await pause(100); m = await fp('mode'); }
  await fp('keyUp', code); await pause(60); return (await fp('mode')).pos;
}
async function pauseAndResume(miss) {
  await page.evaluate(() => { const c = document.getElementById('stage'); window.__lockAsks = 0; window.__lockKeep = c.requestPointerLock; c.requestPointerLock = () => { window.__lockAsks += 1; }; });
  await fp('keyDown', 'Escape'); await fp('keyUp', 'Escape');
  const menu = await fp('mode');
  if (menu.input !== 'pause' || menu.paused !== true) miss(`touche pause : ${JSON.stringify(menu)}`);
  await page.locator('.fp-resume').click();
  const asks = await page.evaluate(() => window.__lockAsks);
  if (asks !== 1) miss(`« Reprendre » : ${asks} demande(s) de capture de la souris, 1 attendue`);
  await page.keyboard.press('Escape');
  const veil = await fp('mode');
  if (veil.input !== 'cursor' || veil.paused !== true) miss(`voile « Clique pour reprendre » : ${JSON.stringify(veil)}`);
  await page.evaluate(() => { document.getElementById('stage').requestPointerLock = window.__lockKeep; });
  return { menu: menu.input, demandesDeCapture: asks, voile: veil.input, tempsArrete: veil.paused };
}
// --- Lieux de J1b : le robot rejoint chaque signal à pied (téléportation près du lieu), vise et interagit comme le joueur ---
const lieux = { telephoneE: null, telephoneT: [], tLoin: null, comptoirMauvaisCote: null, comptoir: [], suivants: [], decisions: [], captures: {} };
const flashText = () => until(async () => (await fp('mode')).flash, 1500);
const shotOnce = async (key, label) => { if (!lieux.captures[key]) lieux.captures[key] = path.basename(await capture(label)); };

// Un appel attend une réponse : Échap ne le ferme pas, et le focus reste dans le panneau (les touches 1 et 2 répondent encore).
async function escapeStays() {
  const where = () => page.evaluate(() => ({ panneau: Boolean(document.activeElement?.closest('#sheet')), voile: !document.querySelector('.fp-veil').hidden }));
  await page.keyboard.press('Escape'); await pause(120);
  const w = await where(); const ok = w.panneau && !w.voile && (await fp('mode')).sheet === 'call';
  lieux.appelEchap = { ...w, ok }; if (!ok) findings.add(`Échap pendant un appel : ${JSON.stringify(lieux.appelEchap)}`);
}
// Fenêtre « Comparer » (Q08) : rien ne couvre son en-tête ; on revient à la liste, puis on la ferme à la souris.
async function comparisonWindow() {
  const win = page.locator('.pc-win[data-app="reviews"]'); if (!await win.locator('.pc-compare').count()) return;
  const libre = await win.locator('.pc-win-close').evaluate((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b; });
  const retour = await win.locator('[data-key="back"]').click({ timeout: 2500 }).then(() => win.locator('.pc-review').count(), () => 0);
  const fermee = await win.locator('.pc-win-close').click({ timeout: 2500 }).then(() => until(async () => (await win.count()) === 0, 2000), () => false);
  lieux.comparer = { libre, retour, fermee: Boolean(fermee), ok: libre && retour > 0 && Boolean(fermee) };
  if (!lieux.comparer.ok) findings.add(`fenêtre « Comparer » : ${JSON.stringify(lieux.comparer)}`);
}

// Téléphone : la première fois E en le visant depuis le bureau ; ensuite la touche T (une fois depuis la salle : message et
// indicateur du bureau qui clignote, puis depuis le bureau : décroche).
async function answerPhone() {
  await ensureView('fp');
  const P = await page.evaluate(() => { const p = window.__tycoon.game.plan().phone; return { x: (p.x0 + p.x1) / 2, y: p.y1, z: (p.z0 + p.z1) / 2 }; });
  if (!lieux.telephoneE) {
    await lookFrom(1.75, 1.1, P); await pause(200);
    const aimed = await fp('aim');
    const r = await fp('interact');
    const ok = aimed?.id === 'phone' && aimed?.prompt === 'Décrocher le téléphone' && r?.result?.open === 'call';
    lieux.telephoneE = { vise: aimed?.id ?? null, invite: aimed?.prompt ?? null, ouvre: r?.result?.open ?? null, ok };
    if (!ok) findings.add(`téléphone (E) : ${JSON.stringify(lieux.telephoneE)}`);
    if (await until(() => page.locator('#sheet [role=dialog]').isVisible(), 2000)) { await shotOnce('telephone', 'lieu-telephone-decroche'); await escapeStays(); }
    return;
  }
  if (!lieux.tLoin) {
    await fp('teleport', 6.5, 5.5, Math.PI / 2, 0); await pause(250);
    await fp('keyDown', 'KeyT'); await fp('keyUp', 'KeyT');
    const msg = await flashText(); await pause(200);
    const edge = await page.evaluate(() => [...document.querySelectorAll('.fp-edges [data-kind="call"]')].map((e) => ({ texte: e.textContent, urgent: e.dataset.urgent })));
    const waiting = await page.evaluate(() => [...document.querySelectorAll('.fp-waiting-item')].map((e) => e.textContent));
    const sheet = (await fp('mode')).sheet;
    const ok = msg === 'Le téléphone sonne au bureau.' && edge.length === 1 && waiting.some((t) => /Appel de/.test(t)) && !sheet;
    lieux.tLoin = { message: msg, indicateur: edge, enAttente: waiting, feuille: sheet, ok };
    if (!ok) findings.add(`touche T loin du bureau : ${JSON.stringify(lieux.tLoin)}`);
    await shotOnce('indicateur', 'lieu-indicateur-en-attente');
  }
  await fp('teleport', 1.6, 0.6, 0, 0); await pause(120);
  await fp('keyDown', 'KeyT'); await fp('keyUp', 'KeyT');
  const opened = await until(() => page.locator('#sheet [role=dialog]').isVisible(), 2000);
  lieux.telephoneT.push(Boolean(opened));
  if (!opened) findings.add(`touche T au bureau : pas d'écran d'appel ${JSON.stringify(await fp('mode'))}`);
}

// Comptoir : une fois depuis la salle (l'invite dit « Passe derrière le comptoir pour servir » ; E la secoue, sans second message),
// puis depuis le passage : E ouvre l'écran.
async function serveCounter(sig) {
  await ensureView('fp');
  const top = { x: 3.6, y: 1.05, z: 2.4 };
  if (!lieux.comptoirMauvaisCote && lieux.comptoir.length) {
    await lookFrom(4.9, 3.1, { x: 3.85, y: 1.0, z: 3.05 }); await pause(150);
    const r = await fp('interact'); await pause(80);
    const m = await fp('mode'); const invite = await page.evaluate(() => { const p = document.querySelector('.fp-prompt'); return { info: p.dataset.info, secoue: Boolean(p.dataset.nudge), touche: !p.querySelector('.key').hidden }; });
    const ok = r?.result?.code === 'wrong_side' && m.prompt === 'Passe derrière le comptoir pour servir' && !/Passe derrière/.test(m.flash ?? '') && !m.sheet && invite.info === 'true' && invite.secoue && !invite.touche;
    lieux.comptoirMauvaisCote = { code: r?.result?.code ?? null, invite: m.prompt, message: m.flash, ...invite, ok };
    if (!ok) findings.add(`comptoir côté salle : ${JSON.stringify(lieux.comptoirMauvaisCote)}`);
  }
  await lookFrom(2.75, 2.4, top); await pause(250);
  const aimed = await fp('aim');
  await shotOnce('comptoir', 'lieu-comptoir-passage');
  const r = await fp('interact');
  const opened = await until(() => page.locator('#sheet [role=dialog]').isVisible(), 2000);
  lieux.comptoir.push({ client: sig.name, vise: aimed?.id ?? null, ouvre: r?.result?.open ?? null, ecran: Boolean(opened) });
  if (!opened) findings.add(`comptoir depuis le passage : ${JSON.stringify(lieux.comptoir.at(-1))}`);
}
// Client servi, d'autres attendent : le panneau s'efface, le temps court, puis il revient pour la personne arrivée en face, ou l'écran se
// ferme. Le robot attend, comme le joueur. Le panneau doit parler de la personne en face.
async function nextAtCounter() {
  const seen = await until(async () => { const m = await fp('mode'); if (m.sheet !== 'counter') return 'fermé'; return await page.locator('#sheet [role=dialog]').isVisible() ? 'panneau' : null; }, 20000);
  if (!seen) { findings.add('comptoir : le client suivant n’arrive pas et l’écran reste vide'); return; }
  if (seen === 'fermé') { lieux.suivants.push('fermé'); return; }
  const who = await page.evaluate(() => { const g = window.__tycoon.game; const v = g.atDesk(); return { panneau: document.querySelector('#sheet .talk-who strong')?.textContent ?? null, enFace: v ? g.state.people[v.personId].name : null }; });
  lieux.suivants.push(who.panneau); if (who.panneau !== who.enFace) findings.add(`comptoir, au suivant : ${JSON.stringify(who)}`);
}
// Une pastille visible et libre se clique ; sinon, dire laquelle de ces deux choses manque.
const HOT_CLICK_MS = 8000;           // rendu logiciel, machine chargée : une image peut prendre plus d'une seconde
const coverOf = (hot) => hot.evaluate((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return top?.closest('.hot') === b ? null : top?.className || top?.id || top?.tagName || 'hors de l’écran'; }, null, { timeout: 2000 }).catch(() => 'disparue');

// Se place face à un client, à l'une des distances données : place libre de la grille du joueur, client visé (portée : 2 m) ou, plus
// loin, simplement regardé. La façade vient d'avancer le temps d'un coup : la position affichée date de l'image d'avant, d'où l'attente.
async function faceVisitor(visit, distances, { aim = true } = {}) {
  await ensureView('fp'); await frames();
  return page.evaluate(([id, reach, aimed]) => {
    const T = window.__tycoon; const g = T.game; const grid = g.playerGrid(); const an = T.renderer.anchorOf(id) ?? g.state.visitors[id];
    if (!an) return null;
    const free = (x, z) => { const i = Math.floor(x / grid.cell); const j = Math.floor(z / grid.cell); return i >= 0 && j >= 0 && i < grid.cols && j < grid.rows && !grid.blocked[j * grid.cols + i]; };
    for (const d of reach) for (let k = 0; k < 16; k += 1) {
      const a = (k * Math.PI) / 8; const x = an.x + Math.sin(a) * d; const z = an.z + Math.cos(a) * d;
      if (!free(x, z)) continue;
      const dx = an.x - x; const dz = an.z - z;
      T.fp.teleport(x, z, Math.atan2(dx, dz), Math.atan2(1.45 - 1.65, Math.hypot(dx, dz)));
      if (!aimed || T.fp.aim()?.id === id) return { x, z, d };
    }
    return null;
  }, [visit, distances, aim]);
}

// Une question peut venir pendant que la personne quitte sa machine : à l'écran, elle se lève et en fait le tour, main levée, avant de s'arrêter. Un
// joueur la suit du regard (la visée lit la place affichée) ; le robot, qui se place puis appuie, attend qu'elle ne marche plus.
const STILL_M = 0.01; const STILL_MS = 150; const ARRIVED_M = 0.5;
async function standsStill(visit) {
  const at = () => page.evaluate((id) => { const T = window.__tycoon; const p = T.renderer.anchorOf(id); const v = T.game.state.visitors[id]; return p && v ? { x: p.x, z: p.z, left: Math.hypot(p.x - v.x, p.z - v.z) } : null; }, visit); let was = await at();
  // Deux images au moins entre deux relevés : en rendu lent, la même image ferait croire qu'elle s'est arrêtée.
  await until(async () => { await pause(STILL_MS); await frames(); await frames(); const now = await at(); const still = Boolean(was && now) && now.left < ARRIVED_M && Math.hypot(now.x - was.x, now.z - was.z) < STILL_M; was = now; return still; }, 12000);
}
// Main levée : face au client, E ouvre le choix en cercle sans libérer la souris ; la première fois la souris choisit le secteur et le
// clic valide, ensuite les touches 1 et 2.
async function answerDecision(sig) {
  await standsStill(sig.id); const spot = await faceVisitor(sig.id, [1.5, 1.2, 0.9]);
  if (!spot) { findings.add(`main levée de ${sig.name} : aucune place pour la viser`); return; }
  await pause(200);
  const view = await facade((g, id) => g.decisionView(id), sig.id);
  const r = await fp('interact');
  const open = await until(async () => (await fp('mode')).radial, 1500);
  const labels = await page.evaluate(() => [...document.querySelectorAll('.fp-radial [data-choice]')].map((e) => `${e.dataset.choice}${e.dataset.blocked === 'true' ? ' (grisé)' : ''}`));
  await shotOnce('cercle', 'lieu-main-levee-cercle');
  // Le premier choix possible : « Attendre » peut être grisé quand la personne n'en a plus le temps.
  const choix = ['rotate', 'wait', 'defer'].find((id) => view?.choices?.some((c) => c.id === id)) ?? 'defer';
  const souris = lieux.decisions.length === 0; const GESTE = { rotate: [0, -40, 'Digit1'], wait: [40, 0, 'Digit2'], defer: [-40, 0, 'Digit3'] }; const [dx, dy, key] = GESTE[choix];
  if (souris) { await fp('look', dx, dy); await pause(60); await fp('click'); } else { await fp('keyDown', key); await fp('keyUp', key); }
  const after = await facade((g, id) => ({ state: g.state.visitors[id]?.state ?? 'parti', pending: Boolean(g.decisionView(id)) }), sig.id);
  const closed = !(await fp('mode')).radial;
  const ok = r?.result?.open === 'decision' && Boolean(open) && closed && !after.pending;
  lieux.decisions.push({ client: sig.name, distance: spot.d, choix, par: souris ? 'souris' : 'touche', options: labels, ok });
  if (!ok) findings.add(`choix en cercle pour ${sig.name} : ${JSON.stringify({ r: r?.result, open, closed, after, choix, proposes: view?.choices?.map((c) => c.id) ?? null, mode: await fp('mode') })}`);
}

// --- Soirées : comptoir où l'on essaie d'abord, départ expliqué, rideau ---
const soirs = { ventes: {}, essais: [], signatures: [], departs: [], rideau: [], refusRideau: null };
const shownButtons = () => page.locator('#sheet .actions button').allTextContents();
// Panneau du comptoir : ce qu'il propose doit être ce que la simulation permet, et la phrase affichée celle du client.
async function counterSheet() {
  const c = await facade((g) => { const v = g.atDesk() ?? g.atCounter()[0]; if (!v) return null; const i = g.counterInfo(v.id); return { id: v.id, day: g.state.day, name: i.person.name, offer: i.offer, line: i.line, reason: i.reason?.text ?? null }; });
  if (!c) return;
  const said = (await page.locator('#sheet .talk-said p').allTextContents())[0]; const labels = await shownButtons(); const sells = labels.some((l) => /Encaisser/.test(l));
  const click = async (label) => { await page.locator('#sheet .actions button', { hasText: label }).first().click({ timeout: 5000 }); };
  if (c.offer === 'try_first') {
    const ok = !sells && labels[0] === 'L’envoyer essayer' && labels.length === 2 && said === c.line;
    await shotOnce('essai', 'comptoir-essayer-dabord'); await click('L’envoyer essayer');
    soirs.essais.push({ jour: c.day, client: c.name, dit: said, boutons: labels, ok }); if (!ok) findings.add(`comptoir, essayer d'abord : ${JSON.stringify(soirs.essais.at(-1))}`);
    return;
  }
  if (c.day > 1) await shotOnce('retour', 'comptoir-retour-signe');
  const avant = await facade((g) => Object.keys(g.state.contracts).length); await click('Encaisser'); const signe = await facade((g) => Object.keys(g.state.contracts).length) === avant + 1;
  if (signe) soirs.ventes[c.day] = (soirs.ventes[c.day] ?? 0) + 1;
  if (c.offer === 'sign' && c.day > 1) { const ok = signe && Boolean(c.reason) && said === c.reason; soirs.signatures.push({ jour: c.day, client: c.name, raison: said, ok }); if (!ok) findings.add(`comptoir, retour : ${JSON.stringify(soirs.signatures.at(-1))}`); }
}
// Un client qui a essayé s'en va sans signer : sa raison en bulle au-dessus de lui, et une ligne en haut de l'écran. Temps suspendu : il traverse la salle.
const leavingNow = (g, seen) => (g.state.day < 2 ? [] : Object.values(g.state.visitors)).find((v) => v.state === 'leaving' && !seen.includes(v.id) && g.visitReason(v.id)?.kind === 'leave')?.id ?? null;
async function watchDeparture(id) {
  await facade((g) => g.pause('robot')); const why = await facade((g, v) => ({ name: g.state.people[g.state.visits[v].personId].name, ...g.visitReason(v) }), id);
  const note = await until(() => page.evaluate(() => { const f = document.querySelector('.fp-flash'); return f && !f.hidden && f.dataset.tone === 'leave' ? f.textContent.trim() : null; }), 5000);
  const spot = await faceVisitor(id, [3, 2.5, 3.5, 2], { aim: false }); await frames(); await pause(120);
  const bubble = await page.evaluate((v) => { const n = document.querySelector(`.name[data-id="${v}"]`); const b = n?.querySelector('.thought'); const r = b?.getBoundingClientRect(); const seen = Boolean(r) && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight; return n && !n.hidden && !b.hidden && seen ? b.textContent : null; }, id);
  await shotOnce('depart', 'depart-explique'); await facade((g) => g.resume('robot'));
  const ok = Boolean(spot) && bubble === why.text && Boolean(note?.startsWith(why.name));
  soirs.departs.push({ client: why.name, cause: why.cause, bulle: bubble, message: note, ok }); if (!ok) findings.add(`départ expliqué : ${JSON.stringify({ ...soirs.departs.at(-1), attendu: why.text })}`);
}
const curtainNow = () => facade((g) => { const c = g.curtain(); return { ready: c.ready, code: c.code, message: c.message, phase: g.state.phase, day: g.state.day, target: { ...c.target, stand: { ...c.target.stand } } }; });
async function aimCurtain() { await ensureView('fp'); const c = await curtainNow(); await lookFrom(c.target.stand.x, c.target.stand.z, c.target); await frames(); await pause(150); await fp('aim'); await frames(); return { ...c, prompt: (await fp('mode')).prompt }; }
const holdRing = () => page.evaluate(() => { const r = document.querySelector('.fp-hold'); return r && !r.hidden ? Number(r.getAttribute('aria-valuenow')) : null; });
// Tant qu'un client est là ou attendu, l'invite dit pourquoi et E ne fait rien.
async function curtainRefused() {
  await facade((g) => g.pause('robot')); const c = await aimCurtain(); await shotOnce('rideau-refus', 'rideau-pas-encore'); await fp('keyDown', 'KeyE'); await pause(300); const ring = await holdRing(); await fp('keyUp', 'KeyE'); const after = await curtainNow(); await facade((g) => g.resume('robot'));
  const ok = !c.ready && c.prompt === c.message.replace(/\.$/, '') && ring === null && after.phase === c.phase; soirs.refusRideau = { code: c.code, invite: c.prompt, anneau: ring, ok };
  if (!ok) findings.add(`rideau pas encore prêt : ${JSON.stringify(soirs.refusRideau)}`);
}
// Salle vide : la carte et la flèche mènent au rideau. E relâché trop tôt ne fait rien ; tenu jusqu'au bout, le rideau descend.
async function lowerCurtain() {
  const card = () => page.locator('#objective').textContent(); const before = await curtainNow(); const byPlan = before.day > 2; const out = { jour: before.day, par: byPlan ? 'vue plan' : 'E maintenu' };
  if (byPlan) {
    await ensureView('plan'); await frames(); await page.locator('#hots .hot', { hasText: 'Baisser le rideau' }).click({ timeout: 8000 });
  } else {
    await ensureView('fp'); await fp('teleport', 6.5, 6, Math.PI, -0.12); await pause(500); out.carte = await card(); out.fleche = (await fp('mode')).guide?.id ?? null; await shotOnce(`rideau-pret-${before.day}`, `rideau-disponible-j${before.day}`);
    out.invite = (await aimCurtain()).prompt; await fp('keyDown', 'KeyE'); out.anneau = await until(holdRing, 4000, 30); await fp('keyUp', 'KeyE'); await pause(200); out.relache = (await curtainNow()).phase !== 'closed';
    await fp('keyDown', 'KeyE');
  }
  out.ferme = Boolean(await until(async () => (await curtainNow()).phase === 'closed', 15000)); if (!byPlan) await fp('keyUp', 'KeyE');
  if (!byPlan) { await fp('teleport', 7.6, 3.2, Math.PI + 0.45, 0); await pause(2500); await shotOnce(`rideau-bas-${before.day}`, `rideau-baisse-j${before.day}`); }
  out.ok = out.ferme && (byPlan || (/Baisse le rideau/.test(out.carte) && out.fleche === 'curtain_down' && out.invite === 'Baisser le rideau (maintenir)' && out.anneau !== null && out.relache));
  soirs.rideau.push(out); if (!out.ok) findings.add(`rideau, jour ${before.day} : ${JSON.stringify(out)}`);
}

// --- Ménage : la salle abandonnée à la fin de Q01, puis une machine un soir ---
const menage = { gestes: [], photo: null, matin: null, machine: null };
const robot = createCleaningRobot({ page, hold: () => fp('keyDown', 'KeyE'), release: () => fp('keyUp', 'KeyE') });
const geste = (g) => { menage.gestes.push(g); if (!g.ok) findings.add(`ménage : ${JSON.stringify(g)}`); };
const LAST_WEB = 'web_1';
async function pullSheets() {
  await ensureView('fp'); await frames(); await capture('salle-abandonnee');
  for (const id of ['sheet_counter', 'sheet_kiosk', 'sheet_mirror']) geste(await robot.holdOn(id, { during: () => shotOnce(id, `drap-${id}`) }));
  await until(async () => !(await fp('mode')).clean.quiet, 6000); await shotOnce('miroir', 'miroir-decouvert');
}
async function cleanRoom() {
  await ensureView('fp'); await frames();
  geste(await robot.rub('floor_entry', [[8.2, 4], [7, 4.2], [9.4, 4.2], [9.4, 3.6]], { during: () => shotOnce('balai', 'balai-en-action') }));
  geste(await robot.rub('floor_desk', await robot.lines('floor_desk', 0.55), { finish: true }));
  geste(await robot.holdOn('web_3', { during: () => shotOnce('toile', 'toile') }));
  geste(await robot.rub('glass_left', await robot.lines('glass_left', 0.32), { finish: true, during: () => shotOnce('vitre', 'vitrine-a-moitie') }));
  const card = await page.locator('#objective').textContent(); if (!/Reste/.test(card)) findings.add(`ménage : la carte ne dit pas ce qui reste (${card})`);
  // Rendu logiciel : balayer toute la salle prendrait plusieurs minutes. Le reste passe par la même commande, la dernière zone à la main.
  await facade((g, keep) => { for (const z of g.renov().zones) if (z.percent < 100 && z.id !== keep) g.cleanZone(z.id, 100); }, LAST_WEB);
  geste(await robot.holdOn(LAST_WEB)); await shotOnce('propre', 'salle-propre');
  menage.photo = await robot.photo({ day: 1, during: () => shotOnce('photo', 'photo-avant-apres') }); if (!menage.photo.ok) findings.add(`photo : ${JSON.stringify(menage.photo)}`);
  await morning();
}
// Le lendemain : l'écran passe, le joueur est face à la porte, le bonnet se ramasse sans bouger ; le mot de Marc s'écrit.
async function morning() {
  const ecran = await nextMorning(page); await until(async () => !(await fp('mode')).story.locked, 6000); await fp('aim'); await until(async () => (await fp('mode')).prompt === 'Ramasser ton bonnet', 6000); await shotOnce('matin', 'bonnet-du-matin');      // il reprend la main : le regard descend jusqu'au bonnet
  const vise = await fp('aim'); const r = await fp('interact'); await pause(200); const mot = await page.evaluate(() => document.querySelector('.fp-subtitle:not([hidden])')?.textContent ?? null); const reste = (await fp('aim'))?.id === 'cap';
  menage.matin = { ecran, vise: vise?.id ?? null, invite: vise?.prompt ?? null, ouvre: r?.result?.open ?? null, mot, ok: ecran === 'Le lendemain. Tu as dormi dans le bureau.' && vise?.id === 'cap' && vise.prompt === 'Ramasser ton bonnet' && r?.result?.open === 'cap' && /Ouvre ce soir si tu veux\. Tu me diras/.test(mot ?? '') && !reste };
  if (!menage.matin.ok) findings.add(`lendemain : ${JSON.stringify(menage.matin)}`);
}
// Un soir, une machine a servi : elle est sale et libre. Le temps est suspendu le temps du chiffon, aucun client ne vient s'y asseoir.
const dirtyMachine = (g) => (g.state.day < 2 ? null : g.state.items.find((i) => !i.stored && g.wipe(i.id).ok)?.id ?? null);
async function wipeOne(id) {
  await facade((g) => g.pause('robot')); await ensureView('fp'); await frames();
  menage.machine = await robot.wipeMachine(id, { during: () => shotOnce('machine', 'machine-essuyee') }); await facade((g) => g.resume('robot'));
  if (!menage.machine.ok) findings.add(`machine : ${JSON.stringify(menage.machine)}`);
}

// Règle du rendu : tout est compilé pendant le chargement. Programmes des objets de la salle, nommés, absents de la liste connue ; les
// passants de la rue (rue-gens) arrivent après l'ouverture, exprès. L'écoute est posée avant la page : la liste date d'avant la première image.
const watchPrograms = () => page.addInitScript(() => { let v; Object.defineProperty(window, '__tycoon', { configurable: true, get: () => v, set: (x) => { v = x; window.__programs = x.renderer.stage.renderer.info.programs.map((p) => p.id); } }); });
const newPrograms = () => page.evaluate(() => {
  const { scene, renderer } = window.__tycoon.renderer.stage; const out = new Map();
  scene.traverse((o) => { for (const m of [o.material].flat()) for (const [, p] of (m && renderer.properties.get(m)?.programs) ?? []) if (!window.__programs.includes(p.id) && !/^rue-gens/.test(m.name)) out.set(p.id, `${o.name || o.parent?.name || o.type} : ${m.type} ${m.name}`.trim()); });
  return [...out.values()];
});

async function firstPersonPart() {
  const out = { ok: false, ecarts: [] };
  const miss = (x) => out.ecarts.push(x);
  const start = await fp('mode');
  if (start.view !== 'fp') miss(`vue de départ ${start.view}, première personne attendue`);
  if (start.paused !== true) miss(`le temps de jeu court sous le voile « Clique pour jouer » : ${JSON.stringify(start)}`);
  const H = await page.evaluate(() => { const g = window.__tycoon.game; const p = g.plan(); return { room: p.room, pc: p.pc, office: p.rooms.find((r) => r.id === 'office'), curtain: { x: 9, y: 1.3, z: 0.03 } }; });
  // 1. Viser le rideau depuis sa place devant la façade, lire l'invite, appuyer sur E.
  await lookFrom(9, 0.65, H.curtain); await pause(250);
  const aimed = await fp('aim'); const shown = (await fp('mode')).prompt;
  out.vise = aimed?.id ?? null; out.invite = shown;
  if (aimed?.id !== 'curtain') miss(`visée : ${JSON.stringify(aimed)}`);
  if (shown !== 'Relever le rideau à moitié') miss(`invite affichée : ${shown}`);
  const r = await fp('interact');
  const curtain = await page.evaluate(() => window.__tycoon.game.state.quests.flags.curtain === true);
  out.interaction = r?.result?.message ?? null;
  if (!r?.result?.ok || !curtain) miss(`interaction rideau : ${JSON.stringify(r)} drapeau=${curtain}`);
  // 1 bis. Touche pause : menu, temps arrêté ; « Reprendre » redemande la capture de la souris dans le clic (câblage de app.js).
  // Puis Échap ferme le menu vers le voile « Clique pour reprendre », sous lequel le temps reste arrêté.
  out.pause = await pauseAndResume(miss);
  // 2. Marcher vers le mur droit : on avance, sans le traverser.
  await fp('teleport', 9.5, 5, Math.PI / 2, 0);
  const wall = H.room.w - 0.3;
  const p1 = await walk('KeyW', (p) => p.x >= wall - 1e-3, 8000);
  await pause(400); const p2 = (await fp('mode')).pos;
  out.marche = { depart: 9.5, arrivee: Number(p1.x.toFixed(3)), mur: wall };
  if (!(p1.x > 10)) miss(`marche : position inchangée (${p1.x})`);
  if (p1.x > wall + 1e-6 || p2.x > wall + 1e-6) miss(`mur traversé : x=${p1.x}`);
  // Flèches montrées, salle vue sous plusieurs angles : rien n'a été compilé. Avant le PC, dont les vignettes ont leur propre éclairage.
  out.programmes = await newPrograms(); if (out.programmes.length) miss(`compilé en jeu : ${out.programmes.join(' ; ')}`);
  // Le PC a besoin du courant (sim/places.js pcAccess) : le robot le remet avant de s'asseoir.
  await page.evaluate(() => window.__tycoon.game.interact('breaker'));
  // 3. Entrer au bureau par sa porte (depuis le passage), puis viser l'écran du PC et s'asseoir (la caméra glisse vers l'écran,
  // puis le bureau du PC prend toute la page, le temps s'arrête). Deux fenêtres, puis « Se lever » : le bureau se referme, la
  // caméra revient, puis le voile.
  await fp('teleport', 2.75, 0.6, -Math.PI / 2, 0);
  const p3 = await walk('KeyW', (p) => p.x < H.office.x1 - 0.5, 9000);
  out.bureau = { x: Number(p3.x.toFixed(3)), z: Number(p3.z.toFixed(3)) };
  if (!(p3.x < H.office.x1 - 0.3)) miss(`porte du bureau non franchie : ${JSON.stringify(p3)}`);
  const pc = { x: (H.pc.x0 + H.pc.x1) / 2, y: (H.pc.y0 + H.pc.y1) / 2, z: H.pc.z0 };
  await lookFrom(1.625, 1.125, pc); await pause(250);
  const aimPc = await fp('aim');
  if (aimPc?.id !== 'pc') miss(`visée du PC : ${JSON.stringify(aimPc)}`);
  const opened = await fp('interact');
  const seated = await until(async () => { const m = await fp('mode'); return m.seat === 'seated' && m.sheet === 'pc' ? m : null; }, 5000);
  const monitor = page.locator('.fp-monitor');
  await page.locator('.fp-monitor[data-state="open"]').waitFor({ timeout: 4000 }).catch(() => {});       // fin de l'ouverture
  const box = await monitor.boundingBox().catch(() => null); const size = page.viewportSize();
  const screen = { visible: await monitor.isVisible(), pleinePage: Boolean(box) && box.width >= size.width - 1 && box.height >= size.height - 1, icones: await page.locator('.pc-desk [data-app]').count(), dock: await page.locator('.pc-dock [data-app]').count(), overlay: await page.locator('#sheet').isVisible() };
  out.pc = { assis: Boolean(seated), ...screen, tempsArrete: seated?.paused ?? null };
  if (opened?.result?.open !== 'pc' || !seated) miss(`PC : pas assis devant l'écran : ${JSON.stringify(opened?.result)} ${JSON.stringify(await fp('mode'))}`);
  if (!screen.visible || !screen.pleinePage || screen.icones !== 8 || screen.dock !== 8 || screen.overlay) miss(`écran du PC : ${JSON.stringify(screen)}`);
  if (seated && seated.paused !== true) miss('le temps court devant l’écran du PC');
  await capture('lieu-pc-assis');
  await openApp('settings'); await openApp('money');
  const pile = await page.evaluate(() => [...document.querySelectorAll('.pc-win')].map((w) => [w.dataset.app, w.dataset.active]));
  if (JSON.stringify(pile) !== JSON.stringify([['settings', 'false'], ['money', 'true']])) miss(`deux fenêtres : ${JSON.stringify(pile)}`);
  await capture('lieu-pc-deux-fenetres');
  for (const id of ['money', 'settings']) await page.locator(`.pc-win[data-app="${id}"] .pc-win-close`).click();
  if (!await until(async () => (await page.locator('.pc-win').count()) === 0, 2000)) miss('une fenêtre fermée reste à l’écran');
  await page.locator('.fp-monitor-stand').click();
  const stood = await until(async () => { const m = await fp('mode'); return m.seat === 'standing' ? m : null; }, 5000);
  if (!stood || stood.input !== 'cursor' || stood.sheet || await monitor.isVisible()) miss(`« Se lever » : ${JSON.stringify(stood)}`);
  const back = (await fp('mode')).pos;
  if (Math.hypot(back.x - 1.625, back.z - 1.125) > 1e-6) miss(`le joueur a bougé en s'asseyant : ${JSON.stringify(back)}`);
  // 4. Tab : vue plan, le parcours habituel continue.
  await fp('keyDown', 'Tab'); await fp('keyUp', 'Tab'); await pause(150);
  const plan = await fp('mode'); out.vue = plan.view;
  if (plan.view !== 'plan') miss(`Tab : vue ${plan.view}`);
  for (const x of out.ecarts) findings.add(`première personne : ${x}`);
  out.ok = out.ecarts.length === 0;
  return out;
}

// Bilan des lieux : Q08 finie, 4 ventes au comptoir le premier soir, téléphone décroché par E puis par T, au moins une main levée
// tranchée par le cercle (souris), le refus côté salle, et les cinq captures des lieux. Puis les soirées : rideau baissé chaque soir
// par le joueur ; au jour 2, des essais, au moins une signature et un départ expliqués.
function checkPlaces(end) {
  const ecarts = [];
  if (!end.done.includes('Q08')) ecarts.push(`Q08 non terminée (${end.quest}/${end.step}, J${end.day})`);
  if (soirs.ventes[1] !== 4) ecarts.push(`${soirs.ventes[1] ?? 0} vente(s) au comptoir le premier soir, 4 attendues`);
  for (const [quoi, liste] of [['essai', soirs.essais], ['signature', soirs.signatures], ['départ expliqué', soirs.departs]]) if (!liste.length || !liste.every((x) => x.ok)) ecarts.push(`${quoi} : ${liste.length} vu(s), ${liste.filter((x) => !x.ok).length} en écart`);
  if (!soirs.signatures.some((x) => x.jour === 2) || !soirs.essais.some((x) => x.jour === 2)) ecarts.push('jour 2 : essai puis signature attendus');
  if (!soirs.refusRideau?.ok) ecarts.push('rideau visé trop tôt');
  for (const d of end.closed) if (!soirs.rideau.some((x) => x.jour === d && x.ok)) ecarts.push(`rideau du jour ${d} non baissé par le joueur`);
  if (!end.closed.includes(2)) ecarts.push('jour 2 non clôturé');
  if (!lieux.telephoneE?.ok) ecarts.push('téléphone : E en le visant');
  if (!lieux.tLoin?.ok || !lieux.telephoneT.length || !lieux.telephoneT.every(Boolean)) ecarts.push(`touche T : ${JSON.stringify({ loin: lieux.tLoin?.ok, bureau: lieux.telephoneT })}`);
  if (!lieux.comptoirMauvaisCote?.ok) ecarts.push('comptoir côté salle');
  if (!lieux.appelEchap?.ok) ecarts.push('Échap pendant un appel');
  if (!lieux.comparer?.ok) ecarts.push(`fenêtre « Comparer » : ${JSON.stringify(lieux.comparer ?? null)}`);
  if (!lieux.comptoir.length || !lieux.comptoir.every((c) => c.ecran)) ecarts.push('comptoir depuis le passage');
  if (!lieux.decisions.length || !lieux.decisions.every((d) => d.ok)) ecarts.push(`choix en cercle : ${JSON.stringify(lieux.decisions)}`);
  for (const k of ['telephone', 'indicateur', 'comptoir', 'cercle']) if (!lieux.captures[k]) ecarts.push(`capture manquante : ${k}`);
  if (menage.gestes.length !== 8 || !menage.gestes.every((x) => x.ok)) ecarts.push(`ménage : ${menage.gestes.filter((x) => x.ok).length} geste(s) réussi(s) sur 8`);
  if (!menage.photo?.ok) ecarts.push('photo avant / après');
  if (!menage.matin?.ok) ecarts.push('lendemain et bonnet');
  if (!menage.machine?.ok) ecarts.push(`machine essuyée un soir : ${JSON.stringify(menage.machine)}`);
  // Au PC : les cinq applications des missions ont servi, chaque bouton a marché, et la pastille orange montrait la bonne.
  const used = new Set(pcSteps.map((x) => x.app));
  for (const id of ['catalog', 'stock', 'style', 'today', 'reviews']) if (!used.has(id)) ecarts.push(`PC : application ${id} jamais utilisée`);
  for (const x of pcSteps.filter((p) => !p.ok || (p.repere && p.repere !== p.app))) ecarts.push(`PC : ${JSON.stringify(x)}`);
  for (const x of ecarts) findings.add(`lieux : ${x}`);
  return ecarts.length === 0;
}

try {
  await watchPrograms();
  await page.goto(URL_GAME);
  await page.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  await capture('ouverture');
  const premierePersonne = await firstPersonPart();
  let last = '';
  let compares = 0;
  const partis = [];
  let stalls = 0;
  let branch = '';
  let sameSheet = 0;
  let pcFails = 0;
  let lastTitle = '';
  for (let i = 0; i < STEP_LIMIT; i += 1) {
    if (Date.now() - t0 > DEADLINE_MS) { findings.add(`temps réel dépassé (${DEADLINE_MS / 1000} s)`); break; }
    const s = await state();
    if (i % 25 === 0) process.stderr.write(`[${i}] J${s.day} ${s.t} ${s.phase} ${s.quest}/${s.step} sheet=${s.sheet} hots=${s.hots} branche=${branch}\n`);
    const key = `${s.quest}:${s.step}:${s.day}`;
    if (key !== last) {
      last = key;
      timeline.push({ sec: Math.round((Date.now() - t0) / 1000), day: s.day, clock: s.t, quest: s.quest, step: s.step, text: s.text, cash: s.cash, file: path.basename(await capture(`${s.quest ?? 'libre'}-${s.step ?? ''}`)) });
    }
    if (s.done.includes('Q08') || s.day >= LAST_DAY) break;
    if (s.sheet) {
      branch = 'feuille';
      const title = (await page.locator('#sheet [role=dialog]').first().textContent().catch(() => '')) ?? '';
      sameSheet = title === lastTitle ? sameSheet + 1 : 0; lastTitle = title;
      if (sameSheet >= 3) {
        findings.add(`feuille qui ne se ferme pas après un clic : ${title.slice(0, 60)}`);
        await page.locator('#sheet .actions button').last().click({ timeout: 5000 }).catch(() => {});
        sameSheet = 0; continue;
      }
      if (/Comptoir/.test(title)) await counterSheet();
      else {
        branch = `feuille:${title.slice(0, 40)}`;
        const got = await clickSheet(['Lui faire faire un autre exercice', 'équipé', 'Continuer', 'Fermer', 'OK']);
        if (!got) findings.add(`feuille sans bouton : ${title.slice(0, 80)}`);
      }
      continue;
    }
    lastTitle = ''; sameSheet = 0;
    if (s.quest === 'Q01' && ['sheets', 'room'].includes(s.step) && !s.sig.length) { branch = 'ménage'; await (s.step === 'sheets' ? pullSheets : cleanRoom)(); continue; }
    if (s.serving) { branch = 'au suivant'; await nextAtCounter(); continue; }
    // Au PC, le temps est arrêté : enchaîner ce qui s'y fait, puis se lever.
    const move = await facade(nextPcMove, compares);
    if (move && (s.pc || !s.sig.length)) {
      branch = `pc:${move.app}`; const ok = await doPcMove(move); pcFails = ok ? 0 : pcFails + 1;
      if (ok && s.quest === 'Q08' && s.step === 'recover' && move.key === 'orange') { compares += 1; await comparisonWindow(); }
      if (pcFails >= 3) { findings.add(`PC : trois échecs de suite (${JSON.stringify(move)})`); break; }
      continue;
    }
    if (s.pc) { await standUp(); continue; }
    // Un signal appelle le joueur (aucune feuille ne s'ouvre seule) : appel, puis main levée, puis comptoir.
    const sig = ['call', 'decision', 'counter', 'curtain'].map((k) => s.sig.find((x) => x.kind === k)).find(Boolean);
    if (sig) {
      branch = `lieu:${sig.kind}`;
      await { call: answerPhone, decision: answerDecision, counter: serveCounter, curtain: lowerCurtain }[sig.kind](sig);
      continue;
    }
    const parti = await facade(leavingNow, partis);
    if (parti) { branch = 'départ'; partis.push(parti); await watchDeparture(parti); continue; }
    const sale = menage.machine ? null : await facade(dirtyMachine); if (sale) { branch = 'chiffon'; await wipeOne(sale); continue; }
    if (s.day === 2 && s.visitors > 0 && !soirs.refusRideau) { branch = 'rideau trop tôt'; await curtainRefused(); continue; }
    // Les étiquettes de la vue plan se posent à l'image suivante.
    if (s.view !== 'plan') { await ensureView('plan'); await frames(); continue; }
    if (s.hots > 0) {
      const first = page.locator('#hots .hot').first();
      const label = (await first.textContent()).trim();
      try { await first.click({ timeout: HOT_CLICK_MS }); } catch {
        // L'étiquette a pu être cliquée quand même, le tour suivant relit l'état.
        const cover = await coverOf(first); findings.add(`pastille « ${label} » : ${cover ? `masquée par ${cover}` : `libre, mais clic plus lent que ${HOT_CLICK_MS / 1000} s`}`);
        await page.locator('#hots .hot').last().click({ timeout: 5000 }).catch(() => {});
      }
      await page.waitForTimeout(80); continue;
    }
    branch = 'attente';
    // Avance le temps jusqu'au prochain signal (un appel, une main levée, un client au comptoir ou le rideau attend le joueur), à la fuite
    // du premier soir ou au prochain client qui repart en disant pourquoi. Puis deux images : les étiquettes suivent alors la salle.
    const moved = await facade((g, seen) => {
      const t = g.state.t; g.setSpeed('fast'); const signal = () => g.signals().some((x) => x.kind !== 'unhappy');
      const leaves = () => g.state.day > 1 && Object.values(g.state.visitors).some((v) => v.state === 'leaving' && !seen.includes(v.id) && g.visitReason(v.id)?.kind === 'leave');
      const leak = () => g.interactions().some((a) => a.id.startsWith('leak_')); const stop = () => signal() || leaves() || leak();
      for (let k = 0; k < 40 && !stop(); k += 1) g.advance(0.25);
      return g.state.t !== t || stop();
    }, partis);
    await frames();
    stalls = moved ? 0 : stalls + 1;
    if (!moved) await pause(120);
    if (stalls >= 15) {
      const why = await facade((g) => ({ pauses: [...g.pauses], running: g.running, phase: g.state.phase, t: g.state.t, ringing: g.ringing()?.callId ?? null, decision: Boolean(g.waitingDecision()), counter: g.atCounter().length, sheetHidden: document.getElementById('sheet').hidden }));
      findings.add(`horloge figée : ${JSON.stringify(why)}`);
      break;
    }
  }
  const end = await state();
  await capture('fin');
  await standUp();                    // la dernière étape (« Comparer ») se fait au PC
  const renouvellements = await checkRenewals();
  const lieuxOk = checkPlaces(end);
  const report = { url: URL_GAME, secondes: Math.round((Date.now() - t0) / 1000), fin: end, ventes: soirs.ventes, premierePersonne, menage, lieux, soirs, lieuxOk, pc: pcSteps, renouvellements, constats: [...findings], erreurs: errors.slice(0, 30), captures: SHOTS, etapes: timeline };
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = errors.some((e) => e.startsWith('exception')) || !end.cashOk || !renouvellements.ok || !premierePersonne.ok || !lieuxOk ? 1 : 0;
} finally {
  await browser.close();
  server.kill();
}
