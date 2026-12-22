// Ce qui attend le joueur, à l'écran (D8) : liste « En attente » du HUD et indicateurs en bord d'écran pour ce qui est hors du
// champ, d'après game.signals(). Rafraîchis quelques fois par seconde (pas à chaque image). Aucune règle ici.
import { placeIndicators } from '../fp/indicators.js';

export const SIGNALS_REFRESH_MS = 150;
export const NUDGE_MS = 2500;      // un signal mis en avant (T loin du téléphone) clignote 2,5 s

// hud : setWaiting(signals), setIndicators(liste placée).
export function createSignalsView({ hud, refreshMs = SIGNALS_REFRESH_MS }) {
  let last = -Infinity;
  let nudges = Object.freeze({});
  const urgentNow = (kind, now) => (nudges[kind] ?? -Infinity) > now;

  return {
    // signals : game.signals() ; camera : { x, y, z, yaw, pitch, fov, aspect? } ou null (vue plan) ; viewport : { width, height } ;
    // now : millisecondes ; phoneKey : libellé de la touche T quand le joueur peut décrocher d'où il est (sinon null), ajouté à
    // la ligne de l'appel ; edges : { margin, gap, lanes } (ui/hudlayout.js, facultatif). Renvoie true si l'affichage a changé.
    update({ signals, camera, viewport, now, phoneKey = null, edges = {} }) {
      if (now - last < refreshMs) return false;
      last = now;
      hud.setWaiting(phoneKey ? signals.map((s) => (s.kind === 'call' ? { ...s, pickUpKey: phoneKey } : s)) : signals);
      const placed = camera ? placeIndicators(signals, camera, viewport, edges) : [];
      hud.setIndicators(placed.map((i) => (urgentNow(i.kind, now) ? { ...i, urgent: true } : i)));
      return true;
    },
    // Met un genre de signal en avant (« le téléphone sonne au bureau » : l'indicateur de l'appel clignote).
    nudge(kind, now) {
      nudges = Object.freeze({ ...nudges, [kind]: now + NUDGE_MS });
      last = -Infinity;
    },
  };
}
