// Gym Tycoon sur le compte : accès test, partie enregistrée, reprise A → B dans deux navigateurs indépendants, bail unique.
// Sur A, le ménage de la salle abandonnée commence par de vrais gestes (souris et clavier, sans crochet de test) : un drap, un bout de sol, une
// toile, un bout de vitre, une machine sale ; la façade finit le reste. Ce que le serveur a gardé est relu en base, puis sur B.
// Enfin l'intro sur un vrai compte : rechargée au milieu, après le rideau, dans le noir du lendemain, et ouverte dans un second onglet.
//   GL_APP_DIR=/chemin/gymleague node tests/e2e-compte/tycoon-e2e.mjs
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync, unlinkSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { allowCapture, createHandPlayer, nextMorning } from '../tycoon/robot-menage.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.GL_APP_DIR ?? '/home/user/gymleague';
const PORT = 8772; const BASE = `http://127.0.0.1:${PORT}`; const DB = 'GymLeague_test';
const sql = (q) => execFileSync('mysql', [`-u${process.env.GL_DB_USER ?? 'root'}`, DB, '-N', '-e', q], { encoding: 'utf8' }).trim();
const hash = execFileSync('php', ['-r', "echo password_hash('motdepasse-test', PASSWORD_DEFAULT);"], { encoding: 'utf8' });
const mk = (tag) => { const e = `ty-${tag}-${Date.now()}@test.invalid`; sql(`INSERT INTO users (first_name,last_name,email,password_hash,weight_kg) VALUES ('T','','${e}','${hash}',70)`); return { email: e, uid: sql(`SELECT id FROM users WHERE email='${e}'`) }; };
const tester = mk('ok'); const other = mk('no'); const [reader, twice] = [mk('intro'), mk('deux')];
const cfgFile = path.join(APP, 'config/tycoon.php'); const hadCfg = existsSync(cfgFile) ? readFileSync(cfgFile, 'utf8') : null;
writeFileSync(cfgFile, `<?php return ['open' => false, 'testers' => [${[tester, reader, twice].map((u) => u.uid).join(', ')}]];`);
const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', APP, path.join(here, 'router.php')], { env: { ...process.env, GYMLEAGUE_DB: DB }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = []; const ok = (c, n) => { results.push(c); console.log(`${c ? '  ok  ' : '  FAIL'} ${n}`); };
async function login(ctx, u) {
  const p = await ctx.newPage(); await p.goto(`${BASE}/login.php`); await p.fill('input[name=email]', u.email); await p.fill('input[name=password]', 'motdepasse-test');
  await Promise.all([p.waitForURL(/dashboard|\/$/, { timeout: 15000 }).catch(() => {}), p.click('button[type=submit]')]); await p.close();
}
const saved = (p, uid) => p.waitForFunction(() => /Enregistré/.test(document.getElementById('save').textContent), null, { timeout: 15000 }).then(() => JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${uid}`)));
// Ce que dit la base, relu jusqu'à ce que l'envoi groupé soit passé.
async function until(check, maxMs = 30000) { const end = Date.now() + maxMs; for (;;) { const v = check(); if (v || Date.now() > end) return v; await new Promise((r) => setTimeout(r, 400)); } }
const stateOf = (uid) => JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${uid}`));
const URL_INTRO = `${BASE}/jeux/gym-tycoon/index.html`; const URL_GAME = `${URL_INTRO}?intro=non`;

// --- L'intro sur un compte : ce que devient la sauvegarde quand la page est rechargée ou ouverte deux fois ---
const introPhase = (p) => p.evaluate(() => document.getElementById('intro')?.dataset.phase ?? null); const waitPhase = (p, phase, ms = 20000) => p.waitForFunction((x) => (document.getElementById('intro')?.dataset.phase ?? null) === x, phase, { timeout: ms }).then(() => true, () => false);
const ready = async (p) => { await p.waitForFunction(() => window.__tycoon && !document.querySelector('.load') && document.getElementById('gate').hidden, null, { timeout: 60000 }); await p.waitForTimeout(300); };
const openIntro = async (ctx, watch = null) => { const p = await ctx.newPage(); await allowCapture(p); if (watch) p.on('console', (m) => { if (m.type() === 'error' && /Gym Tycoon/.test(m.text())) watch.push(m.text()); }); await p.goto(URL_INTRO); await ready(p); return p; };
const tour = (p) => p.evaluate(() => { const g = window.__tycoon.game; return { nuit: window.__tycoon.renderer.room.night, bonnet: g.capShown(), rideau: Boolean(g.state.quests.flags.curtain), fini: Object.keys(g.state.quests.done), hero: g.state.hero?.name ?? null, noir: !document.querySelector('.nextday').hidden }; });
async function skipIntro(p) { if (await introPhase(p) === null) return; await p.getByRole('button', { name: 'Passer l’intro' }).click(); await p.waitForTimeout(1300); await p.keyboard.press('Enter'); await p.waitForFunction(() => document.getElementById('intro') === null, null, { timeout: 15000 }); }
async function introReloads() {
  const errors = []; const ctx = await browser.newContext(); await login(ctx, reader); const p = await openIntro(ctx, errors); const vierge = await p.evaluate(() => window.__tycoon.game.serialize()); ok(await introPhase(p) === 'ask', 'intro, compte neuf : l’écran d’avant');
  await p.keyboard.press('Enter'); await waitPhase(p, 'play'); await p.waitForTimeout(4000); await p.reload(); await ready(p); ok(await introPhase(p) === 'ask' && await p.evaluate(() => window.__tycoon.game.serialize()) === vierge, 'rechargée pendant l’intro : elle recommence, la partie n’a pas bougé');
  await skipIntro(p); await p.evaluate(() => window.__tycoon.game.interact('curtain')); await until(() => stateOf(reader.uid).quests.flags.curtain === true); await p.reload(); await ready(p); const nuit = await tour(p); ok(await introPhase(p) === null && nuit.rideau && nuit.nuit, 'rechargée après le rideau : plus d’intro, il fait nuit');
  await p.locator('.fp-veil:not([hidden])').click({ timeout: 5000 }); await p.evaluate(() => { const g = window.__tycoon.game; g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); g.nameHero('Zoé'); for (const z of g.renov().zones) g.cleanZone(z.id, 100); });
  await p.waitForFunction(() => document.querySelector('.nextday').dataset.step === 'dark', null, { timeout: 30000 }); await until(() => Boolean(stateOf(reader.uid).quests.done.Q01)); await p.reload(); await ready(p); await p.waitForTimeout(1500); const matin = await tour(p);
  ok(!matin.nuit && !matin.noir && matin.bonnet && matin.hero === 'Zoé' && matin.fini.includes('Q01') && await introPhase(p) === null, `rechargée dans le noir du lendemain : il fait jour, le bonnet est là, le prénom est gardé (${JSON.stringify(matin)})`); ok(errors.length === 0, `aucune erreur du jeu${errors.length ? ` : ${errors[0]}` : ''}`); await ctx.close();
}
// Le second onglet prend la main pendant l'intro du premier : la carte se voit, son bouton répond au clavier, puis à la souris.
async function introTwice() {
  const ctx = await browser.newContext(); await login(ctx, twice); const A = await openIntro(ctx); await A.keyboard.press('Enter'); await waitPhase(A, 'play'); const B = await openIntro(ctx); const card = (p) => p.waitForSelector('#gt:has-text("Partie ouverte ailleurs")', { timeout: 45000 }).then(() => true, () => false);
  const onTop = (p) => p.evaluate(() => { const b = document.querySelector('#gate button'); const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b && document.activeElement === b; }); const reloads = async (p, act) => { const next = p.waitForEvent('framenavigated', { timeout: 6000 }).then(() => true, () => false); await act(); return next; };
  await A.bringToFront(); const seen = await card(A); await A.waitForTimeout(900); ok(seen && await onTop(A) && await introPhase(A) === null, 'second onglet pendant l’intro : la carte est devant, l’intro s’est arrêtée'); ok(await reloads(A, () => A.keyboard.press('Enter')), '« Recharger » répond à Entrée'); await ready(A); ok(await introPhase(A) === 'ask', 'le premier onglet reprend la partie, l’intro recommence');
  await B.bringToFront(); const late = await card(B); await B.waitForTimeout(900); const box = await B.locator('#gate button').boundingBox(); ok(late && await onTop(B) && await reloads(B, () => B.mouse.click(box.x + box.width / 2, box.y + box.height / 2)), 'écran d’avant, second onglet périmé : la carte se voit et « Recharger » répond à la souris'); await ctx.close();
}
try {
  const cn = await browser.newContext(); await login(cn, other);
  const N = await cn.newPage(); await N.goto(URL_GAME); await N.waitForFunction(() => ![undefined, 'Gym Tycoon'].includes(document.querySelector('#gt')?.textContent), null, { timeout: 15000 });      // l'écran « Connexion à ton compte… » passe d'abord
  ok((await N.textContent('#gt')) === 'Pas encore ouvert', 'compte non testeur : « Pas encore ouvert », aucune partie créée');
  ok(Number(sql(`SELECT COUNT(*) FROM game_saves WHERE user_id=${other.uid}`)) === 0, 'compte non testeur : rien écrit en base');
  await cn.close();

  const ctxA = await browser.newContext(); await login(ctxA, tester);
  const A = await ctxA.newPage(); await allowCapture(A); await A.goto(URL_GAME);
  await A.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  ok(Number(sql(`SELECT COUNT(*) FROM game_saves WHERE user_id=${tester.uid} AND game_key='gym_tycoon'`)) === 1, 'A : partie créée sur le compte (réponse du serveur, pas du navigateur)');
  await A.evaluate(() => { const g = window.__tycoon.game; g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); });
  // Le ménage à la main : drap de la borne, sol de l'entrée, toile et vitre du coin droit.
  const hand = createHandPlayer({ page: A }); await hand.play(); const KIOSK = { x: 7.5, y: 0.8, z: 0.9 }; const WEB = { x: 11.7, y: 3.5, z: 0.3 };
  const sheet = await hand.approach(KIOSK, /^Retirer le drap/) && await hand.holdUntil(async () => (await hand.percent('sheet_kiosk')) === 100, 12000); ok(sheet, 'A : drap de la borne retiré à la touche E');
  await hand.look({ x: 8.6, y: 0, z: 2.6 }); let k = 0; const swept = await hand.approach({ x: 8.6, y: 0, z: 2.6 }, /^Balayer le sol/) && await hand.holdUntil(async () => k > 8, 20000, async () => { k += 1; await hand.look({ x: 8.6 + (k % 2 ? 0.9 : -0.9), y: 0, z: 2.8 }, { tries: 3, within: 40 }); }); const floor = await hand.percent('floor_entry'); ok(swept && floor > 2, `A : sol balayé à la souris (${floor} %)`);
  const web = await hand.approach(WEB, /^Enlever la toile/) && await hand.holdUntil(async () => (await hand.percent('web_4')) === 100, 10000); ok(web, 'A : toile décrochée au balai');
  k = 0; const GLASS = { x: 11, y: 1.3, z: 0 }; await hand.walkTo({ x: 10.7, z: 1.3 }, 0.6);      // la toile se prend de plus loin que la vitre : on s'approche
  const rubbed = await hand.approach(GLASS, /^Nettoyer la vitrine/) && await hand.holdUntil(async () => k > 6, 20000, async () => { k += 1; await hand.look({ ...GLASS, x: 11 + (k % 2 ? 0.35 : -0.35) }, { tries: 3, within: 40 }); }); const glass = await hand.percent('glass_right'); ok(rubbed && glass > 2, `A : vitre frottée au chiffon (${glass} %)`);
  const partial = await until(() => { const z = stateOf(tester.uid).renov.zones; return z.sheet_kiosk === 100 && z.web_4 === 100 && z.floor_entry === floor && z.glass_right === glass ? z : null; }); ok(Boolean(partial), 'A : gestes enregistrés sur le compte, pourcentages partiels compris');
  // Page quittée en plein geste, touche tenue : le pourcentage affiché est celui du compte, et celui de la partie rouverte.
  const FLOOR = { x: 8.6, y: 0, z: 3 }; await hand.look(FLOOR); const again = await hand.approach(FLOOR, /^Balayer le sol/); await A.keyboard.down('KeyE'); for (k = 0; k < 9; k += 1) await hand.look({ x: 9.4 + (k % 2 ? 1 : -1), y: 0, z: 3.2 + k * 0.05 }, { tries: 3, within: 40 });
  const shown = await A.evaluate(() => Number(document.querySelector('.fp-clean:not([hidden])')?.getAttribute('aria-valuenow') ?? 0)); const before = await hand.percent('floor_entry'); await A.goto('about:blank'); await A.keyboard.up('KeyE'); const left = await until(() => stateOf(tester.uid).renov.zones.floor_entry === shown, 8000);
  await A.goto(URL_GAME); await A.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 }); await hand.play(); ok(again && before === floor && shown > floor && left && (await hand.percent('floor_entry')) === shown, `A : page quittée touche tenue, ${shown} % affichés, ${stateOf(tester.uid).renov.zones.floor_entry} % gardés`);
  // Le reste par la même commande : Q01 finit, la nuit aussi. Puis le banc ; il est sali d'office (aucune soirée n'a encore eu lieu) et s'essuie à la main.
  await A.evaluate(() => { const g = window.__tycoon.game; for (const z of g.renov().zones) if (z.percent < 100) g.cleanZone(z.id, z.id === 'floor_left' ? 60 : 100); g.cleanZone('floor_left', 97); }); const matin = await nextMorning(A); ok(matin === 'Le lendemain. Tu as dormi dans le bureau.', `A : la nuit finit avec le ménage (${matin})`);
  await A.evaluate(() => { const g = window.__tycoon.game; g.interact('trolley'); g.buy('bench_kit', 'k1'); g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }); g.buy('lot_force', 'k2'); g.state.items.find((i) => i.id === 'i1').dirt = 0.5; });
  await hand.walkTo({ x: 6.6, z: 4.4 }, 0.7); await hand.walkTo({ x: 4.6, z: 5.6 }, 0.7); const BENCH = { x: 3, y: 0.44, z: 5 };
  const wiped = await hand.approach(BENCH, /^Essuyer/) && await hand.holdUntil(() => A.evaluate(() => window.__tycoon.game.state.items.find((i) => i.id === 'i1').dirt === 0), 60000, async () => { k += 1; await hand.look({ ...BENCH, x: 3 + (k % 2 ? 0.1 : -0.1) }, { tries: 2, within: 6 }); }); const rest = wiped ? '' : ` (${await A.evaluate(() => JSON.stringify([window.__tycoon.game.state.items.find((i) => i.id === 'i1').dirt, document.querySelector('.fp-prompt:not([hidden])')?.textContent ?? null, document.querySelector('.fp-flash:not([hidden])')?.textContent ?? null]))})`; ok(wiped, `A : banc essuyé pièce par pièce${rest}`);
  await until(() => stateOf(tester.uid).items.find((i) => i.id === 'i1').dirt === 0); const rowA = await saved(A, tester.uid);
  ok(rowA.cashCents === 60000 - 18000 - 8000 && rowA.ledger.length === 3, `A : caisse ${rowA.cashCents / 100} € et registre (${rowA.ledger.length} écritures) enregistrés`);
  ok(Object.keys(rowA.renov?.zones ?? {}).length === 15 && Object.values(rowA.renov.zones).every((p) => p === 100) && rowA.items.find((i) => i.id === 'i1').dirt === 0, 'A : salle nettoyée et machine propre enregistrées, 15 zones à 100');
  const objA = await A.textContent('#objective');
  await ctxA.close();

  const ctxB = await browser.newContext(); await login(ctxB, tester);
  const B = await ctxB.newPage(); await B.goto(URL_GAME);
  await B.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  const st = await B.evaluate(() => ({ cash: window.__tycoon.game.state.cashCents, items: window.__tycoon.game.state.items.filter((i) => !i.stored).length, ok: window.__tycoon.game.cashCheck() }));
  ok(st.cash === 34000 && st.items === 1 && st.ok, 'B (navigateur neuf) : même caisse, banc posé, registre cohérent');
  ok((await B.textContent('#objective')) === objA, 'B : même objectif que sur A');
  ok(await B.evaluate(() => window.__tycoon.game.photoReady() && window.__tycoon.game.renov().left === 0 && window.__tycoon.game.objective().quest === 'Q03'), 'B : salle encore propre, photo prête, mission Q03');
  const B2 = await ctxB.newPage(); await B2.goto(URL_GAME);
  await B2.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  await B.evaluate(() => window.__tycoon.game.buy('lockers_mod', 'k9'));
  await B.waitForSelector('#gt:has-text("Partie ouverte ailleurs")', { timeout: 25000 });
  ok(true, 'ancien onglet : « Partie ouverte ailleurs », jeu en pause, rien n’est écrasé');
  ok(JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${tester.uid}`)).cashCents === 34000, 'ancien onglet : aucune écriture après la perte du bail');
  await ctxB.close();
  await introReloads(); await introTwice();
} finally {
  await browser.close(); server.kill();
  if (hadCfg === null) unlinkSync(cfgFile); else writeFileSync(cfgFile, hadCfg);
  sql(`DELETE FROM users WHERE id IN (${[tester, other, reader, twice].map((u) => u.uid).join(',')})`);
}
const failed = results.filter((c) => !c).length;
console.log(`\n${results.length - failed} réussis, ${failed} en échec`); process.exit(failed ? 1 : 0);
