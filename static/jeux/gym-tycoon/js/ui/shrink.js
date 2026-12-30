// Texte serré au format DEFLATE brut (RFC 1951, un seul bloc, codes calculés sur le texte), relu par gzinflate côté serveur. Le navigateur sait
// compresser, mais seulement en différé : une page qui se ferme n'attend pas. Ici tout se fait d'un trait.
const WINDOW = 32768; const MIN = 3; const MAX = 258; const HASH = 15; const TRIES = 128; const GOOD = 32;      // GOOD : répétition assez longue pour ne pas chercher mieux un octet plus loin
const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_BITS = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_BITS = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const LITERALS = 286; const DISTANCES = 30; const END = 256; const LONGEST = 15;      // LONGEST : longueur de code permise par le format
const LENGTH_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

const slot = (bases, n) => { let i = bases.length - 1; while (bases[i] > n) i -= 1; return i; };
const mirror = (code, bits) => { let r = 0; for (let i = 0; i < bits; i += 1) r |= ((code >> i) & 1) << (bits - 1 - i); return r; };

function writer(size) {
  const out = new Uint8Array(size); let at = 0; let held = 0; let count = 0;
  return {
    put(value, bits) { held |= value << count; count += bits; while (count >= 8) { out[at] = held & 255; at += 1; held >>>= 8; count -= 8; } },
    done() { if (count > 0) { out[at] = held & 255; at += 1; } return out.slice(0, at); },
  };
}

// Répétitions trouvées : un octet seul, ou sa longueur et sa distance dans le même nombre (dist * 512 + longueur, toujours au-dessus de 512).
function tokensOf(bytes) {
  const n = bytes.length; const tokens = []; const head = new Int32Array(1 << HASH).fill(-1); const prev = new Int32Array(n);
  const key = (i) => ((bytes[i] << 10) ^ (bytes[i + 1] << 5) ^ bytes[i + 2]) & ((1 << HASH) - 1);
  const note = (i) => { if (i + MIN <= n) { const k = key(i); prev[i] = head[k]; head[k] = i; } };
  function match(i) {
    if (i + MIN > n) return 0;
    let len = 0; let dist = 0; const top = Math.min(MAX, n - i); let from = head[key(i)];
    for (let t = 0; t < TRIES && from >= 0 && i - from <= WINDOW && len < top; t += 1, from = prev[from]) {
      if (bytes[from + len] !== bytes[i + len]) continue;
      let l = 0; while (l < top && bytes[from + l] === bytes[i + l]) l += 1;
      if (l > len) { len = l; dist = i - from; }
    }
    return len < MIN ? 0 : dist * 512 + len;
  }
  let i = 0; let found = match(0);
  while (i < n) {
    note(i); const len = found % 512; const next = len < GOOD ? match(i + 1) : 0;
    if (len === 0 || next % 512 > len) { tokens.push(bytes[i]); i += 1; found = next; continue; }
    tokens.push(found); for (let k = i + 1; k < i + len; k += 1) note(k);
    i += len; found = match(i);
  }
  return tokens;
}

// Longueur de code de chaque symbole (Huffman). Code trop long pour le format : les écarts sont réduits, puis on recommence.
function lengthsOf(counts) {
  const nodes = [...counts].flatMap((weight, symbol) => (weight > 0 ? [{ weight, symbol }] : [])).sort((a, b) => a.weight - b.weight);
  const merged = []; let a = 0; let b = 0; const least = () => (b >= merged.length || (a < nodes.length && nodes[a].weight <= merged[b].weight) ? nodes[a++] : merged[b++]);
  for (let k = 1; k < nodes.length; k += 1) { const left = least(); const right = least(); merged.push({ weight: left.weight + right.weight, left, right }); }
  const lengths = new Uint8Array(counts.length); let longest = 0;
  const walk = (node, depth) => { if (node.left) { walk(node.left, depth + 1); walk(node.right, depth + 1); } else { lengths[node.symbol] = depth; longest = Math.max(longest, depth); } };
  walk(merged.at(-1), 0);
  return longest <= LONGEST ? lengths : lengthsOf(counts.map((c) => (c > 0 ? Math.ceil(c / 4) : 0)));
}
// Codes attribués dans l'ordre du format, à partir des seules longueurs.
function codesOf(lengths) {
  const codes = new Uint16Array(lengths.length); let code = 0;
  for (let bits = 1; bits <= LONGEST; bits += 1) { lengths.forEach((l, s) => { if (l === bits) { codes[s] = mirror(code, bits); code += 1; } }); code <<= 1; }
  return codes;
}

export function deflate(bytes) {
  const tokens = tokensOf(bytes); const lit = new Uint32Array(LITERALS); const far = new Uint32Array(DISTANCES);
  lit[0] = 1; lit[END] = 1; far[0] = 1; far[1] = 1;      // au moins deux codes par table, même sans répétition
  for (const t of tokens) { if (t < 256) lit[t] += 1; else { lit[257 + slot(LEN_BASE, t % 512)] += 1; far[slot(DIST_BASE, Math.floor(t / 512))] += 1; } }
  const litBits = lengthsOf(lit); const farBits = lengthsOf(far); const litCodes = codesOf(litBits); const farCodes = codesOf(farBits);
  const w = writer(bytes.length * 2 + 512);
  w.put(1, 1); w.put(2, 2); w.put(LITERALS - 257, 5); w.put(DISTANCES - 1, 5); w.put(LENGTH_ORDER.length - 4, 4);
  for (const s of LENGTH_ORDER) w.put(s < 16 ? 4 : 0, 3);      // les longueurs s'écrivent telles quelles, sur 4 bits
  for (const l of [...litBits, ...farBits]) w.put(mirror(l, 4), 4);
  for (const t of tokens) {
    if (t < 256) { w.put(litCodes[t], litBits[t]); continue; }
    const len = t % 512; const dist = Math.floor(t / 512); const l = slot(LEN_BASE, len); const d = slot(DIST_BASE, dist);
    w.put(litCodes[257 + l], litBits[257 + l]); w.put(len - LEN_BASE[l], LEN_BITS[l]); w.put(farCodes[d], farBits[d]); w.put(dist - DIST_BASE[d], DIST_BITS[d]);
  }
  w.put(litCodes[END], litBits[END]); return w.done();
}
