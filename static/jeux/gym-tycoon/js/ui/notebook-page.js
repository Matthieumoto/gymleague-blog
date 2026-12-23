// Une page du carnet : la date, les lignes, et sous la dernière page lisible une ligne au crayon. À la main, chaque mot est posé à part pour qu'aucun ne
// soit tout à fait droit (story.css) ; la ligne entière reste écrite d'un trait pour les lecteurs d'écran.
import { h } from './dom.js';
import { COPY } from '../data/intro.js';

const NB = '\u00a0';
// Espaces qui ne se coupent pas : devant ? ! : ; », après «, et dans une heure (« 18 h 12 »).
export const tie = (text) => text.replace(/ ([?!:;»])/g, `${NB}$1`).replace(/« /g, `«${NB}`).replace(/(\d) h( (?=\d))?/g, (_, n, more) => `${n}${NB}h${more ? NB : ''}`);
const words = (text) => tie(text).split(' ').flatMap((w, i) => [i ? ' ' : null, h('span', { class: 'nb-word' }, w)]);
const written = (text, plain) => (plain ? [tie(text)] : [h('span', { class: 'sr' }, text), h('span', { 'aria-hidden': 'true' }, words(text))]);

// plain : « Écriture simple » ; last : dernière page lisible. → les nœuds de la page, la date en titre.
export const pageNodes = (page, { plain, last }) => [h('h3', { class: 'nb-date' }, tie(page.date)), ...page.lines.map((l) => h('p', { class: 'nb-line' }, written(l, plain))), last ? h('p', { class: 'nb-later' }, COPY.later) : null].filter(Boolean);
