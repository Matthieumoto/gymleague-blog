// Emplacements du HUD ajoutés en J1b : choix en cercle, indicateurs en bord d'écran, liste « En attente », anneau de maintien,
// pourcentage de nettoyage, outil en main, consigne de pose et cadre d'écran du PC assis. Construits avec h() (jamais
// innerHTML), montés par createHud (fp/hud.js) sous le voile et le menu pause. Aucune règle : ils affichent ce qu'on leur donne.
import { h } from '../ui/dom.js';
import { icon } from './icons.js';
import { plainFace } from './face.js';
import { createRadialView } from './radial.js';
import { createIndicatorView, createWaitingView, formatSignal } from './indicators.js';

export const TOOLS = Object.freeze({ cloth: Object.freeze({ id: 'cloth', label: 'Chiffon en main' }) });
const NOOP = () => {};
const NB = '\u00a0';
const plainMachine = () => h('span', { class: 'thumb', 'aria-hidden': 'true' });
const meters = (v) => v.toFixed(2).replace('.', ',');
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const clamp01 = (v) => (finite(v) ? Math.min(1, Math.max(0, v)) : 0);

function setText(el, text) {
  const v = String(text ?? '');
  if (el.textContent !== v) el.textContent = v;
}
// Propriété CSS personnalisée (CSSOM, compatible avec une politique de sécurité stricte).
function setVar(el, name, value) {
  if (typeof el.style.setProperty === 'function') el.style.setProperty(name, value); else el.style[name] = value;
}

// reticle : élément du réticule (son data-tool change avec l'outil) ; interactLabel() : libellé de la touche d'interaction ;
// planLabel() : libellé de la touche de la vue plan ; onStand() : bouton « Se lever » du cadre d'écran ; face(personne, nom) et
// machine(référence) : images rendues par le moteur (ui/thumbs.js), cadres simples par défaut.
export function createHudSlots({ reticle = null, interactLabel = () => 'E', planLabel = () => 'Tab', onStand = NOOP, face = plainFace, machine = plainMachine } = {}) {
  let play = false; let plan = false; let radial = null; let holdOn = false; let cleanOn = false; let tool = null; let monitorOn = false; let signals = [];

  const radialView = createRadialView({ face });
  const edges = createIndicatorView({ face });
  const waiting = createWaitingView({ face });

  const holdEl = h('div', { class: 'fp-hold', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });

  const cleanName = h('span', {}); const cleanSep = h('span', { class: 'fp-sr' }); const cleanPct = h('span', { class: 'fp-clean-pct' }); const cleanTick = h('span', { class: 'fp-clean-tick', 'aria-hidden': 'true' }, icon('check'));
  const cleanLabel = h('span', { class: 'fp-clean-label' }, cleanName, cleanSep, cleanPct);
  const cleanBar = h('span', { class: 'fp-clean-bar' });
  const cleanEl = h('div', { class: 'fp-clean', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' },
    cleanLabel, cleanTick, h('span', { class: 'fp-clean-track', 'aria-hidden': 'true' }, cleanBar));

  const toolText = h('span', { class: 'fp-tool-text' });
  const toolEl = h('div', { class: 'fp-tool' }, icon('cloth'), toolText);

  // Pose : sous le réticule, « clic · Poser ici » ou la raison exacte du refus ; en bas, la machine en main et ses touches.
  const placeKey = h('kbd', { class: 'key goal', 'aria-hidden': 'true' }, 'clic');
  const placeSign = h('span', { class: 'fp-sign', 'aria-hidden': 'true', dataset: { tone: 'refusal' } }, icon('cross'));
  const placeMsg = h('span', { class: 'fp-place-msg' });
  const placeHint = h('span', { class: 'fp-place-hint fp-sr' });
  const placeThumb = h('span', { class: 'fp-place-thumb' });
  const placeName = h('strong', {}); const placeSize = h('span', { class: 'fp-place-size' });
  const placeSnap = h('span', {}); const placePlanKey = h('kbd', { class: 'key fine' });
  const gesture = (key, ...text) => h('span', { class: 'fp-gesture' }, key, ...text);
  const placeBar = h('div', { class: 'fp-place-bar', 'aria-hidden': 'true' }, placeThumb, h('span', { class: 'fp-place-what' }, placeName, placeSize), h('i', { class: 'fp-rule' }),
    gesture(h('kbd', { class: 'key fine' }, 'R'), 'Pivoter'), gesture(h('kbd', { class: 'key fine' }, 'M'), placeSnap), gesture(placePlanKey, 'Vue plan'), gesture(h('kbd', { class: 'key fine' }, icon('click-right')), 'Annuler'));
  const placeEl = h('div', { class: 'fp-place', role: 'status', 'aria-live': 'polite' }, h('div', { class: 'fp-place-note' }, placeKey, placeSign, placeMsg), placeHint, placeBar);
  let placed = null;

  const screen = h('div', { class: 'fp-monitor-screen', tabindex: '-1' });
  const monitorTitle = h('span', { class: 'fp-monitor-title' });
  const standBtn = h('button', { type: 'button', class: 'fp-monitor-stand', onclick: () => onStand() }, 'Se lever', h('kbd', { class: 'key' }, 'Échap'));
  const monitorEl = h('div', { class: 'fp-monitor', role: 'dialog', 'aria-label': 'Écran du PC' },
    h('div', { class: 'fp-monitor-bezel' }, h('div', { class: 'fp-monitor-bar' }, monitorTitle, standBtn), screen, h('span', { class: 'fp-monitor-led', 'aria-hidden': 'true' })),
    h('div', { class: 'fp-monitor-foot', 'aria-hidden': 'true' }));

  // Zones annoncées, toujours présentes et visuellement masquées : une zone qui apparaît n'est pas toujours lue.
  const lives = h('div', { class: 'fp-lives' }, radialView.live, waiting.live);
  const nodes = Object.freeze([edges.el, waiting.el, monitorEl, placeEl, toolEl, cleanEl, holdEl, radialView.el, lives]);

  // Le cercle prend le centre de l'écran : anneau de maintien et nettoyage s'effacent tant qu'il est ouvert.
  const paintCenter = () => {
    holdEl.hidden = !play || !holdOn || Boolean(radial);
    cleanEl.hidden = !play || !cleanOn || Boolean(radial);
  };
  const paintRadial = () => {
    radialView.update(radial ?? { open: false }, { interactLabel: interactLabel() });
    if (!play) radialView.el.hidden = true;
    paintCenter();
  };
  // « En attente » : en jeu, et aussi en vue plan (la salle vit, le temps court), avec la touche pour revenir servir en main.
  const paintWaiting = () => {
    waiting.el.hidden = !(play || plan) || waiting.el.querySelector('li') === null;
    waiting.setHint(plan && !play ? `${planLabel()} : revenir en main pour servir` : null);
  };
  // Pendant un choix en cercle, la liste s'efface, sauf une autre ligne urgente.
  const onlyUrgent = (x) => { const f = formatSignal(x); return Boolean(f?.urgent) && f.id !== radial.visitId; };
  const feedWaiting = () => { waiting.update(signals, { only: radial ? onlyUrgent : null }); paintWaiting(); };
  function paint() {
    paintRadial();
    edges.el.hidden = !play || edges.el.children.length === 0;
    paintWaiting();
    toolEl.hidden = !play || !tool;
  }

  // Le jeu est-il aux commandes (réticule visible) ? Sinon les emplacements de jeu se masquent ; pose et écran du PC restent.
  function setPlay(on) { play = Boolean(on); paint(); }
  // Vue plan affichée ? La liste « En attente » y reste visible.
  function setPlanView(on) { plan = Boolean(on); paint(); }

  // État de fp/radial.js (ou null).
  function setRadial(state) { const was = Boolean(radial); radial = state?.open ? state : null; paintRadial(); if (was !== Boolean(radial)) feedWaiting(); }
  // Compte à rebours de la décision : secondes réelles restantes et part du délai (0 à 1).
  function setRadialTime(seconds, share) { radialView.setTime(seconds, share); }

  // Indicateurs déjà placés (placeIndicators) et signaux bruts de game.signals() pour la liste.
  function setIndicators(list) { edges.update(list); edges.el.hidden = !play || edges.el.children.length === 0; }
  function setWaiting(list) { signals = Array.isArray(list) ? list : []; feedWaiting(); }

  // Anneau autour du réticule : { progress 0..1, label } ou null (holdRing de fp/hold.js).
  function setHold(info) {
    holdOn = Boolean(info);
    if (info) {
      const p = clamp01(info.progress);
      holdEl.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      holdEl.setAttribute('aria-label', String(info.label ?? 'Maintenir'));
      setVar(holdEl, '--fp-progress', String(Math.round(p * 1000) / 1000));
    }
    paintCenter();
  }

  // Nettoyage : { label, percent, done } ou null. Arrondi vers le bas : 100 % n'apparaît qu'avec done (seuil de fin atteint).
  function setClean(info) {
    cleanOn = Boolean(info);
    if (info) {
      const label = String(info.label ?? '').slice(0, 40);
      const pct = info.done ? 100 : Math.min(99, Math.floor(Math.min(100, Math.max(0, finite(info.percent) ? info.percent : 0))));
      setText(cleanName, label); setText(cleanSep, info.done ? ' propre' : `${NB}: `); setText(cleanPct, info.done ? '' : `${pct}${NB}%`); cleanTick.hidden = !info.done;
      cleanEl.setAttribute('aria-valuenow', String(pct));
      cleanEl.setAttribute('aria-label', `Propreté : ${label}`);
      cleanEl.dataset.done = String(Boolean(info.done));
      cleanBar.style.width = `${pct}%`;
    }
    paintCenter();
  }

  // Outil en main ('cloth' ou null) : icône du HUD et réticule changé.
  function setTool(id) {
    tool = Object.hasOwn(TOOLS, id ?? '') ? TOOLS[id] : null;
    if (tool) setText(toolText, tool.label);
    if (reticle) reticle.dataset.tool = tool ? tool.id : 'none';
    toolEl.hidden = !play || !tool;
  }

  // Consigne de pose : ghostLook de fp/placement.js ({ tone, hatched, message, hint }), avec item { id, name, w, d } et step, ou
  // null. Visible aussi en vue plan.
  function setPlacement(info) {
    placeEl.hidden = !info;
    if (!info) { placed = null; return; }
    const ok = info.tone === 'ok';
    placeEl.dataset.tone = ok ? 'ok' : 'refused';
    placeEl.dataset.hatched = String(Boolean(info.hatched));
    placeKey.hidden = !ok; placeSign.hidden = ok;
    setText(placeMsg, ok ? 'Poser ici' : info.message);
    setText(placeHint, info.hint);
    placeBar.hidden = !info.item;
    if (!info.item) return;
    if (placed !== info.item.id) { placed = info.item.id; placeThumb.replaceChildren(machine(info.item.id)); setText(placeName, info.item.name); setText(placeSize, `${meters(info.item.w)} × ${meters(info.item.d)}${NB}m au sol`); }
    setText(placeSnap, `Aimant ${Math.round((info.step ?? 0.5) * 100)}${NB}cm`); setText(placePlanKey, planLabel());
  }

  // Cadre d'écran du PC assis : { open, title } ou null. Les onglets du PC se montent dans monitorScreen.
  function setMonitor(info) {
    const open = Boolean(info?.open);
    if (open) {
      const title = String(info.title ?? 'PC du bureau');
      setText(monitorTitle, title);
      monitorEl.setAttribute('aria-label', `Écran : ${title}`);
    }
    monitorEl.hidden = !open;
    if (open && !monitorOn) screen.focus?.();
    monitorOn = open;
  }

  function refresh() { paint(); }
  function dispose() { radial = null; nodes.forEach((n) => n.remove()); }

  paint(); setPlacement(null); setMonitor(null);
  if (reticle) reticle.dataset.tool = 'none';
  return {
    nodes, setPlay, refresh, dispose, waitingEl: waiting.el,
    api: Object.freeze({ setRadial, setRadialTime, setIndicators, setWaiting, setPlanView, setHold, setClean, setTool, setPlacement, setMonitor, monitorScreen: screen }),
  };
}
