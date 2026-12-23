// La réputation affichée, câblée pour app.js : la pilule sous la caisse, le point qui saute, les niveaux fêtés l'un après l'autre quand le joueur a les
// yeux libres. Aucune règle : tout vient de Game.reputation() et des évènements de la simulation (sim/reputation.js).
import { SOUNDS } from '../fp/audio.js';
import { REP_UI } from '../data/train-text.js';
import { fmt } from '../data/texts.js';
import { firstNight } from '../sim/evening.js';

const READ_SEC = 0.5;                 // s entre deux lectures ; un évènement relit tout de suite
const SHOW_MS = Object.freeze({ one: 4600, many: 7500 }); const REST_SEC = 1.6;      // s entre deux fêtes : un seul grand effet à la fois
const CROWD = 3; const TAPS = Object.freeze({ finies: 0.55, avis: 0.55, propre: 0.55, heros: 0 });      // force de la petite note ; pour une série, l'anneau a déjà joué

// show : objets du quartier dans la salle (gifts.js show) ; act() : libellé de la touche d'action, pour dire comment s'entraîner la première fois.
export function createReputeControl({ game, view, audio, hud, show = () => {}, act = () => 'E', now = () => performance.now() }) {
  let read = 0; let queue = []; let rest = 0; let playing = false; let told = false; let last = null;
  function refresh() {
    // Avant la première ouverture, une seule chose à la fois : la réputation paraît quand l'horloge part, ou au premier point.
    last = game.reputation(); const known = !firstNight(game.state) && (game.running || last.points > 0); view.set(known ? last : null); show(last); view.setBody(bodyLine(known));
  }
  // La ligne du corps. Tant qu'il n'a fait aucune série, elle dit où et comment, dès la première machine posée ; ensuite, ce qui reste à plein effet.
  function bodyLine(known) {
    const { fatigue } = game.body(); const free = game.trainable().filter((m) => m.ok); if (!free.length || !fatigue.fullLeft || firstNight(game.state)) return null; if (game.hasSeen('serie')) return known ? { text: fatigue.text, left: fatigue.fullLeft } : null;
    const def = free.find((m) => m.def in REP_UI.learnAt)?.def; return { text: fmt(REP_UI.learn, { machine: REP_UI.learnAt[def] ?? REP_UI.learnAny, key: act() }), left: fatigue.fullLeft };
  }
  // Trois niveaux et plus d'un coup : une seule fête, tous les cadeaux ensemble.
  const together = (list) => ({ level: list.at(-1).level, kind: 'etoile', title: REP_UI.catchUp, text: '', gifts: list.flatMap((q) => q.gifts ?? [{ kind: q.kind, title: q.title }]), many: true });
  const gifted = (g, level) => ({ level, kind: g.kind, title: g.name || g.title, text: g.crowd ? `${g.text} ${REP_UI.curiousMore}` : g.text, many: false });
  return {
    get celebrating() { return playing; }, get last() { return last; },
    events(list) {
      for (const e of list) {
        if (e.type === 'ReputationGained') { view.gained(e.n, now()); if (TAPS[e.source]) audio.play(SOUNDS.POINT, { gain: TAPS[e.source] }); read = 0; } else if (e.type === 'ReputationLevel') queue = [...queue, gifted(e.gift, e.level)];
        else if (e.type === 'ReputationCatchUp') queue = [...queue, { level: e.level, kind: 'etoile', title: REP_UI.catchUp, text: e.text, gifts: e.gifts, many: true }];
      }
    },
    // Une image. free : le joueur est aux commandes, rien d'autre ne se fête ; covered : le PC couvre la salle.
    frame(dt, { free = false } = {}) {
      read -= dt; if (read <= 0) { read = READ_SEC; refresh(); } if (!told && last?.waiting && free) { told = true; hud.flash(last.waiting, { ms: 6000 }); }
      if (playing) return; if (rest > 0) { rest -= dt; return; } if (!free || !queue.length) return;
      const [first, ...others] = queue.length < CROWD ? queue : [together(queue)]; queue = others; playing = true; audio.play(SOUNDS.LEVEL); view.celebrate(first, first.many ? SHOW_MS.many : SHOW_MS.one, () => { playing = false; rest = REST_SEC; });
    },
  };
}
