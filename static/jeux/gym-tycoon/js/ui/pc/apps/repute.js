// Réputation : le niveau de la salle et sa barre, ce qui l'a fait monter ce soir, les trois prochains niveaux de la frise, d'où viennent les points, les
// prénoms peints au mur, et les trois forces du joueur. Lecture seule : tout vient de Game.reputation() et Game.body(). tonight() sert aussi à la
// feuille du soir (money.js), encore() aussi (« Encore une série ? »).
import { h } from '../../dom.js';
import { btn, heading, note, pic, row, rows, tiles } from '../pieces.js';
import { giftSign } from '../../../fp/reputeview.js';
import { FRISE, SOURCES, TOP_CURIOUS, giftOf } from '../repute-data.js';
import { REP_UI } from '../../../data/train-text.js';
import { fmt } from '../../../data/texts.js';

const NEXT = 3; const comma = (n) => n.toFixed(1).replace('.', ',');
const plural = ([one, many], n) => fmt(n > 1 ? many : one, { n });
const bar = (share, label) => { const el = h('div', { class: 'rp-pcbar', role: 'img', 'aria-label': label }, h('i', {})); el.style.setProperty?.('--share', `${Math.round(share * 1000) / 10}%`); return el; };

// Ce soir : une ligne par voie, et les niveaux gagnés.
export function tonight(rep) {
  const { lines, from } = rep.tonight; const up = rep.level > from ? [h('p', { class: 'rp-up' }, h('strong', {}, fmt(REP_UI.level, { n: from })), ' → ', h('strong', {}, String(rep.level)))] : [];
  return [...up, lines.length ? rows(lines.map((l) => row({ title: l.text }, h('strong', { class: 'pc-sum plus' }, `+${l.n}`))), { class: 'pc-rows tight' }) : note(REP_UI.quiet)];
}
// La même chose en une ligne, pour la feuille du soir.
export const tonightLine = (rep) => (rep.tonight.lines.length ? [h('ul', { class: 'rp-names rp-lines' }, ...(rep.level > rep.tonight.from ? [h('li', { 'data-up': 'true' }, fmt(REP_UI.up, { a: rep.tonight.from, b: rep.level }))] : []), rep.tonight.lines.map((l) => h('li', {}, h('strong', {}, `+${l.n}`), ` ${l.text.replace(/^\d+ /, '')}`)))] : [note(REP_UI.quiet)]);
export const levelBar = (rep) => h('div', { class: 'rp-head' }, h('span', { class: 'rp-disc', 'aria-hidden': 'true' }, String(rep.level)), h('div', {}, h('strong', {}, fmt(REP_UI.level, { n: rep.level })), bar(rep.share, `${rep.points - rep.from} sur ${rep.to - rep.from}`), h('small', {}, rep.waiting ?? rep.next?.text ?? '')));
// « Encore une série ? », rideau baissé : la machine qui travaille la force la plus en retard. [] : rien à proposer.
export function encore({ game, train, thumb }) {
  const e = game.oneMoreSet(); if (!e) return []; const go = btn('S’entraîner', () => train(e.itemId), { kind: 'solid', key: 'encore' });
  return [rows([row({ lead: pic(thumb(e.def)), title: REP_UI.encore, sub: fmt(REP_UI.encoreText, { name: e.name, machine: e.machine.toLocaleLowerCase('fr'), fatigue: e.fatigue.text }), attrs: { 'data-encore': e.def } }, go)], { class: 'pc-rows rp-encore' })];
}

function steps(rep) {
  if (!rep.next) return []; const list = Array.from({ length: NEXT }, (_, i) => rep.level + 1 + i).filter((n) => n <= rep.top);
  return [heading(REP_UI.next), rows(list.map((n) => { const g = giftOf(n); return row({ lead: h('span', { class: 'rp-gift' }, giftSign(g.kind)), title: g.title, sub: fmt(REP_UI.level, { n }) }, h('span', { class: 'pc-sum' }, plural(REP_UI.points, FRISE[n - 1] - rep.points))); }), { class: 'pc-rows tight' })];
}
function crowd(rep) {
  const n = TOP_CURIOUS.filter((l) => rep.given >= l).length; const next = TOP_CURIOUS.find((l) => rep.given < l); return note([n ? plural(REP_UI.curious, n) : null, next ? fmt(REP_UI.curiousNext, { n: next }) : null].filter(Boolean).join(' '));
}
function forces(body) {
  return [heading(REP_UI.body), h('ul', { class: 'rp-forces' }, body.stats.map((s) => h('li', {}, h('span', {}, s.name), bar(s.value / 100, `${s.name}, ${comma(s.value)} sur 100`), h('strong', {}, comma(s.value))))), note([body.series ? plural(REP_UI.series, body.series) : null, body.fatigue.text].filter(Boolean).join('. ').replace('..', '.'))];
}

export function createRepute({ game }) {
  return {
    draw() {
      const rep = game.reputation(); const wall = rep.wall.length ? [heading(REP_UI.wall), h('ul', { class: 'rp-names' }, rep.wall.map((n) => h('li', {}, n)))] : [];
      return [levelBar(rep), heading(REP_UI.tonight), ...tonight(rep), ...steps(rep), crowd(rep), heading(REP_UI.from), tiles(SOURCES.map((id) => [REP_UI.sources[id], String(rep.sources[id])]), 'pc-tiles-4'), ...wall, ...forces(game.body())];
    },
  };
}
