// Robot de jeu : joue la première soirée (Q01 à Q08) dans un vrai navigateur, en mode local sans compte, puis vérifie la feuille
// des renouvellements à demander du PC à la première échéance (J31).
// Il clique ce qu'un joueur clique (pastilles, téléphone, comptoir, décisions) et passe par la façade
// pour ce qui demande de viser dans la 3D (pose) ou une feuille du PC (achats, avis, comparaison).
// Une capture par étape, les erreurs de la console, le temps réel passé et un rapport final.
//   node tests/tycoon/soiree-navigateur.mjs            (captures dans le dossier temporaire du système)
//   GL_SHOTS_DIR=/chemin GL_PORT=8099 node tests/tycoon/soiree-navigateur.mjs
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, '../../static');
const PORT = Number(process.env.GL_PORT ?? 8099);
const SHOTS = process.env.GL_SHOTS_DIR ?? mkdtempSync(path.join(tmpdir(), 'tycoon-soiree-'));
mkdirSync(SHOTS, { recursive: true });
const URL_GAME = `http://127.0.0.1:${PORT}/jeux/gym-tycoon/?local=1`;
const STEP_LIMIT = 4000;
const DEADLINE_MS = Number(process.env.GL_DEADLINE_MS ?? 240000);

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', STATIC], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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
    done: Object.keys(s.quests.done), sheet: !document.getElementById('sheet').hidden, hots: document.querySelectorAll('#hots .hot').length,
    visitors: Object.keys(s.visitors).length, cashOk: g.cashCheck() };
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
// Passe par la façade, comme le ferait la feuille du PC ou la pose à la souris.
const facade = (fn, arg) => page.evaluate(([src, a]) => (0, eval)(`(${src})`)(window.__tycoon.game, a), [fn.toString(), arg]);

// Ce que ferait le joueur au PC ou à la souris pour l'étape en cours. Renvoie { idle } si rien n'est à faire.
function nextFacadeAction(g) {
  const s = g.state; const inv = (def) => s.inventory.find((x) => x.def === def);
  const review = s.reviews.find((x) => x.visitId);
  if (s.quests.flags.chassisOut && !s.scenario.bought_bench_kit) return g.buy('bench_kit');
  if (s.scenario.bought_bench_kit && s.items.find((x) => x.id === 'i1').stored) return g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 });
  if (s.quests.done.Q02 && s.quests.flags.tutorialShop && !s.scenario.lot) return g.buy('lot_force');
  if (s.scenario.lot && !s.scenario.bought_lockers_mod) return g.buy('lockers_mod');
  if (s.scenario.lot && !s.scenario.bought_wc_kit) return g.buy('wc_kit');
  for (const [def, x, z, rot] of [['dumbbell_rack', 8, 6, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]]) if (inv(def)) return g.place({ uid: inv(def).uid, x, z, rot });
  const o = g.objective();
  if (o && /peins|nom|enseigne|couleur/i.test(o.text)) return g.paint('#ff6a13', s.clubName);
  if (s.phase === 'closed' && !s.closedDays.includes(s.day)) return g.closeCash();
  if (s.day >= 2 && review && !review.read) return g.readReview(review.id);
  if (s.day >= 2 && s.quests.active.includes('Q07') && !s.items.some((x) => x.def === 'treadmill') && !inv('treadmill')) return g.buy('treadmill_refurb');
  if (inv('treadmill')) return g.place({ uid: inv('treadmill').uid, x: 9, z: 2.5, rot: 0 });
  if (s.day >= 2 && review && s.quests.active.includes('Q08') && !(s.callbacks ?? []).some((c) => c.retryOf)) return g.proposeTrial(review.id);
  if (s.day >= 2 && review && s.quests.active.includes('Q08')) { const c = g.compare(review.id); if (c.ok) return c; }
  if (s.phase === 'closed' && s.closedDays.includes(s.day) && !g.ringing()) return g.nextDay();
  return { ok: true, idle: true };
}

// Feuille « Renouvellements à demander » (PC, onglet Aujourd'hui). L'avance de développement mène à la première échéance (J31) ;
// à la clôture de J30, les abonnés dont l'échéance tombe le lendemain hésitent (intention 60, fidélité moyenne : « à demander »).
// Puis on répond dans la feuille comme le joueur : « Renouveler » pour le premier, « Laisser partir » pour le deuxième.
// Le jeu reste en pause (« robot ») pendant la vérification : aucune arrivée ne vient ouvrir une autre feuille.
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
  await page.locator('#pc').click();
  await page.locator('#sheet [role=tab]', { hasText: 'Aujourd’hui' }).click();
  const items = page.locator('#sheet ul[aria-label="Renouvellements à demander"] > li');
  await items.first().waitFor({ timeout: 5000 });
  out.vus = await items.count();
  const [a, b] = prep.pending;
  const ligne = (id) => page.locator(`#sheet li[data-contract="${id}"]`);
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
  if (!texteA.includes(`J${a.lastDay}`)) ecarts.push(`dernier jour J${a.lastDay} absent de « ${texteA.trim().slice(0, 80)} »`);
  if (JSON.stringify(apres.a) !== JSON.stringify(['active', 2, 31])) ecarts.push(`« Renouveler » : ${JSON.stringify(apres.a)}`);
  if (JSON.stringify(apres.b) !== JSON.stringify(['ended', false])) ecarts.push(`« Laisser partir » : ${JSON.stringify(apres.b)}`);
  if (apres.restants !== prep.pending.length - 2 || restantsVus !== apres.restants) ecarts.push(`restants : ${apres.restants} attendu(s) ${prep.pending.length - 2}, ${restantsVus} affiché(s)`);
  if (!apres.cashOk) ecarts.push('caisse différente du registre');
  for (const x of ecarts) findings.add(`renouvellements : ${x}`);
  await page.locator('#sheet button', { hasText: 'Fermer' }).first().click();
  await facade((g) => g.resume('robot'));
  out.ok = ecarts.length === 0;
  return out;
}

// Courte partie en première personne (crochets window.__tycoon.fp du mode local : pas de vraie capture de la souris
// dans un navigateur sans tête). Viser le rideau, lire l'invite, interagir ; marcher sans traverser de mur ; entrer au
// bureau par sa porte et ouvrir le PC en le visant. Puis Tab : la vue plan reprend le parcours habituel du robot.
const fp = (name, ...args) => page.evaluate(([n, a]) => window.__tycoon.fp[n](...a), [name, args]);
const pause = (ms) => page.waitForTimeout(ms);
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
  if (shown !== 'Lever le rideau à moitié') miss(`invite affichée : ${shown}`);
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
  // 3. Entrer au bureau par sa porte (depuis le passage), puis viser l'écran du PC et l'ouvrir.
  await fp('teleport', 3.2, 3.0, -Math.PI / 2, 0);
  const p3 = await walk('KeyW', (p) => p.x < H.office.x1 - 0.5, 9000);
  out.bureau = { x: Number(p3.x.toFixed(3)), z: Number(p3.z.toFixed(3)) };
  if (!(p3.x < H.office.x1 - 0.3)) miss(`porte du bureau non franchie : ${JSON.stringify(p3)}`);
  const pc = { x: (H.pc.x0 + H.pc.x1) / 2, y: (H.pc.y0 + H.pc.y1) / 2, z: H.pc.z0 };
  await lookFrom(1.625, 3.125, pc); await pause(250);
  const aimPc = await fp('aim');
  if (aimPc?.id !== 'pc') miss(`visée du PC : ${JSON.stringify(aimPc)}`);
  const opened = await fp('interact');
  const title = await page.locator('#sheet [role=dialog]').first().getAttribute('aria-label').catch(() => null);
  out.pc = title;
  if (opened?.result?.open !== 'pc' || !/PC du bureau/.test(title ?? '')) miss(`PC non ouvert : ${JSON.stringify(opened)} ${title}`);
  await capture('fp-pc-ouvert');
  if (title) await page.locator('#sheet button', { hasText: 'Fermer' }).first().click();
  const afterClose = await fp('mode');
  if (afterClose.input !== 'cursor' || afterClose.sheet) miss(`après fermeture du PC : ${JSON.stringify(afterClose)}`);
  // 4. Tab : vue plan, le parcours habituel continue.
  await fp('keyDown', 'Tab'); await fp('keyUp', 'Tab'); await pause(150);
  const plan = await fp('mode'); out.vue = plan.view;
  if (plan.view !== 'plan') miss(`Tab : vue ${plan.view}`);
  for (const x of out.ecarts) findings.add(`première personne : ${x}`);
  out.ok = out.ecarts.length === 0;
  return out;
}

try {
  await page.goto(URL_GAME);
  await page.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  await capture('ouverture');
  const premierePersonne = await firstPersonPart();
  let last = '';
  let sold = 0;
  let stalls = 0;
  let branch = '';
  let sameSheet = 0;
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
    if (s.done.includes('Q08') || s.day >= 4) break;
    if (s.sheet) {
      branch = 'feuille';
      const title = (await page.locator('#sheet [role=dialog]').first().textContent().catch(() => '')) ?? '';
      sameSheet = title === lastTitle ? sameSheet + 1 : 0; lastTitle = title;
      if (sameSheet >= 3) {
        findings.add(`feuille qui ne se ferme pas après un clic : ${title.slice(0, 60)}`);
        await page.locator('#sheet .actions button').last().click({ timeout: 5000 }).catch(() => {});
        sameSheet = 0; continue;
      }
      if (/Comptoir/.test(title)) {
        const sell = sold < 4;
        const r = await clickSheet(sell ? ['Encaisser'] : ['Proposer un essai', 'Congédier']);
        if (sell && r === 'Encaisser') sold += 1;
      } else {
        branch = `feuille:${title.slice(0, 40)}`;
        const got = await clickSheet(['Lui faire faire un autre exercice', 'équipé', 'Continuer', 'Fermer', 'OK']);
        if (!got) findings.add(`feuille sans bouton : ${title.slice(0, 80)}`);
      }
      continue;
    }
    if (s.hots > 0) {
      const first = page.locator('#hots .hot').first();
      const label = (await first.textContent()).trim();
      try { await first.click({ timeout: 2000 }); } catch {
        findings.add(`pastille « ${label} » masquée par une autre : clic impossible`);
        await page.locator('#hots .hot').last().click({ timeout: 5000 });
      }
      await page.waitForTimeout(80); continue;
    }
    lastTitle = ''; sameSheet = 0;
    const r = await facade(nextFacadeAction);
    branch = r?.idle ? 'attente' : `facade:${r?.ok}:${(r?.message ?? '').slice(0, 30)}`;
    if (r?.idle) {
      const moved = await facade((g) => { const t = g.state.t; g.setSpeed('fast'); for (let k = 0; k < 40; k += 1) g.advance(0.25); return g.state.t !== t; });
      stalls = moved ? 0 : stalls + 1;
      if (stalls >= 15) {
        const why = await facade((g) => ({ pauses: [...g.pauses], running: g.running, phase: g.state.phase, t: g.state.t, ringing: g.ringing()?.callId ?? null, decision: Boolean(g.waitingDecision()), counter: g.atCounter().length, sheetHidden: document.getElementById('sheet').hidden }));
        findings.add(`horloge figée : ${JSON.stringify(why)}`);
        break;
      }
    }
    else if (r && r.ok === false) timeline.push({ sec: Math.round((Date.now() - t0) / 1000), refus: r.message, quest: s.quest, step: s.step });
  }
  const end = await state();
  await capture('fin');
  const renouvellements = await checkRenewals();
  const report = { url: URL_GAME, secondes: Math.round((Date.now() - t0) / 1000), fin: end, ventes: sold, premierePersonne, renouvellements, constats: [...findings], erreurs: errors.slice(0, 30), captures: SHOTS, etapes: timeline };
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = errors.some((e) => e.startsWith('exception')) || !end.cashOk || !renouvellements.ok || !premierePersonne.ok ? 1 : 0;
} finally {
  await browser.close();
  server.kill();
}
