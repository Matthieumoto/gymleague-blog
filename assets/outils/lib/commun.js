// Fonctions pures communes aux outils : lecture des nombres saisis, arrondis, format français.

const NOMBRE_SAISI = /^\d+(?:[.,]\d+)?$/;
const TOLERANCE = 1e-9;

/** Nombre saisi (virgule ou point décimal) ; NaN si le texte n'est pas un nombre simple. */
export function parseNombre(valeur) {
  if (typeof valeur === 'number') return Number.isFinite(valeur) ? valeur : NaN;
  if (typeof valeur !== 'string') return NaN;
  const texte = valeur.trim();
  return NOMBRE_SAISI.test(texte) ? Number(texte.replace(',', '.')) : NaN;
}

/** Arrondi au plus proche, moitié vers le haut, à l'abri des erreurs de flottants (41,4999999 devient 42). */
export function arrondir(valeur) {
  return Math.floor(valeur + 0.5 + TOLERANCE);
}

/** Arrondi à une décimale (moitié vers le haut). */
export function arrondirDixieme(valeur) {
  return arrondir(valeur * 10) / 10;
}

/** Nombre au format français ; décimales inutiles retirées sauf si `fixe`. */
export function formaterNombre(valeur, decimales = 2, fixe = false) {
  const texte = valeur.toFixed(decimales);
  const utile = fixe || !texte.includes('.') ? texte : texte.replace(/\.?0+$/, '');
  return utile.replace('.', ',');
}

export function entreBornes(valeur, borne) {
  return Number.isFinite(valeur) && valeur >= borne.min && valeur <= borne.max;
}

export function entierEntreBornes(valeur, borne) {
  return entreBornes(valeur, borne) && Number.isInteger(valeur);
}

export function ecreter(valeur, min, max) {
  return Math.min(max, Math.max(min, valeur));
}

const DATE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Vrai si le texte est une date AAAA-MM-JJ qui existe dans le calendrier. */
export function dateIsoValide(texte) {
  const m = typeof texte === 'string' ? DATE_ISO.exec(texte) : null;
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]);
}

/** Date locale d'un objet Date, au format AAAA-MM-JJ. */
export function dateIsoLocale(date) {
  const deux = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${deux(date.getMonth() + 1)}-${deux(date.getDate())}`;
}

/** AAAA-MM-JJ devient JJ/MM/AAAA (ou JJ/MM si `court`). */
export function formaterDate(iso, court = false) {
  const [a, m, j] = iso.split('-');
  return court ? `${j}/${m}` : `${j}/${m}/${a}`;
}

export { TOLERANCE };
