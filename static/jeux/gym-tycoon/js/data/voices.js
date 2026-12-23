// Voix enregistrées (assets/voix), par appel et par page du carnet. Les textes restent dans data/calls.js et data/notebook.js : la voix les suit, sans le
// prénom du joueur. Ici, aucune règle et rien de sauvegardé.
const list = (...names) => Object.freeze(names.map((n) => `appel-${n}`));
const HOW_MUCH = list('how_much-1', 'how_much-2'); const evening = (id) => Object.freeze({ lines: HOW_MUCH, ok: list(`${id}-1`, `${id}-2`) });
// lines : ce qu'on entend en décrochant ; les autres clés : identifiant de la réponse choisie → ce qui est dit ensuite.
export const CALL_VOICES = Object.freeze({
  marc_intro: Object.freeze({ lines: list('marc_intro-1', 'marc_intro-2', 'marc_intro-3'), equipped: list('marc_intro-equipped-1', 'loyer', 'last'), prices: list('marc_intro-prices-1', 'loyer', 'last') }),
  marc_close_4: evening('marc_close_4'), marc_close_some: evening('marc_close_some'), marc_close_none: evening('marc_close_none'),
  marc_axial: Object.freeze({ lines: list('marc_axial-1', 'marc_axial-2') }),
});
export const callVoices = (callId, part = null) => { const v = Object.hasOwn(CALL_VOICES, callId ?? '') ? CALL_VOICES[callId] : null; return v ? (part ? v[part] ?? [] : [...new Set(Object.values(v).flat())]) : []; };
export const pageVoice = (id) => `carnet-${id}`;
