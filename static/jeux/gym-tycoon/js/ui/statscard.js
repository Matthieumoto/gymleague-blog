// Fiche du héros : ses trois forces, son palier, ses records et sa forme du jour. Ouverte et refermée par une touche, sans rendre la souris ni arrêter
// la salle : on la lit en marchant. Lecture seule, tout vient de Game.body().
import { h, clear } from './dom.js';
import { STATS_UI } from '../data/train-text.js';
import { fmt } from '../data/texts.js';

const REFRESH_MS = 500; const comma = (n) => n.toFixed(1).replace('.', ','); const percent = (k) => Math.round((k - 1) * 100);
const bar = (share, label) => { const el = h('div', { class: 'rp-pcbar', role: 'img', 'aria-label': label }, h('i', {})); el.style.setProperty?.('--share', `${Math.round(share * 1000) / 10}%`); return el; };

// keyLabel() : la touche de la fiche, telle qu'écrite sur le clavier.
export function createStatsCard({ game, keyLabel = () => 'C' }) {
  const el = h('section', { class: 'who stats-card', 'aria-label': STATS_UI.title, role: 'status' }); el.hidden = true; let open = false; let at = 0; let shown = '';
  function draw() {
    const b = game.body(); const text = JSON.stringify([b.stats, b.series, b.fatigue.text, b.records, keyLabel()]); if (text === shown) return; shown = text; const walk = percent(b.effects.marche); const wide = percent(b.effects.menage);
    clear(el).append(
      h('div', { class: 'who-head' }, h('div', {}, h('strong', {}, game.state.hero?.name || STATS_UI.title), h('p', {}, b.title ?? STATS_UI.start)), h('kbd', { class: 'key fine' }, keyLabel())),
      h('ul', { class: 'rp-forces' }, b.stats.map((s) => h('li', {}, h('span', {}, s.name), bar(s.value / 100, `${s.name}, ${comma(s.value)} sur 100`), h('strong', {}, comma(s.value))))),
      ...(b.next ? [h('p', { class: 'stats-next' }, fmt(STATS_UI.next, { title: b.next.title })), bar(b.next.share, `${Math.round(b.next.share * 100)} %`)] : []),
      h('p', { class: 'stats-line' }, b.fatigue.text),
      ...(walk || wide ? [h('p', { class: 'stats-line' }, [walk ? fmt(STATS_UI.walk, { n: walk }) : null, wide ? fmt(STATS_UI.wide, { n: wide }) : null].filter(Boolean).join(' '))] : []),
      h('h3', { class: 'stats-h' }, STATS_UI.records), b.records.length ? h('ul', { class: 'stats-records' }, b.records.map((r) => h('li', {}, h('span', {}, r.name), h('strong', {}, r.text)))) : h('p', { class: 'stats-line' }, STATS_UI.none),
      h('p', { class: 'stats-line' }, fmt(b.series > 1 ? STATS_UI.series[1] : STATS_UI.series[0], { n: b.series })));
  }
  const paint = (visible) => { const next = !(open && visible); if (!next) draw(); if (el.hidden !== next) el.hidden = next; };
  return {
    el, get open() { return open; },
    toggle() { open = !open; paint(true); }, close() { open = false; paint(false); },
    // Une image : visible, le joueur est aux commandes. Un écran ouvert la cache, elle revient après.
    frame(now, visible) { if (!open) return; if (visible === !el.hidden && now - at < REFRESH_MS) return; at = now; paint(visible); },
  };
}
