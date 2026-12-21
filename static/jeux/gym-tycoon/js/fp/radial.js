// Choix en cercle pour une décision (client qui lève la main) : Alterner, Attendre, Reporter, sans libérer la souris.
// Réducteurs purs (aucun DOM) : la souris choisit le secteur d'après un cumul de mouvements borné (manette virtuelle),
// les touches 1, 2, 3 choisissent directement, clic ou E confirme, clic droit ou Retour arrière annule (Échap aussi, mais le
// navigateur libère alors la souris). Fermeture d'office si le client n'attend plus.
// Rendu HUD avec h() : jamais innerHTML. Le choix renvoyé est passé tel quel à game.intervene(visitId, choice).
import { h } from '../ui/dom.js';

export const RADIAL_DEAD_ZONE = 18;        // px de souris cumulés avant de choisir un secteur
export const RADIAL_REACH = 60;            // px : le cumul est borné à ce rayon, un geste court change de secteur
export const RADIAL_LABEL_RADIUS = 150;     // px : position des libellés autour du centre du cercle
// Numéro fixe par action : 2 reste « Attendre » même quand Alterner n'est pas proposé.
export const RADIAL_CHOICES = Object.freeze({
  rotate: Object.freeze({ id: 'rotate', number: 1, label: 'Alterner', hint: 'Un autre exercice en attendant' }),
  wait: Object.freeze({ id: 'wait', number: 2, label: 'Attendre', hint: 'Lui demander de patienter' }),
  defer: Object.freeze({ id: 'defer', number: 3, label: 'Reporter', hint: 'Remettre cet exercice à plus tard' }),
});
const ORDER = Object.freeze(['rotate', 'wait', 'defer']);
const CODES = Object.freeze({ Digit1: 'rotate', Numpad1: 'rotate', Digit2: 'wait', Numpad2: 'wait', Digit3: 'defer', Numpad3: 'defer' });
const CONFIRM_CODES = Object.freeze(['Enter', 'NumpadEnter', 'Space']);
// Annuler : Retour arrière garde la souris capturée ; Échap annule aussi, mais le navigateur libère alors la souris (voile).
const CANCEL_CODES = Object.freeze(['Backspace', 'Escape']);
const TAU = Math.PI * 2;
const DEG = 180 / Math.PI;

const make = (s) => Object.freeze({ ...s, options: Object.freeze([...s.options]), labels: Object.freeze({ ...(s.labels ?? {}) }) });
const finite0 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const TEXT_MAX = 80;

export const CLOSED_RADIAL = make({ open: false, visitId: null, name: '', need: '', options: [], labels: {}, selected: null, vx: 0, vy: 0, outcome: null });

// Actions proposées, dans l'ordre d'affichage. Alterner seulement si la simulation le permet (decisionInfo.canRotate).
export const radialOptions = ({ canRotate = false } = {}) => ORDER.filter((id) => id !== 'rotate' || Boolean(canRotate));

// Choix fournis par game.decisionView (liste { id, label, hint }) : ids connus seulement, dans l'ordre d'affichage.
const choiceList = (choices) => (Array.isArray(choices) ? choices.filter((c) => c && ORDER.includes(c.id)) : null);
const optionsOf = (choices, canRotate) => (choices ? ORDER.filter((id) => choices.some((c) => c.id === id)) : radialOptions({ canRotate }));
const labelsOf = (choices) => Object.fromEntries((choices ?? []).map((c) => [c.id, Object.freeze({
  label: String(c.label ?? '').slice(0, TEXT_MAX) || RADIAL_CHOICES[c.id].label, hint: String(c.hint ?? '').slice(0, TEXT_MAX) || RADIAL_CHOICES[c.id].hint })]));

// Ouvre le cercle pour une visite. need : poste demandé, lisible (« le banc »). choices (facultatif) : liste de
// game.decisionView, qui donne aussi les libellés et les aides ; sinon canRotate décide d'Alterner.
export function openRadial({ visitId, name = '', need = '', canRotate = false, choices = null } = {}) {
  if (visitId === undefined || visitId === null || visitId === '') return CLOSED_RADIAL;
  const list = choiceList(choices);
  return make({ open: true, visitId, name: String(name ?? ''), need: String(need ?? ''), options: optionsOf(list, canRotate), labels: labelsOf(list), selected: null, vx: 0, vy: 0, outcome: null });
}

// Depuis la vue de game.decisionView(visitId) ({ id, name, label, choices }) ; null → cercle fermé.
export const openRadialFromView = (view) => (view ? openRadial({ visitId: view.id, name: view.name, need: view.label, choices: view.choices }) : CLOSED_RADIAL);

// Numéro, libellé et aide d'un choix pour ce cercle (données de la simulation si fournies, sinon valeurs par défaut).
export function radialChoiceText(state, id) {
  const base = RADIAL_CHOICES[id];
  return Object.freeze({ ...base, ...(state.labels?.[id] ?? {}) });
}

// Angle du centre du secteur i sur n (repère de l'écran, y vers le bas), dans le sens horaire. Trois secteurs : Alterner en
// haut, Attendre en bas à droite, Reporter en bas à gauche ; deux secteurs : Attendre à droite, Reporter à gauche (mêmes côtés).
const startAngle = (count) => (count === 2 ? 0 : -Math.PI / 2);
export const sectorAngle = (index, count) => startAngle(count) + (index * TAU) / count;

// Secteur pointé par un vecteur (vx, vy) de l'écran ; -1 s'il n'y a aucun secteur.
export function sectorAt(vx, vy, count) {
  if (!(count > 0)) return -1;
  const step = TAU / count;
  const fromFirst = Math.atan2(vy, vx) - startAngle(count);
  return ((Math.round(fromFirst / step) % count) + count) % count;
}

// Mouvement de souris (pixels) : cumul borné ; hors de la zone morte, le secteur pointé devient le choix. Revenir au centre
// garde le choix (pas de clignotement). L'inversion verticale du réglage ne s'applique pas : c'est un pointeur.
export function radialMove(state, dx, dy) {
  if (!state.open) return state;
  let vx = state.vx + finite0(dx); let vy = state.vy + finite0(dy);
  const len = Math.hypot(vx, vy);
  if (len > RADIAL_REACH) { vx = (vx / len) * RADIAL_REACH; vy = (vy / len) * RADIAL_REACH; }
  const inDeadZone = Math.hypot(vx, vy) < RADIAL_DEAD_ZONE;
  const selected = inDeadZone ? state.selected : (state.options[sectorAt(vx, vy, state.options.length)] ?? null);
  return make({ ...state, vx, vy, selected });
}

const close = (state, outcome) => make({ ...CLOSED_RADIAL, outcome: Object.freeze({ ...outcome, visitId: state.visitId }) });

// Choix direct d'une action proposée → cercle fermé, outcome { type: 'choose', choice, visitId }.
export function radialChoose(state, choice) {
  if (!state.open || !state.options.includes(choice)) return state;
  return close(state, { type: 'choose', choice });
}

// Clic ou E : valide le secteur choisi ; sans choix, rien (le E qui a ouvert le cercle ne valide donc rien).
export const radialConfirm = (state) => (state.open && state.selected ? radialChoose(state, state.selected) : state);

// Clic droit, Retour arrière ou Échap → outcome { type: 'cancel', visitId }.
export const radialCancel = (state) => (state.open ? close(state, { type: 'cancel' }) : state);

// Touche (e.code) : 1, 2, 3 de la rangée ou du pavé choisissent, Entrée ou Espace valident, Retour arrière ou Échap annule.
export function radialKey(state, code) {
  if (!state.open) return state;
  if (CANCEL_CODES.includes(code)) return radialCancel(state);
  if (CONFIRM_CODES.includes(code)) return radialConfirm(state);
  return Object.hasOwn(CODES, code) ? radialChoose(state, CODES[code]) : state;
}

// À chaque image : waiting = game.decisionView(visitId) (ou { id, canRotate }, ou le visiteur avec decisionInfo) tant que ce
// client attend sa décision, sinon null. Fermeture d'office (outcome { type: 'gone' }) ; les options suivent la simulation.
export function radialSync(state, waiting) {
  if (!state.open) return state;
  if (!waiting || waiting.id !== state.visitId) return close(state, { type: 'gone' });
  const list = choiceList(waiting.choices);
  const options = optionsOf(list, waiting.canRotate ?? waiting.decisionInfo?.canRotate);
  if (options.join() === state.options.join()) return state;
  return make({ ...state, options, labels: list ? labelsOf(list) : state.labels, selected: options.includes(state.selected) ? state.selected : null });
}

export const radialTitle = (state) => `${state.name || 'Ce client'} attend ${state.need || 'un poste'}`;

// Texte lu par les lecteurs d'écran à l'ouverture.
export function radialAnnouncement(state) {
  if (!state.open) return '';
  const list = state.options.map((id) => { const c = radialChoiceText(state, id); return `${c.number} ${c.label}`; }).join(', ');
  return `${radialTitle(state)}. Choisis : ${list}. Clic droit, Retour arrière ou Échap pour annuler.`;
}

function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}
const round1 = (v) => Math.round(v * 10) / 10;

// Vue du HUD : el (cercle, à masquer hors du jeu) et live (zone annoncée, à garder dans le DOM : une zone qui apparaît
// n'est pas toujours lue). update(state, { interactLabel }) à chaque changement ; éléments réutilisés.
export function createRadialView() {
  const title = h('p', { class: 'fp-radial-title' });
  const pointer = h('span', { class: 'fp-radial-pointer' });
  const ring = h('div', { class: 'fp-radial-ring', 'aria-hidden': 'true' }, pointer, h('span', { class: 'fp-radial-hub' }));
  const list = h('div', { class: 'fp-radial-list', role: 'listbox', 'aria-label': 'Choix possibles' });
  const hint = h('p', { class: 'fp-radial-hint' });
  const el = h('div', { class: 'fp-radial', role: 'region', 'aria-label': 'Décision' }, title, ring, list, hint);
  const live = h('p', { class: 'fp-radial-live fp-sr', role: 'status', 'aria-live': 'polite' });
  let built = ''; let sectors = new Map(); let lastSelected = null;

  function build(state) {
    const n = state.options.length;
    sectors = new Map(state.options.map((id, i) => {
      const c = radialChoiceText(state, id); const a = sectorAngle(i, n);
      const node = h('div', { class: 'fp-radial-sector', role: 'option', 'aria-selected': 'false', dataset: { choice: id, active: 'false' } },
        h('kbd', { class: 'fp-key' }, String(c.number)), h('span', { class: 'fp-radial-label' }, c.label), h('span', { class: 'fp-radial-sub' }, c.hint));
      node.style.transform = `translate(-50%, -50%) translate(${round1(Math.cos(a) * RADIAL_LABEL_RADIUS)}px, ${round1(Math.sin(a) * RADIAL_LABEL_RADIUS)}px)`;
      return [id, node];
    }));
    list.replaceChildren(...sectors.values());
    const t = radialTitle(state);
    setText(title, t);
    el.setAttribute('aria-label', `Décision : ${t}`);
    setText(live, radialAnnouncement(state));
    lastSelected = null;
  }

  function paintSelection(state) {
    sectors.forEach((node, id) => {
      const on = id === state.selected;
      node.dataset.active = on ? 'true' : 'false';
      node.setAttribute('aria-selected', String(on));
    });
    pointer.hidden = !state.selected;
    if (state.selected) {
      const i = state.options.indexOf(state.selected);
      pointer.style.transform = `rotate(${round1(sectorAngle(i, state.options.length) * DEG)}deg)`;
    }
    if (state.selected && state.selected !== lastSelected) { const c = radialChoiceText(state, state.selected); setText(live, `${c.label} : ${c.hint}`); }
    lastSelected = state.selected;
  }

  function update(state, { interactLabel = 'E' } = {}) {
    el.hidden = !state?.open;
    if (!state?.open) { built = ''; return; }
    const key = `${state.visitId}|${state.options.join(',')}|${state.name}|${state.need}|${JSON.stringify(state.labels)}`;
    if (key !== built) { build(state); built = key; }
    paintSelection(state);
    const numbers = state.options.map((id) => RADIAL_CHOICES[id].number).join(' ');
    setText(hint, `Souris pour choisir · clic ou ${interactLabel} pour valider · ${numbers} · clic droit pour annuler`);
  }

  return { el, live, update };
}
