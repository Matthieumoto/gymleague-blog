// Photo avant / après de la salle : deux prises du même angle fixe, l'une salle abandonnée, l'autre telle qu'elle est aujourd'hui, sans client
// ni héros ni repère. L'image « avant » est redessinée depuis l'état sale : rien n'est gardé, rien n'est envoyé. La salle est rendue telle quelle.
import * as THREE from 'three';
import { P } from './materials.js';
import { createDarkroom } from './darkroom.js';
import { PHOTO, VIEW, fileName, halves, layout } from '../fp/photo-layout.js';

const FONT = '-apple-system, "Helvetica Neue", Arial, sans-serif';
const css = ({ size, weight }) => `${weight} ${size}px ${FONT}`;

// Compose les deux moitiés et leur habillage dans un canevas.
export function compose(canvas, { before, after }, info) {
  const { w, h } = PHOTO; canvas.width = w; canvas.height = h; const g = canvas.getContext('2d'); g.putImageData(before, 0, 0); g.putImageData(after, w / 2, 0);
  const { rects, texts } = layout(info, (text, font) => { g.font = css(font); return g.measureText(text).width; }); for (const r of rects) { g.fillStyle = r.color; g.beginPath(); if (r.r) g.roundRect(r.x, r.y, r.w, r.h, r.r); else g.rect(r.x, r.y, r.w, r.h); g.fill(); }
  g.textBaseline = 'middle'; for (const t of texts) { g.font = css(t.font); g.textAlign = t.align; g.fillStyle = t.color; g.fillText(t.text, t.x, t.y, t.max); } return canvas;
}
export const toFile = (canvas, name) => new Promise((ok, ko) => { canvas.toBlob((blob) => { if (blob) ok(new File([blob], name, { type: PHOTO.type })); else ko(new Error('image vide')); }, PHOTO.type, PHOTO.quality); });

// renderer : render.js (stage, room, items) ; dirt : dirtview.js.
export function createPhoto({ renderer, dirt }) {
  const { stage, room } = renderer; let darkroom = null; let busy = null;
  function camera(half) { const c = new THREE.PerspectiveCamera(VIEW.fov, PHOTO.w / PHOTO.h, 0.05, 140); c.position.copy(P(VIEW.eye.x, VIEW.eye.z, VIEW.eye.y)); c.lookAt(P(VIEW.look.x, VIEW.look.z, VIEW.look.y)); c.setViewOffset(PHOTO.w, PHOTO.h, half.x, 0, half.w, half.h); c.updateMatrixWorld(); return c; }
  // Une moitié : tout ce qui bouge est caché, les néons sont à plein, puis chaque chose reprend sa place aussitôt le dessin lancé, avant
  // d'attendre l'image : le jeu, qui continue derrière la carte, ne montre jamais la salle déguisée.
  function side(which, sheets) {
    const undo = [stage.people3d.hide(), dirt.pose(which, sheets), room.fullLight?.() ?? (() => {})]; 
    for (const o of [stage.scene.getObjectByName('joueur-reflet'), renderer.tool?.group]) if (o?.visible) { o.visible = false; undo.push(() => { o.visible = true; }); }      // le grand miroir est dans le champ ; les repères sont sur leur couche, que cette caméra ne voit pas
    if (which === 'before') undo.push(renderer.items.hideAll());
    try { stage.scene.updateMatrixWorld(); stage.batch.update(); room.lights.renew(); return darkroom.shoot(stage.scene, camera(halves()[which]), halves()[which], { back: 0xbfcad4 }); } finally { for (const f of undo.reverse()) f(); stage.scene.updateMatrixWorld(); stage.batch.update(); room.lights.renew(); }
  }
  async function shoot({ club, day }) {
    darkroom ??= createDarkroom(stage.renderer); const sheets = await dirt.stageSheets(); try { sheets.show(true); const ready = stage.compile(camera(halves().before)); sheets.show(false); await ready; const images = { before: await side('before', sheets), after: await side('after', sheets) }; const canvas = compose(document.createElement('canvas'), images, { club, day }); return { canvas, file: await toFile(canvas, fileName(day)) }; } finally { sheets.dispose(); room.renewReflection(); }
  }
  return {
    // Une seule prise à la fois : la seconde demande attend la première.
    take(info) { busy ??= shoot(info).finally(() => { busy = null; }); return busy; },
    dispose() { darkroom?.dispose(); darkroom = null; },
  };
}
