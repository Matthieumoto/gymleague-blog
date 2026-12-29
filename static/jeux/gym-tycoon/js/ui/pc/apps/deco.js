// Déco : la salle aux couleurs du joueur. Il choisit un pot de peinture (ou « d'origine »), puis ce qu'il peint : une machine, toutes les mêmes, un mur,
// un sol, un meuble. Les décorations se cachent et se remettent. Gratuit, sans effet sur le jeu ; toutes les commandes passent par Game.decor.
import { h } from '../../dom.js';
import { icon } from '../../../fp/icons.js';
import { btn, heading, note, pic, row, rows, segments, createPics } from '../pieces.js';
import { inkOn } from '../colors.js';
import { DEFS } from '../../../data/catalog.js';
import { PARTS, POTS, DECOR_UI as T } from '../../../data/decor.js';

const VIEWS = Object.freeze([{ id: 'objets', label: T.objects }, { id: 'salle', label: T.room }, { id: 'deco', label: T.deco }]);

export function createDeco({ game, say, machine }) {
  const image = createPics(machine); let view = 'objets'; let pot = POTS[0][0]; let part = 0; let sure = false; let redraw = () => {};
  const send = (result) => { sure = false; return say(result, 'decor'); };
  const dot = (color) => { const el = h('i', { class: 'pc-tint', 'data-none': color ? null : 'true' }); if (color) el.style.setProperty?.('--c', color); return el; };
  const dots = (colors) => h('span', { class: 'pc-tints', 'aria-hidden': 'true' }, colors.map(dot));

  // Les pots : choisir ne change rien à la partie ; l'écran se met à jour sur place, sans perdre le focus.
  function shelf() {
    const swatch = ([color, label]) => { const b = h('button', { type: 'button', class: 'pc-swatch', 'data-key': `pot:${color}`, 'aria-label': label, title: label, onclick: () => pick(color) }); b.style.setProperty?.('--c', color); return [color, b]; }; const list = POTS.map(swatch);
    const free = h('input', { type: 'color', 'aria-label': T.free, 'data-key': 'pot:free', oninput: () => pick(free.value) }); const own = h('label', { class: 'pc-swatch pc-swatch-free', title: T.free }, icon('plus'), free);
    const none = h('button', { type: 'button', class: 'quiet sm', 'data-key': 'pot:none', onclick: () => pick(null) }, T.origin);
    const paint = () => { const known = list.some(([c]) => c === pot); for (const [c, b] of list) b.setAttribute('aria-pressed', String(c === pot)); none.setAttribute('aria-pressed', String(pot === null)); const mine = pot !== null && !known;
      own.dataset.on = String(mine); own.style.setProperty?.('--c', mine ? pot : 'transparent'); own.style.color = mine ? inkOn(pot) : ''; if (pot) free.value = pot; };
    const pick = (color) => { pot = color; paint(); }; paint();
    return h('div', { class: 'pc-field', role: 'group', 'aria-label': T.color }, h('span', {}, T.color), h('div', { class: 'pc-swatches' }, list.map(([, b]) => b), own, none));
  }
  const partChoice = () => h('div', { class: 'pc-field', role: 'group', 'aria-label': T.part }, h('span', {}, T.part), h('div', { class: 'pc-looks' }, PARTS.map((p) => h('button', { type: 'button', class: 'pc-look', 'data-key': `part:${p.id}`, 'aria-pressed': String(p.id === part), onclick: () => { part = p.id; redraw(); } }, h('span', {}, p.name)))));

  function objects() {
    const items = game.state.items.filter((i) => !i.stored); if (!items.length) return [note(T.empty)]; const total = {}; const seen = {}; for (const i of items) total[i.def] = (total[i.def] ?? 0) + 1;
    return [shelf(), partChoice(), rows(items.map((i) => {
      const many = total[i.def] > 1; const n = seen[i.def] = (seen[i.def] ?? 0) + 1; const name = many ? `${DEFS[i.def].name} ${n}` : DEFS[i.def].name;
      return row({ lead: pic(image(i.id, i.def)), title: name }, dots(game.decor.tints(i.id)), btn(T.paint, () => send(game.decor.tint(i.id, part, pot)), { key: `tint:${i.id}`, aria: `${T.paint} : ${name}` }),
        many && n === 1 ? btn(T.all, () => send(game.decor.tint(i.id, part, pot, { like: true })), { key: `like:${i.def}`, aria: `${T.paint} : ${DEFS[i.def].name}, ${T.all}` }) : null);
    }))];
  }
  const room = (v) => [shelf(), rows(v.zones.map((z) => row({ title: z.name }, dots([z.color]), btn(T.paint, () => send(game.decor.zone(z.id, pot)), { key: `zone:${z.id}`, aria: `${T.paint} : ${z.name}` })))), note(T.club)];
  const deco = (v) => [rows(v.deco.map((d) => row({ title: d.name, sub: d.hidden ? T.hidden : null }, btn(d.hidden ? T.show : T.hide, () => send(game.decor.hide(d.id, !d.hidden)), { key: `hide:${d.id}`, aria: `${d.hidden ? T.show : T.hide} : ${d.name}` })))), note(T.stock)];

  return {
    draw() {
      const v = game.decor.view(); const body = h('div', { class: 'pc-deco' });
      redraw = () => { const at = body.ownerDocument?.activeElement?.getAttribute?.('data-key') ?? null; body.replaceChildren(...content()); if (at) body.querySelector(`[data-key="${at}"]`)?.focus(); };
      const content = () => [segments({ label: T.title, items: VIEWS, selected: view, onSelect: (id) => { view = id; sure = false; redraw(); body.querySelector(`[data-key="seg:${id}"]`)?.focus(); } }), ...(view === 'objets' ? objects() : view === 'salle' ? room(v) : deco(v)),
        ...(v.changed ? [heading(T.reset), btn(sure ? T.sure : T.resetAll, () => { if (sure) send(game.decor.reset()); else { sure = true; redraw(); } }, { key: 'reset' })] : [])];
      body.append(...content()); return [body];
    },
    closed() { sure = false; },
  };
}
