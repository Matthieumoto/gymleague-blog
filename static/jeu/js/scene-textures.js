// Textures procédurales (canvas) pour sols et murs : dalles de caoutchouc, béton, parpaings, parquet, marbre, peinture.
// Tout reste dans des tons neutres : le grain est du gris, jamais une couleur vive.
import { canvasTex, rng } from './scene-venue-kit.js';

const SIZE = 512;
const hex = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
const shade = (c, k) => `rgb(${[0, 1, 2].map((i) => Math.max(0, Math.min(255, Math.round(hex(c, i) * k)))).join(',')})`;

// Dalle de caoutchouc mat : fin grain gris, joint discret sur les bords (une dalle par texture).
export function tilesTex(base = '#38393d', seed = 5) {
  return canvasTex(SIZE, SIZE, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1800; i += 1) {
      g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.07)';
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(2, 2, w - 4, 2); g.fillRect(2, 2, 2, h - 4);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3;
    g.strokeRect(0, 0, w, h);
  });
}

export function concreteTex(base = '#a3a29e', seed = 3) {
  return canvasTex(SIZE, SIZE, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2200; i += 1) {
      g.fillStyle = r() > 0.5 ? `rgba(255,255,255,${0.02 + r() * 0.04})` : `rgba(0,0,0,${0.02 + r() * 0.05})`;
      g.fillRect(r() * w, r() * h, 2 + r() * 6, 2 + r() * 6);
    }
    g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); // joint de dilatation
  });
}

// Mur de parpaings peints : joints fins, léger écart de teinte entre blocs.
export function blockTex(base = '#c9c8c4', seed = 4) {
  return canvasTex(SIZE, SIZE, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = shade(base, 0.82); g.fillRect(0, 0, w, h);
    const bh = h / 8; const bw = w / 4;
    for (let row = 0; row < 8; row += 1) {
      for (let col = -1; col < 5; col += 1) {
        g.fillStyle = shade(base, 0.96 + r() * 0.08);
        g.fillRect(col * bw + (row % 2 ? bw / 2 : 0) + 2, row * bh + 2, bw - 4, bh - 4);
      }
    }
  });
}

export function parquetTex(light = '#c8a273', seed = 9) {
  return canvasTex(SIZE, SIZE, (g, w, h) => {
    const r = rng(seed);
    const plank = h / 8;
    for (let row = 0; row < 8; row += 1) {
      let x = -r() * 120;
      while (x < w) {
        const len = 150 + r() * 110;
        g.fillStyle = shade(light, 0.92 + r() * 0.14);
        g.fillRect(x, row * plank, len, plank);
        g.strokeStyle = 'rgba(70,45,20,0.35)'; g.lineWidth = 2;
        g.strokeRect(x, row * plank, len, plank);
        g.strokeStyle = 'rgba(90,60,30,0.08)'; g.lineWidth = 1;
        for (let k = 0; k < 3; k += 1) { g.beginPath(); g.moveTo(x, row * plank + 8 + k * 14); g.lineTo(x + len, row * plank + 10 + k * 14); g.stroke(); }
        x += len;
      }
    }
  });
}

// Marbre pâle : veines fines et peu contrastées, joint de dalle clair.
export function marbleTex(base = '#e7e1d5', vein = '#aaa08e', seed = 11) {
  return canvasTex(SIZE, SIZE, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let v = 0; v < 10; v += 1) {
      let x = r() * w; let y = r() * h; let a = r() * 6.28;
      g.strokeStyle = vein; g.globalAlpha = 0.07 + r() * 0.13; g.lineWidth = 0.6 + r() * 1.6;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 40; s += 1) { a += (r() - 0.5) * 0.9; x += Math.cos(a) * 16; y += Math.sin(a) * 16; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(120,110,90,0.35)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  });
}

// Peinture mate : nuage très léger, aucune bande.
export function paintTex(color = '#ecebe8', seed = 2) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},0.006)`;
      g.fillRect(r() * w, r() * h, 20 + r() * 50, 20 + r() * 50);
    }
  });
}
