// Catalogue : une boutique. Une carte par offre avec l'image de la machine, ce qu'elle apporte, son emprise au sol et son prix.
// L'état de chaque carte vient de ui/pc/shop.js ; l'achat passe par Game.buy. L'ordre est fixé à l'ouverture de la fenêtre.
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { DEFS } from '../../../data/catalog.js';
import { eurText } from '../../../fp/status.js';
import { spokenAmount } from '../../../fp/amounts.js';
import { btn, empty, note, segments, createPics } from '../pieces.js';
import { floorPlan } from '../icons.js';
import { shelf, shelves } from '../shop.js';
import { boughtText } from '../notify.js';

export const BOUGHT_MS = 900;           // « Acheté » reste affiché sur le bouton

export function createCatalog({ game, say, rid, machine, redraw, announce, timers }) {
  const image = createPics(machine); let shelfId = 'all'; let order = null; let fresh = null; let timer = null; let sought = null; let jump = false; let where = '';      // where : où attend ce qui vient d'être acheté
  function buy(v) {
    if (!say(game.buy(v.id, rid()), 'buy', { before: (r) => { if (r.ok) { fresh = v.id; where = boughtText(v.id); } } }).ok) return;
    if (v.priceCents) announce(`${v.name} : acheté, ${spokenAmount(-v.priceCents)}.`, { paid: true }); else announce(`${v.name} : reçu.`);
    timers.clearTimeout(timer); timer = timers.setTimeout(() => { fresh = null; timer = null; redraw(); }, BOUGHT_MS);
  }
  function foot(v, solo) {
    if (fresh === v.id) return btn('Acheté', null, { kind: 'solid', key: `buy:${v.id}`, busy: true });
    if (v.state === 'buy') return btn(v.priceCents ? 'Acheter' : 'Recevoir', () => buy(v), { kind: v.wanted && solo ? 'goal-btn' : 'solid', key: `buy:${v.id}`, aria: `${v.priceCents ? 'Acheter' : 'Recevoir'}, ${v.spoken}` });
    if (v.state === 'short') { const el = h('p', { class: 'pc-short' }, h('span', {}, `Il manque ${eurText(v.missing)}`)); el.style.setProperty?.('--share', `${(v.share * 100).toFixed(1)}%`); return el; }
    return h('p', { class: 'pc-done' }, v.state === 'done' ? icon('check') : null, h('span', {}, v.reason));
  }
  const card = (v, solo) => h('li', { class: 'pc-card', 'data-offer': v.id, 'data-state': v.state, 'data-sought': String(v.id === sought), 'data-wanted': String(v.wanted && v.state === 'buy') },
    h('div', { class: 'pc-pic' }, image(v.id, v.def), v.tag ? h('span', { class: 'pc-tag' }, v.tag) : null, floorPlan(v.defs.map((d) => DEFS[d]))),
    h('div', { class: 'pc-card-text' }, h('h3', {}, v.name), v.gain ? h('p', {}, v.gain) : null, v.note ? h('p', { class: 'pc-card-note' }, v.note) : null),
    h('div', { class: 'pc-card-line' }, h('strong', { class: 'pc-price' }, v.priceCents ? eurText(v.priceCents) : 'Gratuit'), h('span', { class: 'pc-size' }, v.size)), foot(v, solo));

  return {
    // Une offre à montrer d'abord (écran Avis, « Voir »).
    show(id) { sought = id; jump = true; shelfId = 'all'; order = [id, ...(order ?? []).filter((x) => x !== id)]; }, rewind() { const was = jump; jump = false; return was; },
    tools: () => segments({ label: 'Rayons', items: shelves(), selected: shelfId, onSelect: (id) => { shelfId = id; redraw(); } }),
    draw() {
      const all = shelf(game.state, { objective: game.objective(), order }); order = all.map((v) => v.id);
      if (!all.length) return [empty('catalog', 'Aucune offre pour l’instant.')];
      // Une seule offre demandée : son bouton est orange. Plusieurs au choix (les lots) : le contour suffit.
      const solo = all.filter((v) => v.wanted).length === 1; const shown = all.filter(shelves().find((s) => s.id === shelfId).has);
      if (!shown.length) return [empty('catalog', 'Rien dans ce rayon pour l’instant.')];
      return [where ? h('p', { class: 'pc-note pc-where' }, icon('box'), h('span', {}, where)) : null, h('ul', { class: 'pc-shop', role: 'list' }, shown.map((v) => card(v, solo))), game.state.flags.catalogOpen ? null : note('Le reste du catalogue s’ouvre avec tes missions.')].filter(Boolean);
    },
    closed() { order = null; sought = null; fresh = null; where = ''; timers.clearTimeout(timer); timer = null; },
  };
}
