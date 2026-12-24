// « Laisser passer le temps » (H52), câblé : l'invite paraît quand plus rien n'attend depuis un moment ; la touche tenue fait passer le temps huit fois
// plus vite, trois fois avant la première cliente du premier soir. Il ne file seul que si le joueur l'a demandé (réglage « Accélérer sans tenir la touche », coupé au départ). Dès que
// quelqu'un a besoin de lui, ou qu'une phrase se lit près de lui, le temps reprend son pas tout seul. Aucune règle : game.canWait() et game.setRush() décident (sim/rush.js).
import { LULL_TEXT } from '../data/texts.js';

export const IDLE_SEC = 2;           // s réelles sans rien à faire avant l'invite
const CALM_SEC = 1;                  // s de calme avant que le temps file de lui-même
const TEXT = Object.freeze({ hold: ['Tenir\u00a0', '\u00a0: laisser passer le temps'], toggle: ['', '\u00a0: laisser passer le temps'], stop: ['', '\u00a0: arrêter'] });

// shell : hud, audio, settings, keyLabel (fpshell.js) ; drop() : la touche n'a plus rien à tenir (fp/input.js).
export function createWaitControl({ game, shell, drop = () => {} }) {
  const { hud, audio } = shell; let on = false; let idle = 0; let shown = ''; let calm = 0; let fast = false; let shownRate = 0; let told = false;
  const toggles = () => shell.settings.holdMode === 'toggle';
  function paint(what) {
    const key = what && shell.keyLabel(shell.settings.keys.wait); const next = what ? `${what}/${key}` : ''; if (next === shown) return; shown = next;
    hud.setWait(what ? { before: TEXT[what][0], key, after: TEXT[what][1] } : null);
  }
  function set(next) { if (on === next) return; on = next; idle = 0; game.setWaiting(on); }
  // L'heure qui file se voit et s'entend : son allure à côté de l'heure, la salle un peu assourdie. La première fois, une ligne le dit.
  function show(quick, rate) {
    if (quick !== fast) { fast = quick; hud.setFast(fast); audio.soften?.(fast); if (fast && !on && !told) { told = true; hud.flash(LULL_TEXT.rush); } }
    const next = fast && rate > 1 ? rate : 0; if (next !== shownRate) { shownRate = next; hud.setHaste?.(next); }
  }
  function stop() { if (!on) return; set(false); drop(); }
  return {
    get active() { return on; },
    begin() { if (game.canWait()) set(true); else { drop(); this.explain(); } }, end: () => set(false), stop,
    // Le temps ne peut pas s'accélérer tout de suite après l'heure qui a défilé : une ligne le dit, au lieu d'une touche muette.
    explain() { if (game.heldBack()) hud.flash(Object.keys(game.state.visitors).length ? LULL_TEXT.early : LULL_TEXT.soon); },
    // Une image. free : le joueur est aux commandes, sans écran ni moment d'histoire en cours ; hands : de même, ou vue plan, et rien à fêter ; leaping :
    // l'heure défile d'un coup (ui/lullctl.js), la touche reste tenue. reading : une phrase vient de paraître près de lui, l'allure est normale le temps de la lire.
    frame(dt, { free, hands = free, leaping = false, reading = false }) {
      if (on) game.setWaiting(!reading); calm = hands && !reading && shell.settings.autoRush === true && game.canWait() ? calm + dt : 0; const rush = game.setRush(calm >= CALM_SEC);
      if (on && !leaping && !(free && game.canWait())) stop(); const rate = Math.round(game.haste); show(on || (rush && rate > 1), rate);
      idle = !on && !rush && free && game.canWait() ? idle + dt : 0;
      paint(on ? (toggles() ? 'stop' : null) : idle >= IDLE_SEC ? (toggles() ? 'toggle' : 'hold') : null);
    },
  };
}
