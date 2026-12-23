// Le carnet de Louise, ouvert sur le bureau (#sheet, ui/sheets.js) : une page de texte par vue, à droite, et en face un petit dessin d'elle. Les pages
// lisibles et le ruban viennent de fp/notebook.js ; les pages lues vivent ici, en mémoire, le temps du jeu. Flèches, Page précédente et suivante,
// Début, Fin, boutons, ou un clic sur la page ; Échap ferme (ui/app.js). Rien n'est sauvegardé, sauf le réglage « Écriture simple ».
import { h } from './dom.js';
import { icon } from '../fp/icons.js';
import { trapTab } from '../fp/focus.js';
import { isNew, newPages, pagesOf, ribbonOf } from '../fp/notebook.js';
import { createSubtitle } from '../fp/subtitle.js';
import { pageNodes } from './notebook-page.js';
import { ribbon, sketch } from './notebook-sketches.js';
import { pageVoice } from '../data/voices.js';

export const TURN_MS = Object.freeze({ open: 900, next: 700, back: 700 });
const PAPER_GAIN = 0.6; const WHISTLE_GAIN = 0.35;      // le sifflement passe très bas : on le reconnaît, il ne sonne pas
const HEARD = Object.freeze({ whistle: '(Trois notes, sifflées.)' });      // son d'une page → son sous-titre
const KEYS = Object.freeze({ ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, Home: -Infinity, End: Infinity });
const PRESSES = Object.freeze(['Space', 'Enter', 'NumpadEnter']);      // touches qui appuient déjà sur un bouton
const NO_SOUND = Object.freeze({ play() {} });
const READ_AFTER = Object.freeze({ still: 0.4, turn: 0.75, whistle: 1.6 });      // s avant la voix : page déjà là, page qui tourne, notes sifflées d'abord

// root : #sheet ; close() : referme l'écran ; audio : fp/audio.js ; still() : animations réduites, la page change d'un coup ; settings() : réglages du
// navigateur (plainHand) ; onPlain(simple) : le joueur a changé d'écriture. → { open(), close(), hasNew }
export function createNotebook({ game, root, close, audio = NO_SOUND, still = () => false, settings = () => ({}), onPlain = () => {}, timers = globalThis }) {
  const read = new Set(); let last = null; let pages = []; let at = 0; let ui = null; let timer = null; let heard = new Set(); const subtitle = createSubtitle({ timers });
  const plain = () => Boolean(settings().plainHand);
  const text = (n) => pageNodes(pages[n], { plain: plain(), last: n === pages.length - 1 });
  // Moitiés du cahier ouvert. À gauche : le dessin qui fait face au texte, ou l'intérieur de la couverture.
  const facing = (n) => h('div', { class: `nb-half nb-left${n ? '' : ' nb-inside'}`, 'aria-hidden': 'true' }, sketch(pages[n].id));
  const facsimile = (n) => h('div', { class: 'nb-half nb-right', 'aria-hidden': 'true' }, h('div', { class: 'nb-text', dataset: { hand: pages[n].hand } }, text(n)));
  const cover = () => h('div', { class: 'nb-half nb-cover' }, h('span', { class: 'nb-label' }, 'Accueil'));

  // Une feuille passe par-dessus la reliure : son recto, son verso, et ce qu'elle découvre dessous. Une seule en l'air à la fois.
  function land() { timers.clearTimeout(timer); timer = null; for (const e of ui.flying) e.remove(); ui.flying = []; ui.book.dataset.turning = 'false'; }
  function fly(way, from) {
    land(); if (still()) return;
    const [front, back, under] = { open: () => [cover(), facing(at), null], next: () => [facsimile(from), facing(at), facing(from)], back: () => [facsimile(at), facing(from), facsimile(from)] }[way]();
    const leaf = h('div', { class: 'nb-leaf', 'aria-hidden': 'true', dataset: { way } }, h('div', { class: 'nb-face' }, front), h('div', { class: 'nb-face nb-verso' }, back)); under?.classList.add('nb-under');
    ui.flying = [under, leaf].filter(Boolean); ui.book.append(...ui.flying); ui.book.dataset.turning = way; timer = timers.setTimeout(land, TURN_MS[way]);
  }
  function show(n, way) {
    const from = at; at = n; const page = pages[n]; const fresh = isNew(page, game.state, read); read.add(page.id); last = page.id;
    ui.left.replaceChildren(facing(n)); ui.text.dataset.hand = page.hand; ui.text.replaceChildren(...text(n)); ui.book.dataset.fresh = String(fresh);
    ui.count.textContent = `Page ${n + 1} sur ${pages.length}`; ui.prev.setAttribute('aria-disabled', String(n === 0)); ui.next.setAttribute('aria-disabled', String(n === pages.length - 1));
    ui.next.dataset.fresh = String(Boolean(pages[n + 1]) && isNew(pages[n + 1], game.state, read));
    fly(way, from); audio.play('paper', { gain: PAPER_GAIN, take: 'page' }); subtitle.hide(); const notes = Boolean(HEARD[page.sound]) && !heard.has(page.id); aloud(still() ? READ_AFTER.still : notes ? READ_AFTER.whistle : READ_AFTER.turn);
    if (notes) { heard.add(page.id); audio.play(page.sound, { gain: WHISTLE_GAIN }); subtitle.show(HEARD[page.sound]); }
  }
  // Louise (ou Marc, à la dernière page) lit la page à voix haute. Tourner la page ou fermer l'arrête ; « Relire » la reprend du début.
  const voice = (n) => (pages[n] ? [pageVoice(pages[n].id)] : []);
  function aloud(lead = 0) { audio.speech?.recite(voice(at), { lead, onEnd: () => { audio.speech.preload(ui ? voice(at + 1) : []); } }); }
  function go(step) { const n = Math.min(pages.length - 1, Math.max(0, at + step)); if (n !== at) show(n, n > at ? 'next' : 'back'); }

  function build() {
    const turn = (label, step, mark) => h('button', { type: 'button', class: 'quiet sm nb-turn', 'data-mark': mark, onclick: () => go(step) }, icon('point'), h('span', {}, label));
    const left = h('div', { class: 'nb-side', onclick: () => go(-1) }); const body = h('div', { class: 'nb-text', id: 'nb-text', 'aria-live': 'polite' });
    const book = h('div', { class: 'nb-book' }, left, h('div', { class: 'nb-half nb-right', onclick: () => go(1) }, body), ribbon());
    const hand = h('input', { type: 'checkbox', class: 'switch', role: 'switch', id: 'nb-plain', onchange: () => { onPlain(hand.checked); el.dataset.plain = String(plain()); land(); body.replaceChildren(...text(at)); } }); hand.checked = plain();
    const prev = turn('Page d’avant', -1, 'back'); const next = turn('Page d’après', 1, 'next'); const count = h('span', { class: 'nb-count' }); const again = h('button', { type: 'button', class: 'quiet sm nb-again', onclick: () => aloud() }, 'Relire à voix haute'); again.hidden = !audio.speech?.on;
    const el = h('section', { class: 'nb', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Le carnet', 'aria-describedby': 'nb-text', tabindex: '-1', dataset: { plain: String(plain()) }, onkeydown: onKey }, book, subtitle.el,
      h('div', { class: 'nb-bar' }, prev, count, next, h('i', { class: 'fp-rule', 'aria-hidden': 'true' }), h('span', { class: 'nb-hand' }, h('label', { for: 'nb-plain' }, 'Écriture simple'), hand), again, h('button', { type: 'button', class: 'solid sm', onclick: () => close() }, 'Fermer', h('kbd', { class: 'key fine' }, 'Échap'))));
    return { el, book, left, text: body, prev, next, count, flying: [] };
  }
  // La touche qui l'a ouvert le referme aussi. Espace ou Entrée sur un bouton restent à ce bouton.
  const closes = (e) => Boolean(e.code) && e.code === settings().keys?.interact && !e.repeat && !(PRESSES.includes(e.code) && ['BUTTON', 'INPUT'].includes(e.target?.tagName));
  function onKey(e) {
    if (closes(e)) { e.preventDefault(); e.stopPropagation(); close(); return; }
    const step = KEYS[e.key]; if (step) { e.preventDefault(); go(step); } else trapTab(ui.el, e);
  }

  return {
    // Une page neuve attend : le ruban est orange.
    get hasNew() { return newPages(game.state, read).length > 0; },
    open() { pages = pagesOf(game.state); heard = new Set(); ui = build(); root.replaceChildren(ui.el); at = pages.findIndex((p) => p.id === ribbonOf(game.state, read, last)); show(at, 'open'); ui.el.focus({ preventScroll: true }); },
    close() { if (!ui) return; land(); subtitle.hide(); ui = null; audio.speech?.hush(); audio.speech?.forget(pages.map((p) => pageVoice(p.id))); },
  };
}
