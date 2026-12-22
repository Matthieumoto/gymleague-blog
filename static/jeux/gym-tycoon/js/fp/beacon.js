// Étiquette de la balise : nom du lieu et distance au-dessus de la cible de l'étape. Colonne, anneau et chevrons sont des
// maillages (ui/guideview.js). Position : fonctions pures ; vue : h(). Décorative pour les lecteurs d'écran (la carte
// d'objectif dit déjà où aller).
import { h } from '../ui/dom.js';
import { icon } from './icons.js';

export const BEACON = Object.freeze({ close: 2, edge: 12, gap: 12 });      // m : rond seul ; px : bord de l'écran, écart aux panneaux
const NB = '\u00a0';
const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };
const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));
export const distanceText = (m) => `${Math.max(1, Math.round(m))}${NB}m`;

// La boîte (centre x, bas y) ne touche aucun panneau, à gap pixels près.
export const clearOf = (q, size, avoid, gap = 0) => avoid.every((r) => q.y <= r.y0 - gap || q.y - size.height >= r.y1 + gap || q.x + size.width / 2 <= r.x0 - gap || q.x - size.width / 2 >= r.x1 + gap);

// Boîte de l'étiquette (centre x, bas y) gardée dans l'écran et hors des panneaux (avoid : [{ x0, x1, y0, y1 }], pixels).
export function beaconSpot(p, size, viewport, avoid = []) {
  if (!p || !(viewport?.width > 0) || !(viewport?.height > 0)) return null;
  const half = size.width / 2; const E = BEACON.edge; const G = BEACON.gap;
  const fitX = (x) => clamp(x, half + E, viewport.width - half - E); const fitY = (y) => clamp(y, size.height + E, viewport.height - E);
  const start = { x: fitX(p.x), y: fitY(p.y) };
  const free = (q) => clearOf(q, size, avoid, G);
  let best = start;
  if (!free(start)) {
    // La place libre la plus proche : contre un bord d'un des panneaux.
    const xs = [start.x, ...avoid.flatMap((r) => [r.x0 - G - half, r.x1 + G + half])]; const ys = [start.y, ...avoid.flatMap((r) => [r.y0 - G, r.y1 + G + size.height])];
    const spots = xs.flatMap((x) => ys.map((y) => ({ x, y, d: Math.hypot(x - start.x, y - start.y) }))).filter((q) => q.x === fitX(q.x) && q.y === fitY(q.y) && free(q));
    best = spots.reduce((a, b) => (a && a.d <= b.d ? a : b), null) ?? start;
  }
  return { x: best.x, y: best.y, moved: Math.abs(best.x - p.x) > 1 || Math.abs(best.y - p.y) > 1 };
}

export function createBeaconView() {
  const mark = h('span', { class: 'fp-beacon-mark' });
  const name = h('span', { class: 'fp-beacon-name' });
  const far = h('span', { class: 'fp-beacon-far' });
  const body = h('span', { class: 'fp-beacon-body' }, h('span', { class: 'fp-beacon-side' }, icon('point')), mark, name, far);
  const el = h('div', { class: 'fp-beacon', 'aria-hidden': 'true' }, body);
  let shape = ''; let size = { width: 180, height: 44 };
  el.hidden = true;
  return {
    el,
    // info : { label, icon, distance, x, y (point d'ancrage à l'écran), side ('left' | 'right' : cible hors du champ) } ou null. frame : { viewport, avoid }.
    update(info, { viewport = null, avoid = [] } = {}) {
      el.hidden = !info;
      if (!info) return;
      const side = info.side ?? 'none'; const close = info.distance < BEACON.close && side === 'none';
      setText(name, info.label); setText(far, distanceText(info.distance));
      const next = `${info.icon}|${info.label}|${far.textContent}|${close}|${side}`;
      if (next !== shape) {
        if (mark.dataset.icon !== info.icon) { mark.dataset.icon = info.icon; const i = icon(info.icon); mark.replaceChildren(...(i ? [i] : [])); }
        name.hidden = close; far.hidden = close; el.dataset.close = String(close); el.dataset.side = side; shape = next;
        const r = el.getBoundingClientRect?.(); if (r?.width) size = { width: r.width, height: r.height };
      }
      const at = beaconSpot(info, size, viewport, avoid);
      if (!at) { el.hidden = true; return; }
      el.dataset.moved = String(at.moved);
      el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
    },
  };
}
