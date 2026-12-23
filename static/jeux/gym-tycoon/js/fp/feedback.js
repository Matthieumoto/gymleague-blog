// Moins de texte (C5) : un message ne s'affiche que s'il apprend quelque chose. Module pur.
// Une action réussie dont l'effet se voit ou s'entend ne dit rien à l'écran : un effet bref (halo, coche, montant près de la
// caisse) et un son suffisent ; son message reste lu par les lecteurs d'écran (heard). Un refus, une réponse d'un membre, une
// action inconnue parlent toujours. Les messages de la simulation ne changent pas : seul leur affichage se décide ici.
import { SOUNDS } from './audio.js';
import { LEAVE_SHORT, minutesText, phrase } from '../data/texts.js';

const quiet = (effect = null, sound = null) => Object.freeze({ effect, sound });
export const SILENT_ACTIONS = Object.freeze({
  curtain: quiet('halo', SOUNDS.SHUTTER), curtain_down: quiet('halo', SOUNDS.SHUTTER_DOWN), breaker: quiet('halo', SOUNDS.POWER), water: quiet('halo', SOUNDS.WATER),
  leak_close: quiet('halo', SOUNDS.DOOR), leak_open: quiet('halo', SOUNDS.DOOR), leak_clean: quiet('check', SOUNDS.SCRUB),
  clean_wc: quiet('check', SOUNDS.SCRUB), clean_sink: quiet('check', SOUNDS.SCRUB),
  hours: quiet('check', SOUNDS.PAPER), ticket: quiet('check', SOUNDS.PAPER), trolley: quiet('check', SOUNDS.THUD),
  place: quiet('check', SOUNDS.THUD), pickUp: quiet(null, SOUNDS.THUD), repair: quiet('check', SOUNDS.CLICK),
  buy: quiet(null, SOUNDS.TILL), sell: quiet(null, SOUNDS.TILL),
  // La caisse sonne déjà (évènement PaymentCaptured) ; les autres se voient dans le panneau ou dans la salle.
  serve: quiet(), intervene: quiet(), readReview: quiet(), closeCash: quiet(), nextDay: quiet(), paint: quiet(null, SOUNDS.CLICK),
});
// Mots ajoutés à l'affichage quand la simulation réussit sans rien dire.
const ADDED = Object.freeze({ proposeTrial: (r) => (r.early ? 'Essai prévu demain, dès l’ouverture.' : 'Essai prévu demain.') });
// Refus qui informent sans gronder : le téléphone sonne ailleurs, ou ne sonne pas.
const PHONE_CODES = Object.freeze(['not_here', 'silent']);

const make = (o) => Object.freeze({ text: null, heard: null, tone: 'info', effect: null, sound: null, ...o });
export const NO_FEEDBACK = make({});

// action : identifiant de l'action (point d'action, 'buy', 'place'…) ; result : { ok, message, code?, noop? } de la façade.
// written : le refus est déjà écrit (panneau ouvert, invite sous le réticule) : le son suffit. Renvoie { text (à l'écran), heard (lecteurs d'écran), tone:
// 'refusal' | 'phone' | 'leave' | 'info', effect: 'halo' | 'check' | null, sound }.
export function feedbackFor(action, result, { written = false } = {}) {
  if (!result || result.noop) return NO_FEEDBACK;
  const message = result.message || (result.ok ? ADDED[action]?.(result) : '') || '';
  if (result.ok === false) {
    if (!message) return NO_FEEDBACK;
    if (PHONE_CODES.includes(result.code) && !written) return make({ text: message, tone: 'phone' });
    return make({ text: written ? null : message, tone: 'refusal', sound: SOUNDS.REFUSE });
  }
  const silent = result.ok && Object.hasOwn(SILENT_ACTIONS, action ?? '') ? SILENT_ACTIONS[action] : null;
  if (silent) return make({ heard: message || null, effect: silent.effect, sound: silent.sound });
  return message ? make({ text: written ? null : message }) : NO_FEEDBACK;
}

// Client qui a essayé et repart sans signer : son prénom et la cause, en une ligne. reason : Game.visitReason(visite).
export function leaveNote(name, reason) {
  if (reason?.kind !== 'leave' || !Object.hasOwn(LEAVE_SHORT, reason.cause)) return NO_FEEDBACK;
  return make({ text: phrase(LEAVE_SHORT[reason.cause], { nom: name, need: reason.need, minutes: minutesText(reason.minutes ?? 0) }), tone: 'leave' });
}
