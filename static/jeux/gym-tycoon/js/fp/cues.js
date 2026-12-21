// Signaux sonores tirés de l'état de la simulation (fonctions pures) : clochette quand un client arrive au comptoir,
// sonnerie tant qu'un appel sonne, tiroir-caisse à chaque encaissement (évènements existants). Aucune règle ici :
// on compare deux relevés successifs et on lit les évènements déjà émis par la simulation.

export const TILL_EVENTS = Object.freeze(['PaymentCaptured', 'SubscriptionRenewed']);

// Relevé : visites au comptoir (triées) et appel qui sonne.
export function cueSnapshot({ counterIds = [], ringingId = null } = {}) {
  return Object.freeze({ counter: Object.freeze([...counterIds].sort()), ringing: ringingId ?? null });
}

function ringCues(prev, next) {
  if (prev?.ringing === next.ringing) return [];
  const out = [];
  if (prev?.ringing) out.push({ cue: 'ringStop', id: prev.ringing });
  if (next.ringing) out.push({ cue: 'ring', id: next.ringing });
  return out;
}

// Signaux entre deux relevés : [{ cue: 'bell' | 'ring' | 'ringStop' | 'till', id }]. Premier relevé (prev null) :
// pas de clochette pour les clients déjà là.
export function cuesBetween(prev, next, events = []) {
  const bells = prev ? next.counter.filter((id) => !prev.counter.includes(id)).map((id) => ({ cue: 'bell', id })) : [];
  const tills = (events ?? []).filter((e) => TILL_EVENTS.includes(e?.type)).map((e) => ({ cue: 'till', id: e.id }));
  return Object.freeze([...bells, ...ringCues(prev, next), ...tills]);
}

// Sonnerie du téléphone, par niveau : elle joue tant qu'un appel sonne, sauf quand le jeu est suspendu (menu pause, voile),
// et reprend ensuite si l'appel sonne encore. Renvoie 'start', 'stop' ou null (rien à changer).
export function ringAction(playing, { ringing = null, quiet = false } = {}) {
  const wanted = Boolean(ringing) && !quiet;
  if (wanted && !playing) return 'start';
  if (!wanted && playing) return 'stop';
  return null;
}
