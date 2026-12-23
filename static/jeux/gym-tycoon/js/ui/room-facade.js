// Façade vitrée pleine hauteur : ossature en aluminium foncé, trumeau de la commande du rideau, film dépoli du bureau, porte
// automatique et enseignes au nom du club. La vitre elle-même (reflets, teinte, traces) est calculée avec la rue (street-glass.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { facadePanels, facadePiers, facadeSpans, mullionXs } from '../fp/layout.js';
import { DOOR_HEAD, KICK, glassPanes } from '../fp/room-plan.js';
import { hoursNotice } from './props.js';
import { frostTexture, std, slab, P } from './materials.js';
import { tileUv } from './pbr.js';
import { block, rod } from './shapes.js';
import { mergePanels } from './room-surfaces.js';

const PROFILE = Object.freeze({ w: 0.05, d: 0.07, z: 0.02 });     // montants : largeur, profondeur, axe derrière le plan de la vitre
const LEAF = Object.freeze({ w: 0.045, d: 0.03, z: 0.035 });      // vantaux : ils coulissent côté salle, devant les montants
const RAIL = Object.freeze({ h: 0.14, d: 0.11 });                 // coffre du moteur de la porte
const PIER = Object.freeze({ back: -0.12, front: 0.012 });
const RATE = 4;                      // vitesse de coulissement des vantaux (1/s)
const HOURS_Y = 1.5;                 // horaires collés à hauteur des yeux
const FILM = Object.freeze({ day: 0.75, night: 0.015 });          // lumière du jour à travers le film du bureau
const SIGN = Object.freeze({ out: { half: 1.15, y0: 2.86, y1: 3.3, face: [2.2, 0.4] }, in: { half: 1.45, y0: 2.72, y1: 3.32, face: [2.8, 0.51] } });
const LETTERS = Object.freeze({ on: 1.5, off: 0.16 });
const NAME = Object.freeze({ px: 92, small: 40, margin: 40 });    // pixels : lettres, et au plus petit pour un nom de 28 signes ; marge du caisson
const BACK = -0.2;                   // m : dos de l'enseigne extérieure, le seul côté que le joueur voit
const EDGE = 0.03;                   // m : cadre du caisson
const HALO = Object.freeze({ out: 0.3, power: 0.85, blur: 34 });      // m autour du caisson, éclat le soir, flou (pixels)

// Barre de x0 à x1 et de y0 à y1, dans l'épaisseur de l'ossature.
const bar = (x0, x1, y0, y1, { d, z }) => { const g = tileUv(new THREE.BoxGeometry(x1 - x0, y1 - y0, d), 'metal-peint'); return g.translate((x0 + x1) / 2, (y0 + y1) / 2, z); };
function frame(pbr, bars) { const o = new THREE.Mesh(mergeGeometries(bars), pbr.get('metal-peint.noir')); bars.forEach((g) => g.dispose()); o.castShadow = true; o.receiveShadow = true; return o; }

// Porte automatique : deux vantaux vitrés ; horaires collés sur celui de droite.
function buildLeaves(g, { pbr, plan }) {
  const { door } = plan; const half = (door.x1 - door.x0) / 2; const top = DOOR_HEAD - 0.02; const group = new THREE.Group(); group.name = 'vantaux'; g.add(group); const at = { d: LEAF.d, z: -LEAF.z };
  const leaf = (x0) => { const l = new THREE.Group(); l.add(frame(pbr, [bar(x0, x0 + LEAF.w, 0.02, top, at), bar(x0 + half - LEAF.w, x0 + half, 0.02, top, at), bar(x0 + LEAF.w, x0 + half - LEAF.w, 0.02, 0.11, at), bar(x0 + LEAF.w, x0 + half - LEAF.w, top - 0.055, top, at)])); return l; };
  const left = leaf(door.x0); const right = leaf(door.x0 + half); group.add(left, right); const notice = hoursNotice(); notice.position.copy(P(door.x0 + half + 0.24, LEAF.z + LEAF.d / 2 + 0.004, HOURS_Y)); right.add(notice); let open = null;
  return { group, half, get open() { return open ?? 0; }, update(target, hours, dt) { open = open === null ? target : open + (target - open) * Math.min(1, dt * RATE); if (Math.abs(target - open) < 0.002) open = target; left.position.x = -open * (half - 0.05); right.position.x = open * (half - 0.05); notice.visible = hours; } };
}

export function buildFacade(world, { pbr, plan, surfaces }) {
  const g = new THREE.Group(); g.name = 'facade'; world.add(g); const { h } = plan.room; const { door } = plan; const piers = facadePiers(plan); const panels = facadePanels(plan, facadeSpans(plan, piers)); const at = { d: PROFILE.d, z: PROFILE.z }; const w = PROFILE.w / 2;
  const bars = panels.flatMap((s) => [bar(s.x0, s.x1, 0, KICK, at), bar(s.x0, s.x1, DOOR_HEAD, DOOR_HEAD + 0.05, at), bar(s.x0, s.x1, h - 0.06, h, at), ...[s.x0, s.x1, ...mullionXs(s)].map((x) => bar(x - w, x + w, KICK, h, at))]);
  bars.push(bar(door.x0, door.x1, DOOR_HEAD, DOOR_HEAD + 0.05, at), bar(door.x0, door.x1, h - 0.06, h, at)); const trims = new THREE.Group(); trims.name = 'ossature'; g.add(trims); trims.add(frame(pbr, bars));
  trims.add(block(pbr, 'metal-peint.noir', door.x0 - 0.03, door.x1 + 0.03, LEAF.z - 0.025, LEAF.z - 0.025 + RAIL.d, DOOR_HEAD - 0.01, DOOR_HEAD - 0.01 + RAIL.h), block(pbr, 'acier-brosse', door.x0, door.x1, -0.1, 0.05, 0, 0.012));
  for (const p of piers) trims.add(block(pbr, 'metal-peint.blanc', p.x0, p.x1, PIER.back - 0.01, PIER.back, 0, h));      // côté rue : sans elle, le trumeau est un trou dans la façade
  // Trumeaux : la face et ses deux retours.
  const faces = piers.flatMap((p) => [{ n: { x: 0, z: 1 }, origin: { x: p.x1, z: PIER.front }, w: p.x1 - p.x0 }, { n: { x: 1, z: 0 }, origin: { x: p.x1, z: PIER.back }, w: PIER.front - PIER.back }, { n: { x: -1, z: 0 }, origin: { x: p.x0, z: PIER.front }, w: PIER.front - PIER.back }]);
  mergePanels(g, faces.map((f) => surfaces.wall({ ...f, y0: 0, h }, 'mur-peint', { glow: (p) => 1 + 0.6 * Math.max(0, p.y - 1.5) / (h - 1.5) })));
  // Film dépoli côté bureau : le jour passe (matière lumineuse, éteinte le soir), on ne voit pas dedans depuis la rue.
  const frost = frostTexture(); const film = std(0xffffff, { map: frost, roughness: 0.9, emissive: 0xffffff, emissiveMap: frost, emissiveIntensity: FILM.day }); film.name = 'film';
  for (const s of panels.filter((p) => p.frosted)) g.add(slab(s.x0, s.x1, -0.036, -0.032, KICK, h, film));      // il arrête le soleil : pas de tache nette dans le bureau
  // Vue plan : la rue est masquée, donc sa vitre aussi ; ces vitrages prennent sa place, avec un trumeau épais.
  const model = new THREE.Group(); model.name = 'vitrages-plan'; model.add(...glassPanes(plan).map((p) => slab(p.x0, p.x1, -0.05, -0.038, p.y0, p.y1, pbr.get('verre'), { cast: false, receive: false }))); g.add(model);
  const leaves = buildLeaves(g, { pbr, plan });
  return { id: 'facade', group: g, n: { x: 0, z: 1 }, k: 1, deco: [], trims, model, leaves, setDaylight(k) { film.emissiveIntensity = FILM.night + (FILM.day - FILM.night) * k; } };
}

// Dos de l'enseigne : tôle claire dans un cadre foncé, quatre pattes vers les montants de la porte, une suspente et son câble d'alimentation.
function buildSignBack(outside, { pbr, plan }, x) {
  const back = new THREE.Group(); back.name = 'enseigne-dos'; outside.add(back);
  const { half, y0, y1 } = SIGN.out; const dark = 'metal-peint.gris'; const { door } = plan; const top = plan.room.h - 0.05; const to = -PROFILE.z + PROFILE.d / 2 - 0.01;
  back.add(block(pbr, 'metal-peint.blanc', x - half + EDGE, x + half - EDGE, -0.31, BACK - 0.006, y0 + EDGE, y1 - EDGE)); for (const [a, b, c, d] of [[-half, half, y0, y0 + EDGE], [-half, half, y1 - EDGE, y1], [-half, -half + EDGE, y0 + EDGE, y1 - EDGE], [half - EDGE, half, y0 + EDGE, y1 - EDGE], [-0.012, 0.012, y0 + EDGE, y1 - EDGE]]) back.add(block(pbr, dark, x + a, x + b, -0.31, BACK, c, d));
  for (const at of [door.x0, door.x1]) for (const y of [y0 + 0.09, y1 - 0.09]) { const arm = block(pbr, 'acier-brosse', at - 0.018, at + 0.018, BACK - 0.01, to, y - 0.018, y + 0.018); arm.name = 'patte'; back.add(arm); }
  back.add(rod(pbr, 'acier-brosse', P(x, BACK - 0.05, y1 - 0.01), P(x, BACK - 0.05, top), 0.009)); const knots = [[0.32, BACK + 0.012, y0 + 0.22], [0.36, BACK + 0.03, y1 + 0.06], [0.62, BACK + 0.09, y1 + 0.2], [door.x1 - x - 0.03, to - 0.02, top - 0.12], [door.x1 - x - 0.03, to - 0.02, top]].map(([dx, z, y]) => P(x + dx, z, y));
  for (let i = 1; i < knots.length; i += 1) { const wire = rod(pbr, 'metal-peint.noir', knots[i - 1], knots[i], 0.006); wire.name = 'cable'; back.add(wire); } back.add(block(pbr, dark, x + 0.24, x + 0.4, BACK - 0.004, BACK + 0.024, y0 + 0.14, y0 + 0.24));
  return back;
}
// Lueur autour du caisson, le soir : un rectangle flou derrière lui, à la couleur du club.
function buildHalo(front, x) {
  const { half, y0, y1 } = SIGN.out; const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); const [w, h] = [2 * (half + HALO.out), y1 - y0 + 2 * HALO.out]; const [mx, my] = [HALO.out / w * c.width, HALO.out / h * c.height];
  g.shadowColor = '#fff'; g.shadowBlur = HALO.blur; g.fillStyle = '#fff'; for (let i = 0; i < 2; i += 1) g.fillRect(mx, my, c.width - 2 * mx, c.height - 2 * my); const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ name: 'halo', map, transparent: true, depthWrite: false, opacity: 0, side: THREE.DoubleSide })); o.name = 'halo'; o.position.copy(P(x, -0.3, (y0 + y1) / 2)); front.add(o); return o.material;
}

// Enseigne au-dessus de la porte, côté rue, et la même à l'accueil, sur la cloison derrière le comptoir. paint(nom, couleur) les repeint ;
// setPower(k) allume les lettres, setDusk(k) la lueur du soir.
export function buildSign(outside, inside, { pbr, plan }) {
  const { door, counter } = plan; const x = (door.x0 + door.x1) / 2; const wall = plan.rooms.find((r) => r.id === 'passage').x0; const z = (counter.z0 + counter.z1) / 2; const { out, in: hall } = SIGN;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 188; const ink = new THREE.CanvasTexture(c); ink.colorSpace = THREE.SRGBColorSpace; ink.anisotropy = 8; const letters = new THREE.MeshBasicMaterial({ name: 'lettres', map: ink, transparent: true }); const front = new THREE.Group(); front.name = 'enseigne'; outside.add(front);
  const board = (parent, ...size) => { const o = block(pbr, 'metal-peint', ...size); o.userData.solo = true; o.castShadow = false; parent.add(o); return o; };      // repeinte en cours de partie : hors des lots
  const back = buildSignBack(outside, { pbr, plan }, x); const halo = buildHalo(front, x); let lit = 0; let day = 1; const glow = () => { halo.opacity = HALO.power * lit * (1 - day); };
  const boards = [board(front, x - out.half, x + out.half, -0.32, -0.31, out.y0, out.y1), board(inside, wall, wall + 0.04, z - hall.half, z + hall.half, hall.y0, hall.y1)];
  const text = (parent, [w, h], at, turn) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), letters); o.position.copy(at); o.rotation.y = turn; parent.add(o); };
  text(front, out.face, P(x, -0.325, (out.y0 + out.y1) / 2), 0); text(inside, hall.face, P(wall + 0.045, z, (hall.y0 + hall.y1) / 2), Math.PI / 2); let key = '';
  return {
    front, back,      // back : à confier aux lots de dessin
    paint(name, color) {
      const next = `${name}|${color}`; if (next === key) return false; key = next; for (const o of boards) o.material = pbr.get('metal-peint', { color }); halo.color.set(color);
      const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; const word = (name || 'Ma salle').toUpperCase(); const font = (px) => { g.font = `700 ${px}px -apple-system, "Helvetica Neue", Arial, sans-serif`; }; const fits = c.width - NAME.margin;
      // Un nom long garde toutes ses lettres : elles rapetissent, elles ne se tassent pas.
      font(NAME.px); const wide = g.measureText(word)?.width ?? 0; if (wide > fits) font(Math.max(NAME.small, Math.floor((NAME.px * fits) / wide))); g.fillText(word, c.width / 2, c.height / 2 + 4, fits); ink.needsUpdate = true;
      return true;
    },
    setPower(k) { letters.color.setScalar(LETTERS.off + (LETTERS.on - LETTERS.off) * k); lit = k; glow(); },
    // Part du jour (0 à 1) : la lueur de l'enseigne ne se voit que le soir.
    setDusk(k) { day = Math.min(1, Math.max(0, k)); glow(); },
  };
}
