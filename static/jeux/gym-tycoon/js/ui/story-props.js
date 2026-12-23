// Objets de l'histoire dans la salle et en face : le carnet de Louise sur la table du bureau, le bonnet revenu sur le paillasson, la fenêtre de Marc
// au premier étage d'en face (jamais pendant l'intro, même revue plus tard). Tout existe avant la préparation des programmes ; ensuite, on montre ou on cache. Aucune règle : fp/moment.js dit
// si la fenêtre est allumée, l'interface dit si le bonnet se voit.
import * as THREE from 'three';
import { CAP, NOTEBOOK } from '../sim/plan.js';
import { windowLit } from '../fp/moment.js';
import { P } from './materials.js';
import { block } from './shapes.js';
import { createIndoorCap } from './intro/cap.js';

const COVER = 0x22335a; const PAGES = 0xe9dfc6; const RIBBON = Object.freeze({ read: 0x8b3a34, fresh: 0xff6a13 });      // toile, tranche des pages, ruban passé ou orange (une page attend) : ceux de l'écran du carnet (fp/story.css)
const BOARD = 0.004;                 // m : épaisseur de la couverture
const LATE = 1;                      // s : Marc voit revenir la lumière, puis allume
// Vitre de Marc, repère de la rue (m) : la seule éteinte du premier étage à cette heure-là, derrière le grand balcon.
const PANE = Object.freeze({ x0: -2.6, x1: -1.1, y0: 3.9, y1: 6.7, z0: 12, z1: 12.6 }); const APARTMENT = 1;      // genre « fenêtre » de rue.glb
const LIT = 2;                       // part des fenêtres allumées donnée à cette seule vitre : au-delà de 1, elle est plus chaude et plus forte que ses voisines (street-shader.js)

// Étiquette collée sur la couverture : « Accueil », à la main, dans un cadre à deux filets.
function label() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#f3ead2'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#7d1620'; g.lineWidth = 3; g.strokeRect(10, 10, 236, 108); g.lineWidth = 1; g.strokeRect(17, 17, 222, 94);
  g.fillStyle = '#1b2e63'; g.font = 'oblique 600 46px "Bradley Hand", "Segoe Script", "Segoe Print", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Accueil', 128, 68); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
// Cahier cartonné, fermé, un peu de travers : dos arrondi à gauche, pages en retrait, ruban qui dépasse.
function buildNotebook(pbr) {
  const b = NOTEBOOK; const [w, d, h] = [b.x1 - b.x0 - 0.02, b.z1 - b.z0 - 0.03, b.y1 - b.y0 - 0.012]; const g = new THREE.Group(); g.name = 'carnet'; g.position.copy(P((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, b.y0)); g.rotation.y = 0.07; const cloth = { use: { color: COVER } }; const [x, z] = [w / 2, d / 2];
  const part = (...a) => { const o = block(pbr, ...a); g.add(o); return o; };
  part('metal-peint', -x, x, -z, z, 0, BOARD, cloth); part('metal-peint', -x, x, -z, z, h - BOARD, h, cloth); part('metal-peint', -x - 0.003, -x + BOARD, -z, z, 0.001, h - 0.001, cloth); part('metal-peint', -x + BOARD, x - 0.006, -z + 0.005, z - 0.005, BOARD, h - BOARD, { use: { color: PAGES } });
  const ribbons = Object.fromEntries(Object.entries(RIBBON).map(([k, color]) => { const o = part('metal-peint', 0.02, 0.028, -z - 0.03, -z + 0.02, h * 0.5, h * 0.5 + 0.0012, { use: { color } }); o.castShadow = false; o.rotation.x = -0.22; return [k, o]; }));
  const page = (fresh) => { ribbons.fresh.visible = fresh; ribbons.read.visible = !fresh; }; page(false);
  const map = label(); const paper = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, w * 0.3), new THREE.MeshStandardMaterial({ name: 'etiquette', map, roughness: 0.9 })); paper.rotation.set(-Math.PI / 2, 0, 0); paper.position.set(0.008, h + 0.0008, -d * 0.16); paper.receiveShadow = true; g.add(paper);
  return { group: g, page, dispose() { map.dispose(); paper.geometry.dispose(); paper.material.dispose(); g.removeFromParent(); } };
}
// Le bonnet du lendemain : son ouverture est tournée vers la salle ; un mot plié et deux clés en dépassent.
function buildReturned(pbr) {
  const hat = createIndoorCap(); const g = new THREE.Group(); g.name = 'bonnet-revenu'; g.position.copy(P(CAP.x, CAP.z, 0.012)); g.rotation.y = -1.8; g.visible = false; g.add(hat.mesh); const add = (o, turn) => { o.rotation.set(...turn); g.add(o); return o; };
  add(block(pbr, 'metal-peint', -0.165, -0.08, -0.05, 0.012, 0.018, 0.0195, { use: { color: 0xf1ead8 } }), [0.05, 0.22, 0.1]);
  for (const [x, z, turn] of [[-0.135, 0.045, 0.5], [-0.128, 0.062, 0.12]]) { const key = new THREE.Group(); key.position.set(x, 0.008, z); key.rotation.y = turn; const bow = new THREE.Mesh(new THREE.TorusGeometry(0.0105, 0.003, 6, 18), pbr.get('acier-brosse')); bow.rotation.x = Math.PI / 2; bow.position.x = -0.01; key.add(bow, block(pbr, 'acier-brosse', 0, 0.044, -0.0028, 0.0028, -0.0012, 0.0012)); g.add(key); }
  return { group: g, dispose() { hat.dispose(); g.removeFromParent(); } };
}
// La vitre elle-même, découpée dans la rue, avec sa propre part de lumière : même cadre, mêmes rideaux, même balcon devant.
function buildWindow({ group, track, solid, shared }) {
  const source = group.getObjectByName('rue-fixe')?.geometry; if (!source) return null; const { position: p, mat } = source.attributes; const ix = source.index.array; const list = [];
  for (let i = 0; i < ix.length; i += 3) { const t = [ix[i], ix[i + 1], ix[i + 2]]; if (mat.getY(t[0]) === APARTMENT && t.every((k) => p.getX(k) > PANE.x0 && p.getX(k) < PANE.x1 && p.getY(k) > PANE.y0 && p.getY(k) < PANE.y1 && p.getZ(k) > PANE.z0 && p.getZ(k) < PANE.z1)) list.push(...t); }
  if (!list.length) return null; const g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(source.attributes)) g.setAttribute(k, a); g.setIndex(list);
  const material = new THREE.ShaderMaterial({ name: 'rue', vertexShader: solid.vertexShader, fragmentShader: solid.fragmentShader, fog: false, lights: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, uniforms: { ...shared, uTurn: { value: new THREE.Matrix3() }, uPlace: { value: new THREE.Matrix4() }, uPaint: { value: new THREE.Vector3(1, 1, 1) }, uWheel: { value: 0 }, uLit: { value: LIT } } });
  const mesh = track(new THREE.Mesh(g, material)); mesh.name = 'fenetre-marc'; mesh.frustumCulled = false; mesh.visible = false; group.add(mesh); return { mesh, dispose() { g.dispose(); material.dispose(); mesh.removeFromParent(); } };
}

// stage : objets partagés ; room : la salle et sa rue. Renvoie { group, cap(visible), page(neuve), update(state, dt), dispose }.
export function createStoryProps(world, { stage, room }) {
  const group = new THREE.Group(); group.name = 'histoire'; world.add(group); const book = buildNotebook(stage.pbr); group.add(book.group); group.updateMatrixWorld(true); stage.batch.add(book.group);
  const hat = buildReturned(stage.pbr); group.add(hat.group); stage.batch.add(hat.group); let pane = null; let since = null;
  const findPane = () => { pane ??= room.streetOk ? buildWindow(room.street.parts) : null; };
  return {
    group, get window() { return pane?.mesh ?? null; },
    // La vitre vient de la rue : à appeler quand celle-ci est là, avant la préparation des programmes.
    prepare: findPane,
    cap(visible) { hat.group.visible = Boolean(visible); },
    // Ruban orange tant qu'une page neuve n'est pas lue.
    page: (fresh) => book.page(Boolean(fresh)),
    update(state, dt) { const lit = windowLit(state); if (since === null) since = lit ? LATE : 0; since = lit ? since + dt : 0; findPane(); if (pane) pane.mesh.visible = lit && since >= LATE && !room.staged; },
    setView(v) { if (pane && v === 'plan') pane.mesh.visible = false; },
    dispose() { stage.batch.remove(book.group); stage.batch.remove(hat.group); book.dispose(); hat.dispose(); pane?.dispose(); group.removeFromParent(); },
  };
}
