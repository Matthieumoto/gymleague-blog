// Meuble la salle du labo : machines du catalogue avec leurs charges, accueil, bureau, vestiaire, coin en travaux. Les petites
// pièces partent dans les lots de dessin ; les ombres au sol de tous les meubles tiennent dans une seule image.
import * as THREE from 'three';
import { makeContact } from '../ui/contact.js';
import { createRig } from '../ui/rigs.js';
import { FURNITURE, MACHINES, PLACES, RAW_Y, ROOM } from './plan.js';
import { plyoBox, sheet, oldPlates, oldBench } from './objects.js';
import { P } from './shapes.js';

const FLOOR_PIXELS = Object.freeze({ bas: 90, moyen: 130, haut: 170 });     // pixels par mètre de l'ombre au sol
const QUARTER = Math.PI / 2;
const SCREEN = Object.freeze({ treadmill: [['tapis']], bike_upright: [['velo']], kiosk: [['borne']], till: [['caisse', 'ecran'], ['client', 'ecran_client']], terminal: [['terminal']], computer: [['ordinateur']], phone: [['telephone']] });
export const HANDS_KG = Object.freeze([16, 24]);      // kettlebells que des gens tiennent : absentes de l'étagère

export function furnish({ renderer, pbr, assets, batch, screens, quality }) {
  const group = new THREE.Group(); group.name = 'meubles'; const holder = new THREE.Group(); holder.name = 'machines'; group.add(holder); const stations = new Map(); const lit = new Map();

  function put({ id, model, x, z, rot, y = 0 }, object = assets.create(model)) {
    if (!object) return null; object.position.copy(P(x, z, y)); object.rotation.y = rot * QUARTER; holder.add(object);
    for (const [kind, node] of SCREEN[model] ?? []) { const s = screens.attach(object, kind, node); if (s) lit.set(`${id}:${kind}`, s); }
    return object;
  }
  for (const m of MACHINES) {
    const object = put(m); if (!object) continue; const rig = createRig(object, m.model, { pbr }); stations.set(m.id, Object.freeze({ id: m.id, group: object, defId: m.model, rig }));
    if (m.model === 'dumbbell_rack') assets.stockRack(object); if (m.model === 'kettlebell_rack') assets.stockKettlebells(object, (slot) => !HANDS_KG.includes(slot.kg));
  }
  const rigs = new Map(); for (const f of FURNITURE) { const object = put(f); if (object) rigs.set(f.id, createRig(object, f.model)); }
  rigs.get('fauteuil')?.set('assise', 0.5); rigs.get('casiers')?.set('porte_03', 0.32);      // un casier entrouvert, un fauteuil tourné : la salle sert
  const bar = assets.createBarbell(PLACES.bar.kgs); if (bar) { bar.position.copy(P(PLACES.bar.x, PLACES.bar.z, bar.position.y)); holder.add(bar); }
  const box = plyoBox(pbr); box.position.copy(P(PLACES.box.x, PLACES.box.z)); box.rotation.y = 0.12; holder.add(box);

  // Ombre au sol de tout ce qui est posé, prise par-dessous avant que les lots ne prennent la main sur le dessin.
  holder.updateMatrixWorld(true); const area = { box: new THREE.Box3(P(0, ROOM.d, 0), P(ROOM.w, 0, ROOM.h)), size: FLOOR_PIXELS[quality] ?? FLOOR_PIXELS.moyen }; const contact = makeContact(renderer, holder, { area }); const shade = contact.create(); group.add(shade);
  const raw = new THREE.Group(); raw.name = 'travaux'; raw.position.y = RAW_Y; const { sheet: cover, old } = PLACES; const place = (o, x, z, turn = 0) => { o.position.copy(P(x, z)); o.rotation.y = turn; raw.add(o); };
  place(sheet(pbr), cover.x, cover.z, 0.12); place(oldPlates(pbr), old.plates.x, old.plates.z); place(oldBench(pbr), old.bench.x, old.bench.z, 0.06); raw.updateMatrixWorld(true);
  const corner = { box: new THREE.Box3(P(0, 2, 0), P(2, 0, 2)), size: 170 }; raw.position.y = 0; const dust = makeContact(renderer, raw, { area: corner }); raw.position.y = RAW_Y; raw.add(dust.create()); group.add(raw);
  group.updateMatrixWorld(true); for (const o of [...holder.children, ...raw.children.filter((c) => c.name !== 'ombre-contact')]) batch.add(o);

  return { group, stations, rigs, screens: lit, contactBytes: contact.memory + dust.memory,
    setHour(h) { rigs.get('horloge')?.setClock(h); lit.get('ordinateur:ordinateur')?.set({ hour: h }); lit.get('telephone:telephone')?.set({ hour: h }); },
    dispose() { for (const o of [...holder.children, ...raw.children]) batch.remove(o); contact.dispose(); dust.dispose(); for (const s of stations.values()) s.rig.dispose(); } };
}
