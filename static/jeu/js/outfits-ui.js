// Fenêtre « Tenues » : une grille de cartes (aperçu de couleurs, nom, état). DOM construit avec h() et svgEl().
import { h, svgEl } from './dom.js';
import { OUTFITS, isOutfitUnlocked, unlockText } from './outfits.js';

const SKIN = '#e9b48c';
const HAIR = '#2b1b13';
const SHOE = '#9aa1ab';
const PREVIEW_W = 36;
const PREVIEW_H = 60;

const rect = (x, y, w, height, fill) => svgEl('rect', { x, y, width: w, height, fill });

// Petit bonhomme de face aux couleurs de la tenue (formes plates, comme les blocs du jeu).
export function outfitPreview(look) {
  const { shirt, trim, shorts, stripe, sock, sockStripe, chest, cap, capBand, sleeves, sockHigh } = look;
  const parts = [];
  parts.push(rect(12, 5, 12, 11, SKIN), rect(12, 5, 12, 3, HAIR)); // tête, cheveux
  if (cap) parts.push(rect(11, 3, 14, 5, cap), rect(11, 8, 14, 2, cap), rect(15, 4.5, 6, 1.5, capBand ?? cap));
  parts.push(rect(5, 18, 4, 13, SKIN), rect(27, 18, 4, 13, SKIN)); // bras
  parts.push(rect(9, 17, 18, 15, shirt));
  if (chest) parts.push(rect(9, 22, 18, 3, chest));
  parts.push(rect(14, 17, 8, 2.5, trim), rect(9, 30, 18, 2, trim));
  if (sleeves) parts.push(rect(4, 17, 6, 7, shirt), rect(26, 17, 6, 7, shirt));
  parts.push(rect(10, 32, 7.5, 11, shorts), rect(18.5, 32, 7.5, 11, shorts), rect(10, 32, 1.6, 11, stripe), rect(24.4, 32, 1.6, 11, stripe));
  parts.push(rect(11, 43, 5.5, 14, SKIN), rect(19.5, 43, 5.5, 14, SKIN)); // jambes
  const sockTop = sockHigh ? 47 : 53;
  parts.push(rect(11, sockTop, 5.5, 57 - sockTop, sock), rect(19.5, sockTop, 5.5, 57 - sockTop, sock));
  if (sockStripe && sockHigh) [48.5, 51].forEach((y) => parts.push(rect(11, y, 5.5, 1.2, sockStripe), rect(19.5, y, 5.5, 1.2, sockStripe)));
  parts.push(rect(9.5, 57, 8, 3, SHOE), rect(18.5, 57, 8, 3, SHOE));
  return svgEl('svg', { viewBox: `0 0 ${PREVIEW_W} ${PREVIEW_H}`, class: 'outfit-preview', 'aria-hidden': 'true', focusable: 'false' }, parts);
}

function stateOf(state, outfit) {
  if (state.outfit === outfit.id) return { key: 'worn', text: 'Portée' };
  if (isOutfitUnlocked(state, outfit.id)) return { key: 'ready', text: 'Disponible' };
  return { key: 'locked', text: 'Verrouillée' };
}

// `onPick(id)` n'est appelée que pour une tenue disponible (jamais pour une verrouillée ni pour celle déjà portée).
export function outfitsBody(state, { onPick }) {
  const cards = OUTFITS.map((outfit) => {
    const st = stateOf(state, outfit);
    const locked = st.key === 'locked';
    const detail = locked ? unlockText(outfit) : outfit.blurb;
    const card = h('button', {
      type: 'button', class: `outfit-card is-${st.key}`.concat(st.key === 'worn' ? ' is-worn' : ''),
      'aria-pressed': String(st.key === 'worn'), 'aria-disabled': locked ? 'true' : false, 'data-outfit': outfit.id,
      onclick: st.key === 'ready' ? () => onPick(outfit.id) : null,
    },
    outfitPreview(outfit.look),
    h('strong', { class: 'outfit-name' }, outfit.name),
    h('span', { class: 'outfit-state' }, st.text),
    h('span', { class: 'outfit-bonus num' }, `Production ×${outfit.mult}`),
      h('span', { class: 'outfit-detail' }, detail));
    return h('li', { class: 'outfit-item' }, card);
  });
  return h('div', {},
    h('p', { class: 'muted' }, 'Choisis la tenue de ton pratiquant. Les nouvelles se débloquent en avançant dans le jeu.'),
    h('ul', { class: 'outfit-grid' }, ...cards));
}
