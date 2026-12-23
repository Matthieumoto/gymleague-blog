// Photo avant / après, partie pure : cadrage, composition et textes. Deux moitiés d'un même point de vue, un bandeau avec le nom de la salle
// et le jour. Aucune adresse, aucun logo : la photo appartient au joueur.
import { PHOTO_TEXT } from '../data/renov-text.js';

export const PHOTO = Object.freeze({ w: 1200, h: 1500, foot: 150, line: 6, quality: 0.92, type: 'image/jpeg' });
// Point de vue, repère du plan : au-dessus des machines, dans l'angle de la vitrine, vers l'accueil et le miroir. Assez large pour que l'enseigne et le
// comptoir tiennent en entier dans la moitié gauche (tests/tycoon/photo.test.mjs).
export const VIEW = Object.freeze({ eye: Object.freeze({ x: 11.5, y: 2.5, z: 0.5 }), look: Object.freeze({ x: 4.76, y: 0.55, z: 4.55 }), fov: 78 });
const NAME_MAX = 28; const NAME_PX = Object.freeze({ most: 60, least: 34 }); const EDGE = 56;      // px
const TAG = Object.freeze({ y: 40, h: 60, pad: 24, px: 34 });

const plain = (text) => String(text ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
export const clubLabel = (name) => plain(name).slice(0, NAME_MAX) || PHOTO_TEXT.unnamed;
export const dayLabel = (day) => `Jour ${Math.max(1, Math.floor(Number(day) || 1))}`;
export const fileName = (day) => `avant-apres-jour-${Math.max(1, Math.floor(Number(day) || 1))}.jpg`;
export const altText = (name) => PHOTO_TEXT.alt.replace('{nom}', () => clubLabel(name));
// Partie de l'image dessinée par chaque moitié : même caméra, deux fenêtres (camera.setViewOffset).
export const halves = ({ w, h } = PHOTO) => Object.freeze({ before: Object.freeze({ x: 0, w: w / 2, h }), after: Object.freeze({ x: w / 2, w: w / 2, h }) });

// Tout ce qui se dessine par-dessus la photo. club : nom écrit en bas ; tags : étiquettes des deux moitiés. measure(texte, police) : largeur en pixels. Renvoie { rects, texts }, dans l'ordre.
export function layout({ club, day, tags = [PHOTO_TEXT.before, PHOTO_TEXT.after] }, measure = (text, font) => text.length * font.size * 0.55) {
  const { w, h, foot, line } = PHOTO; const top = h - foot; const name = clubLabel(club); const date = dayLabel(day); const dateFont = { size: 44, weight: 500 }; const room = w - EDGE * 3 - measure(date, dateFont); let size = NAME_PX.most; while (size > NAME_PX.least && measure(name, { size, weight: 700 }) > room) size -= 2;
  const tag = (text, cx) => { const font = { size: TAG.px, weight: 600 }; const tw = measure(text, font) + TAG.pad * 2; return { rect: { x: cx - tw / 2, y: TAG.y, w: tw, h: TAG.h, r: TAG.h / 2, color: 'rgba(29,29,31,0.72)' }, text: { text, x: cx, y: TAG.y + TAG.h / 2 + 1, align: 'center', font, color: '#ffffff', max: tw } }; };
  const [before, after] = [tag(tags[0], w / 4), tag(tags[1], (w * 3) / 4)];
  return { rects: [{ x: w / 2 - line / 2, y: 0, w: line, h: top, r: 0, color: '#ffffff' }, { x: 0, y: top, w, h: foot, r: 0, color: '#1d1d1f' }, { x: 0, y: top, w, h: line, r: 0, color: '#ff6a13' }, before.rect, after.rect],
    texts: [before.text, after.text, { text: name, x: EDGE, y: top + (foot + line) / 2, align: 'left', font: { size, weight: 700 }, color: '#ffffff', max: room }, { text: date, x: w - EDGE, y: top + (foot + line) / 2, align: 'right', font: dateFont, color: '#e5e5ea', max: w / 3 }] };
}
