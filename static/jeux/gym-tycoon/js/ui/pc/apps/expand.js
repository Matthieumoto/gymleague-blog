// Agrandir : le plan de la salle vu de dessus, et les parcelles à acheter. Tout vient de Game.grounds() ; l'achat passe par Game.buyParcel.
import { svg } from '../../dom.js';
import { btn, empty, note, row, rows } from '../pieces.js';
import { eurText } from '../../../fp/status.js';
import { ROOM } from '../../../sim/plan.js';
import { TERRAIN_TEXT, WALL_TEXT, areaOf } from '../../../data/terrain.js';
import { fmt } from '../../../data/texts.js';

const SCALE = 6; const PAD = 6;      // unités de dessin par mètre, marge
const INK = '#1d1d1f'; const LOOK = Object.freeze({ mine: { fill: '#2457c5' }, ready: { fill: '#dfe8fb', stroke: '#2457c5' }, far: { fill: '#f2f2f5', stroke: '#c3c6cc' } });
const look = (l) => (l.owned ? 'mine' : l.ready ? 'ready' : 'far');

// Plan : la rue en bas, comme on entre dans la salle.
function groundPlan(lots) {
  const all = [{ id: 'base', x0: 0, x1: ROOM.w, z0: 0, z1: ROOM.d, owned: true }, ...lots]; const w = Math.max(...all.map((l) => l.x1)) * SCALE; const d = Math.max(...all.map((l) => l.z1)) * SCALE;
  const el = svg('svg', { class: 'pc-ground', viewBox: `${-PAD} ${-PAD} ${w + PAD * 2} ${d + PAD * 2 + 12}`, role: 'img', 'aria-label': `Plan : ${lots.filter((l) => l.owned).length} parcelle(s) achetée(s) sur ${lots.length}` });
  const word = (x, y, text, fill) => { const t = svg('text', { x, y, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 600, fill }); t.textContent = text; return t; };
  for (const [i, l] of all.entries()) {
    const kind = look(l); const x = l.x0 * SCALE; const y = d - l.z1 * SCALE; const [lw, ld] = [(l.x1 - l.x0) * SCALE, (l.z1 - l.z0) * SCALE];
    el.append(svg('rect', { x: x + 1, y: y + 1, width: lw - 2, height: ld - 2, rx: 3, 'stroke-width': 1.5, ...(kind === 'mine' ? {} : { 'stroke-dasharray': '4 3' }), ...LOOK[kind] }), word(x + lw / 2, y + ld / 2 + 3, i ? String(i) : 'Ta salle', kind === 'mine' ? '#fff' : INK));
  }
  el.append(word(w / 2, d + 13, 'La rue', '#6e6e73')); return el;
}

export function createExpand({ game, say, rid, redraw, build = null }) {
  return {
    draw() {
      const { open, offer, lots } = game.grounds(); if (!open && !lots.some((l) => l.owned)) return [empty('expand', TERRAIN_TEXT.closed)];
      const missing = offer ? Math.max(0, offer.priceCents - game.state.cashCents) : 0; const price = offer ? eurText(offer.priceCents) : '';
      const text = !offer ? TERRAIN_TEXT.all : !open ? TERRAIN_TEXT.wait : missing ? `La prochaine parcelle coûte ${price}. Il te manque ${eurText(missing)}.` : `La prochaine parcelle coûte ${price}, quelle que soit celle que tu choisis.`;
      const tools = build && game.walls.open() ? [btn(WALL_TEXT.start, () => build(), { kind: 'goal-btn', big: true, key: 'walls' }), note(WALL_TEXT.about)] : [];
      const rooms = game.walls.rooms().filter((r) => r.kind !== 'empty'); if (rooms.length) tools.push(note(`Tes pièces : ${rooms.map((r) => `${r.name} (${r.area} m²)`).join(', ')}.`));
      return [...tools, groundPlan(lots), note(text), rows(lots.map((l, i) => row({ title: `${i + 1}. ${l.name}`, sub: l.owned ? 'À toi.' : l.ready ? fmt(TERRAIN_TEXT.more, { m2: areaOf(l) }) : TERRAIN_TEXT.far },
        l.ready && open && !missing ? btn('Acheter', () => { say(game.buyParcel(l.id, rid()), 'parcel'); redraw(); }, { kind: 'solid', key: `lot:${l.id}`, aria: `Acheter ${l.name}, ${price}` }) : null)))];
    },
  };
}
