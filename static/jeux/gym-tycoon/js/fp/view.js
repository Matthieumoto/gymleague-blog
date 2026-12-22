// Vue du joueur : première personne par défaut, vue plan (Tab) pour poser au centimètre. Fonctions pures, aucun DOM.
// Une pose lancée en première personne bascule en vue plan, puis y revient à la fin de la pose.
// Tout écran qui demande le curseur (vue plan, feuille, pose, fiche client) libère la souris : l'automate des entrées
// (fp/input.js) le sait par openSheet / closeSheet, que cursorAction indique.

export const VIEWS = Object.freeze({ FP: 'fp', PLAN: 'plan' });
export const INITIAL_VIEW = Object.freeze({ view: VIEWS.FP, returnTo: null, placing: false });

const make = (view, returnTo, placing) => Object.freeze({ view, returnTo, placing });

const HANDLERS = Object.freeze({
  toggle: (s) => (s.placing ? s : make(s.view === VIEWS.FP ? VIEWS.PLAN : VIEWS.FP, null, false)),
  placeStart: (s) => make(VIEWS.PLAN, s.view === VIEWS.FP ? VIEWS.FP : s.returnTo, true),
  placeEnd: (s) => (s.placing ? make(s.returnTo ?? s.view, null, false) : s),
});

// Réducteur : (état, 'toggle' | 'placeStart' | 'placeEnd') → nouvel état figé. Évènement inconnu → état inchangé.
export function nextView(state, type) {
  const handler = HANDLERS[type];
  return handler ? handler(state) : state;
}

// L'écran courant demande-t-il le curseur ? La fiche d'un client ne le demande qu'en première personne
// (en vue plan, le curseur est déjà libre).
export function wantsCursor({ view, sheet = null, placing = false, card = false }) {
  return view === VIEWS.PLAN || Boolean(sheet) || Boolean(placing) || (view === VIEWS.FP && Boolean(card));
}

// Ce qu'il faut dire à l'automate des entrées pour suivre l'écran voulu.
export function cursorAction(sheetOpen, want) {
  if (want && !sheetOpen) return 'openSheet';
  if (!want && sheetOpen) return 'closeSheet';
  return null;
}

// Échap ferme l'écran du dessus. Une feuille qui attend une réponse (comptoir, appel, décision) ne se ferme pas.
export function escapeTarget({ view, placing = false, sheet = null, sheetClosable = false, card = false }) {
  if (placing) return 'placing';
  if (sheet) return sheetClosable ? 'sheet' : null;
  if (card) return 'card';
  return view === VIEWS.PLAN ? 'plan' : null;
}
// Un écran attend une réponse (appel, décision) : Échap ne le ferme pas, et rien ne doit passer devant lui.
export const staysOpen = (screens) => wantsCursor(screens) && escapeTarget(screens) === null;
// La touche de la vue plan (Tab) y ramène en première personne, sauf dès que le joueur navigue au clavier : Tab passe alors d'un
// bouton à l'autre, comme partout. Maj+Tab commence cette navigation.
export const tabLeaves = ({ view, shift = false, navigating = false }) => view !== VIEWS.PLAN || (!shift && !navigating);
