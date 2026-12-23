// Rénovation, câblée pour app.js : gestes du ménage (cleanctl.js) et photo avant / après (photo.js, photocard.js), proposée une fois quand la
// salle vient d'être finie, puis à la demande depuis l'application Style du PC. Une salle qui vient d'être équipée la mérite à nouveau : c'est dit
// une fois, sans ouvrir la carte. La photo d'étape du héros, devant le grand miroir, passe par les mêmes chemins (herosteps.js). Aucune règle : tout vient de la façade Game.
import { PHOTO_TEXT } from '../data/renov-text.js';
import { createCleanControl } from './cleanctl.js';
import { createPhoto } from './photo.js';
import { createPhotoCard } from './photocard.js';
import { createHeroSteps } from './herosteps.js';

const PAUSE = 'photo';               // le temps ne court pas derrière la carte
const HUSHED = 'hushed';             // le miroir se découvre : l'affichage s'efface (hud.css)
export const EQUIPPED = 5;           // machines posées : la photo a de nouveau quelque chose à montrer
const AGAIN_MS = 7000;
const NOT_MACHINES = Object.freeze(['wc', 'lockers']);
const START = Object.freeze({ item: 'wipe', renov: 'renov', action: 'action' });      // geste que la cible visée fait commencer

export const machinesPosed = (state) => state.items.filter((i) => !i.stored && !NOT_MACHINES.includes(i.def)).length;

// shell : hud, audio, settings (fpshell.js) ; dropHolds() : la touche n'a plus rien à tenir ; onAction(id) : action de la cabine WC tenue jusqu'au
// bout ; onFloor() : debout sur le sol que l'étape demande de balayer ; onCard(ouverte) : la carte vient de s'ouvrir ou de se fermer (souris à
// libérer ou à reprendre).
export function createRenovation({ game, renderer, shell, still, root = document.body, dropHolds = () => {}, onAction, onFloor, onCard = () => {} }) {
  const { hud, audio } = shell; let due = false; let posed = machinesPosed(game.state); let retold = false;
  const say = (text, { silent = false } = {}) => (silent ? hud.announce(text) : hud.flash(text));
  const clean = createCleanControl({ game, hud, audio, view: renderer.dirt, tool: renderer.tool, say, getSettings: () => shell.settings, onRoomClean: () => { due = true; }, onStop: dropHolds, onAction, onFloor, openCabin: (on) => renderer.items?.openCabin(on), glass: renderer.glass ?? null });
  const card = createPhotoCard({ root, photo: createPhoto({ renderer, dirt: renderer.dirt }), still, onClose: () => { game.resume(PAUSE); onCard(false); } });
  const steps = createHeroSteps({ game, renderer, hud, still, root, onOpen: () => { game.pause(PAUSE); onCard(true); }, onClose: () => { game.resume(PAUSE); onCard(false); } });

  function openPhoto() {
    if (card.isOpen || steps.isOpen || !game.photoReady()) return; due = false; game.pause(PAUSE);
    card.open({ club: game.state.clubName, day: game.state.day }); onCard(true);
  }
  // La cinquième machine vient d'être posée, salle propre : une ligne dit que la photo peut se refaire. Une seule fois.
  function retell() {
    const was = posed; posed = machinesPosed(game.state);
    if (retold || was >= EQUIPPED || posed < EQUIPPED || !game.photoReady()) return;
    retold = true; hud.flash(PHOTO_TEXT.again, { ms: AGAIN_MS });
  }
  return {
    begin: clean.begin, end: clean.end, prompt: (target) => steps.prompt(target) ?? clean.prompt(target), openPhoto,
    // Action de la cabine WC visée : elle se tient ; rien de visé devant le miroir : la photo d'étape. true : le geste commence.
    beginAction: (target) => steps.begin(target) || (target?.kind === 'action' && clean.begin('action', target.id)),
    // Touche déjà tenue, la cible vient d'arriver sous le réticule : le geste commence sans rappuyer.
    slide(target) { const what = START[target?.kind]; return Boolean(what) && clean.begin(what, target.id); },
    get holding() { return clean.holding; }, get tool() { return clean.tool; }, get zone() { return clean.zone; }, get wiping() { return clean.wiping; },
    // Le miroir vient de se découvrir : ni invite, ni carte, ni message.
    get quiet() { return clean.quiet; },
    // due : la salle vient d'être finie, la carte de la photo va s'ouvrir.
    get photoOpen() { return card.isOpen || steps.isOpen; }, get photoDue() { return due || clean.finishing; }, closePhoto: () => { card.close(); steps.close(); },
    // Une image, après la visée. idle : aucune fête de mission en cours ; la photo attend qu'elle soit passée et que les mains soient libres.
    frame(dt, { playing, target, sight, idle }) {
      clean.tick(dt, { playing, target, ...sight }); root.classList.toggle(HUSHED, clean.quiet);
      if (due && playing && idle && !clean.holding && !clean.quiet) openPhoto();
      if (playing) retell(); steps.frame(dt, { playing: playing && !clean.quiet && !clean.holding, sight, idle });
    },
    dispose() { clean.dispose(); card.dispose(); steps.dispose(); },
  };
}
