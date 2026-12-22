// Fenêtres du PC : gestionnaire pur. Un bureau est un objet figé { w, h (rem), compact, windows (du fond vers le devant), places } ;
// chaque fonction renvoie un nouveau bureau, ou le même si rien ne change. Tout est en rem : le zoom du navigateur suit seul.
// Une fenêtre ne sort jamais de la zone utile. Rien n'est sauvegardé : la place d'une fenêtre vit le temps de la page.
export const DESK = Object.freeze({
  top: 3.25, edge: 0.5, dock: 5.5,                 // sous la barre de menus, écart aux autres bords, place gardée pour le Dock
  first: Object.freeze({ x: 15, y: 3.5 }),         // la première laisse voir les icônes du bureau
  step: 1.75, nudge: 2,                            // décalage des suivantes, pas des flèches du clavier
  compact: Object.freeze({ width: 900, height: 560 }),   // px : en dessous, fenêtres agrandies et fixes
});

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const make = (desk, next) => Object.freeze({ ...desk, ...next, windows: Object.freeze([...(next.windows ?? desk.windows)]) });
const sizeOf = ({ width, height, rem }) => ({ w: width / rem, h: height / rem, compact: width < DESK.compact.width || height < DESK.compact.height });

export const createDesk = (page) => Object.freeze({ ...sizeOf(page), windows: Object.freeze([]), places: Object.freeze({}) });
export const windowOf = (desk, id) => desk.windows.find((w) => w.id === id) ?? null;
// Fenêtre active : celle du dessus parmi les visibles.
export const activeId = (desk) => desk.windows.findLast((w) => !w.min)?.id ?? null;

const maxRect = (desk) => ({ x: DESK.edge, y: DESK.top, w: desk.w - 2 * DESK.edge, h: desk.h - DESK.top - DESK.dock });
// Taille puis position ramenées dans la zone utile.
function fit(desk, { x, y, w, h }) {
  const fw = Math.min(w, desk.w - 2 * DESK.edge); const fh = Math.min(h, desk.h - DESK.top - DESK.edge);
  return { x: clamp(x, DESK.edge, desk.w - DESK.edge - fw), y: clamp(y, DESK.top, desk.h - DESK.edge - fh), w: fw, h: fh };
}
// Place affichée d'une fenêtre, en rem, ou null si elle n'est pas ouverte.
export function rectOf(desk, id) {
  const win = windowOf(desk, id);
  return win ? Object.freeze(desk.compact || win.max ? maxRect(desk) : fit(desk, win)) : null;
}
const swap = (desk, id, change) => make(desk, { windows: desk.windows.map((w) => (w.id === id ? Object.freeze({ ...w, ...change }) : w)) });

export function focusWindow(desk, id) {
  const win = windowOf(desk, id);
  if (!win || (activeId(desk) === id && !win.min)) return desk;
  return make(desk, { windows: [...desk.windows.filter((w) => w.id !== id), Object.freeze({ ...win, min: false })] });
}

// size : { w, h } voulus, en rem ; side 'right' : contre le bord droit. Déjà ouverte : ramenée devant, dépliée.
export function openWindow(desk, id, size, { side = null } = {}) {
  if (windowOf(desk, id)) return focusWindow(desk, id);
  const n = desk.windows.filter((w) => !w.min).length;
  const cascade = { x: side === 'right' ? desk.w : DESK.first.x + n * DESK.step, y: Math.min(DESK.first.y + n * DESK.step, desk.h - DESK.dock - size.h) };
  const place = fit(desk, { ...cascade, ...size, ...desk.places[id] });
  return make(desk, { windows: [...desk.windows, Object.freeze({ id, x: place.x, y: place.y, w: size.w, h: size.h, max: false, min: false })] });
}
export function closeWindow(desk, id) {
  const win = windowOf(desk, id); if (!win) return desk;
  return make(desk, { windows: desk.windows.filter((w) => w.id !== id), places: Object.freeze({ ...desk.places, [id]: Object.freeze({ x: win.x, y: win.y }) }) });
}
// Coin haut gauche en rem. Agrandie, ou page trop petite : la fenêtre ne bouge pas.
export function moveWindow(desk, id, x, y) {
  const win = windowOf(desk, id); if (!win || win.max || desk.compact || !finite(x) || !finite(y)) return desk;
  const r = fit(desk, { ...win, x, y });
  return r.x === win.x && r.y === win.y ? desk : swap(desk, id, { x: r.x, y: r.y });
}
export function nudgeWindow(desk, id, dx, dy) {
  const r = rectOf(desk, id);
  return r ? moveWindow(desk, id, r.x + dx * DESK.nudge, r.y + dy * DESK.nudge) : desk;
}
export const minimizeWindow = (desk, id) => { const win = windowOf(desk, id); return win && !win.min ? swap(desk, id, { min: true }) : desk; };
export const toggleMax = (desk, id) => { const win = windowOf(desk, id); return win ? swap(desk, id, { max: !win.max }) : desk; };
// Page redimensionnée : les fenêtres gardent leur place voulue, rectOf les ramène à l'écran.
export function resizeDesk(desk, page) {
  const s = sizeOf(page);
  return s.w === desk.w && s.h === desk.h && s.compact === desk.compact ? desk : make(desk, s);
}
