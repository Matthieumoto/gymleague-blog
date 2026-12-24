// Aujourd'hui : où en est la salle, l'action du moment (clôturer, passer au jour suivant) et les renouvellements à demander.
import { actions, btn, heading, note, row, rows, tiles } from '../pieces.js';
import { canCloseCash } from '../notify.js';
import { eurText } from '../../../fp/status.js';
import { DEMO_TEXT, phrase } from '../../../data/texts.js';

export const CLOSED_MS = 900;           // « Caisse clôturée » reste affiché : « Passer au jour suivant » ne prend pas sa place d'un coup

export function createToday({ game, say, openApp, leave, redraw, timers }) {
  let fresh = false; let timer = null; let givenBack = null;      // jour où le joueur a choisi de rendre le tapis prêté
  function close() {
    if (!say(game.closeCash(), 'closeCash', { before: (r) => { fresh = r.ok; } }).ok) return;
    timers.clearTimeout(timer); timer = timers.setTimeout(() => { fresh = false; timer = null; redraw(); }, CLOSED_MS);
    openApp('money', { side: 'right' });
  }
  const next = () => { say(game.nextDay(), 'nextDay'); leave(); };
  // Tapis prêté : le joueur choisit avant de passer au lendemain. Rien ne part sans qu'il l'ait lu.
  function lent(s) {
    const deal = game.demoDeal(); if (!deal || !(canCloseCash(s) || s.closedDays.includes(s.day))) return null;
    if (givenBack === s.day) return [note(DEMO_TEXT.noted)];
    const keep = deal.missing ? null : btn(DEMO_TEXT.keep, () => say(game.keepDemo(), 'keepDemo'), { kind: 'solid', key: 'demo-keep' });
    return [note(phrase(DEMO_TEXT.ask, { prix: eurText(deal.cents) })), ...(deal.missing ? [note(phrase(DEMO_TEXT.short, { manque: eurText(deal.missing) }))] : []), actions([keep, btn(DEMO_TEXT.back, () => { givenBack = s.day; redraw(); }, { key: 'demo-back' })].filter(Boolean))];
  }
  const undecided = (s) => Boolean(game.demoDeal()) && givenBack !== s.day;
  function moment(s) {
    if (canCloseCash(s)) return btn('Clôturer la caisse', close, { kind: 'goal-btn', big: true, key: 'close-cash' });
    if (fresh) return btn('Caisse clôturée', null, { kind: 'solid', big: true, key: 'close-cash', busy: true });
    if (s.closedDays.includes(s.day) && undecided(s)) return null;
    if (s.closedDays.includes(s.day)) return btn('Passer au jour suivant', next, { kind: 'goal-btn', big: true, key: 'next-day' });
    const curtain = game.curtain(); if (curtain.ready) return note(curtain.message);
    return note(s.phase === 'closing' ? 'Les portes sont fermées : laisse sortir les derniers clients.' : 'La caisse se clôture quand tous les clients sont sortis et le rideau baissé.');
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
      const s = game.state; const tidy = canCloseCash(s) ? game.reputation?.().tidy : null;      // dit tant qu'on peut encore l'avoir, jamais après
      return [tiles([['Caisse', eurText(s.cashCents)], ['Membres', String(s.activeMembers)], ['Échéance', s.nextDueDay ? `Jour ${s.nextDueDay}` : 'Aucune']]), ...(tidy ? [note(tidy)] : []), ...(lent(s) ?? []), ...[moment(s)].filter(Boolean), ...renewals()];
    },
    closed() { fresh = false; timers.clearTimeout(timer); timer = null; },
  };
}
