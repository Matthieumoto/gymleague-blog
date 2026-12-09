// Exports générés dans le navigateur, sans réseau : CSV (Excel français) et PDF minimal (une page ou plus).
// Fonctions pures : elles renvoient une chaîne ou des octets ; le téléchargement est ailleurs (telechargement.js).

// ---------- CSV ----------

const SEPARATEUR = ';';
const DEBUT_FORMULE = /^[=+\-@\t\r]/;

/** Cellule CSV : nombre au format français, texte protégé contre l'interprétation comme formule. */
export function cellule(valeur) {
  if (valeur === null || valeur === undefined) return '';
  if (typeof valeur === 'number') return Number.isFinite(valeur) ? String(valeur).replace('.', ',') : '';
  let texte = String(valeur).replace(/\r?\n/g, ' ');
  if (DEBUT_FORMULE.test(texte)) texte = `'${texte}`;
  return /[";]/.test(texte) ? `"${texte.replace(/"/g, '""')}"` : texte;
}

/** CSV : séparateur « ; », virgule décimale, fins de ligne CRLF. La marque UTF-8 (BOM) est ajoutée au téléchargement. */
export function versCsv(colonnes, lignes) {
  return [colonnes, ...lignes].map((ligne) => ligne.map(cellule).join(SEPARATEUR)).join('\r\n') + '\r\n';
}

// ---------- PDF ----------

const PAGE = { largeur: 595, hauteur: 842, marge: 50 };
const INTERLIGNE_TABLEAU = 15;
const WIN_ANSI = new Map([
  ['’', 0x92], ['‘', 0x91], ['“', 0x93], ['”', 0x94], ['–', 0x96], ['—', 0x97],
  ['…', 0x85], ['€', 0x80], [String.fromCharCode(0x202F), 0x20], [String.fromCharCode(0xA0), 0xA0], ['≈', 0x7E], ['−', 0x2D],
]);

function octets(texte) {
  const sortie = [];
  for (const caractere of texte) {
    const code = caractere.codePointAt(0);
    if (WIN_ANSI.has(caractere)) sortie.push(WIN_ANSI.get(caractere));
    else if (code >= 0x20 && code <= 0xFF && !(code >= 0x7F && code <= 0x9F)) sortie.push(code);
    else sortie.push(0x3F);
  }
  return sortie;
}

/** Texte PDF entre parenthèses, avec échappement des caractères spéciaux (octets WinAnsi en octal). */
function chaine(texte) {
  let s = '(';
  for (const o of octets(texte)) {
    if (o === 0x28 || o === 0x29 || o === 0x5C) s += `\\${String.fromCharCode(o)}`;
    else if (o < 0x20 || o > 0x7E) s += `\\${o.toString(8).padStart(3, '0')}`;
    else s += String.fromCharCode(o);
  }
  return `${s})`;
}

const nb = (n) => String(Math.round(n * 100) / 100);

class Page {
  constructor() { this.ops = []; }
  texte(x, y, contenu, { taille = 10, gras = false, couleur = '0 g' } = {}) {
    this.ops.push(`${couleur} BT /${gras ? 'F2' : 'F1'} ${taille} Tf ${nb(x)} ${nb(y)} Td ${chaine(contenu)} Tj ET`);
  }
  ligne(x1, y1, x2, y2, { epaisseur = 0.5, couleur = '0.6 G' } = {}) {
    this.ops.push(`${couleur} ${epaisseur} w ${nb(x1)} ${nb(y1)} m ${nb(x2)} ${nb(y2)} l S`);
  }
  chemin(points, { epaisseur = 1.5, couleur = '0.85 0.37 0.07 RG' } = {}) {
    if (points.length === 0) return;
    const [premier, ...reste] = points;
    this.ops.push(`${couleur} ${epaisseur} w ${nb(premier.x)} ${nb(premier.y)} m ${reste.map((p) => `${nb(p.x)} ${nb(p.y)} l`).join(' ')} S`);
  }
  point(x, y, r = 2.2) {
    this.ops.push(`0.85 0.37 0.07 rg ${nb(x - r)} ${nb(y - r)} ${nb(2 * r)} ${nb(2 * r)} re f`);
  }
  flux() { return this.ops.join('\n'); }
}

/**
 * @param {object} doc
 * @param {string} doc.titre
 * @param {string[]} doc.lignesResume    Phrases courtes sous le titre
 * @param {{points: {x: number, y: number}[], graduations: {texte: string, y: number}[], etiquettesX: {texte: string, x: number}[], legende: string, largeur: number, hauteur: number, margeGauche: number}|null} doc.courbe
 *        Coordonnées d'un cadre de largeur × hauteur points, origine en haut à gauche, y vers le bas (comme `projeter`).
 * @param {string[]} doc.colonnes
 * @param {string[][]} doc.lignes
 * @param {string} doc.pied
 * @returns {Uint8Array}
 */
export function construirePdf(doc) {
  const pages = [];
  let page = new Page();
  pages.push(page);
  const gauche = PAGE.marge;
  const droite = PAGE.largeur - PAGE.marge;
  let y = PAGE.hauteur - PAGE.marge;

  page.texte(gauche, y, doc.titre, { taille: 18, gras: true });
  y -= 22;
  for (const phrase of doc.lignesResume) {
    page.texte(gauche, y, phrase, { taille: 10, couleur: '0.25 g' });
    y -= 14;
  }
  y -= 8;

  if (doc.courbe) {
    const { largeur, hauteur } = doc.courbe;
    page.texte(gauche, y, doc.courbe.legende, { taille: 9, gras: true });
    y -= 10;
    const haut = y; // le cadre se dessine vers le bas : y PDF = haut - y du cadre
    for (const g of doc.courbe.graduations) {
      page.ligne(gauche + doc.courbe.margeGauche, haut - g.y, gauche + largeur, haut - g.y, { couleur: '0.88 G', epaisseur: 0.4 });
      page.texte(gauche, haut - g.y - 3, g.texte, { taille: 8, couleur: '0.35 g' });
    }
    const points = doc.courbe.points.map((p) => ({ x: gauche + p.x, y: haut - p.y }));
    page.chemin(points);
    for (const p of points) page.point(p.x, p.y);
    for (const e of doc.courbe.etiquettesX) page.texte(gauche + e.x - 14, haut - hauteur + 2, e.texte, { taille: 8, couleur: '0.35 g' });
    y = haut - hauteur - 20;
  }

  const entete = () => {
    const largeurCol = (droite - gauche) / doc.colonnes.length;
    doc.colonnes.forEach((c, i) => page.texte(gauche + i * largeurCol, y, c, { taille: 9, gras: true }));
    page.ligne(gauche, y - 4, droite, y - 4, { couleur: '0.3 G' });
    y -= INTERLIGNE_TABLEAU + 2;
  };
  entete();
  for (const ligne of doc.lignes) {
    if (y < PAGE.marge + 30) {
      page = new Page();
      pages.push(page);
      y = PAGE.hauteur - PAGE.marge;
      entete();
    }
    const largeurCol = (droite - gauche) / doc.colonnes.length;
    ligne.forEach((v, i) => page.texte(gauche + i * largeurCol, y, String(v), { taille: 9 }));
    y -= INTERLIGNE_TABLEAU;
  }
  pages.forEach((p, i) => p.texte(gauche, PAGE.marge - 20, `${doc.pied}  -  page ${i + 1}/${pages.length}`, { taille: 8, couleur: '0.45 g' }));

  return assemblerPdf(pages.map((p) => p.flux()), doc.titre);
}

function assemblerPdf(flux, titre) {
  // Objets : 1 catalogue, 2 pages, 3 et 4 polices, 5 informations, puis (page, contenu) pour chaque page.
  const objets = [];
  const nPages = flux.length;
  const refsPages = flux.map((_, i) => `${6 + i * 2} 0 R`);
  objets.push('<< /Type /Catalog /Pages 2 0 R >>');
  objets.push(`<< /Type /Pages /Kids [${refsPages.join(' ')}] /Count ${nPages} >>`);
  objets.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  objets.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  objets.push(`<< /Title ${chaine(titre)} /Producer (Gym League) >>`);
  flux.forEach((contenu, i) => {
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.largeur} ${PAGE.hauteur}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
    objets.push({ flux: contenu });
  });

  const morceaux = [];
  const decalages = [];
  let longueur = 0;
  const ajouter = (octetsOuTexte) => {
    const bytes = typeof octetsOuTexte === 'string' ? Uint8Array.from(octetsOuTexte, (c) => c.charCodeAt(0) & 0xFF) : octetsOuTexte;
    morceaux.push(bytes);
    longueur += bytes.length;
  };
  ajouter('%PDF-1.4\n');
  objets.forEach((obj, i) => {
    decalages.push(longueur);
    if (typeof obj === 'string') {
      ajouter(`${i + 1} 0 obj\n${obj}\nendobj\n`);
    } else {
      const corps = Uint8Array.from(octetsFlux(obj.flux));
      ajouter(`${i + 1} 0 obj\n<< /Length ${corps.length} >>\nstream\n`);
      ajouter(corps);
      ajouter('\nendstream\nendobj\n');
    }
  });
  const debutXref = longueur;
  ajouter(`xref\n0 ${objets.length + 1}\n0000000000 65535 f \n`);
  for (const d of decalages) ajouter(`${String(d).padStart(10, '0')} 00000 n \n`);
  ajouter(`trailer\n<< /Size ${objets.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${debutXref}\n%%EOF\n`);

  const sortie = new Uint8Array(longueur);
  let position = 0;
  for (const m of morceaux) { sortie.set(m, position); position += m.length; }
  return sortie;
}

// Le flux de contenu ne contient que de l'ASCII : les chaînes PDF échappent déjà tout octet hors 0x20-0x7E.
function octetsFlux(texte) {
  return Array.from(texte, (c) => c.charCodeAt(0) & 0xFF);
}
