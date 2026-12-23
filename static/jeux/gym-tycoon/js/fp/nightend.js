// Fin de la première nuit, partie pure : la fête de mission, puis la photo avant / après, puis le noir du lendemain (contrat J3b, H24). Ici, seulement
// l'ordre et les attentes ; ui/story.js branche. Et le geste du joueur qui pousse vers la rue alors qu'on n'y va pas encore (H22.5).
import { clockStarted } from '../sim/evening.js';

const QUEST = 'Q01';
// s : sans photo, le noir tombe deux secondes après la fête ; une fête qui ne vient pas (carte cachée tout du long) n'est pas attendue sans fin.
export const NIGHT_END = Object.freeze({ rest: 2, patience: 8 });
export const START = Object.freeze({ cheered: false, photo: false, rest: 0, waited: 0 });

// La nuit vient-elle de finir sous les yeux du joueur ? events : évènements de la simulation depuis l'image d'avant. Jamais en comparant deux états :
// une partie rouverte, ou préparée par un robot, n'a rien à montrer.
export const nightEnds = (state, events) => state.day === 1 && Boolean(state.renov) && !clockStarted(state) && events.some((e) => e.type === 'QuestDone' && e.quest === QUEST);
// Vaut-elle encore ? L'état de la partie a pu être remplacé en route.
export const nightStands = (state) => state.day === 1 && Boolean(state.quests.done?.[QUEST]) && !clockStarted(state);

// Une image. cheer : la fête de mission est à l'écran ; photoOpen, photoDue : la carte de la photo est ouverte, ou va s'ouvrir ; free : aucun écran,
// siège, cercle, pose ni geste en cours. Renvoie { night, fall } : fall, le noir peut tomber.
export function stepNight(night, dt, { cheer = false, photoOpen = false, photoDue = false, free = true } = {}) {
  if (cheer) return { night: { ...night, cheered: true, rest: 0 }, fall: false };
  if (photoOpen) return { night: { ...night, cheered: true, photo: true, rest: 0 }, fall: false };
  if (!free || photoDue) return { night, fall: false };
  const waited = night.waited + dt; const cheered = night.cheered || waited >= NIGHT_END.patience; const rest = cheered ? night.rest + dt : 0;
  return { night: { ...night, cheered, waited, rest }, fall: cheered && (night.photo || rest >= NIGHT_END.rest) };
}

const SILL = 0.32;                   // m : contre le seuil, le joueur s'arrête à 0,3
const OUTWARD = -0.5;                // part de son pas tournée vers la rue
// Le joueur, arrêté sur le seuil, continue de marcher vers la rue. body : { x, z, yaw } ; actions : touches tenues ; door : { x0, x1 }.
export function pushesOut({ x, z, yaw }, actions, door) {
  if (z > SILL || x < door.x0 || x > door.x1) return false;
  const ahead = (actions.forward ? 1 : 0) - (actions.back ? 1 : 0); const side = (actions.right ? 1 : 0) - (actions.left ? 1 : 0); const n = Math.hypot(ahead, side);
  return n > 0 && (ahead * Math.cos(yaw) - side * Math.sin(yaw)) / n < OUTWARD;
}
