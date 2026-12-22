// Rideau baissé par le joueur : maintenir E (ou le clic) en visant la commande, l'anneau du réticule se remplit, puis la commande part
// une seule fois (onDone). Relâcher ou regarder ailleurs annule. Quand il ne peut pas encore se baisser, le geste ne commence pas :
// l'invite dit déjà pourquoi (fp/closing.js) et l'appui ordinaire la secoue.
// onShort() : lâché trop tôt, l'interface dit de maintenir (partout ailleurs, un appui court suffit). onAway() : annulé en regardant
// ailleurs, la touche n'a plus de geste à tenir.
import { HOLD_SECONDS, IDLE_HOLD, holdRing, holdSet, holdTick } from '../fp/hold.js';
import { CURTAIN, curtainPrompt } from '../fp/closing.js';

export function createCurtainControl({ game, hud, onDone, onShort = () => {}, onAway = () => {} }) {
  let hold = IDLE_HOLD; let label = '';
  function show() { const progress = holdRing(hold); hud.setHold(progress === null ? null : { progress, label }); }
  function stop() { hold = IDLE_HOLD; show(); }
  return {
    get holding() { return hold.active; },
    // targetId : ce qui est visé. Renvoie true si le geste commence.
    begin(targetId) {
      const view = targetId === CURTAIN ? game.curtain() : null; if (!view?.ready) return false;
      label = curtainPrompt(view).text; hold = holdSet(hold, true, { target: CURTAIN, duration: HOLD_SECONDS.curtain }); show();
      return true;
    },
    end() { if (hold.active) { stop(); onShort(); } },
    // Une image : dt en secondes réelles ; aimedId : cible visée, ou null.
    tick(dt, aimedId) {
      if (!hold.active) return;
      hold = holdTick(hold, dt, { target: aimedId ?? null });
      if (hold.active) { show(); return; }
      const done = hold.event === 'done'; stop(); if (done) onDone(); else onAway();
    },
  };
}
