// Ce qu'il faut avoir reçu avant d'ouvrir la partie, avec une progression réelle. Un fichier manquant, lent ou abîmé n'empêche jamais de
// jouer : chaque module a son repli (couleur unie, ancienne machine, silhouette simple, rue en formes simples).
import { startFiles } from './assets-start.js';

export const STALL_SEC = 20;         // sans aucun fichier reçu pendant ce temps, la partie s'ouvre avec ce qui est là
// Part de chaque genre dans la barre, à peu près selon son poids.
const WEIGHT = Object.freeze({ env: 3, model: 1, surface: 3, people: 8, street: 12, programs: 6 });

// Suit des promesses pondérées : progress(0 à 1) à chaque arrivée. Une promesse rejetée compte comme arrivée. Rend la main quand tout est
// là, ou si plus rien n'arrive pendant stallSec secondes.
export function track(jobs, progress = () => {}, { stallSec = STALL_SEC, timers = globalThis } = {}) {
  const total = jobs.reduce((s, j) => s + j.weight, 0); let done = 0; let left = jobs.length; let timer = null;
  return new Promise((resolve) => {
    const end = (complete) => { timers.clearTimeout(timer); resolve(complete); }; const arm = () => { timers.clearTimeout(timer); timer = timers.setTimeout(() => end(false), stallSec * 1000); };
    if (!left) { progress(1); resolve(true); return; } arm(); progress(0);
    const arrived = (weight) => { done += weight; left -= 1; progress(total ? done / total : 1); if (left) arm(); else end(true); };
    for (const { weight, promise } of jobs) Promise.resolve(promise).then(() => arrived(weight), () => arrived(weight));
  });
}

// Attend une promesse, mais pas plus de `sec` secondes : vrai si elle a répondu à temps. Un échec compte comme une réponse.
export function atMost(promise, sec, { timers = globalThis } = {}) {
  return new Promise((resolve) => { const timer = Number.isFinite(sec) ? timers.setTimeout(() => resolve(false), sec * 1000) : undefined; const end = () => { timers.clearTimeout(timer); resolve(true); }; Promise.resolve(promise).then(end, end); });
}

// state : partie en cours ; stage : objets partagés (stage.js) ; street : promesse de la rue ; prepare : préparation du rendu, une fois les
// fichiers là ; late(genre) : un fichier en retard vient d'arriver, partie déjà ouverte. Renvoie true si tout est arrivé à temps.
export async function loadStage({ stage, state, street, prepare, late = () => {}, stallSec = STALL_SEC }, progress = () => {}) {
  const files = startFiles(state); const job = (kind, promise) => { const j = { kind, weight: WEIGHT[kind], promise, here: false }; const end = () => { j.here = true; }; Promise.resolve(promise).then(end, end); return j; }; const jobs = [
    job('env', stage.loadEnvironment()), job('street', street), ...files.surfaces.map((s) => job('surface', stage.pbr.load([s]))), ...files.models.map((m) => job('model', stage.assets.load(m))),
    ...files.people.map((p) => job('people', stage.people3d.people.load(p))), job('people', stage.people3d.people.loadMoves()),
  ];
  const share = 1 - WEIGHT.programs / (jobs.reduce((s, j) => s + j.weight, 0) + WEIGHT.programs); const complete = await track(jobs, (k) => progress(k * share), { stallSec }); const missing = jobs.filter((j) => !j.here); await prepare(); progress(1);
  for (const { kind, promise } of missing) Promise.resolve(promise).then(() => late(kind), () => {});
  return complete;
}
