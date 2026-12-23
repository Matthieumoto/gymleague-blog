// Une série à l'écran : l'anneau qui se remplit tant qu'on maintient, sa zone claire où l'on relâche, huit points dessous, et la charge à choisir en bas.
// Construite avec h() (jamais innerHTML), montée par createHud (layers). Aucune règle : ui/trainctl.js donne tout. Styles : js/fp/train.css.
import { h, svg } from '../ui/dom.js';
import { SET_UI } from '../data/train-text.js';
import { fmt } from '../data/texts.js';

const REPS = 8; const R = 84; const BOX = 200;
const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };
const setHidden = (el, off) => { if (el.hidden !== off) el.hidden = off; };
const comma = (n, d = 1) => n.toFixed(d).replace('.', ',');
const flip = (el) => { el.dataset.turn = el.dataset.turn === 'a' ? 'b' : 'a'; };
// Arc de part a à part b du tour, en partant du haut.
const arc = (cls) => svg('circle', { class: cls, cx: BOX / 2, cy: BOX / 2, r: R, pathLength: 1, 'stroke-dasharray': '0 1' });
const setArc = (el, a, b) => { el.setAttribute('stroke-dasharray', `${Math.max(0, b - a).toFixed(4)} 1`); el.setAttribute('stroke-dashoffset', (-a).toFixed(4)); };

// labels() : { act, leave, left, right } libellés des touches ; onPick(id), onLeave() : à la souris libre (vue plan, lecteurs d'écran).
export function createTrainView({ labels }) {
  const track = arc('tr-track'); setArc(track, 0, 1); const near = arc('tr-near'); const just = arc('tr-just'); const edge = arc('tr-edge'); const fill = arc('tr-fill');
  const head = svg('circle', { class: 'tr-head', r: 8, cx: BOX / 2, cy: BOX / 2 - R });
  const ring = svg('svg', { class: 'tr-ring', viewBox: `0 0 ${BOX} ${BOX}`, 'aria-hidden': 'true', focusable: 'false' }, track, near, just, edge, fill, head);
  const burst = h('span', { class: 'tr-burst', 'aria-hidden': 'true' }); burst.hidden = true;
  const combo = h('strong', { class: 'tr-combo', 'aria-hidden': 'true' }); combo.hidden = true; const shout = h('em', { class: 'tr-shout', 'aria-hidden': 'true' }); shout.hidden = true;
  const cueWord = h('span', {}); const cueKey = h('kbd', { class: 'key goal' }); const cue = h('p', { class: 'tr-cue' }, cueWord, cueKey);
  const dots = Array.from({ length: REPS }, () => h('i', { dataset: { v: '' } })); const dotRow = h('div', { class: 'tr-dots', 'aria-hidden': 'true' }, dots);
  const center = h('div', { class: 'tr-center' }, h('div', { class: 'tr-dial' }, ring, burst, combo, shout), dotRow, cue);
  const glow = h('div', { class: 'tr-glow', 'aria-hidden': 'true', dataset: { layer: '0' } });

  // Bas de l'écran : bilan de la série d'avant, puis la charge de la prochaine.
  const title = h('strong', { class: 'tr-title' }); const news = h('ul', { class: 'tr-news' }); const stats = h('div', { class: 'tr-stats' }); const ahead = h('div', { class: 'tr-next' }); const report = h('div', { class: 'tr-report' }, title, stats, ahead, news);
  const name = h('strong', {}); const machine = h('span', { class: 'tr-machine' }); const [prev, next] = [h('kbd', { class: 'key fine' }), h('kbd', { class: 'key fine' })];
  const loads = Array.from({ length: 3 }, () => { const value = h('strong', {}); const text = h('span', {}); const most = h('small', {}); return { el: h('li', {}, value, text, most), value, text, most }; });
  const dose = h('span', { class: 'tr-dose' }); const leaveKey = h('kbd', { class: 'key fine' });
  const pick = h('div', { class: 'tr-pick' }, h('div', { class: 'tr-what' }, name, machine), h('div', { class: 'tr-loads' }, prev, h('ul', { 'aria-label': SET_UI.choose }, loads.map((l) => l.el)), next), h('p', { class: 'tr-foot' }, dose, h('span', { class: 'fp-gesture' }, leaveKey, SET_UI.leave)));
  const panel = h('div', { class: 'tr-panel' }, report, pick); const heard = h('p', { class: 'fp-sr', role: 'status', 'aria-live': 'polite' });
  const el = h('section', { class: 'fp-train', 'aria-label': 'Série' }, glow, center, panel, heard); el.hidden = true;

  // Forces gagnées, en clair ; leurs barres sur cent sont au PC (ui/pc/apps/repute.js).
  const gained = ({ id, label, value, gain }) => h('div', { class: 'tr-stat', 'data-id': id, 'aria-label': fmt(SET_UI.gain, { name: label, value: comma(value) }) }, h('span', {}, label), h('strong', {}, `+${comma(gain, gain < 0.095 ? 2 : 1)}`));
  // Le chemin vers le prochain palier : ce qui était fait, ce que la série ajoute.
  function road(next) {
    if (!next) return []; const bar = h('i', { class: 'tr-bar' }, h('i', { class: 'tr-was' }), h('i', { class: 'tr-now' })); for (const [k, v] of [['--was', next.from], ['--now', next.to]]) bar.style.setProperty?.(k, `${Math.round(v * 1000) / 10}%`); return [h('span', {}, next.label), bar];
  }
  return {
    el,
    show(on) { setHidden(el, !on); if (!on) { burst.hidden = true; glow.dataset.layer = '0'; } },
    // L'anneau, ses points et sa consigne : là tant que le joueur est sur la machine.
    dial(on) { setHidden(center, !on); },
    // Trois charges, celle qui est choisie, la fatigue. info null : le panneau s'efface pendant la série.
    choose(info) {
      setHidden(pick, !info); setHidden(panel, !info && report.hidden); if (!info) return; const k = labels(); setText(name, info.name); setText(machine, info.machine); setText(dose, info.dose); dose.dataset.id = info.doseId; setText(prev, k.left); setText(next, k.right); setText(leaveKey, k.leave);
      info.loads.forEach((l, i) => { setText(loads[i].value, l.text); setText(loads[i].text, l.name); setText(loads[i].most, l.most > 0 ? fmt(SET_UI.most, { n: comma(l.most, l.most < 0.095 ? 2 : 1) }) : ''); loads[i].el.setAttribute('aria-current', String(l.id === info.load)); }); prev.dataset.off = String(info.load === info.loads[0].id); next.dataset.off = String(info.load === info.loads.at(-1).id);
    },
    // Anneau : { juste, presque } (fp/rhythm.js ringOf), at part remplie, cue 'hold' | 'release' | null, word (mot à dire ; '' : la touche seule).
    ring({ zone, at, cue: asked, word, hot }) {
      if (zone && ring.dataset.zone !== zone.key) { ring.dataset.zone = zone.key; setArc(near, ...zone.presque); setArc(just, ...zone.juste); setArc(edge, ...zone.juste); }
      setArc(fill, 0, at); const a = at * 2 * Math.PI; head.setAttribute('cx', (BOX / 2 + R * Math.sin(a)).toFixed(2)); head.setAttribute('cy', (BOX / 2 - R * Math.cos(a)).toFixed(2)); center.dataset.hot = String(Boolean(hot)); center.dataset.cue = asked ?? '';
      setText(cueWord, word); setHidden(cueWord, !word); setText(cueKey, labels().act); setHidden(cueKey, asked !== 'hold');
    },
    // Le rond change de place et de taille : { x, y } de -1 à 1, size.
    place({ x, y, size }) { for (const [k, v] of [['--x', x], ['--y', y], ['--size', size]]) center.style.setProperty?.(k, String(v)); },
    // Une répétition jugée : son point, l'éclat (double si la zone était étroite), l'enchaînement au milieu du rond, la lumière qui monte.
    beat({ index, verdict, layer, feat = false, streak = 0 }) {
      setHidden(combo, streak < 2); if (streak > 1) { setText(combo, `×${streak}`); flip(combo); } const word = streak === REPS ? SET_UI.shout.all : feat ? SET_UI.shout.tight : streak === REPS / 2 ? SET_UI.shout.half : ''; setHidden(shout, !word); if (word) { setText(shout, word); flip(shout); }
      burst.dataset.feat = String(feat); dots[index - 1].dataset.feat = String(feat);
      dots[index - 1].dataset.v = verdict; flip(dots[index - 1]); burst.dataset.v = verdict; burst.hidden = false; flip(burst); glow.dataset.layer = String(layer); setText(heard, fmt(SET_UI.heard, { verdict: SET_UI.verdict[verdict], n: index }));
    },
    clearDots() { for (const d of dots) { d.dataset.v = ''; delete d.dataset.turn; delete d.dataset.feat; } burst.hidden = true; combo.hidden = true; shout.hidden = true; },
    // Bilan : { title, stats: [{ id, label, value, gain }], next: { label, from, to } | null, news: [{ kind, text }] } ou null.
    result(r) { setHidden(report, !r); if (!r) return; setText(title, r.title); stats.replaceChildren(...r.stats.map(gained)); ahead.replaceChildren(...road(r.next)); setHidden(ahead, !r.next); news.replaceChildren(...r.news.map((n) => h('li', { 'data-kind': n.kind }, n.text))); flip(report); glow.dataset.layer = '0'; setText(heard, [r.title, ...r.stats.map((s) => `${s.label} plus ${comma(s.gain)}`), ...r.news.map((n) => n.text)].join('. ')); setHidden(panel, false); },
  };
}
