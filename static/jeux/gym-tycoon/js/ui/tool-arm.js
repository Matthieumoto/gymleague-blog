// Bras droit du héros vu par ses propres yeux : la peau et la manche du corps déjà chargé pour le miroir, ses vrais os, posés par le calcul
// (épaule, coude, poignet). Aucun fichier de plus. Repère : celui de l'œil (x à droite, y en haut, −z devant). L'épaule reste hors de
// l'image : on ne voit jamais où le bras commence. Il suit la silhouette et la tenue du héros (wear) : bras nu sous une manche de tee-shirt. L'autre main tient le bout du manche, près du corps, toujours hors du champ.
import * as THREE from 'three';
import { HERO } from './people-data.js';
import { bodyMaterial } from './people-material.js';

const REACH = 0.985;                 // part de la longueur du bras jamais dépassée : un coude garde un peu de pli
const ARM_SHARE = 0.35;             // part du poids d'un point tenue par le bras, au moins
const TWIST = 0.55;                  // part de la torsion de la main prise par l'avant-bras
const FLAT_CURL = 0.22;              // main à plat sur un chiffon : doigts à peine pliés
const [a1, b1, n1, x1, y1, z1] = Array.from({ length: 6 }, () => new THREE.Vector3()); const m = new THREE.Matrix4(); const [q1, q2, q3] = Array.from({ length: 3 }, () => new THREE.Quaternion());

// Rotation qui amène (dir, normale) de repos sur (dir, normale) voulus.
const basis = (dir, normal, out) => { x1.copy(dir).normalize(); z1.copy(normal).addScaledVector(x1, -normal.dot(x1)).normalize(); y1.crossVectors(z1, x1); return out.setFromRotationMatrix(m.makeBasis(x1, y1, z1)); };
// Coude d'un bras de longueurs u et v entre l'épaule s et le poignet w, du côté du pôle. Écrit dans out.
export function elbow(s, w, u, v, pole, out) {
  const d = b1.subVectors(w, s); const l = Math.min(d.length(), (u + v) * REACH); d.normalize(); const along = (u * u - v * v + l * l) / (2 * l); const off = Math.sqrt(Math.max(0, u * u - along * along));
  n1.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); return out.copy(s).addScaledVector(d, along).addScaledVector(n1, off);
}

// Garde les triangles du bras droit ; les points de l'épaule ne suivent plus que des os du bras.
function armGeometry(source, names) {
  const g = new THREE.BufferGeometry(); const { skinIndex, skinWeight } = source.attributes; const n = source.attributes.position.count; const isArm = names.map((name) => /^R(UpperArm|Forearm|Hand|Finger)/.test(name)); const weight = new Float32Array(n * 4); const share = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { for (let k = 0; k < 4; k += 1) { const w = isArm[skinIndex.getComponent(i, k)] ? skinWeight.getComponent(i, k) : 0; weight[i * 4 + k] = w; share[i] += w; } if (share[i] > 0) for (let k = 0; k < 4; k += 1) weight[i * 4 + k] /= share[i]; }
  for (const name of ['position', 'normal', 'uv', 'skinIndex']) g.setAttribute(name, source.attributes[name]); g.setAttribute('paupiere', new THREE.BufferAttribute(new Float32Array(n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
  const ix = source.index.array; const list = []; for (let t = 0; t < ix.length; t += 3) if ([0, 1, 2].every((c) => share[ix[t + c]] > ARM_SHARE)) list.push(ix[t], ix[t + 1], ix[t + 2]); g.setIndex(list); return g;
}

// Courant coupé, le lampadaire seul, très orange, rendait la peau brun-rouge : on aurait cru le bras d'un autre. Un œil habitué au noir voit la force
// d'une lumière mieux que sa couleur : sa force et ses ombres restent, sa teinte revient vers le gris, et le ciel de la nuit éclaire un peu le tout.
const NIGHT_SKIN = `
  if ( uPenombre > 0.0 ) { const vec3 CLARTE = vec3( 0.2126, 0.7152, 0.0722 ); float force = dot( outgoingLight, CLARTE ) / max( dot( diffuseColor.rgb, CLARTE ), 0.02 );
    outgoingLight = diffuseColor.rgb * ( vec3( 1.0, 0.90, 0.80 ) * force * 2.2 + vec3( 0.86, 0.94, 1.08 ) * ( 0.62 + 0.38 * normal.y ) * uPenombre ); }
  #include <opaque_fragment>`;
function nightSkin(material) {
  const uniforms = { uPenombre: { value: 0 } }; const dress = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => { dress(shader, renderer); Object.assign(shader.uniforms, uniforms); shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPenombre;').replace('#include <opaque_fragment>', NIGHT_SKIN); }; material.customProgramCacheKey = () => 'gl-bras';
  return (v) => { uniforms.uPenombre.value = v; };
}

// people : bibliothèque des personnages (stage.people3d.people). Renvoie { group, night, hold, press, dispose }. Échoue si le corps du héros manque :
// l'outil reste alors seul.
export async function createArm(people) {
  const [model, hero] = await Promise.all([people.load(HERO), people.create(HERO)]); const { corps } = hero.parts; const { bones } = hero; const names = corps.skeleton.bones.map((b) => b.name);
  const fingers = names.filter((name) => name.startsWith('RFinger')); const flat = new Map(fingers.map((name) => [name, bones[name].quaternion.clone()])); hero.play('portage', { fade: 0 }); hero.mixer.update(0.01); const closed = new Map(fingers.map((name) => [name, bones[name].quaternion.clone()]));
  let geometry = armGeometry(corps.geometry, names); let shown = null; const material = bodyMaterial(model.maps, model.info.clartes ?? [0.1, 0.1]); const night = nightSkin(material); const group = new THREE.Group(); group.name = 'bras'; const mesh = new THREE.SkinnedMesh(geometry, material); mesh.name = 'bras'; mesh.frustumCulled = false; mesh.receiveShadow = true; group.add(mesh); mesh.bind(corps.skeleton, corps.bindMatrix);
  const [clavicle, upper, fore, hand] = ['Clavicle', 'UpperArm', 'Forearm', 'Hand'].map((p) => bones[`R${p}`]); clavicle.quaternion.identity(); clavicle.position.set(0, 0, 0); group.add(clavicle); upper.position.set(0, 0, 0);
  const u = fore.position.length(); const v = hand.position.length(); const restBend = new THREE.Vector3(0, 0, 1); const upRest = basis(fore.position, restBend, new THREE.Quaternion()).invert(); const foreRest = basis(hand.position, restBend, new THREE.Quaternion()).invert(); const handRest = hand.quaternion.clone();
  // Repère de la main : doigts, travers de la paume, creux de la paume (du côté de l'objet tenu).
  const prise = hero.moves.grip(hero.sex, 'R'); const grip = { at: new THREE.Vector3(...prise.centre), turn: new THREE.Quaternion(...prise.tour) }; const along = bones.RFinger2.position.clone().normalize(); const palm = new THREE.Vector3().crossVectors(along, bones.RFinger4.position.clone().sub(bones.RFinger1.position)).normalize(); if (palm.dot(grip.at) < 0) palm.negate(); const flatRest = basis(along, palm, new THREE.Quaternion()).invert();
  const elbowAt = new THREE.Vector3(); const wrist = new THREE.Vector3(); const shoulder = new THREE.Vector3(); let curl = 1;
  function curlTo(k) { if (k === curl) return; curl = k; for (const name of fingers) bones[name].quaternion.slerpQuaternions(flat.get(name), closed.get(name), k); }
  function solve(at, turn, pole) {
    wrist.copy(at); const far = wrist.distanceTo(shoulder); const most = (u + v) * REACH; if (far > most) shoulder.lerp(wrist, 1 - most / far);      // trop loin : l'épaule avance, hors de l'image
    elbow(shoulder, wrist, u, v, pole, elbowAt); a1.subVectors(elbowAt, shoulder); const lower = b1.subVectors(wrist, elbowAt); n1.crossVectors(a1, lower); if (n1.lengthSq() < 1e-8) n1.copy(pole); const bend = n1.clone(); const down = lower.clone();
    upper.position.copy(shoulder); upper.quaternion.copy(basis(a1, bend, q1).multiply(upRest)); const up = q1.copy(upper.quaternion); fore.quaternion.copy(q2.copy(up).invert()).multiply(basis(down, bend, q3).multiply(foreRest));
    // Torsion de la main, partagée avec l'avant-bras.
    const world = q2.copy(up).multiply(fore.quaternion); const local = world.invert().multiply(turn); const free = q3.copy(local).multiply(handRest.clone().invert()); const axis = hand.position.clone().normalize(); const dot = free.x * axis.x + free.y * axis.y + free.z * axis.z; const angle = 2 * Math.atan2(dot, free.w); const roll = new THREE.Quaternion().setFromAxisAngle(axis, Math.atan2(Math.sin(angle), Math.cos(angle)) * TWIST);
    fore.quaternion.multiply(roll); hand.quaternion.copy(roll.invert()).multiply(local);
  }
  // Tenue changée : le bras vient de l'autre maillage, avec ses images. Les points suivent la silhouette tout seuls, ce sont les mêmes tableaux.
  function follow() {
    const { worn, top, sleeve } = hero.hero; const from = worn ? top : corps; material.userData.muscle(worn ? sleeve.muscle : 1); if (from.geometry === shown) return; shown = from.geometry; geometry.dispose(); geometry = armGeometry(from.geometry, names); mesh.geometry = geometry;
    const { map, normalMap, roughnessMap } = from.material; Object.assign(material, { map, normalMap, roughnessMap }); if (worn) material.userData.cloth(sleeve.clarte); material.userData.tint('haut', worn ? sleeve.color : null);
  }
  hero.hero?.watch(follow);
  return {
    group, mesh, names,
    // Silhouette et tenue du héros (Game.body().look).
    wear: (look) => hero.dress({ corps: look }),
    // Pénombre, courant coupé : lumière que le ciel ajoute (0 : lumière ordinaire).
    night,
    // Main refermée sur un manche. at : milieu de la prise ; axis : sens du manche ; roll : tour de la main autour de lui ; from : épaule.
    hold({ at, axis, roll = 0, from, pole, squeeze = 1 }) {
      curlTo(squeeze); const ref = Math.abs(axis.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0); const socket = basis(axis, ref, new THREE.Quaternion()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), roll));
      const turn = socket.multiply(grip.turn.clone().invert()); shoulder.copy(from); solve(at.clone().sub(grip.at.clone().applyQuaternion(turn)), turn, pole);
    },
    // Main à plat. at : point sous les doigts ; out : normale de la surface (vers la main) ; fingers : sens des doigts.
    press({ at, out, fingers: way, from, pole }) {
      curlTo(FLAT_CURL); const inward = out.clone().negate(); const turn = basis(way.clone().addScaledVector(inward, -way.dot(inward)), inward, new THREE.Quaternion()).multiply(flatRest); shoulder.copy(from);
      solve(at.clone().sub(along.clone().multiplyScalar(0.105).add(palm.clone().multiplyScalar(0.022)).applyQuaternion(turn)), turn, pole);
    },
    get triangles() { return geometry.index.count / 3; },
    dispose() { geometry.dispose(); material.dispose(); hero.dispose(); group.removeFromParent(); },
  };
}
