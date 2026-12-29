// Couleurs choisies par le joueur, à l'écran : quelles matières d'un modèle prennent la teinte « structure » ou « détails », et la peinture des murs
// et des sols. Rien n'est chargé ni compilé : une teinte par pièce dans les lots (batch.recolor), une couleur de matière pour les grands pans.
import * as THREE from 'three';

const metal = (...names) => names.map((n) => `metal-peint.${n}`);
const FRAME = Object.freeze([...metal('noir', 'gris', 'anthracite', 'marine', 'brique', 'bleu', 'clair', 'stratifie', 'stratifie-bleu', 'inox'), 'beton.pot', 'tapis-entree.gazon']);
const TRIM = Object.freeze([...metal('orange', 'rouge', 'vert', 'plastique'), 'cuir-noir', 'cuir-noir.bleu']);
// Détails propres à un modèle, pris sur sa structure s'ils en étaient : feuillage, plateaux, lignes peintes, porte de la cabine.
const OWN = Object.freeze({ plant: metal('feuille', 'feuille-jeune'), kettlebell_rack: metal('noir'), carry_lane: metal('fil'), wc: metal('stratifie-bleu') });
// Images presque noires : la teinte passe au-delà de 1, sinon la couleur choisie ne se verrait pas.
const LIFT = Object.freeze({ 'cuir-noir': 12, 'tapis-entree': 9, caoutchouc: 9, parquet: 2.2, 'mur-peint': 1.25, 'bois-comptoir': 2 });
const liftOf = (name) => LIFT[name.split('.')[0]] ?? 1;
const tint = (name, hex) => new THREE.Color(hex).multiplyScalar(liftOf(name));
// Meubles : zone de la partie → meuble (furniture.js) et ses matières.
export const FIXTURES = Object.freeze({ comptoir: Object.freeze({ id: 'comptoir', names: Object.freeze([...metal('stratifie', 'anthracite'), 'bois-comptoir']) }), bureau: Object.freeze({ id: 'bureau', names: Object.freeze([...metal('clair', 'anthracite'), 'bois-comptoir']) }) });
export const PANS = Object.freeze({ murs: 'mur-peint', sol: 'caoutchouc', accueil: 'parquet' });

// Table pour batch.recolor : matière → couleur ; null : tout d'origine. def : genre de l'objet.
export function colorsOf([frame, trim], def = null) {
  if (!frame && !trim) return null; const own = OWN[def] ?? []; const table = (names, hex) => (hex ? names.map((n) => [n, tint(n, hex)]) : []);
  return Object.fromEntries([...table(FRAME.filter((n) => !own.includes(n)), frame), ...table([...TRIM, ...own], trim)]);
}
export const fixtureColors = (zone, hex) => (hex ? Object.fromEntries(FIXTURES[zone].names.map((n) => [n, tint(n, hex)])) : null);

// Machine en formes simples : la première couleur est la structure, la deuxième les détails.
export function paintSimple(root, tints) {
  const list = []; root.traverse((o) => { if (!o.isMesh) return; const m = o.userData.realMat ?? o.material; if (!m?.color) return; m.userData.origin ??= m.color.getHex(); list.push(m); });
  const kinds = [...new Set(list.map((m) => m.userData.origin))];
  for (const m of list) { const hex = tints[kinds.indexOf(m.userData.origin)]; if (hex) m.color.set(hex); else m.color.setHex(m.userData.origin); }
}

// Murs et sols : material(nom) rend la matière partagée par tous les pans du même nom. Le chargement d'une image remet la couleur d'origine à la matière :
// elle est comparée à chaque passage, et reposée s'il le faut. Renvoie vrai si le choix vient de changer.
export function createPans(material) {
  const painted = new Map();
  return function paint(colors) {
    let changed = false;
    for (const [zone, name] of Object.entries(PANS)) {
      const hex = colors[zone] ?? null; const was = painted.get(zone) ?? null; if (!hex && !was) continue; const m = material(name);
      if (hex !== was) { changed = true; if (hex) painted.set(zone, hex); else { painted.delete(zone); m.color.setHex(0xffffff); continue; } }
      const want = tint(name, hex); if (!m.color.equals(want)) m.color.copy(want);
    }
    return changed;
  };
}
