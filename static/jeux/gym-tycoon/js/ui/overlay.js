// Pastilles posées sur la scène : points d'action cliquables (vue plan) et noms des clients avec leur dernière pensée.
// En première personne, seuls les noms proches et vus (aucun mur entre le joueur et le client) restent ; à moins de 2 m, la bulle d'un
// client qui parle est ramenée dans le champ (tête au-dessus de l'écran, client à côté ou derrière). Un nom seul reste avec sa personne.
import { mainCabin } from '../sim/cabins.js';
import { h } from './dom.js';
import { HOTSPOTS_2D as HOTSPOTS } from '../data/hotspots.js';
import { lineOfSight, sightWalls } from '../fp/layout.js';
import { projectPoint } from '../fp/indicators.js';
import { icon } from '../fp/icons.js';
import { beaconSpot, clearOf } from '../fp/beacon.js';
import { BEACONS } from '../data/steps.js';
import { CURTAIN } from '../fp/closing.js';
import { createBubbles } from './bubbles.js';

const STEP_IDS = { curtain: ['curtain'], breaker: ['breaker'], chassis: ['trolley'], water: ['water'], clean: ['clean_wc', 'clean_sink'], hours: ['hours'], ticket: ['ticket'], leak: ['leak_close', 'leak_clean', 'leak_open'] };
const FAREWELL_SEC = 120;            // s de jeu : la pensée d'un client qui part sans signer l'accompagne jusqu'à la porte, le temps de traverser la salle
const GOOD = Object.freeze(['POSITIVE', 'SERVICE_KEPT', 'DEFERRED']);
const FP_NAME_RANGE = 7;             // m : en première personne, on ne nomme que les clients proches
const HEAD_Y = 1.85;
const ASKING_Y = 2.34;               // au-dessus du disque « ! » d'une main levée (ui/people.js)
export const NEAR_BUBBLE = 2;        // m : en deçà, la bulle reste dans l'écran
const BUBBLE = Object.freeze({ width: 260, height: 96 });        // px : place d'une bulle, tant qu'elle n'est pas mesurée
const EDGE = 4;                      // px : jour entre une étiquette et le bord de l'écran
const BUBBLE_BOTTOM = 44;            // px : marge du bas (sous-titres)
const NAME_SIZE = Object.freeze({ width: 90, height: 26 });      // px : nom seul, tant qu'il n'est pas mesuré
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Point d'ancrage (bas de l'étiquette) d'un client proche : la projection (fp/indicators.js projectPoint) bornée à l'écran d'après la vraie
// taille de l'étiquette. Un nom seul est bas : avec la place d'une bulle entière, il descendrait sur la bouche du client.
export function bubbleSpot(p, viewport, size = BUBBLE) {
  if (!p || !(viewport?.width > 0) || !(viewport?.height > 0)) return null;
  const side = size.width / 2;
  return { x: clamp(p.x, side, viewport.width - side), y: clamp(p.y, size.height, viewport.height - BUBBLE_BOTTOM) };
}

export function createOverlay({ game, renderer, hotsEl, namesEl, onAction, now }) {
  const hotEls = new Map(); const plan = game.plan(); const sizes = new WeakMap();

  // Étiquettes cliquables, hors des panneaux (avoid) et les unes à côté des autres : chacune reste atteignable.
  function hots(s, o, viewport, avoid) {
    const wanted = o ? (STEP_IDS[o.step] ?? []) : null; const ready = game.curtain().ready;      // rideau : dès qu'il peut se baisser, mission ou non
    const acts = game.interactions().filter((a) => (a.id === CURTAIN ? ready : !wanted || wanted.includes(a.id))); const ids = new Set(acts.map((a) => a.id));
    let taken = avoid;
    for (const a of acts) {
      let e = hotEls.get(a.id);
      if (!e) {
        const el = h('button', { type: 'button', class: 'hot', onclick: (e) => onAction(a.id, e) }, h('span', { class: 'hot-mark', 'aria-hidden': 'true' }, icon(BEACONS[a.id]?.icon)), h('span', {}, a.label));
        hotsEl.append(el); e = { el, size: { width: el.offsetWidth || 220, height: el.offsetHeight || 36 } }; hotEls.set(a.id, e);
      }
      const w = mainCabin(s); const pos = HOTSPOTS[a.id] ?? (w ? [w.x, w.z] : [6, 5]);
      const sc = renderer.screenOf(pos[0], pos[1], a.id === 'clean_sink' ? 2.0 : 1.2); const at = (viewport && beaconSpot(sc, e.size, viewport, taken)) ?? sc;
      e.el.dataset.moved = String(Boolean(at.moved)); e.el.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -100%)`;
      taken = [...taken, { x0: at.x - e.size.width / 2, x1: at.x + e.size.width / 2, y0: at.y - e.size.height, y1: at.y }];
    }
    for (const [id, e] of hotEls) if (!ids.has(id)) { e.el.remove(); hotEls.delete(id); }
    hotsEl.dataset.n = String(acts.length);
  }

  // Adieu : il a essayé, il repart sans signer et cette pensée dit pourquoi (sim/reasons.js). Un abonné content qui sort garde sa bulle ordinaire.
  const farewell = (s, th) => { const why = s.visitors[th.visitId]?.state === 'leaving' ? game.visitReason(th.visitId) : null; return why?.kind === 'leave' && why.text === th.text; };
  // Durée à l'écran : le temps réel de la lire (ui/bubbles.js).
  const bubbles = createBubbles({ stays: (th) => game.state.t - th.t < FAREWELL_SEC && farewell(game.state, th), now }); let reading = false;
  function recentThoughts(s) {
    const latest = new Map();
    for (let i = s.thoughts.length - 1; i >= 0 && i > s.thoughts.length - 40; i -= 1) { const th = s.thoughts[i];
      if (th.day === s.day && !latest.has(th.visitId)) latest.set(th.visitId, th); }
    return bubbles.frame(latest, { t: s.t, stopped: Boolean(game.paused) });
  }

  // Position à l'écran du nom d'un client. Tout près, l'étiquette est bornée à l'écran ; hors du champ, elle ne reste que s'il parle :
  // un nom seul flotterait dans le vide, sans personne dessous. size() : taille mesurée de l'étiquette, bord compris.
  function spotOf(an, y, { eye, camera, viewport, near, speaks, size }) {
    if (near && camera) {
      const seen = projectPoint({ x: an.x, z: an.z, y }, camera, viewport, { margin: 0 });
      if (seen && !seen.onScreen && !speaks) return { x: seen.x, y: seen.y, visible: false };
      const p = bubbleSpot(seen, viewport, size()); if (p) return { ...p, visible: true };
    }
    return renderer.screenOf(an.x, an.z, y);
  }

  // Taille d'une étiquette, mesurée quand son texte change (jamais à chaque image).
  function sizeOf(el, text) {
    const known = sizes.get(el); if (known?.text === text) return known.size;
    el.hidden = false; const r = el.getBoundingClientRect?.(); const size = r?.width ? { width: r.width, height: r.height } : NAME_SIZE;
    sizes.set(el, { text, size });
    return size;
  }
  const roomOf = (el, text) => { const s = sizeOf(el, text); return { width: s.width + 2 * EDGE, height: s.height + EDGE }; };

  // eye : position du joueur en première personne (null en vue plan) ; camera, viewport : pour les bulles toutes proches ; avoid :
  // panneaux du HUD, un nom qui tombe dessous se masque (il transparaîtrait à travers). serving : client servi au comptoir ; celle d'un autre
  // se poserait sur son visage et semblerait venir de lui, et la sienne ne reste que s'il parle : le panneau donne déjà son nom.
  function names(s, { eye, camera, viewport, avoid, answering, serving }) {
    const people = Object.values(s.visitors).filter((v) => v.state !== 'gone'); const have = new Map([...namesEl.children].map((c) => [c.dataset.id, c]));
    const recent = recentThoughts(s); reading = false;
    for (const v of people) {
      let el = have.get(v.id);
      if (!el) { el = h('span', { class: 'name', dataset: { id: v.id } }, h('b', {}, s.people[v.personId].name), h('i', { class: 'thought', hidden: true })); namesEl.append(el); }
      have.delete(v.id);
      const th = recent.get(v.id); const bubble = el.querySelector('.thought');
      if (th) { if (bubble.textContent !== th.text) bubble.textContent = th.text; bubble.hidden = false; el.dataset.mood = GOOD.includes(th.cause) ? 'good' : 'bad'; } else if (!bubble.hidden) { bubble.hidden = true; delete el.dataset.mood; }
      el.dataset.farewell = String(Boolean(th) && farewell(s, th));
      el.dataset.state = v.state === 'use' ? 'use' : v.state === 'queued' || v.state === 'counter_wait' || v.state === 'wait_decision' ? 'wait' : '';
      const an = renderer.anchorOf(v.id) ?? v; const away = eye ? Math.hypot(an.x - eye.x, an.z - eye.z) : 0; const near = Boolean(eye) && away < NEAR_BUBBLE;
      const asking = v.state === 'wait_decision' && Boolean(v.askPlayer); const speaks = Boolean(th); const text = th?.text ?? '';
      // Nom seul déjà dit ailleurs : au comptoir par le panneau, à une main levée par l'invite « Répondre à … » (il couvrirait le « ! »).
      const told = !speaks && (v.id === serving || (asking && near));
      const sc = spotOf(an, asking ? ASKING_Y : an.y ?? HEAD_Y, { eye, camera, viewport, near, speaks, size: () => roomOf(el, text) });
      const far = eye && (away > FP_NAME_RANGE || !lineOfSight(plan, eye, an, sightWalls(plan, game.site?.())));
      el.hidden = told || !sc.visible || Boolean(far) || v.id === answering || Boolean(serving && v.id !== serving) || !clearOf(sc, sizeOf(el, text), avoid);
      if (eye && speaks && !el.hidden && bubbles.unread(v.id)) reading = true;
      el.style.transform = `translate(${sc.x}px, ${sc.y}px) translate(-50%, -100%)`;
    }
    for (const el of have.values()) el.remove();
  }

  // Vue plan : le nom des pièces fermées, au sol. Relu quand un mur ou un objet change.
  let rooms = []; let read = ''; const tags = [];
  function roomTags(s, shown) {
    const key = shown ? `${game.site?.().key ?? ''}|${s.items.map((i) => `${i.def},${i.x},${i.z},${i.stored}`).join(';')}` : ''; if (key !== read) { read = key; rooms = shown ? game.walls?.rooms() ?? [] : []; while (tags.length < rooms.length) { const el = h('span', { class: 'room-tag' }); hotsEl.before(el); tags.push(el); } }
    for (const [i, el] of tags.entries()) { const r = rooms[i]; const p = r && renderer.screenOf(r.x, r.z, 0.05); el.hidden = !p?.visible; if (el.hidden) continue; const text = `${r.name}, ${r.area}\u00a0m²`; if (el.textContent !== text) el.textContent = text; el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`; }
  }

  return {
    // Une phrase se lit près du joueur : le temps ne file pas (ui/waitctl.js).
    get reading() { return reading; },
    // avoid : panneaux du HUD à contourner (ui/hudlayout.js). Renvoie l'objectif en cours.
    // answering : client à qui le joueur répond (cercle ouvert) ; son nom est déjà dans le titre du cercle. serving : client servi au comptoir.
    update(s, { eye = null, camera = null, viewport = null, avoid = [], answering = null, serving = null } = {}) { const o = game.objective(); if (!eye) hots(s, o, viewport, avoid); roomTags(s, !eye); names(s, { eye, camera, viewport, avoid, answering, serving }); return o; },
  };
}
