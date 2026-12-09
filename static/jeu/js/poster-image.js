// Affiche murale remplaçable : le jeu affiche jeu/affiche.png s'il existe (pur, sans three.js, testable sous Node).
// Pour changer l'affiche, il suffit de remplacer ce PNG sur le serveur (format conseillé : 512 × 704, portrait).
// Si le fichier manque ou ne se lit pas, l'affiche dessinée par scene-poster.js reste en place.
export const POSTER_FILE = 'affiche.png';

const FULL = Object.freeze({ repeat: [1, 1], offset: [0, 0] });
const isSize = (n) => Number.isFinite(n) && n > 0;

// Recadrage « cover » : l'image remplit tout le cadre sans être déformée, le surplus est coupé et centré.
// Rend la répétition et le décalage de texture (coordonnées UV, 0..1).
export function coverFit(imgW, imgH, boxW, boxH) {
  if (![imgW, imgH, boxW, boxH].every(isSize)) return FULL;
  const imgRatio = imgW / imgH;
  const boxRatio = boxW / boxH;
  if (imgRatio > boxRatio) {
    const rx = boxRatio / imgRatio;
    return { repeat: [rx, 1], offset: [(1 - rx) / 2, 0] };
  }
  const ry = imgRatio / boxRatio;
  return { repeat: [1, ry], offset: [0, (1 - ry) / 2] };
}

const browserImage = typeof Image === 'function' ? () => new Image() : null;

// Charge l'image ; rend null si elle est absente, illisible ou vide (jamais d'exception).
export function loadPosterImage(url, { createImage = browserImage } = {}) {
  if (!createImage) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = createImage();
    img.decoding = 'async';
    img.onload = () => resolve(isSize(img.naturalWidth) && isSize(img.naturalHeight) ? img : null);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
