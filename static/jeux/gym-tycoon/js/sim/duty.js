// Qui est de service. Lecture seule, sans rien importer de la simulation : le comptoir, les signaux et le temps qui file s'en servent tous.
import { WORK } from '../data/staff.js';

export const onDuty = (state, job) => state.equipe?.gens.find((p) => p.metier === job && !p.conge) ?? null;
// Ce client au comptoir (ou en route) est l'affaire du caissier. S'il attend trop, il appelle aussi le joueur.
export const covered = (state, v) => Boolean(onDuty(state, 'cashier')) && (v.counterWait ?? 0) < WORK.called;
