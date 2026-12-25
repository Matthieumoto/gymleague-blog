// Un client a essayé et repart sans signer : une ligne brève en haut de l'écran (fp/feedback.js leaveNote), jamais deux à la fois. Elle
// attend qu'un écran ou un autre message ait fini, puis s'oublie : la phrase entière est de toute façon dans la bulle du client.
import { leaveNote } from '../fp/feedback.js';
import { DEMO_TEXT, LOCKERS_FULL } from '../data/texts.js';

export const NOTE_MS = 4000;
export const STALE_MS = 7000;         // au-delà, la nouvelle est trop vieille pour être dite
const WAITING_MAX = 2;

export function createLeaveNotes({ game, hud }) {
  let news = []; let waiting = []; let last = null; let lockerDay = null;
  return {
    // Un client vient de parler (signal « said » de fp/cues.js). Seuls comptent ceux qui disent en partant pourquoi ils ne signent pas (dès
    // le jour 2, sim/visits.js) et celui dont on reporte l'exercice (il répond tout de suite, le premier soir aussi) ; une fois chacun.
    said(visitId) {
      if (visitId === last) return;
      const { people, visits, thoughts } = game.state; const thought = thoughts.findLast((t) => t.visitId === visitId);
      if (thought?.cause === 'NO_LOCKER' && lockerDay !== game.state.day) {       // tous les casiers sont pris : une fois par soirée, dès le premier concerné
        lockerDay = game.state.day; waiting = [...waiting, { note: { text: LOCKERS_FULL, tone: 'leave' }, since: null }].slice(-WAITING_MAX); return;
      }
      const reason = thought?.cause === 'DEFERRED' ? { kind: 'leave', cause: 'DEFERRED', need: thought.need } : game.visitReason(visitId);
      if (!reason || (reason.text && thought?.text !== reason.text)) return;
      const note = leaveNote(people[visits[visitId]?.personId]?.name ?? 'Un client', reason); if (!note.text) return;
      last = visitId; waiting = [...waiting, { note, since: null }].slice(-WAITING_MAX);
    },
    // Évènements de la simulation : le tapis prêté est reparti, une nouvelle de l'équipe. Ces phrases ne s'oublient pas : elles attendent que la salle reparaisse.
    events(list) { news = [...news, ...list.flatMap((e) => (e.type === 'DemoReturned' ? [DEMO_TEXT.gone] : e.type === 'StaffNews' ? [e.text] : []))]; },
    // now en ms ; busy : un écran ou un choix occupe le joueur.
    update(now, { busy = false } = {}) {
      if (news.length && !busy && hud.flashEl.hidden) { const [text, ...rest] = news; news = rest; hud.flash(text, { ms: NOTE_MS }); return; }
      if (!waiting.length) return;
      waiting = waiting.map((w) => (w.since === null ? { ...w, since: now } : w)).filter((w) => now - w.since <= STALE_MS);
      if (!waiting.length || busy || !hud.flashEl.hidden) return;
      const [{ note }, ...rest] = waiting; waiting = rest; hud.flash(note.text, { tone: note.tone, ms: NOTE_MS });
    },
  };
}
