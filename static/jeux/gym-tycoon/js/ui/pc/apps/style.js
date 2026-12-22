// Style : le nom et la couleur du club, avec l'enseigne en aperçu direct. Gratuit et modifiable quand on veut. Le brouillon reste
// tant que la fenêtre est ouverte ; seul « Enregistrer » change la partie (Game.paint).
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { btn, note } from '../pieces.js';
import { inkOn } from '../colors.js';

const NAME_MAX = 28;
export const PALETTE = Object.freeze([['#ff6a13', 'Orange'], ['#2457c5', 'Bleu'], ['#1f7a55', 'Vert'], ['#b3261e', 'Rouge'], ['#7657a3', 'Violet'], ['#1d1d1f', 'Noir']]);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// Photo avant / après de la salle : proposée une fois la salle propre ; une partie d'avant la rénovation n'en a pas.
function photoField({ game, openPhoto }) {
  if (!game.state.renov) return []; const ready = Boolean(game.photoReady?.());
  return [h('div', { class: 'pc-field pc-photo', role: 'group', 'aria-label': 'Photo avant et après' }, h('span', {}, 'Photo de la salle'), btn('Photo avant / après', () => openPhoto(), { kind: 'quiet', big: true, key: 'photo', busy: false }), ready ? null : note('Disponible quand la salle est propre.'))].map((el) => { if (!ready) el.querySelector?.('button')?.setAttribute('disabled', ''); return el; });
}

export function createStyle({ game, say, stepApp, openPhoto = () => {} }) {
  let draft = null; let field = null;            // champ du nom affiché : la fenêtre se redessine après chaque commande
  return {
    draw() {
      const s = game.state; draft ??= { name: s.clubName, color: s.paint.color };
      const sign = h('div', { class: 'pc-sign', 'aria-hidden': 'true' }); const swatches = PALETTE.map(([color, label]) => { const b = h('button', { type: 'button', class: 'pc-swatch', 'data-key': `color:${color}`, 'aria-label': label, title: label, onclick: () => pick(color) }); b.style.setProperty?.('--c', color); return b; });
      const free = h('input', { type: 'color', 'aria-label': 'Autre couleur du club', 'data-key': 'color:free', oninput: () => pick(free.value) }); const own = h('label', { class: 'pc-swatch pc-swatch-free', title: 'Autre couleur' }, icon('plus'), free);
      const name = h('input', { type: 'text', id: 'pc-club-name', class: 'pc-input', maxlength: String(NAME_MAX), value: draft.name, 'data-key': 'name', autocomplete: 'off', placeholder: 'Nom de la salle',
        oninput: () => { draft = { ...draft, name: name.value }; paint(); },
        // Une touche du jeu (pause) tapée dans le nom ne doit pas fermer le PC ; Échap reste la sortie.
        onkeydown: (e) => { if (e.key === 'Enter') save(); else if (e.key !== 'Escape' && e.key !== 'Tab') e.stopPropagation(); } });
      name.value = draft.name; field = name;
      function paint() {
        sign.textContent = draft.name.trim().toLocaleUpperCase('fr') || 'NOM DE LA SALLE'; sign.style.background = draft.color; sign.style.color = inkOn(draft.color);
        const known = PALETTE.findIndex(([c]) => same(c, draft.color)); swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(i === known)));
        own.dataset.on = String(known < 0); own.style.setProperty?.('--c', known < 0 ? draft.color : 'transparent'); own.style.color = known < 0 ? inkOn(draft.color) : ''; free.value = draft.color;
      }
      function pick(color) { draft = { ...draft, color }; paint(); }
      function save() { const { color, name: n } = draft; if (say(game.paint(color, n), 'paint', { before: (r) => { if (r.ok) draft = null; } }).ok) return; field.focus(); }
      paint();
      return [sign, h('label', { class: 'pc-field', for: 'pc-club-name' }, h('span', {}, 'Nom de la salle'), name), h('div', { class: 'pc-field', role: 'group', 'aria-label': 'Couleur du club' }, h('span', {}, 'Couleur du club'), h('div', { class: 'pc-swatches' }, swatches, own)),
        btn('Enregistrer', save, { kind: stepApp() === 'style' ? 'goal-btn' : 'solid', big: true, key: 'save' }), note('Gratuit et modifiable quand tu veux.'), ...photoField({ game, openPhoto })];
    },
    closed() { draft = null; },
  };
}
