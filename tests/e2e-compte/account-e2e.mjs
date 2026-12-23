// Reprise A → B dans deux contextes de navigateur indépendants (aucun cookie ni stockage partagé).
// Prérequis : MariaDB de test, dépôt de l'espace membre (GL_APP_DIR) avec config/db.php de test, Playwright.
//   GL_APP_DIR=/chemin/gymleague node tests/e2e-compte/account-e2e.mjs
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const APP = process.env.GL_APP_DIR ?? '/home/user/gymleague';
const PORT = 8771; const BASE = `http://127.0.0.1:${PORT}`;
const DB = 'GymLeague_test';
const sql = (q) => execFileSync('mysql', [`-u${process.env.GL_DB_USER ?? 'root'}`, DB, '-N', '-e', q], { encoding: 'utf8' }).trim();
const email = `e2e-${Date.now()}@test.invalid`;
const hash = execFileSync('php', ['-r', "echo password_hash('motdepasse-test', PASSWORD_DEFAULT);"], { encoding: 'utf8' });
sql(`INSERT INTO users (first_name,last_name,email,password_hash,weight_kg) VALUES ('E2E','','${email}','${hash}',70)`);
const uid = sql(`SELECT id FROM users WHERE email='${email}'`);

// Classement : copie à part, avec le même secret de test des deux côtés (comme en ligne : api-jeu/ à côté de app/).
const boardDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-classement-'));
const secretPhp = `<?php return ['secret' => '${'ab'.repeat(32)}'];`;
const appSecret = path.join(APP, 'config/classement.php');
assert.ok(!fs.existsSync(appSecret), 'config/classement.php existe déjà : test refusé pour ne pas l’écraser');
fs.cpSync(path.join(here, '../../server/api-jeu'), path.join(boardDir, 'api-jeu'), { recursive: true });
fs.mkdirSync(path.join(boardDir, 'app/config'), { recursive: true });
fs.writeFileSync(path.join(boardDir, 'app/config/classement.php'), secretPhp);
fs.writeFileSync(appSecret, secretPhp);
const mine = (page) => page.waitForSelector('#dashboard .is-me .dash-name', { state: 'attached', timeout: 20000 }).then((n) => n.textContent());

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', APP, path.join(here, 'router.php')], { env: { ...process.env, GYMLEAGUE_DB: DB, GL_SCORES_DIR: boardDir }, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await chromium.launch();
const results = [];
const ok = (c, name) => { results.push([c, name]); console.log(`${c ? '  ok  ' : '  FAIL'} ${name}`); };

const push = (page) => page.evaluate(() => document.getElementById('push').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', button: 0 })));
const jsClick = (page, sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const closeDialogs = (page) => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
async function login(ctx) {
  const page = await ctx.newPage();
  await page.goto(`${BASE}/login.php`);
  await page.fill('input[name=email]', email);
  await page.fill('input[name=password]', 'motdepasse-test');
  await Promise.all([page.waitForURL(/dashboard|session|\/$/, { timeout: 15000 }).catch(() => {}), page.click('button[type=submit]')]);
  await page.close();
}
const oldGame = JSON.stringify({ v: 2, kg: 3.2e30, totalKg: 7.7e30, seasonKg: 1e6, reps: 40000, repFrac: 0.25, manualReps: 900, levels: { plates: 40, coach: 25 }, trophies: 3, rebirths: 2, stage: 6, records: 12, playSeconds: 90000,
  achievements: [], counters: { crates: 4 }, quests: [], pending: [], samples: [], lastSpinAt: 0, lastDay: -1, streak: 2, lastSeen: Date.now() - 600000, muted: true, entitlements: [], playerId: '', outfit: 'base', outfitsSeen: [], achievementsSeen: [], journalSeen: 0, perks: [], calendar: { month: -1, days: 0, total: 0, day: -1, streak: 0 }, bonusSpins: 0 });

try {
  // ---------- PC A ----------
  const ctxA = await browser.newContext();
  await login(ctxA);
  const A = await ctxA.newPage();
  await A.goto(`${BASE}/jeu/`);
  await A.evaluate((raw) => localStorage.setItem('gl-clicker-v2', raw), oldGame);
  await A.reload();
  await A.waitForSelector('.gate-card', { timeout: 20000 });
  ok((await A.textContent('#gate-title')).includes('Une partie existe sur cet appareil'), 'A : partie locale détectée, choix proposé (rien d’importé en silence)');
  ok(Number(sql(`SELECT COUNT(*) FROM game_saves WHERE user_id=${uid}`)) === 0, 'A : aucune écriture serveur avant le choix');
  await A.click('text=Importer ma partie de cet appareil');
  await A.waitForSelector('text=Retirer la copie locale');
  await A.click('text=Retirer la copie locale');
  await A.waitForSelector('#gate', { state: 'hidden' });
  await A.waitForFunction(() => /Enregistré à/.test(document.getElementById('sync-status').textContent), null, { timeout: 20000 });
  ok(true, 'A : « Enregistré à … » affiché après import');
  const nameA = await mine(A);
  ok(/^Athlète \d{4} \(toi\)$/.test(nameA), 'A : affiché dans le classement dès l’entrée, sans rien saisir');
  ok(sql(`SELECT origin FROM game_saves WHERE user_id=${uid}`) === 'import_local', 'A : origine « import_local » tracée');
  await A.waitForTimeout(600);
  for (let i = 0; i < 15; i += 1) await push(A);
  await A.waitForTimeout(500);
  await jsClick(A, '#save-quit');
  await A.waitForURL(/mes-jeux/, { timeout: 20000 }).catch(() => {});
  const dbState = sql(`SELECT state_json FROM game_saves WHERE user_id=${uid}`);
  const saved = JSON.parse(dbState);
  ok(saved.totalKg >= 7.7e30 && saved.rebirths === 2 && saved.trophies === 3 && saved.levels.plates >= 40 && saved.manualReps >= 915 && saved.muted === true, 'A : l’état enregistré reprend rebirths, trophées, niveaux, reps manuelles, son coupé (> 1e30)');
  ok(Number(sql(`SELECT COUNT(*) FROM game_save_history WHERE user_id=${uid} AND reason='import_original'`)) === 1, 'A : ancien fichier brut archivé');
  await ctxA.close();

  // ---------- PC B : navigateur neuf ----------
  const ctxB = await browser.newContext();
  await login(ctxB);
  const B = await ctxB.newPage();
  await B.goto(`${BASE}/jeu/`);
  await B.waitForFunction(() => /Enregistré à|Synchronisation/.test(document.getElementById('sync-status').textContent), null, { timeout: 25000 });
  ok(await B.evaluate(() => document.getElementById('gate').hidden), 'B : reprise directe, aucune question (compte déjà peuplé)');
  const ls = await B.evaluate(() => Object.keys(localStorage));
  ok(!ls.includes('gl-clicker-v2') && !ls.includes('gl-clicker-v1'), 'B : aucune sauvegarde de référence dans localStorage');
  const kgText = await B.textContent('#stat-kg');
  ok(kgText.length > 4, `B : kilos affichés (${kgText})`);
  const bRank = await B.textContent('#rank-name');
  ok(bRank.length > 0 && bRank !== 'Untrained', `B : rang retrouvé (${bRank})`);
  // ---------- deux onglets : un seul bail ----------
  const B2 = await ctxB.newPage();
  await B2.goto(`${BASE}/jeu/`);
  await B2.waitForFunction(() => document.getElementById('gate').hidden && /Enregistré|Synchronisation/.test(document.getElementById('sync-status').textContent), null, { timeout: 25000 });
  await push(B); // l'ancien onglet continue de jouer : sa synchro doit être refusée
  await B.waitForSelector('#gate-title:has-text("Partie ouverte ailleurs")', { timeout: 25000 });
  ok(true, 'B (ancien onglet) : « Partie ouverte ailleurs », jeu en pause');
  const revBefore = sql(`SELECT revision FROM game_saves WHERE user_id=${uid}`);
  await B.waitForTimeout(1500);
  ok(sql(`SELECT revision FROM game_saves WHERE user_id=${uid}`) === revBefore, 'B ancien onglet : aucune écriture après la perte du bail');
  await B.click('text=Reprendre sur cet appareil', { timeout: 8000 });
  await B.waitForSelector('#gate', { state: 'hidden', timeout: 25000 });
  ok(true, 'B : « Reprendre sur cet appareil » fonctionne');
  ok(await mine(B) === nameA && await B.evaluate(() => document.querySelectorAll('.dash-top li').length) === 1, 'B : même joueur au classement, sans doublon');
  // ---------- réinitialisation ----------
  await closeDialogs(B); await jsClick(B, '#reset'); await jsClick(B, '#reset-confirm');
  await B.waitForTimeout(2500);
  ok(Number(sql(`SELECT COUNT(*) FROM game_save_history WHERE user_id=${uid} AND reason='before_reset'`)) === 1, 'Recommencer : ancienne partie archivée sur le serveur');
  ok(JSON.parse(sql(`SELECT state_json FROM game_saves WHERE user_id=${uid}`)).totalKg < 1000, 'Recommencer : nouvelle partie sur le compte');
  await ctxB.close();
} finally {
  await browser.close();
  server.kill();
  fs.unlinkSync(appSecret);
  sql(`DELETE FROM users WHERE id=${uid}`);
}
const failed = results.filter(([c]) => !c).length;
console.log(`\n${results.length - failed} réussis, ${failed} en échec`);
process.exit(failed ? 1 : 0);
