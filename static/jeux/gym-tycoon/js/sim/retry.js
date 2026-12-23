// Q08, l'essai offert : qui inviter, et à quelle heure. Lectures pures, sans tirage. Sans elles la mission pouvait ne jamais finir : la personne
// revenait chaque soir en pleine pointe trouver le tapis pris, ou la carte faisait inviter quelqu'un dont le poste manque toujours.
import { DEFS } from '../data/catalog.js';
import { dayWindow } from './evening.js';

const ALT = 0.75;                    // part du programme d'un exercice remplacé (sim/satisfaction.js programPortion)
const offers = (state, tag) => state.items.some((i) => !i.stored && i.status !== 'broken' && DEFS[i.def]?.provides?.[tag]);
const doneThen = (step) => (step.status === 'done' ? 1 : step.status === 'alt' ? ALT : 0);
// Ce que la salle donne aujourd'hui pour cet exercice, poste libre : 1, un remplacement, ou rien.
const doneNow = (state, step) => (offers(state, step.need) ? 1 : Object.keys(step.alts ?? {}).some((tag) => offers(state, tag)) ? ALT : 0);

// Ce qu'un retour dans une salle vide gagnerait sur la première visite : 2, un exercice manqué se ferait ; 1, un vrai poste au lieu d'un
// remplacement ; 0, rien.
function gainOf(state, visit) {
  const steps = visit?.steps ?? []; if (steps.some((s) => doneNow(state, s) < doneThen(s))) return 0;
  if (steps.some((s) => s.status === 'missed' && doneNow(state, s) > 0)) return 2;
  return steps.some((s) => doneNow(state, s) > doneThen(s)) ? 1 : 0;
}

// Avis à mettre en avant : la personne pour qui la salle peut faire mieux maintenant, la plus récente d'abord ; sinon, comme avant, la dernière à
// qui il a manqué quelque chose, sinon le dernier avis. keep : celle qu'on vient de faire revenir, gardée tant que cela peut servir. null : aucun avis.
export function inviteId(state, { keep = null } = {}) {
  const mine = [...state.reviews].reverse().filter((r) => r.visitId); const gain = (r) => gainOf(state, state.visits[r.visitId]); const kept = mine.find((r) => r.id === keep);
  if (kept && gain(kept) > 0) return kept.id;
  const useful = mine.find((r) => gain(r) === 2) ?? mine.find((r) => gain(r) === 1);
  return (useful ?? kept ?? mine.find((r) => r.need && r.cause !== 'OK') ?? mine[0])?.id ?? null;
}

// Heure de l'essai : le créneau du problème la première fois, pour comparer ce qui se compare. S'il a raté, la personne vient dès l'ouverture, avant
// la pointe : tous les postes sont libres. { t, early }.
export function trialTime(state, first) {
  const early = Boolean(state.quests.active?.includes('Q08')) && Object.values(state.visits).some((v) => v.retryOf && v.closed);
  return { t: early ? dayWindow(state.day + 1).start : first.t0, early };
}
