// Les quatre visiteurs du premier soir (Q04–Q05) et les profils de prospects des jours suivants.
// Chaque personne a : budget, objectif, horaires, durée disponible, préférences, tolérance à l'attente, postes indispensables, substitutions permises.
import { at } from './config.js';

export const SCRIPTED = Object.freeze([
  { id: 'nora', name: 'Nora', arrive: at(18, 12), limitMin: 38, patienceMin: 5, refMin: 12, acceptAlt: false, rotate: true, budgetCents: 4500, fidelity: 'fidele', writes: false,
    steps: [{ need: 'bench', min: 12, required: true }, { need: 'dumbbells', min: 8, alts: { kettlebells: 0.75 } }] },
  { id: 'malik', name: 'Malik', arrive: at(18, 14), limitMin: 60, patienceMin: 6, refMin: 12, acceptAlt: false, rotate: true, budgetCents: 4500, fidelity: 'moyen', writes: true,
    steps: [{ need: 'bench', min: 12, required: true }, { need: 'dumbbells', min: 10, alts: { kettlebells: 0.75 } }] },
  { id: 'lucie', name: 'Lucie', arrive: at(18, 17), limitMin: 50, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'moyen', writes: true,
    steps: [{ need: 'run', min: 20, required: true, alts: { bike: 0.75 } }] },
  { id: 'sami', name: 'Sami', arrive: at(18, 21), limitMin: 60, patienceMin: 8, refMin: 12, acceptAlt: true, rotate: false, budgetCents: 4500, fidelity: 'fidele', writes: false,
    steps: [{ need: 'carry', min: 15, required: true, alts: { dumbbells: 0.75, kettlebells: 0.75 } }] },
]);

export const FIRST_NAMES = Object.freeze(['Léa', 'Hugo', 'Inaya', 'Théo', 'Camille', 'Yanis', 'Manon', 'Kévin', 'Sarah', 'Louis', 'Jade', 'Rayan', 'Chloé', 'Enzo', 'Zoé', 'Adam', 'Alix', 'Bruno', 'Clara', 'Dylan', 'Emma', 'Fabien', 'Gaëlle', 'Hamid', 'Iris', 'Jules', 'Karim', 'Lina', 'Mathis', 'Nadia']);

// Profils de séance (les durées règlent le jeu ; ce ne sont pas des prescriptions sportives).
export const ARCHETYPES = Object.freeze({
  runner:   { label: 'Cardio course', steps: [{ need: 'run', min: 20, required: true, alts: { bike: 0.75 } }], strict: false, patienceMin: 8, limitMin: 45 },
  runner_strict: { label: 'Cardio course (spécifique)', steps: [{ need: 'run', min: 20, required: true }], patienceMin: 7, limitMin: 45 },
  bike:     { label: 'Cardio loisir', steps: [{ need: 'bike', min: 20, required: true, alts: { run: 1 } }], patienceMin: 10, limitMin: 45 },
  upper:    { label: 'Haut du corps', steps: [{ need: 'bench', min: 12, required: true }, { need: 'lat', min: 8 }, { need: 'dumbbells', min: 10, alts: { kettlebells: 0.75 } }], patienceMin: 6, limitMin: 60 },
  hybrid:   { label: 'Hybride découverte', steps: [{ need: 'run', min: 10, alts: { bike: 0.75 } }, { need: 'rower', min: 8 }, { need: 'carry', min: 10, required: true }], patienceMin: 7, limitMin: 50 },
  carry:    { label: 'Portage', steps: [{ need: 'carry', min: 15, required: true, alts: { kettlebells: 0.75, dumbbells: 0.75 } }], patienceMin: 8, limitMin: 45 },
});
export const ARCH_ORDER = Object.freeze(['runner', 'runner_strict', 'bike', 'upper', 'hybrid', 'carry', 'upper', 'runner']);
