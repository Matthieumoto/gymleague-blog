// Mesure des images par seconde en première personne (J1b) : salle de la soirée (clients présents) et salle abandonnée (draps, poussière, balai en main).
// Trois rendus : GPU Metal avec écran, GPU Metal sans écran, SwiftShader (rendu logiciel, sans écran). Pour chacun, la
// cadence plafonnée (synchronisation de l'écran) puis sans plafond (--disable-gpu-vsync --disable-frame-rate-limit).
// Ce n'est pas un test : un rapport JSON (images par seconde, 95e centile du temps d'image, carte graphique).
//   GL_PORT=8164 node tests/tycoon/fp-mesure.mjs        (GL_MESURE_MS : durée d'une mesure, 4000 par défaut)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const STATIC = path.join(here, '../../static');
const PORT = Number(process.env.GL_PORT ?? 8164);
const MS = Number(process.env.GL_MESURE_MS ?? 4000);
const BASE = `http://127.0.0.1:${PORT}/jeux/gym-tycoon/`;
const UNCAPPED = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
const RENDERS = [
  { nom: 'GPU Metal, avec écran', headless: false, args: ['--use-angle=metal'] },
  { nom: 'GPU Metal, sans écran', headless: true, args: ['--use-angle=metal'] },
  { nom: 'SwiftShader (logiciel)', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
];

// État de la soirée (juste après Q03), puis le temps avance jusqu'à ce que des clients soient dans la salle.
async function prepare(page) {
  return page.evaluate(async () => {
    const base = '/jeux/gym-tycoon/js/';
    const st = await import(`${base}sim/state.js`); const q = await import(`${base}sim/quests.js`); const { Game } = await import(`${base}game.js`);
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
  });
}
// Le temps ne court qu'en jeu (souris capturée, ici simulée par les crochets) : on avance jusqu'à trois clients présents.
const fillRoom = (page) => page.evaluate(() => {
  const g = window.__tycoon.game;
  g.setSpeed('fast');
  for (let k = 0; k < 6000 && Object.keys(g.state.visitors).length < 3; k += 1) g.advance(0.25);
  g.setSpeed('normal');
  return Object.keys(g.state.visitors).length;
});
const sample = (page) => page.evaluate((ms) => new Promise((resolve) => {
  const times = []; let last = performance.now(); const end = last + ms;
  const frame = (now) => { times.push(now - last); last = now; if (now < end) requestAnimationFrame(frame); else resolve(times); };
  requestAnimationFrame(frame);
}), MS);
function stats(times) {
  const kept = times.slice(5).sort((a, b) => a - b);
  const total = kept.reduce((a, b) => a + b, 0);
  return { ips: Number((kept.length / (total / 1000)).toFixed(1)), p95ms: Number(kept[Math.floor(kept.length * 0.95)].toFixed(1)), images: kept.length };
}
const gpuName = (page) => page.evaluate(() => {
  const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info');
  return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : null;
});

async function scene(page, kind) {
  await page.goto(`${BASE}?local=1&intro=non${kind === 'ménage' ? '&apercu=salle' : ''}`);
  await page.waitForFunction(() => window.__tycoon && document.getElementById('gate').hidden, null, { timeout: 30000 });
  if (kind !== 'ménage') await prepare(page);
  const fp = (name, ...a) => page.evaluate(([n, x]) => window.__tycoon.fp[n](...x), [name, a]);
  if (kind === 'ménage') { await fp('teleport', 8.2, 2.6, 0, -0.7); await fp('aim'); await fp('keyDown', 'KeyE'); await page.waitForTimeout(800); return 0; }      // le balai en main, la salle devant soi
  await fp('teleport', 6, 1.3, 0.25, -0.12);
  const visitors = await fillRoom(page);
  await page.waitForTimeout(800);
  if (await page.evaluate(() => window.__tycoon.fp.mode().story.locked || !document.querySelector('.nextday').hidden)) throw new Error('l’écran du lendemain part d’un état préparé');
  return visitors;
}

const server = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', STATIC], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
const report = [];
try {
  for (const render of RENDERS) {
    for (const capped of [true, false]) {
      const browser = await chromium.launch({ headless: render.headless, args: [...render.args, ...(capped ? [] : UNCAPPED), '--window-size=1300,860'] });
      try {
        const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
        const gpu = await (async () => { await page.goto(`${BASE}?local=1&intro=non`); return gpuName(page); })();
        for (const kind of ['soirée', 'ménage']) {
          const visitors = await scene(page, kind);
          report.push({ rendu: render.nom, plafond: capped ? 'synchronisé' : 'sans plafond', scene: kind, clients: visitors, carte: gpu, ...stats(await sample(page)) });
        }
      } finally { await browser.close(); }
    }
  }
} finally {
  server.kill();
}
console.log(JSON.stringify(report, null, 2));
