// Coque de la salle réaliste : assemble sols, murs, façade, aile du personnel, plafond, néons, vrai miroir et rue, puis fait vivre la
// lumière (courant, heure du jeu), le rideau et la porte. Tout vient du plan du local (Game.plan() et data/hotspots.js) : aucune
// coordonnée recopiée, aucune règle. Détail : room-shell.js, room-facade.js, room-wing.js, room-shutter.js, room-lights.js.
// Vue plan : plafond, miroir et rue masqués, murs face à la caméra abaissés, cloisons coupées à mi-hauteur.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facadePiers } from '../fp/layout.js';
import { DOOR_HEAD } from '../fp/room-plan.js';
import { NEON_START, approachHour, hourOf, neonLevel, skyHour, wallHour } from '../fp/evening.js';
import { lampsOf, shutterLevel } from '../fp/closing.js';
import { firstNight } from '../sim/evening.js';
import { createMirror } from './mirror.js';
import { createStreet } from './street.js';
import { P, std, slab } from './materials.js';
import { createSurfaces } from './room-surfaces.js';
import { buildCeiling, buildFloors, buildNeons, buildOuterWalls } from './room-shell.js';
import { buildFacade, buildSign } from './room-facade.js';
import { buildWing } from './room-wing.js';
import { SHUTTER, buildShutter } from './room-shutter.js';
import { createRoomLights, shadowScreen } from './room-lights.js';
import { createAnnex } from './annex.js';
import { createPlacedWalls } from './walls.js';
import { ANNEX, ANNEX_GAIN } from './annex-light.js';
import { buildSimpleOutside } from './room-outside.js';
import { createPans } from './tints.js';
import { ROOM_NIGHT } from './room-night.js';

const PLAN_MID = 2.6;                // vue plan : hauteur des murs extérieurs (m)
const PLAN_LOW = 0.45;               // vue plan : hauteur d'un mur face à la caméra
const PLAN_INNER = 1.1;              // vue plan : hauteur des murs intérieurs
const DECO_MIN_K = 0.6;              // en deçà, les décors d'un mur abaissé sont masqués
const FACING = 0.35;                 // un mur tourné vers la caméra au-delà de ce cosinus s'abaisse
export const MIRROR = Object.freeze({ x: 0.633, y: 1.33, w: 6.4, h: 2 });      // sur le mur du fond, face à la salle ; x : part de sa largeur
// La glace dans le plan du local : { x0, x1, y0, y1, z }.
export const mirrorGlass = ({ room: { w, d } }) => Object.freeze({ x0: w * MIRROR.x - MIRROR.w / 2, x1: w * MIRROR.x + MIRROR.w / 2, y0: MIRROR.y - MIRROR.h / 2, y1: MIRROR.y + MIRROR.h / 2, z: d });
const SHARP = Object.freeze({ moyen: 0.75 });      // qualité moyenne : à demi-définition, l'enseigne ne se lisait pas dans le reflet
const EYE = 1.5;                     // m : d'où la salle est photographiée pour le reflet de la vitrine
const REFLECT_SEC = 20;              // le reflet de la salle dans la vitre est repris de temps en temps
const HOUR_STEP = 0.004;             // h : en dessous, la lumière du dehors n'est pas recalculée (quinze secondes de jeu)
const CALM_RATE = 0.8; const CALM_STEP = 0.01;      // 1/s : la salle baisse ses néons en douceur, puis s'arrête net
const FAST = 8; const AT_ONCE = 1e3;  // l'intro pose le rideau à la hauteur voulue, presque sans retard ; rendue au jeu, la salle reprend sa place d'un coup
const STREET_GAZE = -0.35;           // cosinus : le joueur regarde vers la rue
const CLUB = '#ff6a13';

// tools : { renderer, scene, pbr, batch, quality, reflections, onError, still }. reflections : false sans carte graphique (plaque claire au
// lieu du miroir, vitre sans reflet) ; still() : animations réduites.
export function buildRoom(world, plan, { renderer, scene, pbr, batch, quality, reflections = true, onError, still = () => false, dust = null }) {
  const { w, d, h } = plan.room; const power = { value: 0 }; const surfaces = createSurfaces(pbr, plan, power, dust); const shared = { pbr, plan, surfaces };
  const floors = new THREE.Group(); floors.name = 'sols'; const inside = new THREE.Group(); inside.name = 'plafond'; const model = new THREE.Group(); model.name = 'plan'; model.visible = false; world.add(floors, inside, model);
  const floorTrims = new THREE.Group(); floors.add(floorTrims); const ground = buildFloors(floors, floorTrims, shared);
  const walls = [...buildOuterWalls(world, { ...shared, color: CLUB }), buildFacade(world, shared)]; const facade = walls[walls.length - 1];
  const wing = buildWing(world, shared); inside.add(wing.openings); ground.push(buildCeiling(inside, shared)); const neons = buildNeons(inside, plan);
  const sign = buildSign(facade.group, inside, shared); const shutter = buildShutter(world, shared); facade.deco.push(shutter.group, facade.leaves.group, sign.front, sign.back);
  const lights = createRoomLights(renderer, scene, plan, { quality, power }); world.add(lights.group);
  const screenParts = shadowScreen(plan, facadePiers(plan)); const screen = new THREE.Mesh(mergeGeometries(screenParts), new THREE.MeshBasicMaterial({ name: 'ecran', colorWrite: false, depthWrite: false })); screen.name = 'ecran'; screen.castShadow = true; world.add(screen); screenParts.forEach((g) => g.dispose());

  let pans = null;
  // Vrai miroir au mur du fond ; en vue plan, une simple plaque claire sans second rendu.
  const mirror = createMirror({ width: MIRROR.w, height: MIRROR.h, frame: pbr.get('acier-brosse'), quality, definition: SHARP }); mirror.group.position.copy(P(w * MIRROR.x, d, MIRROR.y)); mirror.group.visible = reflections; inside.add(mirror.group); const back = walls.find((x) => x.id === 'wall_back');
  const plate = slab(w * MIRROR.x - MIRROR.w / 2, w * MIRROR.x + MIRROR.w / 2, d - 0.02, d - 0.005, MIRROR.y - MIRROR.h / 2, MIRROR.y + MIRROR.h / 2, std(0xdfe8ea, { roughness: 0.12, metalness: 0.6 }), { cast: false }); back.group.add(plate); back.deco.push(plate, back.stripe);
  for (const wl of walls) if (wl.stripe && wl !== back) wl.deco.push(wl.stripe);

  // Rue réaliste au pied de la vitrine ; les formes simples la remplacent en vue plan, et tant que ses fichiers ne sont pas là.
  const middle = (plan.door.x0 + plan.door.x1) / 2; const street = createStreet(renderer, { quality, onError, calm: still }); street.mesh.position.copy(P(middle, 0)); world.add(street.mesh); const simple = buildSimpleOutside(world, plan); let streetOk = false; let rehearse = null;
  const ready = street.ready.then(async () => { const here = Boolean(street.mesh.getObjectByName('rue-fixe')); if (here) await rehearse?.(); streetOk = here; show(); });
  const joinery = [floorTrims, ...walls.map((x) => x.trims), ...wing.trims, facade.leaves.group, shutter.group, sign.back];
  world.updateMatrixWorld(true); for (const g of joinery) batch.add(g);

  // Drap devant la glace : glace, profilé et plaque attendent qu'il tombe.
  let covered = false; const mirrorShown = () => { mirror.group.visible = reflections && !covered; plate.visible = !covered && (view === 'plan' || !reflections); };
  const coverMirror = (on) => { if (covered === Boolean(on)) return; covered = Boolean(on); mirrorShown(); };
  const placed = createPlacedWalls({ plan, pbr, power, dust, batch, world, plain: wing.plain, flat: PLAN_INNER }); let annex = null; let view = 'fp'; let powerT = null; let level = -1; let calm = null; let hour = null; let clock = null; let sky = null; let shownSky = null; let day = 1; let wait = 0; let color = ''; const behind = new THREE.Color(); const fresh = { wanted: false };
  function show() {
    const plan3d = view === 'plan'; inside.visible = !plan3d; street.mesh.visible = !plan3d && streetOk; simple.visible = plan3d || !streetOk; facade.model.visible = plan3d; mirrorShown(); wing.tops.visible = plan3d; for (const wl of walls) if (wl.solid) wl.solid.visible = plan3d;
  }
  function setView(v) {
    view = v; annex?.setView(v); placed.setView(v); wing.inner.scale.y = v === 'plan' ? PLAN_INNER / h : 1;
    if (v !== 'plan') for (const wl of walls) { wl.k = 1; wl.group.scale.y = 1; wl.deco.forEach((o) => { o.visible = true; }); }
    show();
  }
  show();
  // Vue plan : le mur qui fait face à la caméra s'abaisse pour laisser voir la salle (lissé).
  function planWalls(yaw, dt) {
    if (view !== 'plan') return; const cx = Math.sin(yaw); const cz = Math.cos(yaw); const a = 1 - Math.exp(-dt * 9);
    for (const wl of walls) { const target = (wl.n.x * cx + wl.n.z * cz > FACING ? PLAN_LOW : PLAN_MID) / h; wl.k += (target - wl.k) * a; wl.group.scale.y = wl.k; wl.deco.forEach((o) => { o.visible = wl.k > DECO_MIN_K; }); }
  }
  // Objet accroché à un mur extérieur (commande, affiche) : masqué en vue plan quand ce mur s'abaisse.
  function addDeco(wallId, objs) { walls.find((x) => x.id === wallId)?.deco.push(...objs); }
  function dropDeco(wallId, objs) { const wl = walls.find((x) => x.id === wallId); if (wl) wl.deco = wl.deco.filter((o) => !objs.includes(o)); }

  // Courant : éteint, puis deux battements et la lumière. Une partie rouverte courant rétabli est allumée tout de suite.
  // Rideau baissé, la salle se calme (fp/closing.js lampsOf) : néons plus bas, le bureau garde sa lumière.
  function updatePower(on, low, dt) {
    if (powerT === null) powerT = on ? NEON_START : -1; else if (on) powerT = powerT < 0 ? 0 : Math.min(NEON_START, powerT + dt); else powerT = -1;
    const next = neonLevel(powerT, { still: still() }); const before = calm;
    calm = calm === null || Math.abs(low - calm) < CALM_STEP ? low : calm + (low - calm) * (1 - Math.exp(-dt * CALM_RATE)); if (next === level && calm === before) return;
    level = next; lights.setPower(next, calm); ANNEX.uAnnexe.value = annex ? ANNEX_GAIN * next * calm : 0; neons.setLevel(next * calm); sign.setPower(next); if ((next === 0 || next === 1) && calm === low) fresh.wanted = true;
  }
  // Nuit : la première, gardée jusqu'à l'écran du lendemain (holdNight), ou celle de l'intro (setScene). La rue est vide tant qu'elle dure.
  // sudden : le changement se fait sous un noir, le ciel saute ; sinon le jour revient en deux secondes (fp/evening.js).
  let night = null; let left = false; let held = false; let posed = null; let slats = null; let sudden = true; let handed = false;
  function updateNight(state) {
    left = held || Boolean(state.renov && firstNight(state)); const next = posed ?? (left ? ROOM_NIGHT : null); if (next === night) { sudden = false; return; }
    if (night?.dark || next?.dark) { powerT = null; level = -1; } if (sudden || next) { sky = null; shownSky = null; } else shownSky = null;
    sudden = false; night = next; lights.setNight(night); street.setEmpty(Boolean(night)); fresh.wanted = true;
  }
  // L'horloge du mur ne tourne qu'avec celle du jeu ; dehors, la nuit tombe avec le rideau.
  function updateHour(state, dt) {
    hour = approachHour(hour, hourOf(state), dt); clock = approachHour(clock, wallHour(state), dt); sky = approachHour(sky, night ? night.hour : skyHour(state), dt); if (shownSky !== null && Math.abs(sky - shownSky) < HOUR_STEP) return;
    shownSky = sky; street.setHour(sky); day = lights.setHour(sky); facade.setDaylight(day); sign.setDusk(day); lights.renew();
  }
  // Courant, heure, rideau, porte. Renvoie la couleur du ciel, vue seulement si la rue manque et en vue plan. Sans courant, la porte automatique
  // reste ouverte : le loueur l'a laissée ainsi, et c'est par là que le joueur est passé.
  function update(state, dt, { doorOpen = false } = {}) {
    updateNight(state); const { flags } = state.quests; updatePower(Boolean(flags.power) && !night?.dark, lampsOf(state), dt); updateHour(state, dt); const pace = handed ? AT_ONCE : dt; handed = false; facade.leaves.update(doorOpen || posed || !flags.power ? 1 : 0, Boolean(flags.hours), pace); street.setOpening(0, facade.leaves.open * facade.leaves.half, DOOR_HEAD); shutter.update(slats ?? SHUTTER[shutterLevel(state)], slats === null ? pace : dt * FAST);
    if (night && view !== 'plan') return behind.setRGB(0.004, 0.005, 0.012);
    return view === 'plan' ? behind.set(0xeceef2) : behind.setHSL(0.6, 0.33, 0.24 + 0.58 * day);
  }
  // Après les places de l'image : la rue avance, et la vitre reprend le reflet de la salle quand il a changé.
  function live(dt) {
    lights.tick(); if (view === 'plan') return; wait -= dt; if (reflections && (fresh.wanted || wait < 0)) { fresh.wanted = false; wait = REFLECT_SEC; street.renewReflection(); }
    if (streetOk) street.update(dt);
  }
  // Salle agrandie (sim/terrain.js) : le mur de droite s'ouvre, les parcelles se montrent, les ombres les couvrent. À appeler quand la liste des parcelles change.
  function setSite(site) {
    if (site.lots.length < 2) return; annex ??= createAnnex({ plan, pbr, power, dust, batch, surfaces, walls, world, floors, inside, ground, mats: neons.mats }); annex.setView(view); annex.set(site, color || CLUB);
    lights.setSite(site); ANNEX.uAnnexe.value = ANNEX_GAIN * Math.max(0, level) * (calm ?? 1); setWalls(site, []);
  }
  // Murs posés : cloisons et ombres refaites à chaque pose. murs : les segments de state.terrain.
  function setWalls(site, murs) {
    placed.set(site, murs); const parts = shadowScreen(plan, facadePiers(plan), site); screen.geometry.dispose(); screen.geometry = mergeGeometries(parts); parts.forEach((g) => g.dispose());
    lights.renew(); mirror.renewStill(); fresh.wanted = true;
  }
  // Photo de la salle : néons à plein, le temps de la prise. Renvoie de quoi revenir.
  function fullLight() { const [k, c] = [Math.max(0, level), calm ?? 1]; lights.setPower(1, 1); neons.setLevel(1); sign.setPower(1); return () => { lights.setPower(k, c); neons.setLevel(k * c); sign.setPower(k); }; }
  return {
    coverMirror, fullLight, setSite, setWalls, previewWall: placed.preview, setView, planWalls, update, live, addDeco, dropDeco, lights, mirror, street, ready, shutter,
    // hour : heure du jeu ; clock : celle de l'horloge du mur, parfois arrêtée ; sky : celle du dehors et de la crasse des vitres ; staged : l'intro tient la salle ;
    // abandoned : la première nuit dure, rien n'a encore vécu ici.
    get hour() { return hour; }, get clock() { return clock; }, get sky() { return sky; }, get night() { return Boolean(night); }, get staged() { return Boolean(posed); }, get abandoned() { return left; }, get power() { return level; },
    holdNight(on) { if (held && !on) sudden = true; held = Boolean(on); },
    // Intro : réglages de nuit imposés (room-night.js) et hauteur du rideau (m), ou null pour rendre la salle à la partie.
    setScene(next, height = null) { if (posed !== next) { sudden = true; handed = !next; } posed = next; slats = next ? height : null; }, get streetOk() { return streetOk; },
    paintSign(name, next) { if (!sign.paint(name, next)) return; if (next !== color) { color = next; for (const wl of walls) if (wl.stripe) wl.stripe.material = surfaces.panelMaterial('mur-peint', { color: next }); } fresh.wanted = true; },
    // Murs et sols du joueur : { murs, sol, accueil }, couleur ou null.
    paintPans(colors) { pans ??= createPans((name) => surfaces.panelMaterial(name)); if (pans(colors)) fresh.wanted = true; },
    // Partie ouverte : si la rue arrive ensuite, compile() prépare ses programmes avant qu'elle ne se montre.
    opened(compile) { rehearse = compile; },
    // La rue se voit-elle d'ici ? Rideau au moins à moitié levé, et regard tourné vers la vitrine.
    facesStreet: (yaw) => streetOk && shutter.open > 0 && Math.cos(yaw) < STREET_GAZE, get outside() { return streetOk && shutter.open > 0; },
    // Carte graphique rendue par le système : le reflet de la vitrine, celui du miroir et les ombres sont à refaire.
    renew() { fresh.wanted = true; mirror.renewStill(); lights.renew(); },
    // prepare() cache les gens le temps de la prise de vue et renvoie de quoi les remettre : figés dans la vitre, ils feraient des fantômes.
    watch(prepare) { if (reflections) street.setRoom({ scene, box: new THREE.Box3(P(0, d, 0), P(w, 0, h)), eye: P(w / 2, d / 2, EYE), prepare }); },
    renewReflection() { fresh.wanted = true; },
    resize(width, height) { mirror.resize(width, height); },
    setQuality(id) { mirror.setQuality(id); lights.setQuality(id); street.setQuality(id); fresh.wanted = true; },
    dispose() { for (const g of joinery) batch.remove(g); annex?.dispose(); placed.dispose(); mirror.dispose(); street.dispose(); lights.dispose(); },
  };
}
