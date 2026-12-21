// Gym Tycoon sur le compte : accès test, partie enregistrée, reprise A → B dans deux navigateurs indépendants, bail unique.
//   GL_APP_DIR=/chemin/gymleague node tests/e2e-compte/tycoon-e2e.mjs
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { writeFileSync, unlinkSync, existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.GL_APP_DIR ?? '/home/user/gymleague';
const PORT = 8772; const BASE = `http://127.0.0.1:${PORT}`; const DB = 'GymLeague_test';
const sql = (q) => execFileSync('mysql', [`-u${process.env.GL_DB_USER ?? 'root'}`, DB, '-N', '-e', q], { encoding: 'utf8' }).trim();
const hash = execFileSync('php', ['-r', "echo password_hash('motdepasse-test', PASSWORD_DEFAULT);"], { encoding: 'utf8' });
const mk = (tag) => { const e = `ty-${tag}-${Date.now()}@test.invalid`; sql(`INSERT INTO users (first_name,last_name,email,password_hash,weight_kg) VALUES ('T','','${e}','${hash}',70)`); return { email: e, uid: sql(`SELECT id FROM users WHERE email='${e}'`) }; };
const tester = mk('ok'); const other = mk('no');
const cfgFile = path.join(APP, 'config/tycoon.php'); const hadCfg = existsSync(cfgFile) ? readFileSync(cfgFile, 'utf8') : null;
writeFileSync(cfgFile, `<?php return ['open' => false, 'testers' => [${tester.uid}]];`);
const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', APP, path.join(here, 'router.php')], { env: { ...process.env, GYMLEAGUE_DB: DB }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const results = []; const ok = (c, n) => { results.push(c); console.log(`${c ? '  ok  ' : '  FAIL'} ${n}`); };
async function login(ctx, u) {
  const p = await ctx.newPage(); await p.goto(`${BASE}/login.php`); await p.fill('input[name=email]', u.email); await p.fill('input[name=password]', 'motdepasse-test');
  await Promise.all([p.waitForURL(/dashboard|\/$/, { timeout: 15000 }).catch(() => {}), p.click('button[type=submit]')]); await p.close();
}
const URL_GAME = `${BASE}/jeux/gym-tycoon/index.html`;
try {
  const cn = await browser.newContext(); await login(cn, other);
  const N = await cn.newPage(); await N.goto(URL_GAME); await N.waitForSelector('#gt', { timeout: 15000 });
  ok((await N.textContent('#gt')) === 'Pas encore ouvert', 'compte non testeur : « Pas encore ouvert », aucune partie créée');
  ok(Number(sql(`SELECT COUNT(*) FROM game_saves WHERE user_id=${other.uid}`)) === 0, 'compte non testeur : rien écrit en base');
  await cn.close();

  const ctxA = await browser.newContext(); await login(ctxA, tester);
  const A = await ctxA.newPage(); await A.goto(URL_GAME);
  await A.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  ok(Number(sql(`SELECT COUNT(*) FROM game_saves WHERE user_id=${tester.uid} AND game_key='gym_tycoon'`)) === 1, 'A : partie créée sur le compte (réponse du serveur, pas du navigateur)');
  await A.evaluate(() => { const g = window.__tycoon.game; g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); g.interact('trolley'); g.buy('bench_kit', 'k1'); g.place({ itemId: 'i1', x: 3, z: 5, rot: 0 }); g.buy('lot_force', 'k2'); });
  await A.waitForFunction(() => /Enregistré/.test(document.getElementById('save').textContent), null, { timeout: 15000 });
  const rowA = JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${tester.uid}`));
  ok(rowA.cashCents === 60000 - 18000 - 8000 && rowA.ledger.length === 3, `A : caisse ${rowA.cashCents / 100} € et registre (${rowA.ledger.length} écritures) enregistrés`);
  const objA = await A.textContent('#objective');
  await ctxA.close();

  const ctxB = await browser.newContext(); await login(ctxB, tester);
  const B = await ctxB.newPage(); await B.goto(URL_GAME);
  await B.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  const st = await B.evaluate(() => ({ cash: window.__tycoon.game.state.cashCents, items: window.__tycoon.game.state.items.filter((i) => !i.stored).length, ok: window.__tycoon.game.cashCheck() }));
  ok(st.cash === 34000 && st.items === 1 && st.ok, 'B (navigateur neuf) : même caisse, banc posé, registre cohérent');
  ok((await B.textContent('#objective')) === objA, 'B : même objectif que sur A');
  const B2 = await ctxB.newPage(); await B2.goto(URL_GAME);
  await B2.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 20000 });
  await B.evaluate(() => window.__tycoon.game.buy('lockers_mod', 'k9'));
  await B.waitForSelector('#gt:has-text("Partie ouverte ailleurs")', { timeout: 25000 });
  ok(true, 'ancien onglet : « Partie ouverte ailleurs », jeu en pause, rien n’est écrasé');
  ok(JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${tester.uid}`)).cashCents === 34000, 'ancien onglet : aucune écriture après la perte du bail');
  await ctxB.close();
} finally {
  await browser.close(); server.kill();
  if (hadCfg === null) unlinkSync(cfgFile); else writeFileSync(cfgFile, hadCfg);
  sql(`DELETE FROM users WHERE id IN (${tester.uid},${other.uid})`);
}
const failed = results.filter((c) => !c).length;
console.log(`\n${results.length - failed} réussis, ${failed} en échec`); process.exit(failed ? 1 : 0);
