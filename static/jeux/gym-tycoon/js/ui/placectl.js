// Pose en main (D9) : enveloppe de fp/placement.js pour app.js. En première personne, la machine suit le point du sol visé
// par le réticule (4 m au plus), aimantée à 50 ou 25 cm (M), collée aux murs et aux voisines (Game.settle), pivotée par R ; en vue plan (Tab), le point vient du pointeur.
// La validité vient toujours de validatePlacement (Game.canPlace) ; le clic passe par Game.place (une commande par geste).
// Fantôme vert, ou rouge hachuré avec le message du refus, zone d'usage au sol (renderer.setGhost) ; consigne dans le HUD
// en première personne (hud.setPlacement), dans la barre de pose en vue plan. En première personne, la visée s'arrête au
// premier mur (ligne de vue du plan) : un sol caché n'est jamais posable, mais depuis la salle viser un mur colle la machine à son pied.
// Rien n'est sauvegardé.
import { startPlacing, placingAim, placingKey, placingKeyAction, placementCommand, ghostLook, DEFAULT_SNAP, HIDDEN_MESSAGE } from '../fp/placement.js';
import { lineOfSight, sightWalls } from '../fp/layout.js';
import { DEFS } from '../data/catalog.js';

const NOTHING = Object.freeze({ ok: false, message: '' });
const NO_AIM = Object.freeze({ ok: false, message: 'Vise le sol pour poser la machine.' });
const HIDDEN = Object.freeze({ ok: false, code: 'hidden', message: HIDDEN_MESSAGE });
const finite = (v) => typeof v === 'number' && Number.isFinite(v);

// game : façade (canPlace, place, plan) ; renderer.setGhost(def, x, z, rot, ok, { hatched }) ; hud.setPlacement(look | null).
export function createPlaceControl({ game, renderer, hud }) {
  let state = null; let step = DEFAULT_SNAP; let look = null; let turned = false;      // turned : le sens est choisi (R, ou une machine déjà posée)
  const plan = game.plan(); const settle = (point, s) => game.settle(s.def, point, s.rot, { step: s.step, ignoreId: s.itemId ?? null });

  function clear() { renderer.setGhost(null); hud.setPlacement(null); look = null; }
  // Ce qui est en main n'est plus à sa place, ni à l'écran ni sous les pas du joueur ; annuler l'y remet, rien n'a changé dans la partie.
  function carry(p) { game.carry(p?.itemId ?? null); renderer.carry?.(p); }
  function stop() { if (state) carry(null); state = null; clear(); }

  // Tant que le joueur n'a pas tourné la machine, elle met d'elle-même le dos au mur visé (dernière visée connue).
  function leanBack() {
    const rot = turned || !state.aim ? null : game.backTo(state.def, state.aim); if (rot === null || rot === state.rot) return;
    state = Object.freeze({ ...state, rot }); state = Object.freeze({ ...state, ...settle(state.aim, state) });
  }
  // Validation et affichage d'après la position courante. player : { x, z } du joueur (rien ne se pose sur lui).
  function check(view, player) {
    if (!finite(state.x) || !finite(state.z)) return null;
    const judge = (x, z) => game.canPlace(state.def, x, z, state.rot, { ignoreId: state.itemId ?? null, player: player ?? null }); let result = state.hidden ? HIDDEN : judge(state.x, state.z);
    // Refusée tout près d'où elle vient (voisine serrée contre elle dans une vieille partie) : elle retrouve sa place exacte.
    const home = result.ok || state.hidden || !state.itemId ? null : game.homeSpot(state.itemId, state.aim ?? state, state.rot);
    if (home && judge(home.x, home.z).ok) { state = Object.freeze({ ...state, ...home }); result = judge(home.x, home.z); }
    look = ghostLook(result, { step: state.step });
    renderer.setGhost(state.def, state.x, state.z, state.rot, look.ok, { hatched: look.hatched });
    hud.setPlacement(view === 'fp' ? { ...look, item: DEFS[state.def] ?? null, step: state.step } : null);
    return look;
  }

  return {
    get active() { return Boolean(state); },
    get state() { return state; },
    get step() { return state?.step ?? step; },
    get look() { return look; },
    // p : { def, uid } (stock) ou { def, itemId, rot } (machine posée ou en réserve). L'aimant choisi la dernière fois reste.
    start(p) { const it = p.itemId ? game.state.items.find((i) => i.id === p.itemId) : null; turned = Boolean(it) && !it.stored; state = startPlacing({ def: p.def, uid: p.uid, itemId: p.itemId, rot: p.rot ?? 0, step }); look = null; carry(p); return state; },
    cancel: stop,
    // Une image. view 'fp' : { eye, yaw, pitch } de la caméra du corps ; view 'plan' : le point vient de moveTo.
    // Renvoie l'aspect du fantôme (ghostLook) ou null (pas de pose, rien de visé).
    frame({ view, eye = null, yaw = 0, pitch = 0, player = null } = {}) {
      if (!state) return null;
      if (view === 'fp' && eye) state = placingAim(state, { eye, yaw, pitch }, { visible: (p) => lineOfSight(plan, eye, p, sightWalls(plan, game.site?.())), against: !game.roomAt(eye), settle });
      leanBack();
      return check(view, player);
    },
    // Vue plan : point du sol sous le pointeur, tel quel ; il s'aimante comme en main.
    moveTo({ x, z }) { if (state && finite(x) && finite(z)) state = Object.freeze({ ...state, ...settle({ x, z }, state), aim: Object.freeze({ x, z, distance: 0, clamped: false }), hidden: false }); },
    // Touche de pose ('rotate' | 'snap' | null) pour e.code et e.key ; null sans pose en cours.
    keyAction(code, key) { return state ? placingKeyAction(code, key) : null; },
    key(action) { if (!state) return; if (action === 'rotate') turned = true; state = placingKey(state, action, { settle }); step = state.step; },
    // Clic : Game.place avec la position du joueur. Réussite : la pose s'arrête (la fabrication joue dans le rendu).
    commit(player) {
      if (!state) return NOTHING;
      if (state.hidden) return { ok: false, message: HIDDEN_MESSAGE };
      const cmd = placementCommand(state, player);
      if (!cmd) return NO_AIM;
      const r = game.place(cmd);
      if (r.ok) stop();
      return r;
    },
  };
}
