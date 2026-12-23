// Champ où le joueur écrit un nom : son prénom au téléphone, la salle et son prénom au PC. La règle est dans sim/names.js ; ce champ la montre : étiquette
// liée, compte des signes à l'approche de la limite (points de code : maxlength compterait autrement), raison d'un refus juste dessous.
import { h } from './dom.js';
import { NAME_MAX, nameLength } from '../sim/names.js';

const COUNT_FROM = 20;               // en deçà, compter ne sert à rien
const OUTSIDE = Object.freeze(['Escape', 'Tab']);      // sortie et passage au bouton suivant ; toute autre touche reste dans le champ, une touche du jeu comprise

// wrong : refus déjà donné (champ redessiné) ; after : bouton posé à droite ; onInput(texte), onEnter(). → { el, input, refuse(message) }
export function nameField({ id, label, value = '', wrong = '', hint = null, cls = '', inputCls = '', key = null, placeholder = null, after = null, onInput = () => {}, onEnter = () => {} }) {
  let held = true;                   // la touche qui a ouvert ce champ est peut-être encore enfoncée : ses répétitions n'écrivent rien et ne valident rien
  const input = h('input', { type: 'text', id, class: `name-input ${inputCls}`, value, 'data-key': key, placeholder, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': `${hint ? `${id}-hint ` : ''}${id}-wrong`,
    oninput: () => { refuse(''); count(); onInput(input.value); }, onkeyup: () => { held = false; }, onkeydown: onKey });
  const tally = h('span', { class: 'name-count' }); const reason = h('p', { class: 'name-wrong', id: `${id}-wrong`, role: 'alert' });
  const el = h('div', { class: `name-field ${cls}` }, h('label', { for: id }, label), h('div', { class: 'name-line' }, input, after), h('p', { class: 'name-note' }, hint ? h('span', { id: `${id}-hint` }, hint) : null, tally), reason);
  function onKey(e) {
    if (OUTSIDE.includes(e.key)) return; e.stopPropagation();
    if (e.repeat && held) { e.preventDefault(); return; }
    if (e.key === 'Enter' && !e.repeat && !e.isComposing) { e.preventDefault(); onEnter(); }
  }
  function count() { const n = nameLength(input.value); tally.hidden = n < COUNT_FROM; tally.textContent = `${n} sur ${NAME_MAX}`; tally.dataset.over = String(n > NAME_MAX); }
  function refuse(message) { reason.textContent = message; reason.hidden = !message; input.setAttribute('aria-invalid', String(Boolean(message))); }
  input.value = value; count(); refuse(wrong);
  return { el, input, refuse };
}
