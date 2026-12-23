// Petits dessins de Louise, au stylo, en face de ses pages. Décor seulement : rien que le texte ne dise pas, et rien sur les gens. Tracés à la main sur une
// grille de 200 ; un tracé penché est une paire [tracé, transformation].
import { svg } from './dom.js';

const LETTERS = 'M0 1v15h7M19 0h-7v16h8M12 8h6M34 2q-4-3-7 0q-3 4 2 6q5 3 3 6q-3 4-8 1M51 16V0h8M51 7h6M70 0c-8 0-8 16 0 16s8-16 0-16M83 16V0c9-1 10 8 0 8l8 9M105 3c-6-6-12 1-11 6c1 7 8 9 12 4v-4h-5M121 0h-8v16h8M113 8h6M134 2q-4-3-7 0q-3 4 2 6q5 3 3 6q-3 4-8 1';
const DRAWN = Object.freeze({
  // Un seau, une serpillière, huit bâtons.
  miroir: ['M40 92c6-12 72-13 78-1c4 12-72 14-78 1M40 94l12 68c10 9 46 8 55-1l11-69M41 90c5-52 72-54 77-2M52 96q8 4 16 0t16 0t17-2M160 18l-20 98M140 116c-12 5-20 22-19 42M140 116c-7 12-8 28-6 45M141 117c2 14 5 30 12 42M142 116c9 8 18 20 25 34', 'M44 178l-1 18M52 177l0 18M60 178l-1 18M68 177l0 18M38 192l37-11M88 178l-1 17M96 177l0 18M104 178l-1 18'],
  // Le banc, sa couture refaite.
  banc: ['M24 104c-3-14 2-17 12-17l126-3c11 0 14 6 11 17c-4 5-145 8-149 3M46 107l-6 55M150 104l8 56M24 164l34-2M142 162l34-2M44 134l110-3M136 84l-2-56M152 83l0-56M126 40q2 7 9 5M144 39q2 7 9 5', 'M66 90l7 8M73 90l-7 8M80 90l7 8M87 89l-7 9M94 89l7 8M101 89l-7 8'],
  // L'enseigne, l'échelle dessous.
  enseigne: [['M-9-9L145-8L146 25L-8 26ZM-3-3l1 0M139-2l1 0M-2 20l1 0M139 19l1 0', 'translate(30 52) rotate(-3)'], [LETTERS, 'translate(30 52) rotate(-3)'], 'M58 192L92 88M84 194L114 86M64 175l24 1M70 156l23 1M76 138l23 0M82 119l22 0M88 101l21 0'],
  // La porte calée par un haltère.
  porte: ['M76 28l74-2l2 146M76 28l0 145M22 174q84-3 158-2M76 28L36 46l-1 146l41-19M43 60l25-12l0 104l-25 12ZM41 118l0 13', 'M90 186l22-2M80 181l7-4l7 4l0 9l-7 4l-7-4ZM111 179l7-4l7 4l0 9l-7 4l-7-4Z', 'M88 150l50-46M88 166l58-54M104 168l42-39'],
  // L'horloge à l'heure de la pointe, et ses piles.
  pointe: ['M104 26c-40-3-65 24-63 58c2 36 32 58 63 55c34-3 56-29 54-60c-3-31-26-52-58-53M100 34l0 8M100 124l0 8M50 83l8 0M142 83l8 0M125 40l-3 6M75 40l3 6M143 58l-6 4M57 58l6 4M143 108l-6-4M57 108l6-4M125 126l-3-6M75 126l3-6', 'M100 83L96 112M100 83L139 70M99 82q3-1 2 2', 'M66 166l42-1l0 15l-42 1ZM108 169l5 0l0 7l-5 0M76 166l0 15M124 172l40-2l1 15l-40 2ZM165 174l5 0l0 7l-5 0M135 172l0 15'],
  // Le ticket, quatre bâtons.
  ticket: [['M0 0l8 5l8-5l8 5l8-5l8 5l8-5l8 5l8-5l8 5l8-5l8 5l8-5l1 100l-8-5l-8 5l-8-5l-8 5l-8-5l-8 5l-8-5l-8 5l-8-5l-8 5l-8-5l-8 5ZM14 24q8-6 14 0t14 0t14-1M66 24q6-5 12 0M14 38q9-5 18 0t18-1M32 56l-1 24M44 55l0 24M56 56l-1 24M68 55l0 25', 'translate(52 40) rotate(4)']],
  // Trois notes : une basse, une haute, une un peu moins.
  mercredi: ['M56 146c-10-6-22 5-13 11c9 4 18-5 13-11M51 149c-6 0-9 4-6 5M57 148l2-46M59 102c4 9 14 9 13 22', 'M106 100c-10-6-22 5-13 11c9 4 18-5 13-11M101 103c-6 0-9 4-6 5M107 102l2-46M109 56c4 9 14 9 13 22', 'M156 112c-10-6-22 5-13 11c9 4 18-5 13-11M151 115c-6 0-9 4-6 5M157 114l2-46M159 68c4 9 14 9 13 22'],
  // Deux clés sur leur anneau.
  cles: ['M56 62c-16 0-26 11-25 25c1 14 12 24 26 23c15-1 24-12 23-25c-1-14-10-23-24-23M55 74c-8 0-13 6-12 13c0 7 6 12 13 11c8 0 13-6 12-13c-1-7-6-11-13-11M80 80l88-11l1 9l-89 13M148 81l2 17l8-1l-1-9l6-1l1 8l7-1l-2-17', 'M76 126c-12 3-16 13-12 23c4 9 13 12 22 9c9-4 12-13 9-22c-3-8-10-12-19-10M94 137l60 21l-3 9l-61-20M112 154l-3 6l8 3l2-6M130 160l-2 6l8 2l2-6', 'M54 86c-26 10-34 44-12 58c20 10 42 2 38-12M60 90c14 8 22 24 20 46'],
});

export function sketch(id) {
  if (!Object.hasOwn(DRAWN, id)) return null;
  return svg('svg', { class: 'nb-sketch', viewBox: '0 0 200 200', 'aria-hidden': 'true', focusable: 'false' }, DRAWN[id].map((d) => { const [path, transform = null] = [d].flat(); return svg('path', { d: path, transform }); }));
}
export const ribbon = () => svg('svg', { class: 'nb-ribbon', viewBox: '0 0 60 640', 'aria-hidden': 'true', focusable: 'false' }, ['', 'nb-sheen'].map((cls) => svg('path', { class: cls, d: 'M4-6C4 90 40 190 31 330S27 540 37 634' })));
