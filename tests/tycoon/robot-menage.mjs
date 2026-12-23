// Gestes du ménage joués dans un vrai navigateur, partagés par le robot de la soirée et par l'e2e de la première personne : retirer un drap,
// décrocher une toile, balayer un sol, frotter une vitre, essuyer une machine, prendre la photo. Le robot se place, vise, tient la touche et
// tourne la tête : seule la règle du jeu décide de ce qui est propre. Chaque geste rend ce qui a été vu ; ok dit s'il est conforme.
const EYE = 1.65;
const HOLD_MS = 12000;               // rendu logiciel : une image peut prendre un quart de seconde
const WIPE_MS = 60000;
const INVITES = Object.freeze({ sheet: /^Retirer le drap/, web: /^Enlever la toile d’araignée/, floor: /^Balayer le sol/, glass: /^Nettoyer la vitrine/ });
const mid = (b) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });

// hold(), release() : la touche du geste (clavier réel ou crochets locaux).
export function createCleaningRobot({ page, hold, release }) {
  const fp = (name, ...args) => page.evaluate(([n, a]) => window.__tycoon.fp[n](...a), [name, args]);
  const pause = (ms) => page.waitForTimeout(ms);
  const frames = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const until = async (check, maxMs, stepMs = 60) => { const start = Date.now(); for (;;) { const v = await check(); if (v) return v; if (Date.now() - start > maxMs) return null; await pause(stepMs); } };
  const zone = (id) => page.evaluate(async (i) => JSON.parse(JSON.stringify((await import('/jeux/gym-tycoon/js/data/renov.js')).ZONE_BY_ID[i])), id);
  const percent = (id) => page.evaluate((i) => window.__tycoon.game.renov().zones.find((z) => z.id === i).percent, id);
  const lookFrom = ({ x, z }, t) => { const dx = t.x - x; const dz = t.z - z; return fp('teleport', x, z, Math.atan2(dx, dz), Math.atan2(t.y - EYE, Math.hypot(dx, dz))); };
  const aim = async (stand, point) => { await lookFrom(stand, point); await frames(); const t = await fp('aim'); await frames(); return { id: t?.id ?? null, invite: (await fp('mode')).prompt }; };

  // Drap ou toile : viser, tenir jusqu'au bout.
  async function holdOn(id, { during = null } = {}) {
    const z = await zone(id); const point = z.point ?? { ...mid(z.box), y: z.box.y1 * 0.6 }; const seen = await aim(z.stand, point); const before = await percent(id); await hold();
    const ring = await until(() => page.evaluate(() => { const r = document.querySelector('.fp-hold'); return r && !r.hidden ? 1 + Number(r.getAttribute('aria-valuenow')) : null; }), 3000, 30); await during?.();
    const done = await until(async () => (await percent(id)) === 100, HOLD_MS); await release(); await frames(); const m = await fp('mode');
    return { id, ...seen, anneau: ring !== null, avant: before, fini: Boolean(done), ok: seen.id === id && INVITES[z.kind].test(seen.invite ?? '') && ring !== null && before === 0 && Boolean(done) && !m.clean.holding };
  }
  // Sol ou vitre : la touche tenue, le regard passe par les points donnés ([a, b] en mètres : x et z au sol, x et y sur la vitre). finish :
  // la zone doit être finie ; sinon le pourcentage affiché en lâchant est celui qui est gardé.
  async function rub(id, points, { finish = false, stand = null, during = null } = {}) {
    const z = await zone(id); const at = ([a, b]) => (z.kind === 'glass' ? { x: a, y: b, z: 0 } : { x: a, y: 0, z: b }); const from = stand ?? z.stand; const seen = await aim(from, at(points[0])); const before = await percent(id); await hold(); await frames(); const tool = (await fp('mode')).clean.tool;
    for (const [i, p] of points.entries()) { await lookFrom(from, at(p)); await frames(); if (i === Math.floor(points.length / 2)) await during?.(); if ((await percent(id)) === 100) break; }
    const shown = await page.evaluate(() => { const c = document.querySelector('.fp-clean'); return c && !c.hidden ? Number(c.getAttribute('aria-valuenow')) : null; }); await release(); await frames(); const after = await percent(id);
    const kept = finish ? after === 100 : after > before && shown === after;
    return { id, ...seen, outil: tool, avant: before, affiche: shown, apres: after, ok: seen.id === id && INVITES[z.kind].test(seen.invite ?? '') && tool === (z.kind === 'glass' ? 'cloth' : 'broom') && kept };
  }
  // Lignes parallèles qui couvrent le rectangle d'une zone, à l'écart donné : de quoi la finir depuis son point d'appui.
  async function lines(id, gap) { const z = await zone(id); const R = z.rect; const [b0, b1] = z.kind === 'glass' ? [R.y0, R.y1] : [R.z0, R.z1]; const n = Math.max(2, Math.ceil((R.x1 - R.x0) / gap)); return Array.from({ length: n }, (_, k) => { const a = R.x0 + ((k + 0.5) * (R.x1 - R.x0)) / n; return k % 2 ? [[a, b1], [a, b0]] : [[a, b0], [a, b1]]; }).flat(); }

  // Machine : debout devant elle, la touche tenue jusqu'à la dernière pièce, le regard d'une pièce à l'autre.
  async function wipeMachine(itemId, { during = null } = {}) {
    const plan = await page.evaluate(async (i) => {
      const g = window.__tycoon.game; const it = g.state.items.find((x) => x.id === i); const { PIECES } = await import('/jeux/gym-tycoon/js/data/pieces.js'); const { toPlan } = await import('/jeux/gym-tycoon/js/fp/rub.js'); const grid = g.playerGrid();
      const free = (x, z) => { const a = Math.floor(x / grid.cell); const b = Math.floor(z / grid.cell); return a >= 0 && b >= 0 && a < grid.cols && b < grid.rows && !grid.blocked[b * grid.cols + a]; };
      const spots = []; for (const d of [1.1, 1.3, 1.5, 1.8]) for (let k = 0; k < 16; k += 1) { const a = (k * Math.PI) / 8; const s = { x: it.x + Math.sin(a) * d, z: it.z + Math.cos(a) * d }; if (free(s.x, s.z)) spots.push(s); }
      const points = PIECES[it.def].pieces.map((p) => { const b = p.boxes[0]; return { id: p.id, ...toPlan(it, { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, z: (b.z0 + b.z1) / 2 }) }; }); return { def: it.def, dirt: it.dirt, spots, points };
    }, itemId);
    let stand = null; let seen = null; for (const s of plan.spots) { seen = await aim(s, plan.points[0]); if (seen.id === itemId && /^(Essuyer|Balayer) /.test(seen.invite ?? '')) { stand = s; break; } }
    if (!stand) return { id: itemId, def: plan.def, ...seen, ok: false, raison: 'aucune place pour la viser' };
    const state = () => page.evaluate((i) => { const w = window.__tycoon.game.wipe(i, { going: true }); return { dirt: window.__tycoon.game.state.items.find((x) => x.id === i).dirt, next: w.ok ? w.next : null, code: w.code ?? null }; }, itemId);
    await hold(); const t0 = Date.now(); let s = await state(); let k = 0; const dirts = [plan.dirt];
    while (s.dirt > 0 && !s.code && Date.now() - t0 < WIPE_MS) { const p = plan.points.find((q) => q.id === s.next); const w = 0.1 * (k % 2 ? 1 : -1); await lookFrom(stand, { x: p.x + w, y: p.y + w / 2, z: p.z }); await frames(); k += 1; s = await state(); if (s.dirt !== dirts.at(-1)) dirts.push(s.dirt); if (k === 12) await during?.(); }
    await release(); await frames(); const falls = dirts.every((d, i) => i === 0 || d < dirts[i - 1]);
    return { id: itemId, def: plan.def, ...seen, saletes: dirts, secondes: Math.round((Date.now() - t0) / 1000), ok: s.dirt === 0 && falls && dirts.length > 2 };      // rendu lent : deux pièces peuvent finir entre deux lectures
  }

  // Photo avant / après : la carte s'ouvre seule, l'image est complète, l'enregistrer la télécharge, fermer rend la main.
  async function photo({ day = 1, during = null, maxMs = 30000 } = {}) {
    const card = page.locator('.photo-card'); const image = card.locator('.photo-img'); const opened = await card.waitFor({ state: 'visible', timeout: maxMs }).then(() => true, () => false); if (!opened) return { ok: false, raison: 'la carte ne s’ouvre pas' };
    const ready = await image.waitFor({ state: 'visible', timeout: maxMs }).then(() => true, () => false); const size = ready ? await image.evaluate(async (i) => { await i.decode(); return [i.naturalWidth, i.naturalHeight]; }) : null; const paused = (await fp('mode')).paused; await during?.();
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }).catch(() => null), card.getByRole('button', { name: 'Enregistrer l’image' }).click({ timeout: 5000 }).catch(() => null)]); const file = download?.suggestedFilename() ?? null;
    await card.getByRole('button', { name: 'Fermer' }).click({ timeout: 5000 }).catch(() => null); const closed = await card.waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false);
    return { taille: size, fichier: file, tempsArrete: paused, fermee: closed, ok: JSON.stringify(size) === '[1200,1500]' && file === `avant-apres-jour-${day}.jpg` && paused === true && closed };
  }
  return Object.freeze({ holdOn, rub, lines, wipeMachine, photo, percent, zone, aim, frames });
}

// Q01 finie : la fête, la photo, puis l'écran du lendemain (ui/nextday.js). Attend qu'il soit passé ; null s'il ne vient pas.
export async function nextMorning(page, maxMs = 30000) {
  const step = () => page.evaluate(() => { const n = document.querySelector('.nextday'); return n && !n.hidden ? n.dataset.step : null; }); const end = Date.now() + maxMs; let seen = null;
  while (Date.now() < end) { const s = await step(); if (s === 'dark') seen = await page.evaluate(() => document.querySelector('.nextday').textContent); if (seen && !s) return seen.trim(); await page.waitForTimeout(80); }
  return null;
}

// --- Joueur sans crochets (partie sur un compte) : la souris, le clavier et ce que la page affiche -----------------------------------------
// Un navigateur sans écran refuse la capture de la souris : la page la joue. À poser avant d'ouvrir le jeu.
export const allowCapture = (page) => page.addInitScript(() => {
  let held = null; const tell = () => document.dispatchEvent(new Event('pointerlockchange')); Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => held });
  Element.prototype.requestPointerLock = function ask() { held = this; tell(); return Promise.resolve(); }; document.exitPointerLock = () => { held = null; tell(); };
});
const FOCAL = 360 / Math.tan((37.5 * Math.PI) / 180);      // px : champ vertical de 75°, page haute de 720
const PER_PX = 0.002;                                       // rad par pixel de souris (fp/controls.js)
// Il vise en regardant où un point de la salle tombe à l'écran, et avance la touche tenue jusqu'à lire l'invite attendue.
export function createHandPlayer({ page }) {
  const pause = (ms) => page.waitForTimeout(ms); const seen = ({ x, y, z }) => page.evaluate(([a, b, c]) => window.__tycoon.renderer.screenOf(a, c, b), [x, y, z]);
  const prompt = () => page.evaluate(() => document.querySelector('.fp-prompt:not([hidden]) .fp-prompt-text')?.textContent ?? '');
  const percent = (id) => page.evaluate((i) => window.__tycoon.game.renov().zones.find((z) => z.id === i).percent, id);
  const turn = (dx, dy) => page.evaluate(([x, y]) => new Promise((ok) => { document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y })); requestAnimationFrame(() => requestAnimationFrame(ok)); }), [dx, dy]);
  const play = async () => { await page.locator('.fp-veil:not([hidden])').click({ timeout: 5000 }).catch(() => page.mouse.click(640, 360)); await pause(200); };
  async function look(point, { within = 14, tries = 40 } = {}) {
    for (let k = 0; k < tries; k += 1) { const p = await seen(point); if (!p.visible) { await turn(260, 0); continue; } const [dx, dy] = [p.x - 640, p.y - 360]; if (Math.hypot(dx, dy) < within) return true; const px = (d) => Math.max(-280, Math.min(280, Math.round(Math.atan(d / FOCAL) / PER_PX))); await turn(px(dx), px(dy)); }
    return false;
  }
  // Marche vers un point, à hauteur des yeux : la distance se lit à la taille apparente d'une hauteur connue.
  async function walkTo({ x, z }, near = 0.5) {
    const far = async () => { const [a, b] = [await seen({ x, y: EYE, z }), await seen({ x, y: 0.4, z })]; return a.visible && b.visible ? (FOCAL * (EYE - 0.4)) / Math.max(1, b.y - a.y) : Infinity; };
    await look({ x, y: EYE, z }); await page.keyboard.down('KeyW'); let k = 0; for (; k < 80 && (await far()) > near; k += 1) await look({ x, y: EYE, z }, { tries: 2 }); await page.keyboard.up('KeyW'); return k < 80;
  }
  async function approach(point, invite, maxMs = 15000) { const end = Date.now() + maxMs; await look(point); while (!invite.test(await prompt()) && Date.now() < end) { await page.keyboard.down('KeyW'); await pause(120); await page.keyboard.up('KeyW'); await look(point, { tries: 4 }); await pause(80); } return invite.test(await prompt()); }
  async function holdUntil(check, maxMs, each = null) { await page.keyboard.down('KeyE'); const end = Date.now() + maxMs; let done = false; while (!done && Date.now() < end) { await each?.(); await pause(60); done = await check(); } await page.keyboard.up('KeyE'); await pause(120); return Boolean(done); }
  return Object.freeze({ play, look, walkTo, approach, holdUntil, percent, prompt });
}
