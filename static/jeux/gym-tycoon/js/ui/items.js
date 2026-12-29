// Machines du jeu à l'écran : un modèle réaliste par objet de la partie (assets.js), ses pièces mobiles (rigs.js), ses charges et son
// écran, dessinés par les lots. Un modèle absent, ou pas encore arrivé, laisse sa place à la machine en formes simples (machines.js).
// Aucune règle : tout vient de state.items, à chaque image. Pose ou déplacement : la machine s'imprime du bas vers le haut.
import * as THREE from 'three';
import { DEFS, isDemo } from '../data/catalog.js';
import { modelRot, nudge } from '../data/facing.js';
import { ITEM_HEIGHT, DEFAULT_ITEM_HEIGHT } from '../data/hotspots.js';
import { footprint } from '../sim/geometry.js';
import { mainCabin } from '../sim/cabins.js';
import { nearestHit, rayBox } from '../fp/pick.js';
import { sidesOf } from '../fp/boarding.js';
import { modelsFor } from './assets-start.js';
import { buildMachine, startBuild } from './machines.js';
import { CUT } from './batch-cut.js';
import { shownDirt } from './dirt-items.js';
import { createRig } from './rigs.js';
import { colorsOf, paintSimple } from './tints.js';
import { tintsOf } from '../sim/decor.js';
import { createItemSigns } from './item-signs.js';
import { P } from './materials.js';
import { MOVE_OF } from './people-machines.js';
import { LATE_MOVES } from './people-data.js';

const QUARTER = Math.PI / 2;
const BUILD_SEC = 1.9;               // durée de la fabrication
const DOOR_EASE = 5;                 // 1/s : porte de casier, de cabine
const CABIN_PARTS = Object.freeze(['porte', 'abattant']); const CABIN_LINGER = 1;      // cabine WC ; s : la cuvette propre se voit un instant avant que la porte se referme
const NO_LED = Object.freeze(['carry_lane', 'lockers', 'wc', 'water_fountain', 'wait_bench', 'bin', 'wall_mirror', 'shower', 'plant', 'vending']);      // ni libre ni occupé
const NO_SHADE = Object.freeze(['carry_lane']);                     // un tapis au ras du sol n'a pas d'ombre de contact
const RETRY = Object.freeze({ first: 10, most: 160 });              // s avant de redemander un fichier manquant ; le délai double à chaque échec
const SCREEN = Object.freeze({ treadmill: 'tapis', bike_upright: 'velo' });

// Fabrication d'une machine dessinée par les lots : la coupe monte, puis la machine est entière et reprend son ombre.
function createPrint(batch, root, height) {
  const alone = []; root.traverse((o) => { if (o.isMesh && !(o.layers.mask === 0)) alone.push(o); }); let t = 0;      // bande du tapis, chiffres gravés : hors des lots
  const step = (dt) => {
    t = Math.min(1, t + dt / BUILD_SEC); const y = (1 - (1 - t) ** 2) * (height + CUT.band); batch.cut(root, t < 1 ? y : null);
    for (const o of alone) { o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); o.visible = t >= 1 || y > o.geometry.boundingBox.max.y + root.position.y; }
  };
  step(0);
  return { update: step, get done() { return t >= 1; }, stop() { t = 1; step(0); } };
}

// tools : { stage, floor } (stage.js, floor-shade.js) ; stored : place d'un objet rangé { x, z, y, scale }, ou null s'il ne se voit pas ;
// onChange() : une machine est arrivée, partie ou a bougé ; dirtOf(objet) : saleté à montrer, de 0 à 1 (dirtview.js) ; plan : murs et meubles à contourner pour s'installer sur une machine.
export function createItems(world, { stage, floor, storedAt = () => null, onChange = () => {}, plan = null, dirtOf = shownDirt }) {
  const { assets, batch, screens, pbr } = stage; const group = new THREE.Group(); group.name = 'machines'; world.add(group); const signs = createItemSigns(world);
  const all = new Map(); const wanted = new Set(); const failed = new Map(); let clock = 0; const prints = new Set(); let primed = false; let signature = ''; let held = null; const cabin = { open: false, for: 0, id: null }; const extra = []; const lying = () => extra.filter((x) => x.shown?.() ?? true);      // meubles fixes, sans ceux que le joueur a enlevés

  // Demande les fichiers d'une machine, une fois : dès l'achat, donc bien avant la pose. L'ombre de contact se fait à leur arrivée. Un fichier
  // manquant est redemandé plus tard : une coupure de réseau ne laisse pas la machine en formes simples toute la partie.
  function want(def) {
    if (wanted.has(def) || (failed.get(def)?.at ?? 0) > clock) return; wanted.add(def); if (LATE_MOVES.includes(MOVE_OF[def])) stage.people3d?.people.loadLate?.(); const ready = () => { const o = NO_SHADE.includes(def) ? null : assets.create(def); if (o) floor.imprint(def, o); signature = ''; };
    if (modelsFor(def).every((m) => assets.has(m))) { ready(); return; }
    Promise.all(modelsFor(def).map((m) => assets.load(m))).then(() => {
      if (modelsFor(def).every((m) => assets.has(m))) { failed.delete(def); ready(); return; }
      const wait = Math.min(RETRY.most, (failed.get(def)?.wait ?? RETRY.first / 2) * 2); failed.set(def, { at: clock + wait, wait }); wanted.delete(def); if (assets.has(def)) ready();
    });
  }

  function build(it) {
    const real = assets.create(it.def); const root = real ?? buildMachine(it.def); root.userData.itemId = it.id;
    const e = { it, def: DEFS[it.def], root, real: Boolean(real), rig: null, screen: null, bar: null, doors: [0, 0, 0, 0], height: root.userData.height ?? DEFAULT_ITEM_HEIGHT, sig: null, print: null, swapped: false, sides: undefined, station: null };
    if (real) {
      e.rig = createRig(root, it.def, { pbr }); if (it.def === 'bench') e.bar = root.getObjectByName('barre');
      if (it.def === 'dumbbell_rack') assets.stockRack(root); if (it.def === 'kettlebell_rack') assets.stockKettlebells(root);
      if (Object.hasOwn(SCREEN, it.def)) e.screen = screens.attach(root, SCREEN[it.def]);
    } else root.traverse((o) => { if (o.isMesh) { o.castShadow = it.def !== 'carry_lane'; o.receiveShadow = true; } });
    e.station = Object.freeze({ group: root, defId: it.def, rig: e.rig, screen: e.screen, get sides() { return e.sides; } });
    return e;
  }
  function drop(e) {
    stopPrint(e); batch.remove(e.root); e.screen?.release(); e.rig?.dispose(); if (e.it.def === 'dumbbell_rack') assets.clearStock(e.root); group.remove(e.root);
    if (!e.real) e.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  function stopPrint(e) { if (!e.print) return; e.print.stop?.(); prints.delete(e.print); e.print = null; }

  // Place d'un objet dans la salle, ou à la réserve ; null : rangé hors de la vue. rot : sens du modèle (data/facing.js).
  const placeOf = (it) => (it.stored ? storedAt(it) : { x: it.x, z: it.z, y: 0, scale: 1, rot: modelRot(it) });
  // Pose l'objet à sa place, avec la fabrication si le joueur vient de l'y mettre. Renvoie vrai si quelque chose a changé.
  function put(e, it) {
    const pos = placeOf(it); const sig = pos ? `${it.stored ? 'r' : ''}${pos.x},${pos.z},${pos.rot ?? 0},${pos.scale}` : 'cache'; const { root } = e;
    if (e.bar) e.bar.visible = !it.stored && it.serviceable !== false;      // le kit de remise en service, c'est la barre et ses disques
    if (sig === e.sig) return false;
    const fresh = primed && !it.stored && !e.swapped; e.sig = sig; e.swapped = false; root.visible = Boolean(pos);
    if (pos) { const n = nudge(it.def); root.rotation.y = (pos.rot ?? 0) * QUARTER; root.position.set(n.x, 0, n.z).applyEuler(root.rotation).add(P(pos.x, pos.z, pos.y)); root.scale.setScalar(pos.scale); }
    root.updateMatrixWorld(true); if (!batch.has(root)) { group.add(root); batch.add(root); }
    stopPrint(e); if (fresh) { e.print = e.real ? createPrint(batch, root, e.height) : startBuild(root); prints.add(e.print); }
    return true;
  }
  // Les fichiers sont arrivés : le vrai modèle remplace la forme simple. Une fabrication en cours reprend avec lui.
  function upgrade(e, it) {
    const printing = Boolean(e.print) && prints.has(e.print); drop(e); const next = build(it); next.swapped = !printing; return next;
  }

  // Portes des casiers : ouverte pendant que son client se change.
  function doors(e, it, visitors, dt) {
    if (!e.rig || it.def !== 'lockers') return;
    for (let i = 0; i < e.doors.length; i += 1) {
      const to = visitors[it.slots?.[i]]?.state === 'dressing' ? 1 : 0; if (Math.abs(to - e.doors[i]) < 1e-3) continue;
      e.doors[i] += (to - e.doors[i]) * Math.min(1, dt * DOOR_EASE); e.rig.set(`porte_0${i + 1}`, e.doors[i]);
    }
  }
  // Cabine WC : celle dont on nettoie la cuvette s'ouvre, pas les autres.
  function cabinDoor(e, it, dt) {
    if (!e.rig || it.def !== 'wc') return; const to = it.id === cabin.id && (cabin.open || cabin.for > 0) ? 1 : 0; const [door] = e.doors; if (Math.abs(to - door) < 1e-3) return;
    e.doors[0] = door + (to - door) * Math.min(1, dt * DOOR_EASE); for (const part of CABIN_PARTS) e.rig.set(part, e.doors[0]);
  }
  // Couleurs du joueur : reposées quand elles changent, ou quand le vrai modèle vient de remplacer la forme simple.
  function dye(e, tints) { const key = tints.join(); if (key === (e.tint ?? ',')) return false; e.tint = key; if (e.real) batch.recolor(e.root, colorsOf(tints, e.it.def)); else paintSimple(e.root, tints); return true; }
  const stateOf = (it) => (it.status === 'broken' ? 'broken' : it.closed ? 'closed' : NO_LED.includes(it.def) ? null : it.occ ? 'busy' : 'free');

  // Ombres de contact, signaux et côtés libres : refaits seulement quand une machine bouge ou change d'état.
  const fixed = plan ? [...plan.walls.filter((w) => !(w.y0 > 1)), ...plan.furniture, plan.counter] : []; let solids = fixed; let area = plan?.room;
  function refresh(items) {
    const shades = []; const list = [];
    for (const it of items) {
      const e = all.get(it.id); if (!e || it.stored || it.id === held) continue; const matrix = e.root.matrixWorld; shades.push({ name: it.def, matrix }); if (plan) e.sides = sidesOf(it, items, { room: area, solids });
      list.push({ def: it.def, matrix, height: e.height, size: Math.max(e.def.w, e.def.d), state: stateOf(it), dirty: it.def === 'wc' && it.dirt > 0.5, leak: Boolean(it.leak), lent: isDemo(it) });
    }
    floor.set([...lying(), ...shades]); signs.set(list);
  }

  return {
    group,
    // Une image : state de la partie, dt secondes.
    sync(state, dt = 0) {
      clock += dt; cabin.for = Math.max(0, cabin.for - dt); if (!(cabin.for > 0) || cabin.open) cabin.id = mainCabin(state)?.id ?? null; for (const i of state.inventory ?? []) want(i.def); const live = new Set(); let moved = false; let sig = `${lying().length}|`;
      for (const it of state.items) {
        if (!Object.hasOwn(DEFS, it.def)) continue; live.add(it.id); want(it.def); let e = all.get(it.id);
        if (e && !e.real && assets.has(it.def)) { e = upgrade(e, it); all.set(it.id, e); }
        if (!e) { e = build(it); all.set(it.id, e); } e.it = it;
        const tints = tintsOf(state, it.id); if (!e.real && dye(e, tints)) moved = true; if (put(e, it)) moved = true; if (dye(e, tints)) moved = true; if (e.real) batch.soil(e.root, it.stored ? 0 : dirtOf(it)); doors(e, it, state.visitors, dt); cabinDoor(e, it, dt); sig += `${it.id}${e.sig}${stateOf(it)}${it.leak ? 'f' : ''}${isDemo(it) ? 'p' : ''}${it.dirt > 0.5 ? 's' : ''}|`;
      }
      for (const [id, e] of all) if (!live.has(id)) { drop(e); all.delete(id); moved = true; }
      for (const p of prints) { p.update(dt, 0); if (p.done) prints.delete(p); }
      if (sig !== signature) { signature = sig; refresh(state.items); } if (moved) onChange(); primed = true;
    },
    station: (id) => all.get(id)?.station ?? null,
    // Porte de la cabine WC : ouverte le temps d'un geste (ui/cleanctl.js).
    openCabin(on) { if (cabin.open && !on) cabin.for = CABIN_LINGER; cabin.open = Boolean(on); },
    // Retire du support la charge que son client tient, ou la remet.
    lend(id, taken) { const e = all.get(id); if (e?.real) assets.lend(e.root, taken); },
    // Machine en main (identifiant, ou null) : son ombre et son voyant la quittent aussi.
    // Salle agrandie : ses murs, posés ou d'origine, à la place des quatre d'avant.
    setSite(site) { area = null; solids = [...fixed, ...site.exterior, ...site.walls.filter((w) => !(w.y0 > 1))]; signature = ''; },
    hold(id) { if (held === id) return; held = id; signature = ''; },
    // Meubles fixes qui ont, eux aussi, une ombre de contact : [{ name, matrix, shown }] ; shown() : le meuble se voit-il ?
    setFixed(list) { extra.splice(0, extra.length, ...list); signature = ''; },
    // Salle vide, le temps d'une photo : machines et ombres de contact cachées. Renvoie de quoi les remettre.
    hideAll() { const back = [...all.values()].filter((e) => e.root.visible).map((e) => e.root); for (const o of back) o.visible = false; floor.set(lying()); return () => { for (const o of back) o.visible = true; signature = ''; }; },
    setView: (v) => signs.setView(v), want,
    // Machine sous un rayon { o, d } en repère du jeu, en vue plan : son identifiant, ou null.
    pick(o, d) { return nearestHit([...all.values()].filter((e) => !e.it.stored).map(({ it, def }) => ({ id: it.id, hit: rayBox(o, d, { ...footprint(def, it.x, it.z, it.rot), y0: 0, y1: ITEM_HEIGHT[it.def] ?? DEFAULT_ITEM_HEIGHT }) }))); },
    get building() { return prints.size; }, get signs() { return signs; },
    dispose() { for (const e of all.values()) drop(e); all.clear(); signs.dispose(); },
  };
}
