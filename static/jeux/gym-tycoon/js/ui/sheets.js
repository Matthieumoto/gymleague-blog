// Écrans ouverts par-dessus la salle : le PC (bureau de ui/pc/desktop.js), le carnet de Louise (ui/notebook.js) et le panneau de conversation
// (comptoir, appel, décision, ui/talk.js). Un seul à la fois. Toutes les règles restent dans la façade Game. Le PC, le carnet, le comptoir et
// l'appel mettent le temps en pause (dialogues, D2) ; la décision non (D3).
import { clear } from './dom.js';
import { createTalk } from './talk.js';
import { createNotebook } from './notebook.js';

// Écrans que le joueur peut refermer sans répondre (bouton, Échap). Le comptoir s'ouvre d'un simple E (J1b) : le refermer laisse le
// client au comptoir, son signal reste dans « En attente ». Les autres attendent une réponse.
const CLOSABLE = new Set(['pc', 'counter', 'notebook']);
// Écrans qui laissent courir le temps : une décision attend à ×1, elle ne gèle plus la salle (D3).
const NO_PAUSE = new Set(['decision']);
const NO_PC = Object.freeze({ open() {}, close() {}, draw() {} });
// Entre deux clients servis à la suite (s réelles) : le panneau s'efface et le temps court, au moins le temps que le premier s'en aille.
// Si le suivant n'est pas arrivé au bout, l'écran se ferme et rend la main au joueur.
export const NEXT_CLIENT = Object.freeze({ min: 1, max: 2.5 });

// root : élément #sheet ; say(r, action, opts) montre le résultat d'une commande (ui/tell.js) ; pc : bureau du PC { open, close,
// draw } ; face(personne, nom) : visage (ui/thumbs.js) ; onChange() est appelé à chaque ouverture ou fermeture (la souris suit
// l'écran ouvert) ; onDone() quand un bouton du panneau de conversation le referme (geste du joueur : il peut reprendre la souris) ;
// notebook : { audio, still, settings(), onPlain(simple) } du carnet.
export function createSheets({ game, root: sheet, say, pc = NO_PC, onChange = () => {}, onDone = () => {}, face, notebook = {} }) {
  const leave = () => { closeSheet(); onDone(); };
  const talk = createTalk({ game, root: sheet, tell: say, face, audio: notebook.audio, close: leave, redraw: () => draw(), next: () => awaitNext() }); const book = createNotebook({ ...notebook, game, root: sheet, close: leave });
  let sheetKind = null; let visitId = null; let waited = null;      // waited : s depuis le client servi, null hors de cette attente
  // visitId : client visé (décision). Une décision déjà tranchée ne s'ouvre pas. coming : le client du comptoir fait ses derniers pas, le
  // panneau l'attend.
  function openSheet(kind, { visitId: vid = null, coming = false } = {}) {
    if (kind === 'decision' && !decisionVisit(vid)) return;
    sheetKind = kind; visitId = vid; waited = null;
    if (!NO_PAUSE.has(kind)) game.pause('sheet');
    sheet.hidden = kind === 'pc'; sheet.dataset.kind = kind;
    if (kind === 'pc') pc.open(); else if (coming) awaitNext(NEXT_CLIENT.min); else draw();
    onChange();
  }
  // instant : le PC disparaît sans animation (une pose commence).
  function closeSheet({ instant = false } = {}) {
    const was = sheetKind;
    if (was === 'notebook') book.close(); if (was === 'call') talk.leave();
    sheetKind = null; visitId = null; waited = null; sheet.hidden = true; clear(sheet);
    if (was === 'pc') pc.close({ instant });
    game.resume('sheet'); onChange();
  }
  // Client servi, d'autres attendent : personne ne bouge tant que le temps est arrêté, et le panneau parlerait de quelqu'un d'autre que la
  // personne en face. On laisse la file avancer.
  function awaitNext(already = 0) { waited = already; clear(sheet); sheet.hidden = true; game.resume('sheet'); }
  // À chaque image : le suivant est arrivé en face, le panneau revient pour lui.
  function tick(dt) {
    if (waited === null) return;
    waited += dt; if (waited < NEXT_CLIENT.min) return;
    if (game.atDesk()) { waited = null; game.pause('sheet'); sheet.hidden = false; draw(); } else if (waited >= NEXT_CLIENT.max) leave();
  }
  const decisionVisit = (vid) => (vid ? (game.decisionView(vid) ? game.state.visitors[vid] : null) : game.waitingDecision());
  function decisionSheet() { const v = decisionVisit(visitId); if (v) talk.decision(v); else closeSheet(); }

  const VIEWS = { pc: () => pc.draw(), counter: talk.counter, call: talk.call, decision: decisionSheet, notebook: book.open };
  function draw() { VIEWS[sheetKind]?.(); }

  return {
    open: openSheet, close: closeSheet, draw, tick,
    // Entre deux clients du comptoir : aucun panneau à l'écran.
    get awaiting() { return waited !== null; },
    get kind() { return sheetKind; },
    get visitId() { return visitId; },
    // Le carnet, vu du jeu : { hasNew } (une page neuve attend : ruban orange).
    notebook: book,
    get closable() { return CLOSABLE.has(sheetKind); },
  };
}
