// Signaux sonores tirés de l'état de la simulation (fonctions pures) : clochette quand un client arrive au comptoir,
// sonnerie tant qu'un appel sonne, main levée quand un client demande une décision, tiroir-caisse à chaque encaissement
// (évènements existants). Aucune règle ici :
// on compare deux relevés successifs et on lit les évènements déjà émis par la simulation.

export const TILL_EVENTS = Object.freeze(['PaymentCaptured', 'SubscriptionRenewed']);

// Relevé : visites au comptoir (triées), appel qui sonne, visites qui attendent une décision du joueur (triées).
export function cueSnapshot({ counterIds = [], ringingId = null, decisionIds = [] } = {}) {
  return Object.freeze({ counter: Object.freeze([...counterIds].sort()), ringing: ringingId ?? null, decisions: Object.freeze([...decisionIds].sort()) });
}

const arrivals = (prev, next, field, cue) => (prev ? (next[field] ?? []).filter((id) => !(prev[field] ?? []).includes(id)).map((id) => ({ cue, id })) : []);

function ringCues(prev, next) {
  if (prev?.ringing === next.ringing) return [];
  const out = [];
  if (prev?.ringing) out.push({ cue: 'ringStop', id: prev.ringing });
  if (next.ringing) out.push({ cue: 'ring', id: next.ringing });
  return out;
}

// Signaux entre deux relevés : [{ cue: 'bell' | 'ring' | 'ringStop' | 'hand' | 'till', id }]. Premier relevé (prev null) :
// ni clochette ni main levée pour les clients déjà là.
export function cuesBetween(prev, next, events = []) {
  const tills = (events ?? []).filter((e) => TILL_EVENTS.includes(e?.type)).map((e) => ({ cue: 'till', id: e.id }));
  return Object.freeze([...arrivals(prev, next, 'counter', 'bell'), ...ringCues(prev, next), ...arrivals(prev, next, 'decisions', 'hand'), ...tills]);
}

// Sonnerie du téléphone, par niveau : elle joue tant qu'un appel sonne, sauf quand le jeu est suspendu (menu pause, voile),
// et reprend ensuite si l'appel sonne encore. Renvoie 'start', 'stop' ou null (rien à changer).
export function ringAction(playing, { ringing = null, quiet = false } = {}) {
  const wanted = Boolean(ringing) && !quiet;
  if (wanted && !playing) return 'start';
  if (!wanted && playing) return 'stop';
  return null;
}
