// Choix en cercle pour une décision (client qui lève la main) : Alterner, Attendre, Reporter, sans libérer la souris.
// Réducteurs purs (aucun DOM) : la souris choisit le secteur d'après un cumul de mouvements borné (manette virtuelle),
// les touches 1, 2, 3 choisissent directement, clic ou E confirme, clic droit ou Retour arrière annule (Échap aussi, mais le
// navigateur libère alors la souris). Fermeture d'office si le client n'attend plus.
// Rendu HUD avec h() : jamais innerHTML. Le choix renvoyé est passé tel quel à game.intervene(visitId, choice).
import { h, svg } from '../ui/dom.js';
import { icon } from './icons.js';
import { plainFace } from './face.js';

export const RADIAL_DEAD_ZONE = 18;        // px de souris cumulés avant de choisir un secteur
export const RADIAL_REACH = 60;            // px : le cumul est borné à ce rayon, un geste court change de secteur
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

const make = (s) => Object.freeze({ ...s, options: Object.freeze([...s.options]), blocked: Object.freeze([...(s.blocked ?? [])]), labels: Object.freeze({ ...(s.labels ?? {}) }) });
const finite0 = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const TEXT_MAX = 80;

export const CLOSED_RADIAL = make({ open: false, visitId: null, name: '', need: '', person: null, options: [], blocked: [], labels: {}, selected: null, vx: 0, vy: 0, outcome: null });

// Actions proposées, dans l'ordre d'affichage. Alterner seulement si la simulation le permet (decisionInfo.canRotate).
export const radialOptions = ({ canRotate = false } = {}) => ORDER.filter((id) => id !== 'rotate' || Boolean(canRotate));

// Choix fournis par game.decisionView (liste { id, label, hint }) : ids connus seulement, dans l'ordre d'affichage.
const choiceList = (choices) => (Array.isArray(choices) ? choices.filter((c) => c && ORDER.includes(c.id)) : null);
const optionsOf = (choices, canRotate) => (choices ? ORDER.filter((id) => choices.some((c) => c.id === id)) : radialOptions({ canRotate }));
// Choix impossibles (view.blocked) : gardés à leur place dans le cercle, grisés, avec la raison pour aide.
const idsOf = (list) => ORDER.filter((id) => (list ?? []).some((c) => c.id === id));
const allOf = (choices, blocked) => (choices ? [...choices, ...(choiceList(blocked) ?? [])] : null);
const labelsOf = (choices) => Object.fromEntries((choices ?? []).map((c) => [c.id, Object.freeze({
  label: String(c.label ?? '').slice(0, TEXT_MAX) || RADIAL_CHOICES[c.id].label, hint: String(c.hint ?? '').slice(0, TEXT_MAX) || RADIAL_CHOICES[c.id].hint })]));

// Ouvre le cercle pour une visite. need : poste demandé, lisible (« le banc »). choices et blocked (facultatifs) : listes de
// game.decisionView, qui donne aussi les libellés et les aides ; sinon canRotate décide d'Alterner.
export function openRadial({ visitId, name = '', need = '', person = null, canRotate = false, choices = null, blocked = null } = {}) {
  if (visitId === undefined || visitId === null || visitId === '') return CLOSED_RADIAL;
  const list = allOf(choiceList(choices), blocked);
  return make({ open: true, visitId, name: String(name ?? ''), need: String(need ?? ''), person: person ?? null, options: optionsOf(list, canRotate), blocked: idsOf(blocked), labels: labelsOf(list), selected: null, vx: 0, vy: 0, outcome: null });
}

// Depuis la vue de game.decisionView(visitId) ({ id, name, label, choices, blocked }) ; null → cercle fermé.
export const openRadialFromView = (view) => (view ? openRadial({ visitId: view.id, name: view.name, need: view.label, person: view.personId, choices: view.choices, blocked: view.blocked }) : CLOSED_RADIAL);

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

// Choix direct d'une action proposée → cercle fermé, outcome { type: 'choose', choice, visitId }. Un choix grisé ne se valide pas.
export function radialChoose(state, choice) {
  if (!state.open || !state.options.includes(choice) || state.blocked.includes(choice)) return state;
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
  const list = allOf(choiceList(waiting.choices), waiting.blocked); const blocked = idsOf(waiting.blocked);
  const options = optionsOf(list, waiting.canRotate ?? waiting.decisionInfo?.canRotate);
  if (options.join() === state.options.join() && blocked.join() === state.blocked.join()) return state;
  return make({ ...state, options, blocked, labels: list ? labelsOf(list) : state.labels, selected: options.includes(state.selected) ? state.selected : null });
}

export const radialTitle = (state) => `${state.name || 'Ce client'} attend ${state.need || 'un poste'}`;

// Texte lu par les lecteurs d'écran à l'ouverture.
export function radialAnnouncement(state) {
  if (!state.open) return '';
  const open = state.options.filter((id) => !state.blocked.includes(id)).map((id) => radialChoiceText(state, id));
  const shut = state.blocked.map((id) => radialChoiceText(state, id)).map((c) => ` ${c.label} impossible : ${c.hint}.`).join('');
  return `${radialTitle(state)}. Choisis : ${open.map((c) => `${c.number} ${c.label}`).join(', ')}.${shut} Clic droit, Retour arrière ou Échap pour annuler.`;
}

function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}
const round2 = (v) => Math.round(v * 100) / 100;

// Dessin du cercle, sur une grille de 432 (27 rem) : parts entre deux rayons, contour épais à coins ronds, 8 px d'écart.
const WHEEL = Object.freeze({ size: 432, rem: 27, center: 216, inner: 104, outer: 184, gap: 13, label: 146, lift: 7, ring: 83 });
const ICON_OF = Object.freeze({ rotate: 'rotate', wait: 'wait', defer: 'defer' });
// Tracé d'une part centrée sur l'angle a (radians), d'ouverture 2 × half.
export function sectorPath(a, half) {
  const { center: c, inner, outer, gap } = WHEEL;
  const at = (r, x) => `${(c + r * Math.cos(x)).toFixed(2)} ${(c + r * Math.sin(x)).toFixed(2)}`;
  const o1 = Math.asin(gap / outer); const o0 = Math.asin(gap / inner);
  const wide = (o) => (2 * (half - o) > Math.PI ? 1 : 0);
  return `M${at(outer, a - half + o1)}A${outer} ${outer} 0 ${wide(o1)} 1 ${at(outer, a + half - o1)}L${at(inner, a + half - o0)}A${inner} ${inner} 0 ${wide(o0)} 0 ${at(inner, a - half + o0)}Z`;
}
const labelAt = (a, on) => { const k = ((WHEEL.label + (on ? WHEEL.lift : 0)) * WHEEL.rem) / WHEEL.size; return `translate(-50%, -50%) translate(${round2(Math.cos(a) * k)}rem, ${round2(Math.sin(a) * k)}rem)`; };
const IDLE_HELP = 'Bouge la souris pour choisir';
const URGENT_SECONDS = 10;

// Vue du HUD : el (cercle, à masquer hors du jeu) et live (zone annoncée, à garder dans le DOM : une zone qui apparaît
// n'est pas toujours lue). update(state, { interactLabel }) à chaque changement ; éléments réutilisés. setTime(secondes, part)
// pour le compte à rebours. Le visage du client reste visible au centre du cercle.
export function createRadialView({ face = plainFace } = {}) {
  const title = h('p', { class: 'fp-radial-title' });
  const time = h('span', { class: 'fp-radial-time', 'aria-hidden': 'true' });
  const who = h('span', { class: 'fp-radial-who' });
  const top = h('div', { class: 'fp-radial-top' }, who, title, time);
  const pointer = h('span', { class: 'fp-radial-pointer', 'aria-hidden': 'true' });
  const left = svg('circle', { class: 'fp-radial-left', cx: WHEEL.center, cy: WHEEL.center, r: WHEEL.ring, pathLength: 100, 'stroke-dasharray': '100 100', transform: `rotate(-90 ${WHEEL.center} ${WHEEL.center})` });
  const parts = svg('g', { class: 'fp-radial-parts' });
  const wheel = svg('svg', { class: 'fp-radial-wheel', viewBox: `0 0 ${WHEEL.size} ${WHEEL.size}`, 'aria-hidden': 'true', focusable: 'false' }, parts,
    svg('circle', { class: 'fp-radial-rail', cx: WHEEL.center, cy: WHEEL.center, r: WHEEL.ring }), left);
  const list = h('div', { class: 'fp-radial-list', role: 'listbox', 'aria-label': 'Choix possibles' });
  const hint = h('p', { class: 'fp-radial-hint fp-sr' });
  const help = h('span', { class: 'fp-radial-help' }, IDLE_HELP);
  const foot = h('div', { class: 'fp-radial-foot', 'aria-hidden': 'true' }, help, h('i', { class: 'fp-rule' }),
    h('span', { class: 'fp-gesture' }, h('kbd', { class: 'key fine' }, icon('click-left')), 'Valider'), h('span', { class: 'fp-gesture' }, h('kbd', { class: 'key fine' }, icon('click-right')), 'Annuler'));
  const el = h('div', { class: 'fp-radial', role: 'region', 'aria-label': 'Décision' }, wheel, pointer, list, top, foot, hint);
  const live = h('p', { class: 'fp-radial-live fp-sr', role: 'status', 'aria-live': 'polite' });
  let built = ''; let sectors = new Map(); let lastSelected = null;

  function build(state) {
    const n = state.options.length;
    sectors = new Map(state.options.map((id, i) => {
      const c = radialChoiceText(state, id); const a = sectorAngle(i, n);
      const node = h('div', { class: 'fp-radial-sector', role: 'option', 'aria-selected': 'false', dataset: { choice: id, active: 'false' } },
        icon(ICON_OF[id]), h('span', { class: 'fp-radial-label' }, c.label), h('kbd', { class: 'key' }, String(c.number)));
      const path = svg('path', { class: 'fp-radial-part', d: sectorPath(a, Math.PI / n) });
      path.dataset.part = id;
      if (state.blocked.includes(id)) { node.dataset.blocked = 'true'; path.dataset.blocked = 'true'; node.setAttribute('aria-disabled', 'true'); }
      return [id, { node, path, a }];
    }));
    list.replaceChildren(...[...sectors.values()].map((s) => s.node)); parts.replaceChildren(...[...sectors.values()].map((s) => s.path));
    const t = radialTitle(state);
    setText(title, t); who.replaceChildren(face(state.person, state.name));
    el.setAttribute('aria-label', `Décision : ${t}`);
    setText(live, radialAnnouncement(state));
    lastSelected = null;
  }

  function paintSelection(state) {
    sectors.forEach(({ node, path, a }, id) => {
      const on = id === state.selected;
      node.dataset.active = on ? 'true' : 'false'; path.dataset.active = node.dataset.active;
      node.setAttribute('aria-selected', String(on)); node.style.transform = labelAt(a, on);
      path.style.transform = on ? `translate(${round2(Math.cos(a) * WHEEL.lift)}px, ${round2(Math.sin(a) * WHEEL.lift)}px)` : 'none';
    });
    pointer.hidden = !state.selected;
    if (state.selected) {
      const i = state.options.indexOf(state.selected);
      pointer.style.transform = `rotate(${round2(sectorAngle(i, state.options.length) * DEG)}deg)`;
    }
    const c = state.selected ? radialChoiceText(state, state.selected) : null;
    setText(help, c ? c.hint : IDLE_HELP);
    if (c && state.selected !== lastSelected) setText(live, `${c.label} : ${c.hint}`);
    lastSelected = state.selected;
  }

  function update(state, { interactLabel = 'E' } = {}) {
    el.hidden = !state?.open;
    if (!state?.open) { built = ''; return; }
    const key = `${state.visitId}|${state.options.join(',')}|${state.blocked.join(',')}|${state.name}|${state.need}|${JSON.stringify(state.labels)}`;
    if (key !== built) { build(state); built = key; }
    paintSelection(state);
    const numbers = state.options.filter((id) => !state.blocked.includes(id)).map((id) => RADIAL_CHOICES[id].number).join(' ');
    setText(hint, `Souris pour choisir · clic ou ${interactLabel} pour valider · ${numbers} · clic droit pour annuler`);
  }
  // seconds : secondes réelles restantes ; share : part du délai qui reste (0 à 1). Jamais annoncé (la seconde qui passe).
  function setTime(seconds, share) {
    const on = Number.isFinite(seconds); time.hidden = !on;
    if (!on) return;
    setText(time, `${Math.max(0, Math.ceil(seconds))}\u00a0s`); top.dataset.urgent = String(seconds <= URGENT_SECONDS);
    left.setAttribute('stroke-dasharray', `${round2(Math.min(1, Math.max(0, finite0(share))) * 100)} 100`);
  }
  setTime(NaN);

  return { el, live, update, setTime };
}
