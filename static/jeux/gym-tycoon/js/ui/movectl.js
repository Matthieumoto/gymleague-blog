// Prendre en main sans passer par le PC : la machine visée si elle est libre, un carton de la réserve, ou le banc du chariot. La suite est la pose
// ordinaire (ui/placectl.js). Dit aussi, une fois, où un article neuf attend. Aucune règle : game.moveBlock et game.interactAt décident.
import { PARCEL_TEXT, fmt } from '../data/texts.js';

const NOTHING = Object.freeze({ ok: false, message: PARCEL_TEXT.aim });
export const whereOf = (parcel) => (parcel.slot.pile ? PARCEL_TEXT.pile : PARCEL_TEXT.rack);

// fp : fpview.js ; place : placectl.js ; tell : tell.js ; start(machine), stop() : la pose, dans app.js ; brought(uid) : ce carton vient d'une livraison.
export function createMoveControl({ game, fp, hud, tell, place, start, stop, brought = () => false }) {
  const lift = (machine) => { tell({ ok: true }, 'pickUp'); start(machine); };      // un choc sourd, comme ranger
  let known = new Set(game.parcels().map((p) => p.uid));
  // Machine posée : prise tout de suite, ou la raison d'attendre. Renvoie vrai si elle est en main.
  function take(id) {
    const block = game.moveBlock(id); if (block) { hud.nudgePrompt(); tell({ ok: false, ...block }, 'move'); return false; }
    const it = game.state.items.find((i) => i.id === id); lift({ itemId: id, def: it.def, rot: it.rot }); return true;
  }
  return {
    take,
    // Touche de déplacement : prend ce qui est visé ; machine déjà en main, elle retourne où elle était.
    key() {
      if (place.active) { stop(); return; }
      const t = fp.aim(); if (t?.kind === 'item') { take(t.id); return; }
      const r = t?.kind === 'parcel' || t?.kind === 'stored' ? fp.interact()?.result : null; if (r?.take) lift(r.take); else tell(r ?? NOTHING, 'move');
    },
    // Une image. free : le joueur est aux commandes, les mains vides. Un article arrivé depuis (achat, livraison du matin, machine rangée) : une ligne.
    frame(free) {
      const list = game.parcels(); if (!free || (list.length === known.size && list.every((p) => known.has(p.uid)))) return;
      const fresh = list.filter((p) => !known.has(p.uid)); known = new Set(list.map((p) => p.uid)); if (!fresh.length) return;
      const parcels = fresh.filter((p) => brought(p.uid)); if (parcels.length) { hud.flash(parcels.length > 1 ? fmt(PARCEL_TEXT.landedMany, { n: parcels.length }) : fmt(PARCEL_TEXT.landed, { nom: parcels[0].name, ou: whereOf(parcels[0]) })); return; }
      hud.flash(fresh.length > 1 ? fmt(PARCEL_TEXT.many, { n: fresh.length }) : fmt(PARCEL_TEXT.one, { nom: fresh[0].name, ou: whereOf(fresh[0]) }));
    },
  };
}
