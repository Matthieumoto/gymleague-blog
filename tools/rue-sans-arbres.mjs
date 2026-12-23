// Retire de rue.glb les tilleuls d'origine : leur ombre reste dans la lumière précalculée (tools/blender/rue.py), mais le jeu dessine lui-même ses
// platanes (js/ui/street-trees.js). À lancer après tools/rue-glb.mjs ; sans effet sur un fichier déjà passé.
// Usage : node tools/rue-sans-arbres.mjs <rue.glb>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';
import { fromGlb, toGlb } from './rue-glb.mjs';

const TYPES = { u8: Uint8Array, u16: Uint16Array, u32: Uint32Array }; const BARK = 8; const WIND = 60;      // couche de l'écorce ; prise au vent au-delà de laquelle une découpe est un rameau
const align = (n) => Math.ceil(n / 4) * 4;

export function withoutTrees(file) {
  const raw = gunzipSync(fromGlb(file)); const length = raw.readUInt32LE(0); const head = JSON.parse(raw.toString('utf8', 4, 4 + length)); const body = new Uint8Array(raw.subarray(4 + length)); let place = 0; const parts = []; let gone = 0;
  const read = (m, name) => { const t = m.tableaux[name]; const n = name === 'index' ? m.triangles * 3 : m.sommets * t.n; return new TYPES[t.type](body.slice(t.a, t.a + n * TYPES[t.type].BYTES_PER_ELEMENT).buffer); };
  const maillages = Object.fromEntries(Object.entries(head.maillages).map(([name, m]) => {
    const cols = Object.fromEntries(Object.keys(m.tableaux).map((k) => [k, read(m, k)])); const n = m.sommets; const high = (i) => m.bas[1] + cols.position[n + i] * m.pas[1] > 0.05;
    const tree = { fixe: (t) => cols.mat[t[0]] === BARK && t.some(high), decoupes: (t) => cols.mat[2 * n + t[0]] > WIND }[name] ?? (() => false);
    const index = []; for (let i = 0; i < cols.index.length; i += 3) { const t = [cols.index[i], cols.index[i + 1], cols.index[i + 2]]; if (tree(t)) gone += 1; else index.push(...t); }
    const rank = new Map(); for (const i of index) if (!rank.has(i)) rank.set(i, rank.size); const keep = [...rank.keys()]; const tableaux = {};
    for (const [k, t] of Object.entries(m.tableaux)) {
      const make = TYPES[t.type]; const out = k === 'index' ? make.from(index, (i) => rank.get(i)) : make.from({ length: keep.length * t.n }, (_, j) => cols[k][Math.floor(j / keep.length) * n + keep[j % keep.length]]); const bytes = Buffer.alloc(align(out.byteLength)); Buffer.from(out.buffer, out.byteOffset, out.byteLength).copy(bytes); parts.push(bytes); tableaux[k] = { ...t, a: place }; place += bytes.length;
    }
    return [name, { ...m, sommets: keep.length, triangles: index.length / 3, tableaux }];
  }));
  if (!gone) return { file, gone }; const text = Buffer.from(JSON.stringify({ ...head, maillages })); const json = Buffer.alloc(align(text.length), 0x20); text.copy(json); const size = Buffer.alloc(4); size.writeUInt32LE(json.length, 0);
  return { file: toGlb(gzipSync(Buffer.concat([size, json, ...parts]), { level: 9 })), gone };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [path] = process.argv.slice(2); if (!path) { process.stderr.write('Usage : node tools/rue-sans-arbres.mjs <rue.glb>\n'); process.exitCode = 1; } else { const before = readFileSync(path); const { file, gone } = withoutTrees(before); writeFileSync(path, file); process.stdout.write(`${path} : ${gone} triangles d'arbres retirés, ${Math.round(before.length / 1024)} → ${Math.round(file.length / 1024)} Ko\n`); }
}
