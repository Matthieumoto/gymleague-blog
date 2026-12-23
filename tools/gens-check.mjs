// Contrôle des personnages : poids, triangles, squelette, poids de peau, formes, animations communes, licence.
// node tools/gens-check.mjs  → une ligne par personnage, code de sortie 1 si un contrôle échoue.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO, PEOPLE, moveName } from '../static/jeux/gym-tycoon/js/ui/people-data.js';

const DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../static/jeux/gym-tycoon/assets/people');
export const LIMITS = Object.freeze({ person: 1024 * 1024, total: 9 * 1024 * 1024, full: 10000, light: 2500, bones: 54, map: 2048, outfits: 220 * 1024 });
const COUNT = Object.freeze({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 });
const ARRAYS = Object.freeze({ 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array });

export function readGlb(path) {
  const b = readFileSync(path); if (b.toString('latin1', 0, 4) !== 'glTF' || b.readUInt32LE(8) !== b.length) throw new Error(`fichier abîmé : ${path}`);
  const n = b.readUInt32LE(12); const json = JSON.parse(b.toString('utf8', 20, 20 + n)); return { json, bin: b.subarray(20 + n + 8) };
}
export function values({ json, bin }, i) {
  const a = json.accessors[i]; const v = json.bufferViews[a.bufferView]; const T = ARRAYS[a.componentType]; const n = COUNT[a.type]; const step = v.byteStride ?? n * T.BYTES_PER_ELEMENT; const out = new Float64Array(a.count * n);
  for (let e = 0; e < a.count; e += 1) { const at = v.byteOffset + (a.byteOffset ?? 0) + e * step; const piece = new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)); out.set(piece, e * n); }
  return out;
}
const webpSize = (path) => { const b = readFileSync(path); if (b.toString('latin1', 8, 12) !== 'WEBP') throw new Error(`pas un WebP : ${path}`); const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]; if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]; const v = b.readUInt32LE(21); return [(v & 0x3fff) + 1, ((v >> 14) & 0x3fff) + 1]; };

function checkPerson(id) {
  const faults = []; const need = (ok, text) => { if (!ok) faults.push(text); }; const folder = join(DIR, id); const files = readdirSync(folder); const weight = files.reduce((s, f) => s + statSync(join(folder, f)).size, 0);
  const g = readGlb(join(folder, 'modele.glb')); const { json } = g; const mesh = (name) => json.meshes.find((m) => m.name === name); const triangles = (name) => (mesh(name) ? json.accessors[mesh(name).primitives[0].indices].count / 3 : 0);
  need(weight < LIMITS.person, `${Math.round(weight / 1024)} Ko, 1 Mo au plus`); need(!json.images?.length, 'image embarquée'); need(json.skins.length === 1 && json.skins[0].joints.length === LIMITS.bones, 'squelette incomplet'); need(json.asset.extras?.sexe === PEOPLE[id].sexe, 'sexe du squelette différent de la table');
  const hair = triangles('cheveux'); need(triangles('corps') + hair <= LIMITS.full, 'trop de triangles'); need(triangles('corps-leger') > 500 && triangles('corps-leger') + hair <= LIMITS.light, 'version légère trop lourde ou vide');
  const shapes = mesh('corps').extras?.targetNames ?? []; for (const s of ['clin', 'sourire', 'carrure']) need(shapes.includes(s), `forme absente : ${s}`);
  const far = mesh('corps-leger').extras?.targetNames ?? []; for (const s of ['carrure']) need(far.includes(s), `forme absente de loin : ${s}`);
  for (const m of json.meshes) {
    const { attributes } = m.primitives[0]; const w = values(g, attributes.WEIGHTS_0); let bad = 0; for (let i = 0; i < w.length; i += 4) if (Math.abs(w[i] + w[i + 1] + w[i + 2] + w[i + 3] - 255) > 1) bad += 1; need(bad === 0, `${m.name} : ${bad} sommets mal pondérés`);
    const p = values(g, attributes.POSITION); need(p.every(Number.isFinite), `${m.name} : position invalide`); if (m.name === 'corps') { let low = 9; let high = 0; for (let i = 1; i < p.length; i += 3) { low = Math.min(low, p[i]); high = Math.max(high, p[i]); } need(Math.abs(low) < 0.01 && high > 1.6 && high < 1.95, `taille ${low.toFixed(3)} à ${high.toFixed(2)} m`); }
  }
  for (const map of ['color', 'normal', 'orm', ...(hair ? ['cheveux'] : [])]) { const path = join(folder, `${map}.webp`); if (!existsSync(path)) { need(false, `${map}.webp absent`); continue; } need(Math.max(...webpSize(path)) <= LIMITS.map, `${map}.webp trop grand`); }
  return { id, weight, full: triangles('corps') + hair, light: triangles('corps-leger') + hair, faults };
}

// Tenues et coupes du héros (heros-tenues/), chargées à la demande : pièces complètes, coupes accordées à son corps, poids tenu.
function checkOutfits() {
  const faults = []; const need = (ok, text) => { if (!ok) faults.push(`tenues : ${text}`); }; const folder = join(DIR, 'heros-tenues'); const weight = readdirSync(folder).reduce((s, f) => s + statSync(join(folder, f)).size, 0); need(weight <= LIMITS.outfits, `${Math.round(weight / 1024)} Ko`);
  const g = readGlb(join(folder, 'tenues.glb')); const at = (name) => g.json.meshes.find((m) => m.name === name)?.primitives[0]; for (const n of ['torse', 'epaule', 'bras', 'manche']) need(at(n), `pièce absente : ${n}`);
  const hero = readGlb(join(DIR, HERO, 'modele.glb')).json; const body = hero.meshes.find((m) => m.name === 'corps').primitives[0]; const points = hero.accessors[body.attributes.POSITION].count; need(hero.asset.extras.sans_haut > 0 && hero.asset.extras.sans_haut * 3 < hero.accessors[body.indices].count, 'le sweat n’est pas à part');
  for (const n of ['courte', 'degrade']) { const p = at(`coupe-${n}`); need(p && existsSync(join(folder, `coupe-${n}.webp`)), `coupe absente : ${n}`); if (p) need(Math.max(...values(g, p.attributes._RANG)) < points, `coupe ${n} : faite pour un autre corps`); }
  return faults;
}

function checkMoves() {
  const faults = []; const g = readGlb(join(DIR, 'animations.glb')); const clips = new Set(g.json.animations.map((a) => a.name)); const { mouvements, prises } = JSON.parse(readFileSync(join(DIR, 'mouvements.json'), 'utf8'));
  for (const [name, bySex] of Object.entries(mouvements)) for (const sexe of ['h', 'f']) { if (!clips.has(moveName(name, sexe))) faults.push(`animation absente : ${moveName(name, sexe)}`); if (!(bySex[sexe]?.duree > 0)) faults.push(`durée absente : ${name}`); }
  for (const sexe of ['h', 'f']) for (const side of ['L', 'R']) if (prises?.[sexe]?.[side]?.tour?.length !== 4) faults.push(`prise absente : ${sexe} ${side}`);
  if (!readFileSync(join(DIR, 'LICENCE-ROCKETBOX.txt'), 'utf8').includes('MIT License')) faults.push('licence absente');
  return { clips: clips.size, faults };
}

export function checkAll() {
  const people = Object.keys(PEOPLE).map(checkPerson); const moves = checkMoves(); const total = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).reduce((s, e) => s + statSync(join(e.parentPath, e.name)).size, 0);
  const faults = [...people.flatMap((p) => p.faults.map((f) => `${p.id} : ${f}`)), ...moves.faults, ...checkOutfits(), ...(total > LIMITS.total ? [`total ${(total / 1048576).toFixed(1)} Mo, ${LIMITS.total / 1048576} Mo au plus`] : [])];
  return { people, moves, total, faults };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const r = checkAll(); const line = (t) => process.stdout.write(`${t}\n`);
  for (const p of r.people) line(`${p.faults.length ? 'ERREUR' : 'OK'} ${p.id.padEnd(18)} ${String(Math.round(p.weight / 1024)).padStart(4)} Ko  ${p.full} triangles, ${p.light} de loin`);
  line(`${r.moves.clips} animations ; total ${(r.total / 1048576).toFixed(2)} Mo`); for (const f of r.faults) line(`ERREUR ${f}`); process.exitCode = r.faults.length ? 1 : 0;
}
