// Visage d'une personne dans l'interface : cadre rond avec l'initiale. ui/thumbs.js y pose l'image rendue par le moteur 3D ;
// sans moteur (tests, image pas encore prête), l'initiale reste. Décoratif : le nom est toujours écrit à côté.
import { h } from '../ui/dom.js';

export const initialOf = (name) => (String(name ?? '').trim().charAt(0) || '?').toLocaleUpperCase('fr');
export const plainFace = (id, name) => h('span', { class: 'face', 'aria-hidden': 'true', dataset: { initial: initialOf(name), person: String(id ?? '') } });
