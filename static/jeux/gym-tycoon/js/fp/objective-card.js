// Carte d'objectif : mission, étape en cours en gros, détail, barre chargée et « Étape 2 sur 3 ». Quand une étape finit, une
// coche et un disque glissent sur la barre, puis l'étape suivante paraît ; quand la mission finit, la carte s'efface et une
// grande barre se charge au-dessus du réticule. Vue construite avec h() dans l'élément #objective de la page.
// Aucune règle : les textes et les changements viennent de fp/steps.js.
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { createLoadBar } from './loadbar.js';
import { stepText, stepTitle, objectiveChange } from './steps.js';

export const CARD = Object.freeze({ holdMs: 1620, outMs: 180, bannerMs: 2600, fewPlates: 5 });
const NOOP = () => {};
const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };

// el : élément #objective ; onStep(change), onQuest(change) : une étape, une mission viennent de finir (sons).
export function createObjectiveCard({ el, timers = globalThis, onStep = NOOP, onQuest = NOOP }) {
  let last; let latest = null; let pending = null; let painted = ''; let phase = 'idle'; let doneTitle = ''; let timer = null; let outTimer = null;

  const mission = h('p', { class: 'goal-mission' });
  const title = h('span', { class: 'goal-title-text' });
  const tick = h('span', { class: 'goal-tick', 'aria-hidden': 'true' }, icon('check'));
  const detail = h('p', { class: 'goal-detail' });
  const bar = createLoadBar();
  const count = h('span', { class: 'goal-count' });
  const foot = h('div', { class: 'goal-foot' }, bar.el, count);
  el.replaceChildren(mission, h('h2', { class: 'goal-title' }, tick, title), detail, foot);

  const doneName = h('h2', { class: 'fp-done-name' });
  const doneNext = h('strong', {});
  const doneAfter = h('small', { class: 'fp-done-next' }, 'Ensuite : ', doneNext);
  const left = h('span', { class: 'fp-done-side', 'aria-hidden': 'true', dataset: { side: 'left' } });
  const right = h('span', { class: 'fp-done-side', 'aria-hidden': 'true', dataset: { side: 'right' } });
  const banner = h('section', { class: 'fp-done', role: 'status' }, left, h('div', { class: 'fp-done-heart' }, h('p', {}, 'Mission terminée'), doneName, doneAfter), right);
  banner.hidden = true; tick.hidden = true;

  function paint(view, { done = false, fresh = 0 } = {}) {
    const key = `${view.key}|${view.title}|${view.detail}|${done}`;
    if (key === painted) return;
    painted = key;
    setText(mission, view.mission); mission.hidden = !view.mission;
    setText(title, view.title); tick.hidden = !done;
    setText(detail, view.detail); detail.hidden = done || !view.detail;
    bar.set(done ? view.index : Math.max(0, view.index - 1), view.count, { fresh });
    setText(count, view.count > 1 ? `Étape ${view.index} sur ${view.count}` : '');
    foot.hidden = view.count === 0;
    el.dataset.state = done ? 'done' : 'now';
  }
  const paintLatest = () => { if (latest) paint(latest); };
  function stopTimers() { timers.clearTimeout(timer); timers.clearTimeout(outTimer); timer = null; outTimer = null; }

  function celebrateStep(change) {
    if (phase === 'quest') return;          // la mission prime sur l'étape
    stopTimers(); phase = 'step'; doneTitle = stepTitle(change.quest, change.step);
    paint({ key: `${change.quest}/${change.step}`, mission: mission.textContent, title: doneTitle, detail: '', index: change.done, count: change.count }, { done: true, fresh: 1 });
    timer = timers.setTimeout(() => { phase = 'idle'; timer = null; paintLatest(); }, CARD.holdMs);
    onStep(change);
  }
  function stop() { if (phase === 'quest') endQuest(); else if (phase === 'step') { stopTimers(); phase = 'idle'; } }
  function endQuest() { stopTimers(); phase = 'idle'; banner.hidden = true; el.dataset.out = 'false'; paintLatest(); }
  function celebrateQuest(change) {
    stopTimers(); phase = 'quest';
    setText(doneName, change.title); setText(doneNext, change.next); doneAfter.hidden = !change.next;
    const plates = () => Array.from({ length: change.count }, (_, i) => { const n = h('i'); n.style.setProperty?.('--i', String(i)); return n; });
    left.replaceChildren(...plates()); right.replaceChildren(...plates());
    banner.dataset.many = String(change.count > CARD.fewPlates);
    banner.hidden = false; el.dataset.out = 'true';
    outTimer = timers.setTimeout(() => { outTimer = null; paintLatest(); }, CARD.outMs);
    timer = timers.setTimeout(endQuest, CARD.bannerMs);
    onQuest(change);
  }

  return {
    banner,
    get phase() { return phase; },
    get doneTitle() { return doneTitle; },
    // À chaque image : objectif de la simulation (ou null), plan et point de la cible (pour « dans la réserve »), placing (machine en
    // main). hold : un écran ou le voile cache la carte ; la fête attend, image et son ensemble, et s'arrête si elle était en cours.
    // skip : la fête a lieu ailleurs (au PC). closing : fin de soirée (fp/closing.js), avec ou sans mission. spec : fp/stepnow.js.
    update(objective, { plan = null, point = null, placing = false, hold = false, skip = false, closing = null, spec = null } = {}) {
      const change = objectiveChange(last, objective);
      last = objective; latest = stepText(objective, { plan, point, placing, closing, spec });
      if (change && (change.type === 'quest' || pending?.type !== 'quest')) pending = change;      // la mission prime sur l'étape
      if (skip) pending = null;
      if (hold || skip) stop(); else if (pending) { const p = pending; pending = null; if (p.type === 'quest') celebrateQuest(p); else celebrateStep(p); }
      if (phase === 'idle' && !pending) paintLatest();      // fête en attente : l'ancienne étape reste, la nouvelle ne paraît qu'après sa coche
    },
    setHidden(on) { if (el.hidden !== Boolean(on)) el.hidden = Boolean(on); },
    dispose() { stopTimers(); banner.remove(); },
  };
}
