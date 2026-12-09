// Géométrie d'une courbe : échelle « ronde » et projection des points. Pur : sert au SVG de la page et au PDF.

const MS_PAR_JOUR = 86_400_000;

/** Pas « rond » (1, 2, 2,5, 5 × 10^n) pour couvrir [min, max] avec environ `nb` graduations. */
export function echelle(min, max, nb = 4) {
  let bas = min;
  let haut = max;
  if (haut - bas < 1e-9) {
    const marge = Math.max(1, Math.abs(bas) * 0.05);
    bas -= marge;
    haut += marge;
  }
  const brut = (haut - bas) / nb;
  const puissance = 10 ** Math.floor(Math.log10(brut));
  const f = brut / puissance;
  const pas = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * puissance;
  const debut = Math.floor(bas / pas + 1e-9) * pas;
  const fin = Math.ceil(haut / pas - 1e-9) * pas;
  const graduations = [];
  for (let v = debut; v <= fin + pas / 1000; v += pas) graduations.push(Math.round(v * 1e6) / 1e6);
  return { min: debut, max: fin, pas, graduations };
}

const jours = (iso) => Date.parse(`${iso}T00:00:00Z`) / MS_PAR_JOUR;

/**
 * @param {{date: string, valeur: number}[]} points  Triés par date croissante.
 * @param {{largeur: number, hauteur: number, marge: {haut: number, bas: number, gauche: number, droite: number}}} cadre
 * @returns {{graduations: {valeur: number, y: number}[], points: {x: number, y: number, date: string, valeur: number}[], chemin: string}}
 */
export function projeter(points, cadre) {
  const { largeur, hauteur, marge } = cadre;
  const valeurs = points.map((p) => p.valeur);
  const ech = echelle(Math.min(...valeurs), Math.max(...valeurs));
  const x0 = marge.gauche;
  const x1 = largeur - marge.droite;
  const y0 = hauteur - marge.bas;
  const y1 = marge.haut;
  const t0 = jours(points[0].date);
  const t1 = jours(points[points.length - 1].date);
  const arrondi = (n) => Math.round(n * 10) / 10;
  const x = (date) => (t1 === t0 ? (x0 + x1) / 2 : x0 + ((jours(date) - t0) / (t1 - t0)) * (x1 - x0));
  const y = (valeur) => y0 - ((valeur - ech.min) / (ech.max - ech.min)) * (y0 - y1);
  const projetes = points.map((p) => ({ x: arrondi(x(p.date)), y: arrondi(y(p.valeur)), date: p.date, valeur: p.valeur }));
  return {
    graduations: ech.graduations.map((valeur) => ({ valeur, y: arrondi(y(valeur)) })),
    points: projetes,
    chemin: projetes.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' '),
  };
}
