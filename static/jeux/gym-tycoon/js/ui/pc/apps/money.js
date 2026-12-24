// Finances : la dernière journée clôturée, puis les dernières écritures du registre. Lecture seule.
import { h } from '../../dom.js';
import { createPics, heading, note, rows, row, tiles } from '../pieces.js';
import { eurText } from '../../../fp/status.js';
import { signedEur } from '../../../fp/amounts.js';
import { REP_UI } from '../../../data/train-text.js';
import { encore, levelBar, tonightLine } from './repute.js';

const SHOWN = 14;
// Libellés des écritures que la simulation laisse sans note.
const TYPES = Object.freeze({ opening_float: 'Fonds de départ', purchase: 'Achat', subscription: 'Abonnement', fixed_costs: 'Frais fixes', consumables: 'Consommables', resale: 'Revente', vending: 'Distributeur', salary: 'Salaires', goal: 'Objectif réussi' });
export const entryLabel = (e) => (e.type === 'resale' && e.note ? `Revente : ${e.note}` : e.note || TYPES[e.type] || 'Écriture');
const signed = (cents) => (cents === 0 ? eurText(0) : signedEur(cents));

// Ce que montre une journée clôturée : ouverture et mouvements tombent juste sur la clôture. Le rapport sauvegardé part de zéro le premier jour, le fonds
// de départ étant une écriture du jour : à l'affichage, il était déjà dans la caisse à l'ouverture. Une revente ne se montre que s'il y en a eu.
export function daySums(state, rep) {
  const sum = (type) => state.ledger.filter((e) => e.day === rep.day && e.type === type).reduce((a, e) => a + e.cents, 0);
  return { opening: rep.opening + sum('opening_float'), resale: sum('resale') };
}

export function createMoney({ game, machine, train = () => {} }) {
  const thumb = createPics(machine ?? (() => null));
  return {
    draw() {
      const s = game.state; const rep = s.report?.[s.closedDays.at(-1)];
      const sums = rep && daySums(s, rep); const resale = sums?.resale ? [['Reventes', signed(sums.resale)]] : [];
      const summary = rep ? [heading(`Jour ${rep.day}, caisse clôturée`), tiles([['Ouverture', eurText(sums.opening)], ['Encaissements', signed(rep.collected)], ['Achats', signed(rep.purchases)], ...resale, ...(rep.salaries ? [['Salaires', signed(rep.salaries)]] : []), ...(rep.vending ? [['Distributeur', signed(rep.vending)]] : []), ['Clôture', eurText(rep.closing)],
        ['Frais fixes', signed(rep.fixed)], ['Consommables', signed(rep.consumables)], ['Visites', String(rep.visits)], ['Repartis avant badge', String(rep.leftBeforeBadge ?? 0)]], 'pc-tiles-4')] : [note('Aucune journée clôturée pour l’instant.')];
      // La feuille du soir : ce que la réputation a gagné aujourd'hui, une fois la caisse clôturée, puis « Encore une série ? ».
      const standing = rep && rep.day === s.day && game.reputation ? game.reputation() : null; const evening = standing ? [heading(`${REP_UI.name}, ce soir`), levelBar(standing), ...tonightLine(standing), ...encore({ game, train, thumb: (def) => thumb(def, def) })] : [];
      return [...summary, ...evening, heading('Dernières écritures'), rows([...s.ledger].reverse().slice(0, SHOWN).map((e) => row({ title: entryLabel(e), sub: `Jour ${e.day}` }, h('strong', { class: `pc-sum${e.cents > 0 ? ' plus' : ''}` }, signed(e.cents)))), { class: 'pc-rows tight' })];
    },
  };
}
