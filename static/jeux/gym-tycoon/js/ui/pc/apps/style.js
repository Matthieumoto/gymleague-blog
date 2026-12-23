// Style : le nom et la couleur du club, avec l'enseigne en aperçu direct, puis le prénom du joueur, sa tenue et sa coupe, qui s'ouvrent en s'entraînant. Gratuit et modifiable quand on veut. Le
// brouillon reste tant que la fenêtre est ouverte ; seul « Enregistrer » change la partie. Le prénom a le sien : l'écrire ne repeint pas la façade.
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { btn, note } from '../pieces.js';
import { inkOn } from '../colors.js';
import { nameField } from '../../namefield.js';
import { HERO_STYLE_TEXT as LOOKS } from '../../../data/hero-text.js';

const CLUB_HINT = 'Les Forges, c’est le nom du quartier. Garde-le ou change-le.';
export const PALETTE = Object.freeze([['#ff6a13', 'Orange'], ['#2457c5', 'Bleu'], ['#1f7a55', 'Vert'], ['#b3261e', 'Rouge'], ['#7657a3', 'Violet'], ['#1d1d1f', 'Noir']]);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

// Photo avant / après de la salle : proposée une fois la salle propre ; une partie d'avant la rénovation n'en a pas.
function photoField({ game, openPhoto }) {
  if (!game.state.renov) return []; const ready = Boolean(game.photoReady?.());
  return [h('div', { class: 'pc-field pc-photo', role: 'group', 'aria-label': 'Photo avant et après' }, h('span', {}, 'Photo de la salle'), btn('Photo avant / après', () => openPhoto(), { kind: 'quiet', big: true, key: 'photo', busy: false }), ready ? null : note('Disponible quand la salle est propre.'))].map((el) => { if (!ready) el.querySelector?.('button')?.setAttribute('disabled', ''); return el; });
}

// Tenue et coupe du héros : un choix prend effet tout de suite, dans le miroir. Ce qui n'est pas encore ouvert se voit, et dit comment l'ouvrir.
function lookFields({ game, say }) {
  const style = game.body?.().style; if (!style) return [];
  const group = (title, key, list, worn) => h('div', { class: 'pc-field', role: 'group', 'aria-label': title }, h('span', {}, title), h('div', { class: 'pc-looks' }, list.map((o) => {
    const b = h('button', { type: 'button', class: 'pc-look', 'data-key': `${key}:${o.id}`, 'aria-pressed': String(o.id === worn), title: o.ok ? null : LOOKS.locked, onclick: () => { if (o.ok && o.id !== worn) say(game.chooseStyle({ [key]: o.id }), 'chooseStyle'); } }, h('span', {}, o.name), o.ok ? null : h('small', {}, LOOKS.locked));
    if (!o.ok) b.setAttribute('disabled', ''); return b;
  })));
  return [group(LOOKS.title, 'tenue', style.tenues, style.tenue), group(LOOKS.cut, 'coupe', style.coupes, style.coupe), note(LOOKS.note)];
}

export function createStyle({ game, say, stepApp, openPhoto = () => {} }) {
  const NO_WRONG = Object.freeze({ name: '', hero: '' });
  let draft = null; let wrong = NO_WRONG; let fields = {};      // champs affichés et refus écrits : la fenêtre se redessine après chaque commande
  // Envoie un nom ; refusé, sa raison reste sous le champ et le focus y revient.
  function send(which, result, action, kept) { if (say(result, action, { written: true, before: (r) => { wrong = { ...wrong, [which]: r.ok ? '' : r.message }; if (r.ok) draft = kept(); } }).ok) return; fields[which].focus(); }
  function heroField() {
    const save = () => send('hero', game.nameHero(draft.hero), 'nameHero', () => ({ ...draft, hero: game.state.hero?.name ?? '' }));
    const f = nameField({ id: 'pc-hero-name', label: 'Ton prénom', value: draft.hero, wrong: wrong.hero, cls: 'pc-field', inputCls: 'pc-input', key: 'hero', onEnter: save, onInput: (hero) => { draft = { ...draft, hero }; wrong = { ...wrong, hero: '' }; }, after: btn('Enregistrer', save, { key: 'save-hero', aria: 'Enregistrer ton prénom' }) });
    fields = { ...fields, hero: f.input }; return f.el;
  }
  return {
    draw() {
      const s = game.state; draft ??= { name: s.clubName, color: s.paint.color, hero: s.hero?.name ?? '' };
      const sign = h('div', { class: 'pc-sign', 'aria-hidden': 'true' }); const swatches = PALETTE.map(([color, label]) => { const b = h('button', { type: 'button', class: 'pc-swatch', 'data-key': `color:${color}`, 'aria-label': label, title: label, onclick: () => pick(color) }); b.style.setProperty?.('--c', color); return b; });
      const free = h('input', { type: 'color', 'aria-label': 'Autre couleur du club', 'data-key': 'color:free', oninput: () => pick(free.value) }); const own = h('label', { class: 'pc-swatch pc-swatch-free', title: 'Autre couleur' }, icon('plus'), free);
      const club = nameField({ id: 'pc-club-name', label: 'Nom de la salle', value: draft.name, wrong: wrong.name, hint: CLUB_HINT, cls: 'pc-field', inputCls: 'pc-input', key: 'name', placeholder: 'Nom de la salle', onEnter: () => save(), onInput: (name) => { draft = { ...draft, name }; wrong = { ...wrong, name: '' }; paint(); } }); fields = { name: club.input };
      function paint() {
        sign.textContent = draft.name.trim().toLocaleUpperCase('fr') || 'NOM DE LA SALLE'; sign.style.background = draft.color; sign.style.color = inkOn(draft.color);
        const known = PALETTE.findIndex(([c]) => same(c, draft.color)); swatches.forEach((b, i) => b.setAttribute('aria-pressed', String(i === known)));
        own.dataset.on = String(known < 0); own.style.setProperty?.('--c', known < 0 ? draft.color : 'transparent'); own.style.color = known < 0 ? inkOn(draft.color) : ''; free.value = draft.color;
      }
      function pick(color) { draft = { ...draft, color }; paint(); }
      function save() { const { color, name, hero } = draft; send('name', game.paint(color, name), 'paint', () => ({ name: game.state.clubName, color, hero })); }
      paint();
      return [sign, club.el, h('div', { class: 'pc-field', role: 'group', 'aria-label': 'Couleur du club' }, h('span', {}, 'Couleur du club'), h('div', { class: 'pc-swatches' }, swatches, own)),
        btn('Enregistrer', save, { kind: stepApp() === 'style' ? 'goal-btn' : 'solid', big: true, key: 'save' }), note('Gratuit et modifiable quand tu veux.'), heroField(), ...lookFields({ game, say }), ...photoField({ game, openPhoto })];
    },
    closed() { draft = null; wrong = NO_WRONG; },
  };
}
