// Aujourd'hui : où en est la salle, l'action du moment (clôturer, passer au jour suivant) et les renouvellements à demander.
import { btn, heading, note, row, rows, tiles } from '../pieces.js';
import { canCloseCash } from '../notify.js';
import { eurText } from '../../../fp/status.js';

export function createToday({ game, say, openApp, leave }) {
  const close = () => { if (say(game.closeCash(), 'closeCash').ok) openApp('money', { side: 'right' }); };
  const next = () => { say(game.nextDay(), 'nextDay'); leave(); };
  function moment(s) {
    if (canCloseCash(s)) return btn('Clôturer la caisse', close, { kind: 'goal-btn', big: true, key: 'close-cash' });
    if (s.closedDays.includes(s.day)) return btn('Passer au jour suivant', next, { kind: 'goal-btn', big: true, key: 'next-day' });
    return note(s.phase === 'closing' ? 'Les portes sont fermées : laisse sortir les derniers clients.' : 'La caisse se clôture quand tous les clients sont sortis.');
  }
  // Sans réponse avant la fin du dernier jour, le membre part (aucun débit sans son accord).
  function renewals() {
    const list = game.pendingRenewals(); if (!list.length) return [];
    const answer = (id, a) => say(game.answerRenewal(id, a), 'renewal');
    return [heading('Renouvellements à demander'), rows(list.map((r) => row({ title: r.name, sub: `Hésite à renouveler. Réponds avant la fin du jour ${r.lastDay}.`, attrs: { 'data-contract': r.contractId } },
      btn('Renouveler', () => answer(r.contractId, 'renew'), { kind: 'solid', key: `renew:${r.contractId}`, aria: `Renouveler ${r.name}` }), btn('Laisser partir', () => answer(r.contractId, 'release'), { key: `release:${r.contractId}`, aria: `Laisser partir ${r.name}` }))), { 'aria-label': 'Renouvellements à demander' })];
  }
  return {
    draw() {
      const s = game.state;
      return [tiles([['Caisse', eurText(s.cashCents)], ['Membres', String(s.activeMembers)], ['Échéance', s.nextDueDay ? `Jour ${s.nextDueDay}` : 'Aucune']]), moment(s), ...renewals()];
    },
  };
}
