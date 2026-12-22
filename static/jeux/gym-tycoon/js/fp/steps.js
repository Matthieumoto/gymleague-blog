// Texte affiché d'une étape (titre court, détail, rang) et changements d'objectif à fêter. Fonctions pures.
// Les textes viennent de data/steps.js ; une étape absente de la table est découpée depuis le texte de la simulation.
import { STEPS, FREE_DAY, PLACING, CLOSING_TITLE } from '../data/steps.js';
import { CURTAIN } from './closing.js';
import { QUEST_BY_ID } from '../sim/quests.js';

const HALL = 'dans la salle';
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// « dans la réserve » : pièce du plan qui contient le point, sinon la salle.
export function placeName(plan, point) {
  const room = point && plan?.rooms?.find((r) => point.x >= r.x0 && point.x <= r.x1 && point.z >= r.z0 && point.z <= r.z1);
  return room?.name ? `dans ${room.name}` : HALL;
}

// Texte de la simulation → titre et détail : première coupure (« : » ou fin de phrase) ; une parenthèse finale passe en détail.
export function splitText(text) {
  const t = String(text ?? '').trim();
  const cut = [t.indexOf(' : '), t.indexOf('. ')].filter((k) => k > 0).sort((a, b) => a - b)[0] ?? -1;
  const head = (cut < 0 ? t : t.slice(0, cut)).replace(/[.\s]+$/, '');
  const rest = cut < 0 ? '' : t.slice(cut).replace(/^( : |\. )/, '');
  const tail = /\s*\(([^)]+)\)$/.exec(head);
  const detail = rest ? upper(rest) : tail ? `${upper(tail[1])}.` : '';
  return Object.freeze({ title: tail ? head.slice(0, tail.index) : head, detail });
}

// objective : game.objective() ou null (journée libre). point : point de la cible, pour {lieu}. placing : une machine est en main ; si
// l'étape le demandait, le détail dit comment la poser.
// closing : fin de soirée (fp/closing.js), elle prend la place de l'étape ; l'étape « Baisse le rideau » garde sa mission et son rang.
// Trop tôt pour le rideau : le titre le dit aussi, un grand « Baisse le rideau » enverrait vers une commande qui refuse.
// spec : version de l'étape à montrer (fp/stepnow.js), sinon celle de data/steps.js.
const asksPlacing = (step) => step?.target?.app === 'stock';
const asksCurtain = (step) => Boolean(step?.target?.actions?.includes(CURTAIN));
export function stepText(objective, { closing = null, ...opts } = {}) {
  const t = missionText(objective, opts); const own = !objective || asksCurtain(STEPS[objective.quest]?.[objective.step]);
  if (!closing || (closing.id === 'early' && !own)) return t;
  if (closing.id === 'early') return Object.freeze({ ...t, title: objective ? closing.title : t.title, detail: closing.detail });
  if (closing.id === 'curtain' && objective && own) return Object.freeze({ ...t, detail: closing.detail });
  return Object.freeze({ key: `closing/${closing.id}`, mission: CLOSING_TITLE, title: closing.title, detail: closing.detail, index: 0, count: 0 });
}
function missionText(objective, { plan = null, point = null, placing = false, spec = null }) {
  if (!objective) return Object.freeze({ key: 'free', mission: '', title: FREE_DAY.title, detail: FREE_DAY.detail, index: 0, count: 0 });
  const { quest, step, title: mission, index, count } = objective;
  const known = spec ?? STEPS[quest]?.[step]; const t = known ?? splitText(objective.text); const detail = placing && asksPlacing(known) ? PLACING : t.detail;
  return Object.freeze({ key: `${quest}/${step}`, mission, title: t.title, detail: detail.replace('{lieu}', placeName(plan, point)), index, count });
}
export const stepTitle = (quest, step) => STEPS[quest]?.[step]?.title ?? splitText(QUEST_BY_ID[quest]?.steps.find((s) => s.id === step)?.text).title;

// Entre deux objectifs : null (rien à fêter), { type: 'step', quest, step (la dernière finie), done, count } ou
// { type: 'quest', quest, title, next, count }. prev undefined : premier affichage.
export function objectiveChange(prev, next) {
  if (!prev) return null;
  if (!next || next.quest !== prev.quest) {
    // Plusieurs missions d'un coup (partie avancée d'office) : seule la dernière finie se fête.
    const before = QUEST_BY_ID[QUEST_BY_ID[next?.quest]?.requires?.[0]];
    const done = before ? { quest: before.id, title: before.title, count: before.steps.length } : { quest: prev.quest, title: prev.title, count: prev.count };
    return Object.freeze({ type: 'quest', ...done, next: next?.title ?? null });
  }
  if (next.step === prev.step || next.index <= prev.index) return null;
  const last = QUEST_BY_ID[next.quest]?.steps[next.index - 2]?.id ?? prev.step;
  return Object.freeze({ type: 'step', quest: next.quest, step: last, done: next.index - 1, count: next.count });
}
