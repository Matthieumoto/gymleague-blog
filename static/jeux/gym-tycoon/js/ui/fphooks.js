// Crochets de test de la première personne, RÉSERVÉS AU MODE LOCAL (?local=1 sur localhost) : piloter le joueur sans
// vraie capture de la souris (Playwright sans tête). app.js ne les installe jamais en mode compte.
// Ils passent par les mêmes chemins que le joueur : touches envoyées à window, interaction par Game.interactAt.
import { MODES } from '../fp/input.js';

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
// Hôtes de développement : seuls à recevoir window.__tycoon (jamais le site public).
const DEV_HOSTS = Object.freeze(['localhost', '127.0.0.1']);
export const isDevHost = (hostname) => DEV_HOSTS.includes(hostname);

// ctx : { fp, input, interact(), screens() → { view, sheet, placing, card }, paused() }.
export function createFpHooks({ fp, input, interact, screens, paused, win = globalThis.window, doc = globalThis.document }) {
  // En première personne sans écran ouvert, on simule la capture : le jeu lit alors les touches comme d'habitude.
  function ensurePlay() {
    const s = screens();
    if (s.view === 'fp' && !input.state.sheetOpen && input.state.mode !== MODES.PLAY) input.emulateLock();
  }
  const key = (type, code) => win.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true }));
  const pose = () => { const b = fp.body; return { x: b.x, z: b.z, yaw: b.yaw, pitch: b.pitch }; };

  return Object.freeze({
    teleport(x, z, yaw, pitch) {
      if (!finite(x) || !finite(z)) return { ok: false, message: 'Position invalide.' };
      const ok = fp.teleport({ x, z, yaw, pitch }); ensurePlay();
      return { ok, pos: pose() };
    },
    aim() { ensurePlay(); const t = fp.aim(); return t ? { ...t, prompt: fp.prompt?.text ?? null } : null; },
    interact() { ensurePlay(); return interact(); },
    keyDown(code) { ensurePlay(); key('keydown', String(code)); return input.state.mode; },
    keyUp(code) { key('keyup', String(code)); return input.state.mode; },
    look(dx, dy) { ensurePlay(); fp.look(Number(dx) || 0, Number(dy) || 0); return pose(); },
    mode() {
      const s = screens();
      return { view: s.view, input: input.state.mode, sheet: s.sheet, placing: s.placing, card: s.card, paused: paused(), pos: pose(), prompt: doc.querySelector('.fp-prompt:not([hidden]) .fp-prompt-text')?.textContent ?? null };
    },
  });
}
