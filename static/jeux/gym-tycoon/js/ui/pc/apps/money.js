// Finances : la dernière journée clôturée, puis les dernières écritures du registre. Lecture seule.
import { h } from '../../dom.js';
import { heading, note, rows, row, tiles } from '../pieces.js';
import { eurText } from '../../../fp/status.js';
import { signedEur } from '../../../fp/amounts.js';

const SHOWN = 14;
// Libellés des écritures que la simulation laisse sans note.
const TYPES = Object.freeze({ opening_float: 'Fonds de départ', purchase: 'Achat', subscription: 'Abonnement', fixed_costs: 'Frais fixes', consumables: 'Consommables', resale: 'Revente' });
export const entryLabel = (e) => (e.type === 'resale' && e.note ? `Revente : ${e.note}` : e.note || TYPES[e.type] || 'Écriture');
const signed = (cents) => (cents === 0 ? eurText(0) : signedEur(cents));

export function createMoney({ game }) {
  return {
    draw() {
      const s = game.state; const rep = s.report?.[s.closedDays.at(-1)];
      const summary = rep ? [heading(`Jour ${rep.day}, caisse clôturée`), tiles([['Ouverture', eurText(rep.opening)], ['Encaissements', signed(rep.collected)], ['Achats', signed(rep.purchases)], ['Clôture', eurText(rep.closing)],
        ['Frais fixes', signed(rep.fixed)], ['Consommables', signed(rep.consumables)], ['Visites', String(rep.visits)], ['Repartis avant badge', String(rep.leftBeforeBadge ?? 0)]], 'pc-tiles-4')] : [note('Aucune journée clôturée pour l’instant.')];
      return [...summary, heading('Dernières écritures'), rows([...s.ledger].reverse().slice(0, SHOWN).map((e) => row({ title: entryLabel(e), sub: `Jour ${e.day}` }, h('strong', { class: `pc-sum${e.cents > 0 ? ' plus' : ''}` }, signed(e.cents)))), { class: 'pc-rows tight' })];
    },
  };
}
