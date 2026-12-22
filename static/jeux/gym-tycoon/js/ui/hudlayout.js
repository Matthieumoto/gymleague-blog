// Place occupée par les panneaux du HUD, mesurée quelques fois par seconde (jamais à chaque image) : la balise et les repères
// de bord d'écran restent hors de la carte d'objectif, de l'heure et de la liste « En attente ».
export const MEASURE_MS = 250;
const EDGE_REM = 2.75;               // distance des repères au bord
const GAP_REM = 3.25;                // écart entre deux repères
const SPARE_REM = 2.5;               // demi-hauteur d'un repère et marge

const box = (el) => { const r = el && !el.hidden ? el.getBoundingClientRect() : null; return r && r.width > 0 && r.height > 0 ? { x0: r.left, x1: r.right, y0: r.top, y1: r.bottom } : null; };

// Un repère de bord d'écran est un point : sa place est celle de sa goutte et de son étiquette réunies.
function span(el) {
  const parts = el.hidden ? [] : [...el.children].map(box).filter(Boolean);
  return parts.length ? { x0: Math.min(...parts.map((p) => p.x0)), x1: Math.max(...parts.map((p) => p.x1)), y0: Math.min(...parts.map((p) => p.y0)), y1: Math.max(...parts.map((p) => p.y1)) } : null;
}

// Bandes libres de chaque bord : à gauche entre la carte et la liste, à droite sous l'heure et le montant.
export function lanesOf({ card, waiting, status }, viewport, rem) {
  const spare = SPARE_REM * rem; const edge = EDGE_REM * rem;
  return Object.freeze({
    left: [(card?.y1 ?? 0) + spare, (waiting?.y0 ?? viewport.height) - spare], right: [(status?.y1 ?? 0) + spare * 2, viewport.height - spare * 2],
    top: [(card?.x1 ?? 0) + spare * 1.5, (status?.x0 ?? viewport.width) - spare * 1.5], bottom: [(waiting?.x1 ?? edge) + spare * 1.5, viewport.width - spare * 3],
  });
}

// els : { card, waiting, status, amount, edges (repères de bord d'écran, facultatif) } ; rootSize() : taille de police de la page (px).
export function createHudLayout({ els, rootSize = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16 }) {
  let at = -Infinity; let out = null;
  return {
    measure(now, viewport) {
      if (out && now - at < MEASURE_MS) return out;
      at = now; const rem = rootSize();
      const b = { card: box(els.card), waiting: box(els.waiting), status: box(els.status), amount: box(els.amount) };
      out = Object.freeze({ rem, avoid: Object.freeze([...Object.values(b), ...[...(els.edges?.hidden ? [] : els.edges?.children ?? [])].map(span)].filter(Boolean)), edges: Object.freeze({ margin: EDGE_REM * rem, gap: GAP_REM * rem, lanes: lanesOf(b, viewport, rem) }) });
      return out;
    },
  };
}
