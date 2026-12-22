// « Banc bleu peut être essuyé » : une ligne discrète dans « En attente », la première fois qu'une machine libre peut l'être et que personne n'attend. Dite
// une seule fois par navigateur (réglage wipeSeen, hors sauvegarde) : elle s'arrête dès qu'une machine est essuyée, ou après un moment. Fonctions
// pures sur la façade ; aucune règle : game.wipe dit si une machine est à essuyer.
import { DEFS } from '../data/catalog.js';

export const NOTE_SEC = 45;                // s réelles d'affichage, au plus, en tout
const LOOK_EVERY = 0.5;                    // s entre deux recherches d'une machine

const label = (item) => DEFS[item.def]?.name ?? '';
const asSignal = (item) => Object.freeze({ kind: 'wipe', id: item.id, name: label(item), x: item.x, z: item.z });
// Première machine posée, libre et à essuyer. La cabine WC et les casiers attendent : on montre d'abord une machine.
const NOT_FIRST = Object.freeze(['wc', 'lockers']);
export const wipeable = (game) => game.state.items.find((i) => !i.stored && !NOT_FIRST.includes(i.def) && game.wipe(i.id).ok) ?? null;

// seen() : déjà dit ; onSeen() : à retenir.
export function createWipeNote({ game, seen, onSeen }) {
  let shown = null; let left = NOTE_SEC; let wait = 0;
  function finish() { shown = null; onSeen(); }
  return {
    // Une image. signals : ce qui attend le joueur ; playing : il est aux commandes ; wiping : il essuie une machine. Renvoie les signaux, avec la ligne
    // en plus quand elle a sa place.
    update(dt, { signals, playing, wiping }) {
      if (seen()) return signals;
      if (wiping) { finish(); return signals; }
      if (!game.running || signals.length || !playing) { shown = null; return signals; }
      wait -= dt; if (wait <= 0) { wait = LOOK_EVERY; shown = wipeable(game); }
      if (!shown) return signals;
      left -= dt; if (left <= 0) { finish(); return signals; }
      return [...signals, asSignal(shown)];
    },
  };
}
