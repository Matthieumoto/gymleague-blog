// Carte graphique et qualité, vues du joueur : applique la qualité choisie, conseille une fois de la baisser si l'image reste lente, dit
// quand le navigateur calcule l'image sans carte graphique, et met la partie en pause si le système reprend la carte. Aucune règle du jeu.
import { createFpsWatch } from '../fp/fps-watch.js';

const SLOW = 'L’image est lente. Tu peux baisser la qualité graphique : menu pause, Affichage.';
const SOFT = 'L’image est lente : ton navigateur n’utilise pas la carte graphique. Active l’accélération graphique dans ses réglages, puis recharge la page.';
const SOFT_NOTE = 'Basse pour l’instant : ton navigateur n’utilise pas la carte graphique';
const NEXT_NOTE = 'Baisse-la si le jeu est lent. La finesse des clients change au prochain chargement';
const LOST = Object.freeze({ title: 'Affichage interrompu', text: 'Ton ordinateur a repris la carte graphique un instant. La partie est en pause et la salle revient toute seule ; sinon, recharge la page.' });
export const CAUSE = 'contexte';

// renderer : render.js ; say(texte) : message discret ; gate(titre, texte) montre la carte au milieu de l'écran, close() la retire si c'est
// bien celle-ci ; release() rend la souris ; note : ligne sous le réglage de qualité, s'il y en a une ; forced : qualité imposée (essais).
export function createGraphicsWatch({ renderer, game, say, gate, close, release = () => {}, note = null, forced = null }) {
  const fps = createFpsWatch(); const { stage } = renderer; if (note) note.textContent = stage.soft ? SOFT_NOTE : NEXT_NOTE;
  renderer.onCard((what) => { if (what === 'lost') { game.pause(CAUSE); release(); gate(LOST.title, LOST.text); } else { close(); game.resume(CAUSE); } });
  return {
    // À chaque image : dt secondes ; playing : le joueur est aux commandes ; quality : réglage du joueur.
    frame(dt, { playing, quality }) {
      const wanted = forced ?? quality; if (wanted !== renderer.quality) renderer.setQuality(wanted); if (forced) return;
      // Sans carte graphique, la qualité est déjà au plus bas : le conseil est de l'activer.
      if (fps.sample(dt, { playing, quality: stage.soft ? 'logiciel' : stage.level })) say(stage.soft ? SOFT : SLOW);
    },
  };
}
