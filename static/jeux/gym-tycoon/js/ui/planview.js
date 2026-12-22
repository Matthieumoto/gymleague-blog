// Vue plan (Tab) : souris sur la salle (infobulle, fiche, pose au pointeur), boutons de caméra, vitesse, touches Q, E, G.
// La pose elle-même est dans ui/placectl.js ; ici on ne fait que lui donner le point visé et ses boutons.
import { h, clear } from './dom.js';
import { icon } from '../fp/icons.js';
import { DEFS } from '../data/catalog.js';
import { itemStatus } from '../fp/prompts.js';

const TIP_MS = 3000;
const TIP_W = 250;
const SPEEDS = Object.freeze([['normal', '×1'], ['fast', '×2'], ['calm', 'Calme']]);
const HINT = 'Clique dans la salle pour poser';

// $ : élément par identifiant ; isPlan() ; place : ui/placectl.js ; onPerson(id), onCommit(), onCancelPlacing() ; actions du bas :
// onPc(), onQuit(), onBack().
export function createPlanView({ game, renderer, canvas, $, place, isPlan, onPerson, onCommit, onCancelPlacing, onPc, onQuit, onBack }) {
  const tip = $('tip'); let tipTimer = null; let gridOn = false;
  const speeds = SPEEDS.map(([id, label]) => h('button', { type: 'button', 'data-speed': id, 'aria-pressed': 'false', onclick: () => game.setSpeed(id) }, label));
  $('speeds').append(...speeds);
  for (const [id, name] of [['view-in', 'plus'], ['view-out', 'minus'], ['view-left', 'turn-left'], ['view-right', 'turn-right'], ['view-grid', 'grid'], ['quit', 'exit']]) $(id).prepend(icon(name));

  // --- infobulle d'une machine (état en une ligne) ---
  function fillTip(item) {
    const status = itemStatus(item); if (!status) return false;
    clear(tip).append(h('strong', {}, DEFS[item.def].name), h('span', { class: 'tip-state' }, h('span', { class: `dot ${status.tone}` }), status.text));
    return true;
  }
  const hideTip = () => { tip.hidden = true; };
  // Première personne : à droite du réticule, quelques secondes.
  function showItem(itemId) {
    if (!fillTip(game.state.items.find((i) => i.id === itemId))) return;
    const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${r.width / 2 + 24}px, ${r.height / 2 + 24}px)`; tip.hidden = false;
    clearTimeout(tipTimer); tipTimer = setTimeout(hideTip, TIP_MS);
  }
  function hover(e) {
    const hit = renderer.pickItem(e.clientX, e.clientY); const it = hit && game.state.items.find((i) => i.id === hit.id);
    if (!it || it.stored || !fillTip(it)) { hideTip(); return; }
    const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(e.clientX - r.left + 16, r.width - TIP_W)}px, ${Math.max(8, e.clientY - r.top - 12)}px)`; tip.hidden = false;
  }

  // --- pose au pointeur, aimant (50 ou 25 cm, gardé d'une pose à l'autre), grille ---
  const aimAt = (e) => { const p = renderer.floorPoint(e.clientX, e.clientY, place.step); if (p) place.moveTo(p); };
  function syncMagnet() {
    const fine = place.step !== 0.5; const b = $('place-snap');
    b.textContent = `Aimant ${fine ? 25 : 50}\u00a0cm (M)`; b.setAttribute('aria-pressed', String(!fine)); renderer.setGrid(gridOn, place.step);
  }
  const snap = () => { place.key('snap'); syncMagnet(); };
  const toggleGrid = () => { gridOn = !gridOn; $('view-grid').setAttribute('aria-pressed', String(gridOn)); renderer.setGrid(gridOn, place.step); };
  $('place-rot').onclick = () => place.key('rotate'); $('place-snap').onclick = snap; $('place-cancel').onclick = onCancelPlacing;
  $('view-left').onclick = () => renderer.rotate(-1); $('view-right').onclick = () => renderer.rotate(1);
  $('view-in').onclick = () => renderer.zoom(0.85); $('view-out').onclick = () => renderer.zoom(1 / 0.85); $('view-grid').onclick = toggleGrid;
  $('pc').onclick = onPc; $('quit').onclick = onQuit; $('back').onclick = onBack;
  syncMagnet();

  canvas.addEventListener('pointermove', (e) => { if (!isPlan()) return; if (place.active) { hideTip(); aimAt(e); } else hover(e); });
  canvas.addEventListener('pointerleave', () => { if (isPlan()) hideTip(); });
  canvas.addEventListener('wheel', (e) => { if (!isPlan()) return; e.preventDefault(); renderer.zoom(e.deltaY > 0 ? 1.08 : 1 / 1.08); }, { passive: false });
  canvas.addEventListener('click', (e) => {
    if (!isPlan()) return;
    if (place.active) { aimAt(e); onCommit(); } else onPerson(renderer.pick(e.clientX, e.clientY));
  });

  const KEYS = { q: () => renderer.rotate(-1), e: () => renderer.rotate(1), g: toggleGrid };
  return {
    hideTip, showItem, syncMagnet,
    // Touche en vue plan : true si elle est prise. Échap passe par l'automate des entrées.
    key(e) {
      const act = place.keyAction(e.code, e.key);
      if (act === 'rotate') place.key('rotate'); else if (act === 'snap') snap(); else if (act === 'cancel' && e.code === 'Backspace') onCancelPlacing(); else KEYS[String(e.key).toLowerCase()]?.();
    },
    // Barre de pose (vue plan seulement) : la raison du refus, ou quoi faire.
    placing(on, look) {
      const bar = $('place-bar'); if (bar.hidden === on) bar.hidden = !on; $('bar').hidden = on;
      if (!on) return;
      const refused = Boolean(look && !look.ok); const text = !look ? HINT : refused ? look.message : 'Clique pour poser ici';
      const msg = $('place-msg'); if (msg.textContent !== text) msg.textContent = text;
      bar.dataset.tone = refused ? 'refused' : 'ok';
    },
    frame() { for (const b of speeds) { const on = String(game.speed === b.dataset.speed); if (b.getAttribute('aria-pressed') !== on) b.setAttribute('aria-pressed', on); } },
  };
}
