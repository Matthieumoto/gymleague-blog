// La réputation à l'écran, sous la caisse : le niveau, une barre, et ce que donne le prochain. Un point gagné saute à côté ; un niveau gagné se fête
// au-dessus du réticule, avec son cadeau. Dessous, une ligne pour le corps quand une machine est libre : avec la mission, trois buts au plus.
// Vue seule, construite avec h() ; ui/reputectl.js décide du moment. Styles : js/fp/train.css.
import { h, svg } from '../ui/dom.js';
import { REP_UI } from '../data/train-text.js';
import { fmt } from '../data/texts.js';

export const GAIN_MS = 1900; export const MERGE_MS = 1400;
const MOST = 5;                       // cadeaux montrés d'un coup au retour d'une partie d'avant
const setText = (el, v) => { const t = String(v ?? ''); if (el.textContent !== t) el.textContent = t; };
const setHidden = (el, off) => { if (el.hidden !== off) el.hidden = off; };
const path = (d) => svg('path', { d });
// Signes pleins, grille de 24 : ce que le quartier apporte.
const SIGNS = Object.freeze({
  etoile: ['M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z'],
  prenom: ['M3.5 17.6 14.9 6.2l3 3L6.5 20.6l-3.7.7zM16.2 4.9l1.5-1.5a1.6 1.6 0 0 1 2.3 0l.7.7c.6.6.6 1.6 0 2.3l-1.5 1.5z'],
  lampe: ['M8.2 3h7.6l3.4 9.4H4.8zM10.9 13.6h2.2v4.9h2.6a1.2 1.2 0 0 1 0 2.4H8.3a1.2 1.2 0 0 1 0-2.4h2.6z'],
  plante: ['M7.2 15h9.6l-1.2 6.2H8.4zM11.3 13.8C10.9 9 8.4 6.4 4 6c.2 4.6 2.7 7.4 7.3 7.8zM12.7 13.8c0-5.4 2.5-9.3 7.3-10.6.4 5.5-2.1 9.4-7.3 10.6z'],
  decor: ['M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 18V6A1.5 1.5 0 0 1 4 4.5M5.2 16.8h13.6l-4.3-6-3.2 4.2-2-2.3z'],
  machine: ['M4.2 8.3h15.6v10.2a2 2 0 0 1-2 2H6.2a2 2 0 0 1-2-2zM3.3 3.5h17.4c.7 0 1.3.6 1.3 1.3v1.4c0 .7-.6 1.3-1.3 1.3H3.3C2.6 7.5 2 6.9 2 6.2V4.8c0-.7.6-1.3 1.3-1.3'],
});
export const giftSign = (kind) => svg('svg', { class: 'ic', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false', fill: 'currentColor', 'fill-rule': 'evenodd' }, (SIGNS[kind] ?? SIGNS.decor).map(path));

export function createReputeView({ timers = globalThis } = {}) {
  const level = h('strong', { class: 'rp-level' }); const bar = h('i', { class: 'rp-bar', 'aria-hidden': 'true' }, h('i', {})); const next = h('span', { class: 'rp-next' }); const sign = h('span', { class: 'rp-sign', 'aria-hidden': 'true' }, giftSign('etoile'));
  const pill = h('div', { class: 'fp-repute' }, sign, h('span', { class: 'fp-sr' }, `${REP_UI.name}\u00a0:`), level, bar, next); const gain = h('span', { class: 'rp-gain', 'aria-hidden': 'true' }); gain.hidden = true;
  const bodyText = h('span', {}); const body = h('div', { class: 'fp-repute rp-body' }, h('i', { class: 'rp-dots', 'aria-hidden': 'true' }, h('i', {}), h('i', {}), h('i', {})), bodyText); body.hidden = true;
  const row = h('div', { class: 'rp-row' }, gain, pill); row.hidden = true; const el = h('div', { class: 'rp-stack' }, row, body); el.hidden = true; const settle = () => setHidden(el, row.hidden && body.hidden);
  const [kicker, name, text, list] = [h('p', { class: 'rp-kicker' }), h('h2', {}), h('p', { class: 'rp-text' }), h('ul', {})]; const badge = h('span', { class: 'rp-badge', 'aria-hidden': 'true' }); const banner = h('section', { class: 'fp-level', role: 'status' }, badge, h('div', {}, kicker, name, text, list)); banner.hidden = true;
  let shown = 0; let gainTimer = null; let at = -Infinity; let bannerTimer = null;
  return {
    el, banner,
    // { level, share, next: { title } } (Game.reputation) ; null : rien à montrer.
    set(r) { setHidden(row, !r); settle(); if (!r) return; setText(level, r.level); const w = `${Math.round(r.share * 1000) / 10}%`; if (pill.dataset.share !== w) { pill.dataset.share = w; pill.style.setProperty?.('--share', w); } setText(next, r.next?.title ?? ''); setHidden(next, !r.next); },
    // left : séries à plein effet qui restent (0 à 3) ; text null : la ligne s'efface.
    setBody(info) { setHidden(body, !info); settle(); if (!info) return; setText(bodyText, info.text); body.dataset.left = String(info.left); },
    // Points gagnés : regroupés s'ils se suivent de près.
    gained(n, now) {
      shown = now - at < MERGE_MS ? shown + n : n; at = now; setText(gain, fmt(REP_UI.gain, { n: shown })); gain.hidden = false; gain.dataset.turn = gain.dataset.turn === 'a' ? 'b' : 'a'; pill.dataset.turn = gain.dataset.turn; timers.clearTimeout(gainTimer); gainTimer = timers.setTimeout(() => { gain.hidden = true; }, GAIN_MS);
    },
    // Un niveau gagné, ou plusieurs cadeaux d'un coup : { level, title, text, kind, gifts }.
    celebrate({ level: n, title, text: line, kind, gifts = [] }, ms, onEnd) {
      setText(kicker, fmt(REP_UI.level, { n })); setText(name, title); setText(text, line); setHidden(text, !line); badge.replaceChildren(giftSign(kind)); const more = gifts.length - MOST;
      list.replaceChildren(...gifts.slice(0, MOST).map((g) => h('li', {}, giftSign(g.kind), h('span', {}, g.name || g.title))), ...(more > 0 ? [h('li', {}, fmt(REP_UI.more, { n: more }))] : [])); setHidden(list, !gifts.length); banner.hidden = false;
      timers.clearTimeout(bannerTimer); bannerTimer = timers.setTimeout(() => { bannerTimer = null; banner.hidden = true; onEnd?.(); }, ms);
    },
    dispose() { timers.clearTimeout(gainTimer); timers.clearTimeout(bannerTimer); },
  };
}
