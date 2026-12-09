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

export { TOLERANCE };
