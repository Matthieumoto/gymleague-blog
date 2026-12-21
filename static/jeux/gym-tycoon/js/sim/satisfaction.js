// Note de visite (0–100), mémoire de satisfaction et décision de renouvellement. Fonctions pures, paramètres dans data/config.js.
import { CFG } from '../data/config.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const S = CFG.satisfaction;

// steps : [{ required, status: 'done'|'alt'|'missed' }]
export function programPortion(steps) {
  let w = 0; let sum = 0;
  for (const s of steps) {
    const weight = s.required ? 2 : 1;
    w += weight;
    sum += weight * (s.status === 'done' ? 1 : s.status === 'alt' ? 0.75 : 0);
  }
  return w === 0 ? 0 : sum / w;
}

export function visitScore({ steps, waitSec, refSec, cleanSamples = [], service = 0.8, priceFit = 1, promise = null }) {
  if (!(refSec > 0)) throw new RangeError('La patience de référence doit être strictement positive.');
  const portion = programPortion(steps);
  const parts = {
    program: S.weightProgram * portion,
    wait: S.weightWait * Math.max(0, 1 - waitSec / refSec),
    clean: S.weightClean * (cleanSamples.length ? cleanSamples.reduce((a, b) => a + b, 0) / cleanSamples.length : 1),
    service: S.weightService * clamp(service, 0, 1),
    price: S.weightPrice * clamp(priceFit, 0, 1),
    promise: promise === 'kept' ? S.promiseKept : promise === 'broken' ? S.promiseBroken : 0,
  };
  let score = Object.values(parts).reduce((a, b) => a + b, 0);
  const impossible = steps.some((s) => s.required && s.status === 'missed');
  if (impossible) score = Math.min(score, S.impossibleCap);
  return { score: clamp(score, 0, 100), parts, portion, capped: impossible };
}

// Adéquation prix/services : dépend de la part du programme réalisée et du budget déclaré.
export const priceFit = (portion, priceCents, budgetCents) => clamp(0.3 + 0.7 * portion, 0, 1) * (priceCents <= budgetCents ? 1 : 0.5);

export const nextMemory = (prev, score) => S.memoryKeep * prev + (1 - S.memoryKeep) * score;

// Une difficulté répétée deux fois sur les trois dernières visites crée un motif de risque visible.
export function repeatedMotive(recentCauses) {
  const last = recentCauses.slice(-3);
  const counts = {};
  for (const c of last) if (c) counts[c] = (counts[c] ?? 0) + 1;
  return Object.keys(counts).find((c) => counts[c] >= 2) ?? null;
}

// À l'échéance : résiliations demandées d'abord, puis mémoire − motif répété ouvert − offre rivale + solution vérifiée.
export function renewalIntent(memory, { motiveOpen = false, rivalCheaper = false, fixedVerified = false } = {}) {
  return memory - (motiveOpen ? CFG.renewal.repeatedPenalty : 0) - (rivalCheaper ? CFG.renewal.rivalPenalty : 0) + (fixedVerified ? CFG.renewal.fixedBonus : 0);
}
export function renewalDecision(intent, fidelity) {
  if (intent >= CFG.renewal.keepAt) return 'renew';
  if (intent >= CFG.renewal.askAt) return fidelity === 'fidele' ? 'renew' : 'ask';
  return 'leave';
}
