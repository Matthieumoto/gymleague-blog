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

// Boîte de l'étiquette (centre x, bas y) gardée dans l'écran et hors des panneaux (avoid : [{ x0, x1, y0, y1 }], pixels).
export function beaconSpot(p, size, viewport, avoid = []) {
  if (!p || !(viewport?.width > 0) || !(viewport?.height > 0)) return null;
  const half = size.width / 2; const E = BEACON.edge;
  const y = clamp(p.y, size.height + E, viewport.height - E); let x = clamp(p.x, half + E, viewport.width - half - E);
  for (const r of [...avoid, ...avoid]) {         // deux tours : écarté d'un panneau, on peut en toucher un autre
    if (y < r.y0 - BEACON.gap || y - size.height > r.y1 + BEACON.gap || x + half < r.x0 - BEACON.gap || x - half > r.x1 + BEACON.gap) continue;
    const right = r.x1 + BEACON.gap + half; const left = r.x0 - BEACON.gap - half;
    x = right <= viewport.width - half - E ? right : clamp(left, half + E, viewport.width - half - E);
  }
  return { x, y, moved: Math.abs(x - p.x) > 1 || Math.abs(y - p.y) > 1 };
}

export function createBeaconView() {
  const mark = h('span', { class: 'fp-beacon-mark' });
  const name = h('span', { class: 'fp-beacon-name' });
  const far = h('span', { class: 'fp-beacon-far' });
  const body = h('span', { class: 'fp-beacon-body' }, mark, name, far);
  const el = h('div', { class: 'fp-beacon', 'aria-hidden': 'true' }, body);
  let shape = ''; let size = { width: 180, height: 44 };
  el.hidden = true;
  return {
    el,
    // info : { label, icon, distance, x, y } (point d'ancrage à l'écran) ou null. frame : { viewport, avoid }.
    update(info, { viewport = null, avoid = [] } = {}) {
      el.hidden = !info;
      if (!info) return;
      const close = info.distance < BEACON.close;
      setText(name, info.label); setText(far, distanceText(info.distance));
      const next = `${info.icon}|${info.label}|${far.textContent}|${close}`;
      if (next !== shape) {
        if (mark.dataset.icon !== info.icon) { mark.dataset.icon = info.icon; const i = icon(info.icon); mark.replaceChildren(...(i ? [i] : [])); }
        name.hidden = close; far.hidden = close; el.dataset.close = String(close); shape = next;
        const r = el.getBoundingClientRect?.(); if (r?.width) size = { width: r.width, height: r.height };
      }
      const at = beaconSpot(info, size, viewport, avoid);
      if (!at) { el.hidden = true; return; }
      el.dataset.moved = String(at.moved);
      el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
    },
  };
}
