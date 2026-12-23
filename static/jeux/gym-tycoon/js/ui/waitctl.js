// « Laisser passer le temps » (H52), câblé : l'invite paraît quand plus rien n'attend depuis un moment ; la touche tenue fait passer le temps trois fois
// plus vite. Dès que quelqu'un a besoin du joueur, le temps reprend son pas tout seul, et il faut rappuyer. Aucune règle : game.canWait() décide.
import { LULL_TEXT } from '../data/texts.js';

export const IDLE_SEC = 6;           // s réelles sans rien à faire avant l'invite
const TEXT = Object.freeze({ hold: ['Tenir\u00a0', '\u00a0: laisser passer le temps'], toggle: ['', '\u00a0: laisser passer le temps'], stop: ['', '\u00a0: arrêter'] });

// shell : hud, audio, settings, keyLabel (fpshell.js) ; drop() : la touche n'a plus rien à tenir (fp/input.js).
export function createWaitControl({ game, shell, drop = () => {} }) {
  const { hud, audio } = shell; let on = false; let idle = 0; let shown = '';
  const toggles = () => shell.settings.holdMode === 'toggle';
  function paint(what) {
    const key = what && shell.keyLabel(shell.settings.keys.wait); const next = what ? `${what}/${key}` : ''; if (next === shown) return; shown = next;
    hud.setWait(what ? { before: TEXT[what][0], key, after: TEXT[what][1] } : null);
  }
  function set(next) { if (on === next) return; on = next; idle = 0; game.setWaiting(on); hud.setFast(on); audio.soften?.(on); }
  function stop() { if (!on) return; set(false); drop(); }
  return {
    get active() { return on; },
    begin() { if (game.canWait()) set(true); else { drop(); this.explain(); } }, end: () => set(false), stop,
    // Le temps ne peut pas s'accélérer tout de suite après l'heure qui a défilé : une ligne le dit, au lieu d'une touche muette.
    explain() { if (game.heldBack()) hud.flash(Object.keys(game.state.visitors).length ? LULL_TEXT.early : LULL_TEXT.soon); },
    // Une image. free : le joueur est aux commandes, sans écran ni moment d'histoire en cours.
    frame(dt, { free }) {
      if (on && !(free && game.canWait())) stop();
      idle = !on && free && game.canWait() ? idle + dt : 0;
      paint(on ? (toggles() ? 'stop' : null) : idle >= IDLE_SEC ? (toggles() ? 'toggle' : 'hold') : null);
    },
  };
}
