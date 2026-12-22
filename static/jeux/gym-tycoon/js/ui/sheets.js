// Écrans ouverts par-dessus la salle : le PC (bureau de ui/pc/desktop.js) et le panneau de conversation (comptoir, appel, décision,
// ui/talk.js). Un seul à la fois. Toutes les règles restent dans la façade Game. Le PC, le comptoir et l'appel mettent le temps
// en pause (dialogues, D2) ; la décision non (D3).
import { clear } from './dom.js';
import { createTalk } from './talk.js';

// Écrans que le joueur peut refermer sans répondre (bouton, Échap). Le comptoir s'ouvre d'un simple E (J1b) : le refermer laisse le
// client au comptoir, son signal reste dans « En attente ». Les autres attendent une réponse.
const CLOSABLE = new Set(['pc', 'counter']);
// Écrans qui laissent courir le temps : une décision attend à ×1, elle ne gèle plus la salle (D3).
const NO_PAUSE = new Set(['decision']);
const NO_PC = Object.freeze({ open() {}, close() {}, draw() {} });

// root : élément #sheet ; say(r, action, opts) montre le résultat d'une commande (ui/tell.js) ; pc : bureau du PC { open, close,
// draw } ; face(personne, nom) : visage (ui/thumbs.js) ; onChange() est appelé à chaque ouverture ou fermeture (la souris suit
// l'écran ouvert) ; onDone() quand un bouton du panneau de conversation le referme (geste du joueur : il peut reprendre la souris).
export function createSheets({ game, root: sheet, say, pc = NO_PC, onChange = () => {}, onDone = () => {}, face }) {
  const talk = createTalk({ game, root: sheet, tell: say, face, close: () => { closeSheet(); onDone(); }, redraw: () => draw() });
  let sheetKind = null; let visitId = null;
  // visitId : client visé (décision). Une décision déjà tranchée ne s'ouvre pas.
  function openSheet(kind, { visitId: vid = null } = {}) {
    if (kind === 'decision' && !decisionVisit(vid)) return;
    sheetKind = kind; visitId = vid;
    if (!NO_PAUSE.has(kind)) game.pause('sheet');
    sheet.hidden = kind === 'pc'; sheet.dataset.kind = kind;
    if (kind === 'pc') pc.open(); else draw();
    onChange();
  }
  // instant : le PC disparaît sans animation (une pose commence).
  function closeSheet({ instant = false } = {}) {
    const was = sheetKind;
    sheetKind = null; visitId = null; sheet.hidden = true; clear(sheet);
    if (was === 'pc') pc.close({ instant });
    game.resume('sheet'); onChange();
  }
  const decisionVisit = (vid) => (vid ? (game.decisionView(vid) ? game.state.visitors[vid] : null) : game.waitingDecision());
  function decisionSheet() { const v = decisionVisit(visitId); if (v) talk.decision(v); else closeSheet(); }

  const VIEWS = { pc: () => pc.draw(), counter: talk.counter, call: talk.call, decision: decisionSheet };
  function draw() { VIEWS[sheetKind]?.(); }

  return {
    open: openSheet, close: closeSheet, draw,
    get kind() { return sheetKind; },
    get visitId() { return visitId; },
    get closable() { return CLOSABLE.has(sheetKind); },
  };
}
