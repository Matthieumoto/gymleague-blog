// Modèles 3D, partie pure : fiches des fichiers .glb, tailles des haltères et des kettlebells. Aucun Three.js : testé sous Node.
// Repère des modèles : mètres, y vertical, origine au centre de l'emprise au sol, avant vers -z.

import { FURNITURE_MODELS } from './assets-mobilier.js';
import { MACHINE_MODELS } from './assets-machines.js';

// moving : pièces animées, laissées à part quand les pièces fixes sont fusionnées. polished : hauteurs [début, plein] en mètres entre
// lesquelles la fonte est polie par les mains (attribut « usure », voir pbr-wear.js).
export const MODELS = Object.freeze({
  bench: Object.freeze({ moving: Object.freeze(['barre']), merge: true, dress: Object.freeze({ 'cuir-noir': 'cuir-noir.bleu' }) }),
  dumbbell: Object.freeze({ moving: Object.freeze([]), merge: false }),
  dumbbell_rack: Object.freeze({ moving: Object.freeze([]), merge: true }),
  kettlebell: Object.freeze({ moving: Object.freeze([]), merge: true, polished: Object.freeze([0.2, 0.268]) }),
  ...MACHINE_MODELS,
  ...FURNITURE_MODELS,
});
export const isModel = (name) => typeof name === 'string' && Object.hasOwn(MODELS, name);
export const modelUrl = (base, name) => `${base}models/${name}.glb`;

export const SLOT = /^slot_\d+$/;
export const HANDLE_Y = 0.055;               // m : hauteur de la poignée d'un haltère de 10 kg posé au sol
const MAX_HEAD = 1.3;                        // diamètre relatif maximal : au-delà, deux haltères se touchent sur le râtelier
const KETTLEBELL_KG = 24;                    // poids du modèle
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const finite = (v, fallback) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

// Échelle d'un haltère d'après la fiche d'un emplacement { diametre, epaisseur } : seules les têtes grossissent.
export function dumbbellSize({ diametre, epaisseur } = {}) {
  const d = clamp(finite(diametre, 1), 0.4, MAX_HEAD); const e = clamp(finite(epaisseur, 1), 0.4, MAX_HEAD);
  return Object.freeze({ head: Object.freeze([e, d, d]), y: HANDLE_Y * d });
}
// Échelle uniforme d'une kettlebell : même matière, donc volume proportionnel au poids.
export const kettlebellScale = (kg) => Math.cbrt(clamp(finite(kg, KETTLEBELL_KG), 4, 48) / KETTLEBELL_KG);

// Poids gravé sur la face extérieure des têtes. x : face gravée, comptée depuis la face intérieure de la tête ; size : côté du carré
// qui porte les chiffres (m). L'image est une planche de columns × columns cases de cell pixels, remplie dans l'ordre des demandes.
export const ENGRAVING = Object.freeze({ x: 0.0681, size: 0.062, cell: 128, columns: 4 });
export const cellOf = (i) => Object.freeze([i % ENGRAVING.columns, Math.floor(i / ENGRAVING.columns)]);
export const weightLabel = (kg) => String(Math.round(kg * 10) / 10).replace('.', ',');
