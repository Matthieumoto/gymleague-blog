// Bureau du PC monté sous un faux DOM, avec la vraie façade Game : partagé par les tests du PC (bureau-pc, bureau-relecture).
import assert from 'node:assert/strict';
import { S, menage } from '../helpers.mjs';
import { installFakeDocument, fakeTimers } from './fake-dom.mjs';

export const PAGE = { width: 1280, height: 720, rem: 16 };
export const APPS = ['today', 'catalog', 'stock', 'reviews', 'team', 'repute', 'expand', 'money', 'deco', 'style', 'settings'];

// Même élément (sans imprimer tout l'arbre en cas d'écart).
export const nom = (e) => (e ? `${e.tagName} ${e.className} « ${(e.getAttribute('aria-label') ?? e.textContent).slice(0, 40)} »` : String(e));
export const meme = (a, b, quoi = 'même élément') => assert.ok(a === b, `${quoi} : ${nom(a)} au lieu de ${nom(b)}`);

// Bureau monté comme dans app.js : hôte des écrans (ui/sheets.js), retours notés, minuteurs à la main. face : visages comptés.
export async function bureau(game, fn, { page = PAGE, still = false, open = true, face = null } = {}) {
  const env = installFakeDocument(); const timers = fakeTimers();
  try {
    const { createDesktop } = await S('ui/pc/desktop.js'); const { createSheets } = await S('ui/sheets.js'); const { createSettingsForm } = await S('fp/pause-menu.js'); const { DEFAULT_SETTINGS } = await S('fp/settings.js'); const { plainFace } = await S('fp/face.js');
    const log = { dit: [], poses: [], ferme: 0, sons: 0, reglages: [], images: 0 }; let n = 0; let taille = page; let sheets = null;
    const pc = createDesktop({ game, timers, still: () => still, win: null, page: () => taille, rid: () => `op${n += 1}`, face: face ?? plainFace, machine: (def) => { log.images += 1; const e = env.doc.createElement('span'); e.className = 'thumb'; e.setAttribute('data-def', def); return e; },
      say: (r, action) => { log.dit.push([action, r?.ok, r?.message ?? null]); return r; }, sound: () => { log.sons += 1; }, onLeave: () => sheets.close(), onClosed: () => { log.ferme += 1; }, startPlacing: (p) => { log.poses.push(p); sheets.close({ instant: true }); },
      settingsForm: () => createSettingsForm({ settings: DEFAULT_SETTINGS, prefix: 'pc', onSettingChange: (k, v) => log.reglages.push([k, v]) }) });
    const root = env.doc.createElement('div'); root.hidden = true; sheets = createSheets({ game, root, say: (r) => r, pc }); env.doc.body.append(pc.el, root);
    const $ = (sel) => pc.el.querySelector(sel); const $$ = (sel) => pc.el.querySelectorAll(sel);
    const desk = $('.pc-desk'); const dock = $('.pc-dock'); const win = (id) => $(`.pc-win[data-app="${id}"]`);
    const t = { env, timers, pc, sheets, root, log, game, $, $$, desk, dock, win,
      icone: (id) => desk.querySelector(`[data-app="${id}"]`), dockIcone: (id) => dock.querySelector(`[data-app="${id}"]`),
      bouton: (id, texte) => win(id).querySelectorAll('button').find((b) => b.textContent.includes(texte)), carte: (id) => win('catalog').querySelector(`[data-offer="${id}"]`),
      image: (now = 0) => pc.update({ now, clock: '17 h 30', objective: game.objective() }), redimensionne: (p) => { taille = p; }, focus: () => env.doc.activeElement };
    if (open) sheets.open('pc');
    return await fn(t);
  } finally { env.restore(); }
}
export async function kitDemande() { const { Game } = await S('game.js'); const g = Game.fresh({ dev: true }); g.interact('curtain'); g.interact('breaker'); g.answerCall(g.ringing().id, 'equipped'); menage(g); g.interact('trolley'); return g; }
