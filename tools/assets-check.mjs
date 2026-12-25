// Contrôle des modèles 3D de Gym Tycoon : lit les .glb sans dépendance et vérifie poids, triangles, matières, UV, pièces et cotes.
// Usage : node tools/assets-check.mjs [modèle…]    Code de sortie 1 au premier défaut.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JEU = path.join(RACINE, 'static/jeux/gym-tycoon');
const MODELES = path.join(JEU, 'assets/models');
const TEXTURES = path.join(JEU, 'assets/textures');

const MAX_OCTETS = 300 * 1024;
const MAX_TRIANGLES = 15000;
const MOBILIER = Object.freeze({ octets: 150 * 1024, triangles: 8000 });   // plafond propre au mobilier et au décor
const TOLERANCE = 0.05;          // cotes du catalogue, en mètres
const TOLERANCE_SOL = 0.004;     // le modèle touche le sol
const GRILLE_UV = 1024;          // finesse du contrôle de chevauchement d'UV1
const MAX_CHEVAUCHEMENT = 0.002; // part des points couverts par deux triangles (arêtes partagées)
const ECHELLE_UV0 = [0.7, 1.4];  // rapport médian entre UV0 × carreau et dimension réelle (nombre entier de tours autour des cylindres)
// Mètres couverts par un carreau (copie de MATIERES dans tools/blender/commun.py).
const CARREAU = { 'acier-brosse': 0.2, 'chrome-molete': 0.024, 'metal-peint': 0.08, fonte: 0.15, 'metal-use': 0.6, 'cuir-noir': 0.3, 'cuir-use': 0.5, 'mousse-grip': 0.25, caoutchouc: 1, 'tapis-entree': 0.5,
  'bois-comptoir': 1.83, 'mur-peint': 1.4, beton: 3, drap: 0.7 };

const suite = (prefixe, n) => Array.from({ length: n }, (_, i) => `${prefixe}_${String(i + 1).padStart(2, '0')}`);
// max : plafonds propres au modèle. mural : le dos est en z = 0 contre le mur, le modèle ne touche pas le sol.
// pieces : nœuds obligatoires. cotes(DEFS) : dimensions attendues [largeur x, profondeur z, hauteur y ou null] de certaines parties.
export const ATTENDUS = Object.freeze({
  bench: {
    pieces: ['chassis', 'coussin', 'barre', 'disques_g', 'disques_d'],
    cotes: (D) => [{ nom: 'châssis et coussin', sans: ['barre'], w: D.bench.frame, d: D.bench.d }, { nom: 'barre', seul: 'barre', w: D.bench.w }],
  },
  dumbbell: { pieces: ['poignee', 'tete_g', 'tete_d'], cotes: () => [{ nom: 'haltère', w: 0.274, d: 0.11, h: 0.11 }] },
  dumbbell_rack: { pieces: ['cadre', ...suite('slot', 10)], cotes: (D) => [{ nom: 'râtelier', w: D.dumbbell_rack.w, d: D.dumbbell_rack.d }] },
  kettlebell: { pieces: ['kettlebell'], cotes: () => [{ nom: 'kettlebell', w: 0.2, h: 0.28 }] },
  treadmill: { pieces: ['bande', 'rouleau', 'ecran', 'bouton_arret', 'place_client', 'main_g', 'main_d'], cotes: (D) => [{ nom: 'tapis', w: D.treadmill.w, d: D.treadmill.d }] },
  bike_upright: { pieces: ['pedalier', 'pedale_g', 'pedale_d', 'pied_g', 'pied_d', 'volant', 'ecran', 'place_client', 'main_g', 'main_d'], cotes: (D) => [{ nom: 'vélo', w: D.bike_upright.w, d: D.bike_upright.d }] },
  pec_fly: { pieces: ['bras_g', 'bras_d', 'pile_mobile', 'pile_fixe', 'cable', 'place_client', 'main_g', 'main_d'], cotes: (D) => [{ nom: 'pec deck, bras au repos', w: D.pec_fly.w, d: D.pec_fly.d }] },
  lat_pulldown: {
    pieces: ['chassis', 'flanc_g', 'flanc_d', 'assise', 'appuie_cuisses', 'bras_g', 'bras_d', 'disques_g', 'disques_d', 'place_client', 'main_g', 'main_d', 'pied_g', 'pied_d'],
    cotes: (D) => [{ nom: 'tirage, bras au repos', w: D.lat_pulldown.w, d: D.lat_pulldown.d }],
  },
  cable_station: { pieces: ['chassis', 'cote_d', 'cote_g', 'pile_fixe', 'pile_mobile', 'cable', 'cable_avant', 'barre', 'place_client'], cotes: (D) => [{ nom: 'poulie, barre au repos', w: D.cable_station.w, d: D.cable_station.d }] },
  rower: { pieces: ['chassis', 'cage', 'cale_pieds', 'volant', 'siege', 'chaine', 'poignee', 'place_client'], cotes: (D) => [{ nom: 'rameur', w: D.rower.w, d: D.rower.d }] },
  pullup_bar: { pieces: ['chassis', 'cote_d', 'cote_g', 'barre_fixe', 'place_client'], cotes: (D) => [{ nom: 'barre de traction', w: D.pullup_bar.w, d: D.pullup_bar.d }] },
  incline_bench: { pieces: ['chassis', 'montant_d', 'montant_g', 'coussins', 'barre', 'place_client'], cotes: (D) => [{ nom: 'banc incliné', w: D.incline_bench.w, d: D.incline_bench.d }] },
  leg_curl: {
    pieces: ['chassis', 'assise', 'dossier', 'maintien', 'bras', 'rouleau', 'disques', 'place_client', 'genoux', 'cheville_g', 'cheville_d', 'main_g', 'main_d'],
    cotes: (D) => [{ nom: 'leg curl, bras au repos', w: D.leg_curl.w, d: D.leg_curl.d }],
  },
  kettlebell_rack: { pieces: ['cadre', 'cote_g', 'cote_d', 'plateaux', ...suite('slot', 9)], cotes: (D) => [{ nom: 'étagère', w: D.kettlebell_rack.w, d: D.kettlebell_rack.d }] },
  carry_lane: { pieces: ['piste', 'marquage'], cotes: (D) => [{ nom: 'couloir', w: D.carry_lane.w, d: D.carry_lane.d, h: 0.009 }] },
  plate: { pieces: ['disque', 'bague', 'marquage'], cotes: () => [{ nom: 'disque de 20 kg', w: 0.04, h: 0.45, d: 0.45 }] },
  barbell: { pieces: ['barre', 'fourreau_g', 'fourreau_d', 'manchon_g', 'manchon_d'], cotes: () => [{ nom: 'barre olympique', w: 2.2, h: 0.071, d: 0.071 }] },
  // Mobilier et décor (tools/blender/mobilier_*.py)
  lockers: { max: MOBILIER, pieces: ['corps', ...suite('porte', 4), ...suite('numero', 4)], cotes: (D) => [{ nom: 'casiers', w: D.lockers.w, d: D.lockers.d, h: 1.9 }] },
  wc: { max: MOBILIER, pieces: ['cabine', 'porte', 'voyant_porte', 'abattant', 'levier_robinet', 'miroir'], cotes: (D) => [{ nom: 'cabine', w: D.wc.w, d: D.wc.d, h: 2.07 }] },
  water_fountain: { max: MOBILIER, pieces: ['corps', 'bouton'], cotes: () => [{ nom: 'fontaine', w: 0.362, d: 0.37, h: 1.23 }] },
  counter: { max: MOBILIER, pieces: ['corps'], cotes: () => [{ nom: 'comptoir', w: 2, d: 0.6, h: 1.05 }] },
  // Caisse : on la lit de près, tiroir ouvert ; elle a son plafond. Origine au milieu du tiroir, l'imprimante est à côté.
  till: { max: { ...MOBILIER, octets: 200 * 1024 }, pieces: ['corps', 'tiroir', 'ecran', 'ecran_client', 'ticket'], cotes: () => [{ nom: 'caisse', d: 0.39, h: 0.37 }, { nom: 'tiroir', seul: 'tiroir', w: 0.39 }] },
  terminal: { max: MOBILIER, pieces: ['corps', 'ecran'], cotes: () => [{ nom: 'terminal', w: 0.078, h: 0.073 }] },
  bell: { max: MOBILIER, pieces: ['socle', 'bouton'], cotes: () => [{ nom: 'clochette', w: 0.085, d: 0.085, h: 0.064 }] },
  kiosk: { max: MOBILIER, pieces: ['corps', 'ecran', 'voyant'], cotes: () => [{ nom: 'borne', w: 0.34, d: 0.3, h: 1.24 }] },
  desk: { max: MOBILIER, pieces: ['plateau', 'pietement', 'caisson', 'tiroir_1', 'tiroir_2', 'tiroir_3'], cotes: () => [{ nom: 'bureau', w: 1.3, d: 0.6, h: 0.75 }] },
  office_chair: { max: MOBILIER, pieces: ['pied', 'assise', 'roulette_1', 'roulette_5'], cotes: () => [{ nom: 'fauteuil', w: 0.6, h: 0.98 }] },
  computer: { max: MOBILIER, pieces: ['moniteur', 'ecran', 'clavier', 'touches', 'souris'], cotes: () => [{ nom: 'ordinateur', w: 0.55, d: 0.49 }, { nom: 'écran', seul: 'moniteur', w: 0.55, h: 0.39 }] },
  phone: { max: MOBILIER, pieces: ['base', 'combine', 'cordon', 'ecran'], cotes: () => [{ nom: 'téléphone sans cordon', sans: ['cordon'], w: 0.176, d: 0.207 }] },
  shelf: { max: MOBILIER, pieces: ['etagere'], cotes: () => [{ nom: 'étagère', w: 1.3, d: 0.45, h: 2 }] },
  carton: { max: MOBILIER, pieces: ['caisse', 'rabat_avant', 'rabat_arriere', 'rabat_g', 'rabat_d', 'scotch'], cotes: () => [{ nom: 'carton', w: 0.4, d: 0.3, h: 0.3 }] },
  breaker: { max: MOBILIER, mural: true, pieces: ['coffret', 'porte', 'manette'], cotes: () => [{ nom: 'tableau électrique', w: 0.4, h: 0.59 }] },
  valve: { max: MOBILIER, pieces: ['tuyauterie', 'volant'], cotes: () => [{ nom: 'vanne et tuyau', h: 1.3 }] },
  extinguisher: { max: MOBILIER, pieces: ['extincteur', 'goupille', 'support'], cotes: () => [{ nom: 'extincteur', h: 0.55 }] },
  plant: { max: MOBILIER, pieces: ['plante'], cotes: () => [{ nom: 'plante', h: 1.35 }] },
  clock: { max: MOBILIER, mural: true, pieces: ['cadran', 'aiguille_heures', 'aiguille_minutes', 'aiguille_secondes'], cotes: () => [{ nom: 'horloge', w: 0.35, h: 0.35 }] },
});

// --- Lecture du .glb ---------------------------------------------------------------------------------------------

const TYPES = { 5120: [Int8Array, 127], 5121: [Uint8Array, 255], 5122: [Int16Array, 32767], 5123: [Uint16Array, 65535], 5125: [Uint32Array, 1], 5126: [Float32Array, 1] };
const LARGEURS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };

export function lisGlb(fichier) {
  const b = fs.readFileSync(fichier);
  if (b.toString('latin1', 0, 4) !== 'glTF' || b.readUInt32LE(4) !== 2) throw new Error('en-tête glb invalide');
  if (b.readUInt32LE(8) !== b.length) throw new Error('longueur déclarée différente du fichier');
  const n = b.readUInt32LE(12);
  const doc = JSON.parse(b.toString('utf8', 20, 20 + n));
  return { doc, bin: b.subarray(28 + n), octets: b.length };
}

function accesseur({ doc, bin }, i) {
  const a = doc.accessors[i]; const vue = doc.bufferViews[a.bufferView]; const [T, max] = TYPES[a.componentType]; const n = LARGEURS[a.type];
  const pas = vue.byteStride ?? n * T.BYTES_PER_ELEMENT; const debut = bin.byteOffset + (vue.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const dv = new DataView(bin.buffer); const lit = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  const out = new Float64Array(a.count * n);
  for (let k = 0; k < a.count; k += 1) for (let c = 0; c < n; c += 1) out[k * n + c] = dv[lit](debut + k * pas + c * T.BYTES_PER_ELEMENT, true) / (a.normalized ? max : 1);
  return out;
}

// Matrices en colonnes, comme dans glTF.
const produit = (a, b) => { const r = new Array(16).fill(0); for (let c = 0; c < 4; c += 1) for (let l = 0; l < 4; l += 1) for (let k = 0; k < 4; k += 1) r[c * 4 + l] += a[k * 4 + l] * b[c * 4 + k]; return r; };
const applique = (m, x, y, z) => [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]];
function matrice(nd) {
  if (nd.matrix) return nd.matrix;
  const [x, y, z, w] = nd.rotation ?? [0, 0, 0, 1]; const [sx, sy, sz] = nd.scale ?? [1, 1, 1]; const [tx, ty, tz] = nd.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1];
}

// Liste plate des nœuds : nom, chemin des ancêtres, matrice dans le repère du modèle.
function noeuds(doc) {
  const out = []; const visite = (i, parent, ancetres) => {
    const nd = doc.nodes[i]; const m = produit(parent, matrice(nd)); const lignee = [...ancetres, nd.name];
    out.push({ nom: nd.name, lignee, m, mesh: nd.mesh }); for (const e of nd.children ?? []) visite(e, m, lignee);
  };
  for (const r of doc.scenes[doc.scene ?? 0].nodes) visite(r, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []);
  return out;
}

// --- Contrôles ---------------------------------------------------------------------------------------------------

function boite(glb, liste) {
  const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
  for (const nd of liste) {
    if (nd.mesh === undefined) continue;
    for (const p of glb.doc.meshes[nd.mesh].primitives) {
      const v = accesseur(glb, p.attributes.POSITION);
      for (let i = 0; i < v.length; i += 3) applique(nd.m, v[i], v[i + 1], v[i + 2]).forEach((a, k) => { min[k] = Math.min(min[k], a); max[k] = Math.max(max[k], a); });
    }
  }
  return { min, max, taille: max.map((a, k) => a - min[k]) };
}

function chevauchementUv1(triangles) {
  const vu = new Uint8Array(GRILLE_UV * GRILLE_UV); let pleins = 0; let doubles = 0;
  for (const [ax, ay, bx, by, cx, cy] of triangles) {
    const aire = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(aire) < 1e-6) continue;
    const s = Math.sign(aire); const bord = (x0, y0, x1, y1, x, y) => ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) * s;
    for (let j = Math.max(0, Math.floor(Math.min(ay, by, cy))); j <= Math.min(GRILLE_UV - 1, Math.max(ay, by, cy)); j += 1) {
      for (let i = Math.max(0, Math.floor(Math.min(ax, bx, cx))); i <= Math.min(GRILLE_UV - 1, Math.max(ax, bx, cx)); i += 1) {
        const x = i + 0.5; const y = j + 0.5;
        if (bord(ax, ay, bx, by, x, y) <= 1e-7 || bord(bx, by, cx, cy, x, y) <= 1e-7 || bord(cx, cy, ax, ay, x, y) <= 1e-7) continue;
        if (vu[j * GRILLE_UV + i]) doubles += 1; else { vu[j * GRILLE_UV + i] = 1; pleins += 1; }
      }
    }
  }
  return { part: doubles / Math.max(1, pleins), rempli: pleins / vu.length };
}

const mediane = (t) => { const s = [...t].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : NaN; };

function geometrie(glb, defauts) {
  const uv1 = []; const echelles = {}; let inverses = 0; let total = 0;
  glb.doc.meshes.forEach((mesh) => mesh.primitives.forEach((p) => {
    const manque = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'].filter((c) => p.attributes[c] === undefined);
    if (manque.length) { defauts.push(`${mesh.name} : attribut absent ${manque.join(', ')}`); return; }
    const [P, N, A, B] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'].map((c) => accesseur(glb, p.attributes[c])); const I = accesseur(glb, p.indices);
    if (B.some((x) => x < 0 || x > 1)) defauts.push(`${mesh.name} : UV1 hors du carré 0-1`);
    const surface = (glb.doc.materials[p.material]?.name ?? '').split('.')[0]; const taille = CARREAU[surface] ?? 1; const mesures = (echelles[surface] ??= []);
    for (let t = 0; t < I.length; t += 3) {
      const [a, b, c] = [I[t], I[t + 1], I[t + 2]]; const e = (i, j, V, n) => Array.from({ length: n }, (_, k) => V[j * n + k] - V[i * n + k]);
      const u = e(a, b, P, 3); const v = e(a, c, P, 3); const nx = u[1] * v[2] - u[2] * v[1]; const ny = u[2] * v[0] - u[0] * v[2]; const nz = u[0] * v[1] - u[1] * v[0];
      const aire = Math.hypot(nx, ny, nz); total += 1;
      if (aire > 1e-9 && (nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2])) < 0) inverses += 1;
      const p0 = e(a, b, A, 2); const p1 = e(a, c, A, 2); const aireUv = Math.abs(p0[0] * p1[1] - p0[1] * p1[0]) * taille * taille;
      if (aire > 1e-7) mesures.push(Math.sqrt(aireUv / aire));
      uv1.push([a, b, c].flatMap((i) => [B[i * 2] * GRILLE_UV, B[i * 2 + 1] * GRILLE_UV]));
    }
  }));
  if (inverses / total > 0.002) defauts.push(`${inverses} triangles sur ${total} à l'envers de leur normale`);
  for (const [s, m] of Object.entries(echelles)) { const x = mediane(m); if (!(x >= ECHELLE_UV0[0] && x <= ECHELLE_UV0[1])) defauts.push(`${s} : UV0 pas à l'échelle réelle (rapport ${x.toFixed(2)})`); }
  const c = chevauchementUv1(uv1); if (c.part > MAX_CHEVAUCHEMENT) defauts.push(`UV1 : ${(c.part * 100).toFixed(2)} % de chevauchement`);
  return c;
}

function cotes(glb, liste, attendu, DEFS, defauts) {
  const tout = boite(glb, liste); const mesures = [];
  if (attendu.mural) { if (Math.abs(tout.max[2]) > TOLERANCE_SOL) defauts.push(`le dos ne touche pas le mur (z max ${tout.max[2].toFixed(3)} m)`); } else if (Math.abs(tout.min[1]) > TOLERANCE_SOL) defauts.push(`le modèle ne touche pas le sol (y min ${tout.min[1].toFixed(3)} m)`);
  for (const c of attendu.cotes(DEFS)) {
    const partie = liste.filter((n) => (c.seul ? n.lignee.includes(c.seul) : !(c.sans ?? []).some((s) => n.lignee.includes(s)))); const b = boite(glb, partie);
    mesures.push(`${c.nom} ${b.taille.map((x) => x.toFixed(2)).join(' × ')}`);
    for (const [axe, valeur, k] of [['largeur', c.w, 0], ['hauteur', c.h, 1], ['profondeur', c.d, 2]]) {
      if (valeur === undefined) continue;
      if (Math.abs(b.taille[k] - valeur) > TOLERANCE) defauts.push(`${c.nom} : ${axe} ${b.taille[k].toFixed(3)} m au lieu de ${valeur} m`);
      if (k !== 1 && Math.abs(b.min[k] + b.max[k]) / 2 > TOLERANCE / 2) defauts.push(`${c.nom} : décentré de ${((b.min[k] + b.max[k]) / 2).toFixed(3)} m en ${axe}`);
    }
  }
  return { hauteur: tout.max[1], mesures };
}

export function controle(nom, DEFS, dossier = MODELES) {
  const defauts = []; const glb = lisGlb(path.join(dossier, `${nom}.glb`)); const { doc } = glb; const liste = noeuds(doc); const attendu = ATTENDUS[nom];
  const triangles = liste.reduce((s, n) => s + (n.mesh === undefined ? 0 : doc.meshes[n.mesh].primitives.reduce((a, p) => a + doc.accessors[p.indices].count / 3, 0)), 0);
  const sommets = doc.meshes.reduce((s, m) => s + m.primitives.reduce((a, p) => a + doc.accessors[p.attributes.POSITION].count, 0), 0);
  const { octets: maxOctets = MAX_OCTETS, triangles: maxTriangles = MAX_TRIANGLES } = attendu?.max ?? {};
  if (glb.octets > maxOctets) defauts.push(`${(glb.octets / 1024).toFixed(0)} Ko, plus que ${maxOctets / 1024} Ko`);
  if (triangles > maxTriangles) defauts.push(`${triangles} triangles, plus que ${maxTriangles}`);
  if ((doc.images ?? []).length || (doc.textures ?? []).length) defauts.push('image embarquée');
  const connues = new Set(fs.readdirSync(TEXTURES)); const matieres = (doc.materials ?? []).map((m) => m.name);
  for (const m of matieres) if (!connues.has(m.split('.')[0])) defauts.push(`matière inconnue : ${m}`);
  if (doc.meshes.some((m) => m.primitives.some((p) => p.material === undefined))) defauts.push('partie sans matière');
  const uv = geometrie(glb, defauts); const noms = new Set(liste.map((n) => n.nom));
  let taille = { hauteur: boite(glb, liste).max[1], mesures: [] };
  if (attendu) { for (const p of attendu.pieces) if (!noms.has(p)) defauts.push(`pièce absente : ${p}`); taille = cotes(glb, liste, attendu, DEFS, defauts); } else defauts.push('modèle sans fiche dans ATTENDUS');
  return { nom, defauts, octets: glb.octets, triangles, sommets, matieres, appels: doc.meshes.reduce((s, m) => s + m.primitives.length, 0), uv, ...taille };
}

async function principal(demandes) {
  const { DEFS } = await import(pathToFileURL(path.join(JEU, 'js/data/catalog.js')).href);
  const noms = demandes.length ? demandes : [...new Set([...Object.keys(ATTENDUS), ...fs.readdirSync(MODELES).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4))])];
  let mauvais = 0; const dire = (l) => process.stdout.write(`${l}\n`);
  for (const nom of noms) {
    let r; try { r = controle(nom, DEFS); } catch (e) { r = { nom, defauts: [e.message] }; }
    dire(`${r.defauts.length ? 'ERREUR' : 'OK    '} ${nom} : ${r.octets ? `${(r.octets / 1024).toFixed(0)} Ko, ${r.triangles} triangles, ${r.sommets} sommets, ${r.appels} parties, hauteur ${r.hauteur.toFixed(2)} m, UV1 rempli à ${(r.uv.rempli * 100).toFixed(0)} %` : 'illisible'}`);
    if (r.octets) dire(`       cotes (x × y × z) : ${r.mesures.join(' ; ')}\n       matières : ${r.matieres.join(', ')}`);
    for (const d of r.defauts) { mauvais += 1; dire(`       - ${d}`); }
  }
  process.exitCode = mauvais ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await principal(process.argv.slice(2));
