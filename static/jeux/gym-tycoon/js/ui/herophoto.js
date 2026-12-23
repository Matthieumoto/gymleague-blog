// Photo d'étape du héros : la même personne, même pose, même lumière, au premier jour et aujourd'hui. Prise dans le petit studio des portraits
// (portraits.js), avec le corps du miroir. L'image « avant » est refaite depuis la silhouette de départ : rien n'est gardé, rien n'est envoyé.
import { createPortraits } from './portraits.js';
import { toFile } from './photo.js';
import { PHOTO, layout } from '../fp/photo-layout.js';
import { HERO_PHOTO_TEXT as TEXT } from '../data/hero-text.js';

const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif'; const css = ({ size, weight }) => `${weight} ${size}px ${FONT}`;
const WALL = Object.freeze({ top: '#eef1f3', middle: '#dde2e6', floor: '#c3cad0', edge: 0.8 });      // fond de studio ; edge : hauteur où le mur devient le sol

// Compose les deux prises et leur habillage. shots : { before, now }, canevas transparents de la taille d'une moitié.
export function composeHero(canvas, { before, now }, { name, day }) {
  const { w, h, foot } = PHOTO; canvas.width = w; canvas.height = h; const g = canvas.getContext('2d'); const back = g.createLinearGradient(0, 0, 0, h - foot); back.addColorStop(0, WALL.top); back.addColorStop(WALL.edge, WALL.middle); back.addColorStop(WALL.edge + 0.03, WALL.floor); back.addColorStop(1, WALL.middle);
  g.fillStyle = back; g.fillRect(0, 0, w, h); g.drawImage(before, 0, 0); g.drawImage(now, w / 2, 0);
  const { rects, texts } = layout({ club: name, day, tags: [TEXT.before, TEXT.after] }, (text, font) => { g.font = css(font); return g.measureText(text).width; });
  for (const r of rects) { g.fillStyle = r.color; g.beginPath(); if (r.r) g.roundRect(r.x, r.y, r.w, r.h, r.r); else g.rect(r.x, r.y, r.w, r.h); g.fill(); }
  g.textBaseline = 'middle'; for (const t of texts) { g.font = css(t.font); g.textAlign = t.align; g.fillStyle = t.color; g.fillText(t.text, t.x, t.y, t.max); } return canvas;
}

export function createHeroPhoto({ stage }) {
  let busy = null; const size = Object.freeze({ w: PHOTO.w / 2, h: PHOTO.h - PHOTO.foot });
  async function shoot({ name, day, before, now }) {
    const portraits = createPortraits(stage, { frame: () => null });
    try {
      const shots = {}; for (const [k, look] of [['before', before], ['now', now]]) { shots[k] = await portraits.shoot('hero', look, null, size); if (!shots[k]) throw new Error('corps du héros absent'); }
      const canvas = composeHero(document.createElement('canvas'), shots, { name, day }); return { canvas, file: await toFile(canvas, `${TEXT.file}-jour-${Math.max(1, Math.floor(Number(day) || 1))}.jpg`) };
    } finally { portraits.dispose(); }
  }
  return {
    // info : { name, day, before, now } (Game.photoStep). Une seule prise à la fois.
    take(info) { busy ??= shoot(info).finally(() => { busy = null; }); return busy; },
    dispose() {},
  };
}
