// Photo d'étape, proposée par le grand miroir à chaque palier visible du héros : devant la glace, la touche d'action la prend. Une ligne le dit
// une fois, plus loin dans la salle. Aucune règle : Game.photoStep dit s'il y en a une, Game.markSeen qu'elle a été vue.
import { HERO_PHOTO_TEXT as TEXT } from '../data/hero-text.js';
import { SELF_GAZE, seesGlass } from '../fp/mirror-gaze.js';
import { createHeroPhoto } from './herophoto.js';
import { createPhotoCard } from './photocard.js';

const ASK_SEC = 1;                   // une demande à la simulation par seconde, pas par image
const HINT = Object.freeze({ after: 8, ms: 6000 });      // s entre le palier et la phrase : la fête de la série passe d'abord

// onOpen(), onClose() : la carte s'ouvre (le temps s'arrête), puis se ferme.
export function createHeroSteps({ game, renderer, hud, still, root, onOpen, onClose }) {
  const glass = renderer.glass ?? null; let step = null; let ask = 0; let near = false; let told = null; let wait = 0; let card = null; const photo = createHeroPhoto({ stage: renderer.stage });
  // La carte n'est dans la page que le temps d'être regardée.
  const show = () => { card = createPhotoCard({ root, photo, text: TEXT, id: 'hero-photo-title', still, onClose: () => { const c = card; card = null; c?.dispose(); onClose(); } }); return card; };
  // Le drap du miroir est-il tombé ? Une partie d'avant la rénovation n'en a pas.
  const bare = () => { const sheet = game.renov?.()?.zones?.find((z) => z.id === 'sheet_mirror'); return !sheet || sheet.percent >= 100; };
  const facing = (sight) => Boolean(glass && sight?.eye && glass.z - sight.eye.z <= SELF_GAZE.near && seesGlass(sight, glass) && bare());
  function open() { const { id, title, before, now } = step; const { hero, clubName, day } = game.state; step = null; near = false; game.markSeen(id); onOpen(); show().open({ title, alt: TEXT.alt, name: hero?.name || clubName, day, before, now }); }
  return {
    get isOpen() { return Boolean(card?.isOpen); }, close: () => card?.close(),
    // Devant la glace, rien d'autre sous le réticule : l'invite, ou null.
    prompt: (target) => (near && !target ? { text: TEXT.prompt } : null),
    // Touche d'action dans le vide, devant la glace. Vrai si la photo s'ouvre.
    begin(target) { if (target || !near || !step) return false; open(); return true; },
    // Une image. sight : { eye, dir } du joueur ; idle : aucune fête en cours.
    frame(dt, { playing, sight, idle }) {
      ask -= dt; if (ask <= 0) { ask = ASK_SEC; step = game.photoStep?.() ?? null; if (step && step.id !== told) wait += ASK_SEC; }
      near = Boolean(playing && step && facing(sight)); if (near) told = step.id;
      if (step && playing && idle && told !== step.id && wait >= HINT.after) { told = step.id; wait = 0; hud.flash(TEXT.hint, { ms: HINT.ms }); }
    },
    dispose() { card?.dispose(); },
  };
}
