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

// Prénoms des inconnus : un seul tirage par personne, quel que soit leur nombre. Aucun prénom d'un personnage de l'histoire (en retirer un : le
// remplacer à la même place, sinon tous les tirages glissent).
export const FIRST_NAMES = Object.freeze([
  'Léa', 'Hugo', 'Inaya', 'Théo', 'Camille', 'Yanis', 'Manon', 'Kévin', 'Sarah', 'Louis', 'Jade', 'Rayan', 'Chloé', 'Loris', 'Zoé', 'Adam', 'Alix', 'Bruno', 'Clara', 'Emma',
  'Fabien', 'Gaëlle', 'Hamid', 'Iris', 'Jules', 'Karim', 'Lina', 'Mathis', 'Nadia', 'Agathe', 'Ahmed', 'Aïcha', 'Alain', 'Alexandre', 'Alice', 'Amandine', 'Amélie', 'Amina', 'Anaïs', 'André',
  'Angèle', 'Anthony', 'Antoine', 'Arnaud', 'Arthur', 'Astrid', 'Aurélie', 'Axel', 'Aya', 'Baptiste', 'Bastien', 'Béatrice', 'Benjamin', 'Benoît', 'Bertrand', 'Bilal', 'Brigitte', 'Caroline', 'Catherine', 'Cédric',
  'Céline', 'Charlotte', 'Christelle', 'Christophe', 'Claire', 'Clément', 'Corentin', 'Coralie', 'Damien', 'Daniel', 'David', 'Delphine', 'Denis', 'Diane', 'Didier', 'Driss', 'Édouard', 'Élise', 'Éloïse', 'Émile',
  'Émilie', 'Éric', 'Estelle', 'Étienne', 'Eva', 'Fanny', 'Farid', 'Fatima', 'Florence', 'Florian', 'Franck', 'François', 'Frédéric', 'Gabriel', 'Gauthier', 'Gérard', 'Gilles', 'Grégory', 'Guillaume', 'Gwenaëlle',
  'Hakim', 'Hélène', 'Henri', 'Ibrahim', 'Ilyès', 'Imane', 'Isabelle', 'Ismaël', 'Jacques', 'Jamila', 'Jean', 'Jérémy', 'Jérôme', 'Joël', 'Jordan', 'Julie', 'Julien', 'Juliette', 'Justine', 'Kamel',
  'Khadija', 'Laetitia', 'Laura', 'Laurent', 'Leïla', 'Léo', 'Léon', 'Lilou', 'Loïc', 'Lola', 'Lucas', 'Ludovic', 'Lydia', 'Maëlle', 'Maëva', 'Mamadou', 'Margaux', 'Marianne', 'Marie', 'Marine',
  'Marion', 'Martin', 'Mathilde', 'Matthieu', 'Maxime', 'Mehdi', 'Mélanie', 'Mélissa', 'Mickaël', 'Mohamed', 'Morgane', 'Moussa', 'Myriam', 'Nabil', 'Nathalie', 'Nathan', 'Nicolas', 'Nina', 'Noé', 'Noémie',
  'Océane', 'Olivia', 'Olivier', 'Omar', 'Oscar', 'Pascal', 'Patricia', 'Paul', 'Pauline', 'Philippe', 'Pierre', 'Quentin', 'Rachida', 'Raphaël', 'Rémi', 'Romain', 'Romane', 'Sabrina', 'Salomé', 'Samira',
  'Sandrine', 'Sébastien', 'Simon', 'Sofia', 'Solène', 'Sophie', 'Stéphane', 'Thomas', 'Tristan', 'Valentin', 'Valérie', 'Victor', 'Vincent', 'Virginie', 'Wassim', 'Yasmine', 'Yohan', 'Youssef', 'Yvette', 'Zakaria',
]);

// En attendant le rameur, absent du catalogue : l'hybride fait des haltères, un poste que tout club peut acheter.
const HYBRID_DUMBBELLS = Object.freeze({ need: 'dumbbells', min: 8, alts: Object.freeze({ kettlebells: 0.75 }) });
// Besoins retirés des profils et leur remplaçant : les clients des anciennes parties suivent (sim/state.js, replaceOldNeeds).
export const NEED_STAND_IN = Object.freeze({ rower: HYBRID_DUMBBELLS });

// Profils de séance (les durées règlent le jeu ; ce ne sont pas des prescriptions sportives).
export const ARCHETYPES = Object.freeze({
  runner:   { label: 'Cardio course', steps: [{ need: 'run', min: 20, required: true, alts: { bike: 0.75 } }], strict: false, patienceMin: 8, limitMin: 45 },
  runner_strict: { label: 'Cardio course (spécifique)', steps: [{ need: 'run', min: 20, required: true }], patienceMin: 7, limitMin: 45 },
  bike:     { label: 'Cardio loisir', steps: [{ need: 'bike', min: 20, required: true, alts: { run: 1 } }], patienceMin: 10, limitMin: 45 },
  upper:    { label: 'Haut du corps', steps: [{ need: 'bench', min: 12, required: true }, { need: 'lat', min: 8 }, { need: 'dumbbells', min: 10, alts: { kettlebells: 0.75 } }], patienceMin: 6, limitMin: 60 },
  hybrid:   { label: 'Hybride découverte', steps: [{ need: 'run', min: 10, alts: { bike: 0.75 } }, HYBRID_DUMBBELLS, { need: 'carry', min: 10, required: true }], patienceMin: 7, limitMin: 50 },
  carry:    { label: 'Portage', steps: [{ need: 'carry', min: 15, required: true, alts: { kettlebells: 0.75, dumbbells: 0.75 } }], patienceMin: 8, limitMin: 45 },
});
export const ARCH_ORDER = Object.freeze(['runner', 'runner_strict', 'bike', 'upper', 'hybrid', 'carry', 'upper', 'runner']);
