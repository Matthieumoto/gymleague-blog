// Pastilles posées sur la scène : points d'action cliquables (vue plan) et noms des clients avec leur dernière pensée.
// Extrait de app.js sans changement de comportement en vue plan ; en première personne, seuls les noms proches et vus
// (aucun mur entre le joueur et le client) restent.
import { h } from './dom.js';
import { HOTSPOTS_2D as HOTSPOTS } from '../data/hotspots.js';
import { lineOfSight } from '../fp/layout.js';

const STEP_IDS = { curtain: ['curtain'], breaker: ['breaker'], chassis: ['trolley'], water: ['water'], clean: ['clean_wc', 'clean_sink'], hours: ['hours'], ticket: ['ticket'], leak: ['leak_close', 'leak_clean', 'leak_open'] };
const THOUGHT_SEC = 25;              // une pensée reste affichée environ 25 s de jeu
const FP_NAME_RANGE = 7;             // m : en première personne, on ne nomme que les clients proches
const HEAD_Y = 1.85;

export function createOverlay({ game, renderer, hotsEl, namesEl, onAction }) {
  const hotEls = new Map(); const plan = game.plan();

  function hots(s, o) {
    const wanted = o ? (STEP_IDS[o.step] ?? []) : null; const acts = game.interactions().filter((a) => !wanted || wanted.includes(a.id)); const ids = new Set(acts.map((a) => a.id));
    for (const a of acts) {
      let el = hotEls.get(a.id);
      if (!el) { el = h('button', { type: 'button', class: 'hot', onclick: () => onAction(a.id) }, a.label); hotEls.set(a.id, el); hotsEl.append(el); }
      const w = s.items.find((i) => i.def === 'wc' && !i.stored); const pos = HOTSPOTS[a.id] ?? (w ? [w.x, w.z] : [6, 5]);
      const sc = renderer.screenOf(pos[0], pos[1], a.id === 'clean_sink' ? 2.0 : 1.2); el.style.transform = `translate(${sc.x}px, ${sc.y}px) translate(-50%, -50%)`;
    }
    for (const [id, el] of hotEls) if (!ids.has(id)) { el.remove(); hotEls.delete(id); }
    hotsEl.dataset.n = String(acts.length);
  }

  function recentThoughts(s) {
    const recent = new Map();
    for (let i = s.thoughts.length - 1; i >= 0 && i > s.thoughts.length - 40; i -= 1) { const th = s.thoughts[i]; if (th.day === s.day && s.t - th.t < THOUGHT_SEC && !recent.has(th.visitId)) recent.set(th.visitId, th); }
    return recent;
  }

  // eye : position du joueur en première personne (null en vue plan).
  function names(s, eye) {
    const people = Object.values(s.visitors).filter((v) => v.state !== 'gone'); const have = new Map([...namesEl.children].map((c) => [c.dataset.id, c]));
    const recent = recentThoughts(s);
    for (const v of people) {
      let el = have.get(v.id);
      if (!el) { el = h('span', { class: 'name', dataset: { id: v.id } }, h('b', {}, s.people[v.personId].name), h('i', { class: 'thought', hidden: true })); namesEl.append(el); }
      have.delete(v.id);
      const th = recent.get(v.id); const bubble = el.querySelector('.thought');
      if (th) { if (bubble.textContent !== th.text) bubble.textContent = th.text; bubble.hidden = false; el.dataset.mood = th.cause === 'POSITIVE' ? 'good' : 'bad'; } else if (!bubble.hidden) { bubble.hidden = true; delete el.dataset.mood; }
      el.dataset.state = v.state === 'use' ? 'use' : v.state === 'queued' || v.state === 'counter_wait' || v.state === 'wait_decision' ? 'wait' : '';
      const an = renderer.anchorOf(v.id) ?? v; const sc = renderer.screenOf(an.x, an.z, HEAD_Y);
      const far = eye && (Math.hypot(an.x - eye.x, an.z - eye.z) > FP_NAME_RANGE || !lineOfSight(plan, eye, an));
      el.hidden = !sc.visible || Boolean(far);
      el.style.transform = `translate(${sc.x}px, ${sc.y}px) translate(-50%, -100%)`;
    }
    for (const el of have.values()) el.remove();
  }

  return {
    update(s, { eye = null } = {}) { const o = game.objective(); if (!eye) hots(s, o); names(s, eye); return o; },
  };
}
