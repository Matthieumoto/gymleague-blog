// Matériel de salle construit avec des formes simples : aucun fichier à télécharger.
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

const acier = new MeshStandardMaterial({ color: 0xb9bcc2, metalness: 0.75, roughness: 0.32 });
const cadre = new MeshStandardMaterial({ color: 0x34363c, metalness: 0.3, roughness: 0.55 });
const cuir = new MeshStandardMaterial({ color: 0x1f2024, roughness: 0.75 });
const fonte = new MeshStandardMaterial({ color: 0x2b2d31, metalness: 0.2, roughness: 0.6 });
const orange = new MeshStandardMaterial({ color: 0xff6a13, roughness: 0.55 });

function pose(m, p, r) {
  m.position.set(...p);
  if (r) m.rotation.set(...r);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
const boite = (t, p, mat = cadre, r) => pose(new Mesh(new BoxGeometry(...t), mat), p, r);
const cylindre = (r, l, p, mat = acier, rot) => pose(new Mesh(new CylinderGeometry(r, r, l, 28), mat), p, rot);
const groupe = (...m) => new Group().add(...m);
const COUCHE = [0, 0, Math.PI / 2];

/** Tube entre deux points. */
export function tube(a, b, r = 0.022, mat = cadre) {
  const [A, B] = [new Vector3(...a), new Vector3(...b)];
  const m = cylindre(r, 1, [0, 0, 0], mat);
  tendre(m, A, B);
  return m;
}
export function tendre(m, A, B) {
  const d = B.clone().sub(A);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.scale.y = d.length();
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), d.normalize());
}

function disque(x, r, e, mat = fonte) {
  return groupe(cylindre(r, e, [x, 0, 0], mat, COUCHE), cylindre(r * 0.72, e + 0.004, [x, 0, 0], cadre, COUCHE), cylindre(0.045, e + 0.012, [x, 0, 0], acier, COUCHE));
}

export function barre({ longueur = 1.75, disques = [[0.225, 0.035, true]] } = {}) {
  const g = groupe(cylindre(0.014, longueur, [0, 0, 0], acier, COUCHE));
  const manchon = longueur * 0.19;
  for (const s of [1, -1]) {
    const debut = longueur / 2 - manchon;
    g.add(cylindre(0.024, manchon, [s * (debut + manchon / 2), 0, 0], acier, COUCHE), cylindre(0.034, 0.02, [s * debut, 0, 0], acier, COUCHE));
    let x = debut + 0.012;
    for (const [r, e, vif] of disques) {
      g.add(disque(s * (x + e / 2), r, e, vif ? orange : fonte));
      x += e + 0.003;
    }
    g.add(cylindre(0.036, 0.022, [s * (x + 0.012), 0, 0], acier, COUCHE));
  }
  return g;
}

export function haltere() {
  const g = groupe(cylindre(0.014, 0.15, [0, 0, 0], acier, COUCHE));
  for (const s of [1, -1]) g.add(cylindre(0.058, 0.05, [s * 0.092, 0, 0], fonte, COUCHE), cylindre(0.05, 0.022, [s * 0.128, 0, 0], orange, COUCHE));
  return g;
}

export const poids = (r = 0.16, e = 0.035) => groupe(cylindre(r, e, [0, 0, 0], orange), cylindre(r * 0.7, e + 0.004, [0, 0, 0], cadre), cylindre(0.03, e + 0.01, [0, 0, 0], acier));

/** Banc : assise de zA à zB (haut à 0,42 m) ; dossier relevé d'un angle si demandé. */
export function banc({ zA = -0.86, zB = 0.3, haut = 0.42, dossier = 0, largeur = 0.28 } = {}) {
  const g = new Group();
  const e = 0.07;
  if (dossier) {
    const l = 0.8;
    g.add(boite([largeur, e, zB - zA], [0, haut - e / 2, (zA + zB) / 2], cuir));
    const d = groupe(boite([largeur, e, l], [0, -e / 2, -l / 2], cuir));
    d.position.set(0, haut, zA);
    d.rotation.x = dossier;
    g.add(d);
    const h = haut + Math.sin(dossier) * 0.55 - 0.08;
    g.add(tube([0, 0.03, zA - 0.35], [0, h, zA - Math.cos(dossier) * 0.52], 0.025));
    zA -= 0.42;
  } else g.add(boite([largeur, e, zB - zA], [0, haut - e / 2, (zA + zB) / 2], cuir));
  for (const z of [zA + 0.12, zB - 0.1]) {
    if (!dossier || z > zA + 0.2) g.add(boite([0.05, haut - e, 0.05], [0, (haut - e) / 2, z]));
    g.add(boite([0.42, 0.04, 0.05], [0, 0.02, z]));
  }
  g.add(boite([0.05, 0.04, zB - zA - 0.2], [0, 0.05, (zA + zB) / 2]));
  return g;
}

/** Montants avec crochets, pour banc ou squat. */
export function montants({ z, haut, x = 0.56, crochet = haut, socle = 0.5 }) {
  const g = new Group();
  for (const s of [1, -1]) {
    g.add(boite([0.055, haut + 0.06, 0.055], [s * x, (haut + 0.06) / 2, z]), boite([0.06, 0.04, socle], [s * x, 0.02, z]));
    g.add(boite([0.05, 0.02, 0.09], [s * x, crochet - 0.027, z + 0.06], orange));
  }
  g.add(boite([2 * x, 0.05, 0.05], [0, 0.05, z - socle / 2 + 0.03]));
  return g;
}

export function portique({ haut = 2.12, z = 0 } = {}) {
  const g = groupe(cylindre(0.015, 1.3, [0, haut, z], acier, COUCHE));
  for (const s of [1, -1]) g.add(boite([0.06, haut + 0.04, 0.06], [s * 0.66, (haut + 0.04) / 2, z]), boite([0.07, 0.04, 0.9], [s * 0.66, 0.02, z]));
  g.add(boite([1.32, 0.06, 0.06], [0, haut + 0.05, z]));
  return g;
}

export function tirage() {
  const g = new Group();
  g.add(boite([0.36, 0.07, 0.36], [0, 0.445, 0], cuir), boite([0.06, 0.41, 0.06], [0, 0.205, 0.05]), boite([0.07, 0.05, 1.05], [0, 0.025, 0.35]), boite([0.6, 0.05, 0.07], [0, 0.025, -0.15]));
  g.add(boite([0.07, 2.12, 0.07], [0, 1.06, 0.85]), boite([0.06, 0.06, 0.82], [0, 2.1, 0.49]), boite([0.55, 0.05, 0.07], [0, 0.025, 0.85]));
  g.add(cylindre(0.055, 0.03, [0, 2.04, 0.13], acier, COUCHE), cylindre(0.055, 0.03, [0, 2.04, 0.85], acier, COUCHE));
  g.add(cylindre(0.05, 0.46, [0, 0.665, 0.22], cuir, COUCHE), boite([0.05, 0.05, 0.62], [0, 0.665, 0.53]));
  for (let i = 0; i < 8; i++) g.add(boite([0.24, 0.045, 0.12], [0, 0.1 + i * 0.05, 0.97], i < 3 ? orange : fonte));
  return g;
}

export function barreTirage() {
  const g = groupe(cylindre(0.014, 0.66, [0, 0, 0], acier, COUCHE));
  for (const s of [1, -1]) g.add(tube([s * 0.33, 0, 0], [s * 0.48, -0.055, 0], 0.014, acier));
  g.add(cylindre(0.008, 0.09, [0, 0.045, 0], acier));
  return g;
}

export function siegeAdducteurs() {
  const g = groupe(boite([0.38, 0.08, 0.4], [0, 0.375, 0.03], cuir), boite([0.38, 0.75, 0.08], [0, 0.775, -0.25], cuir, [-0.16, 0, 0]));
  g.add(boite([0.08, 0.335, 0.3], [0, 0.167, 0]), boite([0.07, 0.04, 0.9], [0, 0.02, 0]), boite([0.62, 0.04, 0.07], [0, 0.02, -0.4]), boite([0.06, 0.95, 0.06], [0, 0.475, -0.36]));
  for (const s of [1, -1]) g.add(tube([s * 0.19, 0.36, -0.04], [s * 0.255, 0.5, -0.04], 0.012, acier), tube([s * 0.255, 0.515, -0.05], [s * 0.255, 0.515, 0.09], 0.014, cuir));
  return g;
}
export const coussin = () => groupe(cylindre(0.05, 0.22, [0, 0, 0], cuir), cylindre(0.052, 0.025, [0, 0.1, 0], orange), cylindre(0.052, 0.025, [0, -0.1, 0], orange));
export const marche = () => groupe(boite([0.7, 0.1, 0.3], [0, 0.05, 0.02], cuir), boite([0.7, 0.012, 0.3], [0, 0.1, 0.02], orange));
export const tapis = () => boite([0.62, 0.025, 1.7], [0, 0.0125, 0], cuir);
export const caisse = (t, p) => boite(t, p, cuir);
