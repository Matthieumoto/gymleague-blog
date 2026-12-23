// Ce qui grandit de soirée en soirée, câblé pour app.js : la série du héros (trainctl.js) et la réputation de la salle (reputectl.js). app.js ne connaît
// que ce module. Aucune règle : tout passe par la façade Game.
import { accessPoint } from '../sim/geometry.js';
import { DEFS } from '../data/catalog.js';
import { SET_UI } from '../data/train-text.js';
import { createTrainView } from '../fp/trainview.js';
import { createReputeView } from '../fp/reputeview.js';
import { createTrainControl } from './trainctl.js';
import { createReputeControl } from './reputectl.js';

// Vues à poser dans le HUD (fpshell.js layers) avant que le reste existe. labels est donné plus tard : les touches se lisent dans les réglages.
export function progressViews() {
  let labels = () => ({ act: 'E', leave: 'R', left: '←', right: '→' }); const train = createTrainView({ labels: () => labels() }); const repute = createReputeView();
  return { layers: [repute.el, repute.banner, train.el], train, repute, setLabels(f) { labels = f; } };
}

// held() : la touche d'action est tenue ; drop() : elle n'a plus rien à tenir ; tell(résultat, action) : ui/tell.js.
export function createProgress({ views, game, renderer, shell, fp, still, held, drop, tell }) {
  const label = (action) => shell.keyLabel(shell.settings.keys[action]); views.setLabels(() => ({ act: label('interact'), leave: label('train'), left: '←', right: '→' }));
  const train = createTrainControl({ game, renderer, shell, fp, still, held, drop, view: views.train }); const repute = createReputeControl({ game, view: views.repute, audio: shell.audio, hud: shell.hud, show: (r) => renderer.gifts?.show(r), act: () => label('interact') });
  const isMachine = (t) => t?.kind === 'item'; const toWipe = (id) => game.wipe(id).ok; const offered = () => isMachine(fp.target) && train.can(fp.target.id);
  return {
    get busy() { return train.busy; }, get phase() { return train.phase; }, events: repute.events, key: train.key, look: train.look, camera: train.camera, leave: train.leave, reset: train.reset,
    // « S'entraîner » est proposé sous ses yeux : le temps ne saute pas. toLearn : sa toute première série l'attend, l'horloge patiente plus longtemps.
    get offered() { return offered(); }, get toLearn() { return !game.hasSeen('serie') && game.trainable().some((m) => m.ok); },
    // Invite d'une machine : propre et libre, la touche d'action lance la série ; à essuyer, une autre touche le fait, même en visant une pièce déjà propre.
    invite(t, invite) { if (!invite || !isMachine(t) || !train.can(t.id)) return invite; return invite.info && !toWipe(t.id) ? { text: SET_UI.prompt, move: invite.move } : { ...invite, train: true }; },
    // Machine visée : vrai si le joueur s'y installe. aloud : dire pourquoi non ; quelqu'un qui attend se dit toujours. wiping : par la touche qui essuie,
    // donc jamais tant qu'il reste une pièce à frotter : entre deux pièces, on ne se retrouve pas couché sur le banc.
    start(t, { aloud = false, wiping = false } = {}) { const id = typeof t === 'string' ? t : isMachine(t) ? t.id : null; if (!id || (wiping && toWipe(id))) return false; const r = train.begin(id); if (!r.ok && (aloud || r.code === 'called') && r.message) tell(r, 'train'); return r.ok; },
    // Depuis le PC, le soir : le joueur est devant la machine, et s'y installe.
    goTo(itemId) { const it = game.state.items.find((i) => i.id === itemId && !i.stored); if (!it) return false; const at = accessPoint(DEFS[it.def], it.x, it.z, it.rot); fp.teleport({ ...at, yaw: Math.atan2(it.x - at.x, it.z - at.z), pitch: -0.2 }); game.markSeen('encore'); return this.start(itemId, { aloud: true }); },
    frame(dt, { playing, free }) { train.frame(dt, { playing }); repute.frame(dt, { free: free && train.phase !== 'set' }); },
  };
}
