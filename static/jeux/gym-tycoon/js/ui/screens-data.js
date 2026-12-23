// Planche des écrans, partie pure : une case par écran, aux proportions de sa dalle. Testée sous Node.
export const SCREENS = Object.freeze({ width: 1024, height: 1024 });

const cell = (x, y, w, h) => Object.freeze({ x, y, w, h });
// Écrans qui ont leur planche à eux, lue de près : la caisse. Sa case en prend toute la place.
export const OWN = Object.freeze({ caisse: Object.freeze({ width: 1024, height: 640, cell: cell(0, 0, 1024, 640) }) });
const CELLS = Object.freeze({
  tapis: Object.freeze([cell(0, 0, 512, 172), cell(512, 0, 512, 172)]),
  ordinateur: Object.freeze([cell(0, 176, 640, 360)]),
  velo: Object.freeze([cell(644, 176, 380, 212), cell(644, 392, 380, 212)]),
  borne: Object.freeze([cell(0, 540, 300, 290)]),
  client: Object.freeze([cell(728, 608, 292, 94)]),
  terminal: Object.freeze([cell(728, 706, 200, 154)]),
  telephone: Object.freeze([cell(728, 864, 200, 88)]),
});
export const KINDS = Object.freeze(Object.keys(CELLS));      // ceux de la planche commune
// Case du n-ième écran d'un genre, ou null s'il n'y en a plus.
export const cellOf = (kind, n = 0) => (Object.hasOwn(OWN, kind) && n === 0 ? OWN[kind].cell : Object.hasOwn(CELLS, kind) ? CELLS[kind][n] ?? null : null);

const two = (v) => String(Math.floor(v)).padStart(2, '0');
export const minutes = (seconds) => { const s = Math.max(0, Number.isFinite(seconds) ? seconds : 0); return `${two(s / 60)}:${two(s % 60)}`; };
export const clockText = (hour) => { const total = Math.round((Number.isFinite(hour) ? hour : 0) * 60); return `${Math.floor(total / 60) % 24} h ${two(total % 60)}`; };
