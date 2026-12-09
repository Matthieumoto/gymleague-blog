// Le son « huss » est embarqué en base64 dans un module JS (déployable comme du texte).
import test from 'node:test';
import assert from 'node:assert/strict';
import { HUSS_MP3_BASE64, hussArrayBuffer } from '../../static/jeu/js/huss-data.js';

test('le huss embarqué est un MP3 court et valide', () => {
  assert.match(HUSS_MP3_BASE64, /^[A-Za-z0-9+/]+=*$/);
  const bytes = new Uint8Array(hussArrayBuffer());
  assert.ok(bytes.length > 1000 && bytes.length < 20000, `taille ${bytes.length}`);
  const id3 = bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33;
  const sync = bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
  assert.ok(id3 || sync, 'en-tête MP3');
});

test('chaque appel rend un tampon neuf (decodeAudioData peut le détacher)', () => {
  assert.notEqual(hussArrayBuffer(), hussArrayBuffer());
});
