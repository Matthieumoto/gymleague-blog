// Images fixes des fiches (départ et bout du mouvement), prises avec le lecteur du site : node images.mjs [slug-app,...]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const RACINE = new URL('../../', import.meta.url).pathname;
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const COTE = 800;
const FOND = '#f5f5f7';
const TYPES = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const fiches = JSON.parse(execFileSync('php', ['-r', `$t=[]; foreach (glob('${RACINE}donnees/exercices/*.php') as $f) foreach (require $f as $s=>$e) $t[$s]=$e['app']; echo json_encode($t);`]).toString());
const choix = process.argv[2]?.split(',');

const serveur = http.createServer((q, r) => {
  const chemin = q.url.split('?')[0];
  if (chemin === '/') {
    r.setHeader('content-type', 'text/html');
    return r.end(`<body style="margin:0;background:${FOND}"><canvas id=c style="width:${COTE}px;height:${COTE}px;display:block"></canvas>`);
  }
  const fichier = path.join(RACINE, 'assets/mannequin', path.basename(chemin));
  if (!fs.existsSync(fichier)) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', TYPES[path.extname(fichier)] ?? 'application/octet-stream');
  return r.end(fs.readFileSync(fichier));
}).listen(0, '127.0.0.1');

const navigateur = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--use-angle=metal', '--enable-webgl', '--ignore-gpu-blocklist'] });
const page = await navigateur.newPage();
await page.setViewport({ width: COTE, height: COTE });
page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
for (const [slug, app] of Object.entries(fiches)) {
  if (choix && !choix.includes(app)) continue;
  await page.goto(`http://127.0.0.1:${serveur.address().port}/`);
  await page.evaluate(async (exercice) => {
    const { creer } = await import('/mannequin.js');
    window.lecteur = await creer(document.getElementById('c'), exercice, { corps: '/corps.glb', fixe: true });
  }, app);
  for (const [numero, u] of [[1, 0], [2, 1]]) {
    await page.evaluate((v) => window.lecteur.pose(v), u);
    const png = path.join(os.tmpdir(), `${slug}-${numero}.png`);
    await page.screenshot({ path: png });
    execFileSync('cwebp', ['-quiet', '-q', '80', png, '-o', `${RACINE}assets/exercices/${slug}-${numero}.webp`]);
    fs.unlinkSync(png);
  }
}
await navigateur.close();
serveur.close();
