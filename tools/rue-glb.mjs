// Range la géométrie de la rue dans un conteneur .glb (glTF binaire 2.0), type de fichier admis dans static/ (src/static_files.php).
// Le bloc binaire est le fichier écrit par tools/blender/rue.py, tel quel ; js/ui/street-load.js le relit.
// Usage : node tools/rue-glb.mjs <rue.bin> <rue.glb>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [MAGIC, JSON_CHUNK, BIN_CHUNK] = [0x46546c67, 0x4e4f534a, 0x004e4942]; const HEAD = 12; const LABEL = 8;

function chunk(type, bytes, filler) {
  const size = Math.ceil(bytes.length / 4) * 4; const out = Buffer.alloc(LABEL + size, filler); out.writeUInt32LE(size, 0); out.writeUInt32LE(type, 4); bytes.copy(out, LABEL);
  return out;
}
// bytes : contenu à ranger. Sa longueur exacte est dans buffers[0].byteLength : le bloc, lui, est arrondi à 4 octets.
export function toGlb(bytes) {
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0', generator: 'Gym League, tools/rue-glb.mjs' }, buffers: [{ byteLength: bytes.length }], extras: { contenu: 'géométrie de la rue, gzip' } })); const parts = [chunk(JSON_CHUNK, json, 0x20), chunk(BIN_CHUNK, bytes, 0)];
  const head = Buffer.alloc(HEAD); head.writeUInt32LE(MAGIC, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(HEAD + parts.reduce((n, p) => n + p.length, 0), 8);
  return Buffer.concat([head, ...parts]);
}
export function fromGlb(file) {
  if (file.length < HEAD + LABEL || file.readUInt32LE(0) !== MAGIC || file.readUInt32LE(8) !== file.length) throw new Error('conteneur .glb abîmé');
  const size = file.readUInt32LE(HEAD); const json = JSON.parse(file.toString('utf8', HEAD + LABEL, HEAD + LABEL + size)); const at = HEAD + LABEL + size + LABEL;
  return file.subarray(at, at + json.buffers[0].byteLength);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [from, to] = process.argv.slice(2); if (!from || !to) { process.stderr.write('Usage : node tools/rue-glb.mjs <rue.bin> <rue.glb>\n'); process.exitCode = 1; } else { const glb = toGlb(readFileSync(from)); writeFileSync(to, glb); process.stdout.write(`${to} : ${Math.round(glb.length / 1024)} Ko\n`); }
}
