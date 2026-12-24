// Signaux des machines. En première personne, une machine hors service porte une étiquette pendue, et une fuite laisse une flaque : des
// objets de la salle, pas de l'affichage. En vue plan seulement : diode au-dessus de chaque machine (libre, occupée, fermée) et anneau au
// sol. Tout est créé au départ, en nombre fixe : rien n'est compilé quand une machine tombe en panne.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAX = 120;
export const LED = Object.freeze({ free: 0x30c46b, busy: 0xffa31a, broken: 0xe5484d, closed: 0xff9f0a, dirty: 0xb08a3a });
const TAG = Object.freeze({ w: 0.21, h: 0.148, string: 0.075 });      // m : un carton au format A5
// Où pend l'étiquette, dans le repère du modèle (avant vers −z) : [x, y, z] du nœud de la ficelle, rotation autour de y, puis
// de x : à plat sur le couloir de portage, qui n'a rien où la pendre.
const HANGS = Object.freeze({
  bench: [0.28, 0.965, -0.378, 0], treadmill: [0, 1.5, -0.64, Math.PI], bike_upright: [0, 1.365, -0.352, Math.PI], pec_fly: [0, 1.42, -0.12, 0], lat_pulldown: [-0.39, 1.69, -0.386, 0], leg_curl: [0, 0.94, -0.078, 0], cable_station: [0, 1.69, -0.355, Math.PI], rower: [0, 0.96, -0.858, Math.PI], pullup_bar: [0, 2.13, -0.392, Math.PI], incline_bench: [0.28, 1.205, -0.442, 0],
  dumbbell_rack: [0, 0.74, -0.07, 0], kettlebell_rack: [0, 0.69, -0.08, 0], wc: [-0.12, 1.32, -0.8, 0], lockers: [0.5, 1.25, -0.27, 0], carry_lane: [0, 0.014, -1.35, 0, -Math.PI / 2],
});
const FALLBACK = Object.freeze([0, 1, -0.4, 0]);
export const hangOf = (def) => (Object.hasOwn(HANGS, def) ? HANGS[def] : FALLBACK);

// Carton blanc à œillet, bandeau rouge, texte noir. La ficelle prend sa couleur dans un coin sombre de l'image.
function tagTexture([title, sub, band] = ['HORS SERVICE', 'Ne pas utiliser', '#c3201c']) {
  const c = document.createElement('canvas'); c.width = 384; c.height = 288; const g = c.getContext('2d'); g.fillStyle = '#f4f1ea'; g.fillRect(0, 0, 384, 288); g.fillStyle = band; g.fillRect(0, 60, 384, 74);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '800 50px "Helvetica Neue", Arial, sans-serif'; g.fillText(title, 192, 99, 350);
  g.fillStyle = '#26282c'; g.font = '600 34px "Helvetica Neue", Arial, sans-serif'; g.fillText(sub, 192, 188, 330); g.fillRect(40, 236, 304, 3);
  g.beginPath(); g.arc(192, 28, 11, 0, Math.PI * 2); g.fill(); g.fillStyle = '#1b1c1f'; g.fillRect(0, 280, 8, 8);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function tagGeometry() {
  const card = new THREE.BoxGeometry(TAG.w, TAG.h, 0.0015); card.translate(0, -TAG.string - TAG.h / 2 + 0.01, 0);
  const strings = [-1, 1].map((s) => { const g = new THREE.BoxGeometry(0.0016, TAG.string, 0.0016); g.rotateZ(s * 0.3); g.translate(s * 0.0115, -TAG.string / 2, 0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i += 1) uv.setXY(i, 0.008, 0.008); return g; });
  const all = mergeGeometries([card, ...strings]); for (const g of [card, ...strings]) g.dispose(); return all;
}
// Flaque aux bords irréguliers, plus longue devant la cabine.
function puddleGeometry() {
  const s = new THREE.Shape(); const n = 28; for (let i = 0; i <= n; i += 1) { const a = (i / n) * Math.PI * 2; const r = 0.42 + 0.07 * Math.sin(a * 3 + 0.6) + 0.05 * Math.sin(a * 5 + 2); const [x, y] = [Math.cos(a) * r * 1.25, Math.sin(a) * r * 0.8]; if (i) s.lineTo(x, y); else s.moveTo(x, y); }
  const g = new THREE.ShapeGeometry(s, 4); g.rotateX(-Math.PI / 2); return g;
}

export function createItemSigns(world) {
  const make = (geometry, material, name) => { const o = new THREE.InstancedMesh(geometry, material, MAX); o.name = name; o.count = 0; o.frustumCulled = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); world.add(o); return o; };
  const tag = make(tagGeometry(), new THREE.MeshStandardMaterial({ name: 'etiquette', map: tagTexture(), roughness: 0.75 }), 'etiquettes'); tag.castShadow = true; tag.receiveShadow = true;
  const loan = make(tag.geometry.clone(), new THREE.MeshStandardMaterial({ name: 'etiquette_pret', map: tagTexture(['PRÊTÉ', 'Repris demain', '#1f6f8b']), roughness: 0.75 }), 'etiquettes_pret'); loan.castShadow = true; loan.receiveShadow = true;
  const puddle = make(puddleGeometry(), new THREE.MeshStandardMaterial({ name: 'flaque', color: 0x23282b, roughness: 0.03, metalness: 0, envMapIntensity: 2.6, transparent: true, opacity: 0.72, depthWrite: false }), 'flaques'); puddle.receiveShadow = true; puddle.renderOrder = 2;
  const ringShape = new THREE.RingGeometry(0.42, 0.5, 40); ringShape.rotateX(-Math.PI / 2); const color = new THREE.Color(LED.free);
  const led = make(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ name: 'diode', toneMapped: false }), 'diodes'); const ring = make(ringShape, new THREE.MeshBasicMaterial({ name: 'anneau', transparent: true, opacity: 0.9 }), 'anneaux');
  for (const o of [led, ring]) o.setColorAt(0, color);      // la couleur par exemplaire existe dès le départ : même programme ensuite
  const m = new THREE.Matrix4(); const local = new THREE.Matrix4(); const pose = new THREE.Euler(); let plan = false;
  const put = (o, matrix, hex) => { if (o.count >= MAX) return; o.setMatrixAt(o.count, matrix); if (hex !== undefined) o.setColorAt(o.count, color.setHex(hex)); o.count += 1; };
  return {
    setView(v) { plan = v === 'plan'; led.visible = plan; ring.visible = plan; tag.visible = !plan; loan.visible = !plan; },
    // list : une fiche par machine posée { def, matrix, height, size, state } ; state : 'free', 'busy', 'broken' ou 'closed' ; dirty, leak.
    set(list) {
      for (const o of [tag, loan, puddle, led, ring]) o.count = 0;
      for (const { def, matrix, height, size, state, dirty, leak, lent } of list) {
        const out = state === 'broken' || state === 'closed'; if (out || lent) { const [x, y, z, turn, lie = 0] = hangOf(def); put(out ? tag : loan, m.multiplyMatrices(matrix, local.makeRotationFromEuler(pose.set(lie, turn, 0)).setPosition(x, y, z))); }
        if (leak) put(puddle, m.multiplyMatrices(matrix, local.makeTranslation(0.1, 0.006, -size / 2 - 0.35)));
        if (state) put(led, m.multiplyMatrices(matrix, local.makeTranslation(0, height + 0.16, 0)), out ? LED.broken : LED[state]);
        if (out || dirty) put(ring, m.multiplyMatrices(matrix, local.makeScale(size * 1.05, 1, size * 1.05).setPosition(0, 0.02, 0)), out ? LED[state] : LED.dirty);
      }
      for (const o of [tag, loan, puddle, led, ring]) { o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
    },
    get tags() { return tag.count; }, get loans() { return loan.count; },
    dispose() { for (const o of [tag, loan, puddle, led, ring]) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); o.dispose(); o.removeFromParent(); } },
  };
}
