// Combien de temps une phrase de client reste à l'écran : en secondes réelles, jamais en temps du jeu, quelle que soit la vitesse. Une phrase commencée
// finit d'être lisible avant que la suivante du même client la remplace. Affichage seulement : rien n'est sauvegardé.
export const LEAST_SEC = 4;          // s réelles, au moins
const START_SEC = 1.5; const CHARS_PER_SEC = 14;      // le temps de la voir, puis de la lire
const FRAME_MAX = 0.1;               // s : une image plus longue (onglet caché) ne compte pas plus
const FRESH_SEC = 25;                // s de jeu : une pensée plus vieille, jamais montrée, ne l'est plus (partie rechargée)
export const readSec = (text) => Math.max(LEAST_SEC, START_SEC + String(text ?? '').length / CHARS_PER_SEC);

// stays(pensée) : elle reste aussi après son temps de lecture (l'adieu d'un client qui s'en va). now() : ms.
export function createBubbles({ stays = () => false, now = () => performance.now() } = {}) {
  const shown = new Map(); let last = null;      // visite → { th, left }
  return {
    // Une image. latest : visite → sa dernière pensée ; t : heure du jeu ; stopped : jeu en pause, le temps de lecture attend. Rend visite → pensée à montrer.
    frame(latest, { t, stopped = false }) {
      const at = now(); const dt = last === null || stopped ? 0 : Math.min(FRAME_MAX, Math.max(0, (at - last) / 1000)); last = at; const out = new Map();
      for (const id of shown.keys()) if (!latest.has(id)) shown.delete(id);
      for (const [id, th] of latest) {
        let e = shown.get(id); if (e) e.left -= dt;
        if (!e || (e.th !== th && e.left <= 0)) { const fresh = t - th.t < FRESH_SEC || Boolean(e); e = { th, left: fresh ? readSec(th.text) : 0 }; shown.set(id, e); }
        if (e.left > 0 || stays(e.th)) out.set(id, e.th);
      }
      return out;
    },
    // Encore à lire : les LEAST_SEC premières secondes au moins, ou toute la phrase si elle est longue.
    unread: (id) => (shown.get(id)?.left ?? 0) > 0,
  };
}
