// Équipe : qui travaille ici, son niveau et son bonus, puis les candidats des postes libres. Tout vient de Game.team() ; les commandes passent par Game.
import { h } from '../../dom.js';
import { btn, createFaces, empty, heading, note, row, rows } from '../pieces.js';
import { eurText } from '../../../fp/status.js';
import { BONUSES, PLACES, STAFF_TEXT } from '../../../data/staff.js';

const speedText = (speed) => `vitesse ${Math.round(speed * 100)} %`;
const nights = (n) => `${n} soir${n > 1 ? 's' : ''}`;

export function createTeam({ game, say, face, rid, redraw }) {
  const faces = createFaces(face); let leaving = null; let hiring = null;      // « Se séparer » demande une confirmation, dans la ligne ; hiring : métier où l'on cherche quelqu'un de plus
  const act = (r, what) => { leaving = null; hiring = null; say(r, what); redraw(); };
  const portrait = (p) => faces.of(p.look, p.look, p.name);

  function member(p) {
    const next = p.nextAt === null ? 'niveau maximum' : `niveau ${p.level + 1} dans ${nights(p.nextAt - p.nights)}`; const sure = leaving === p.id;
    const sub = `Niveau ${p.level}, ${next}. ${eurText(p.pay)} par soir, ${speedText(p.speed)}. ${p.trait}.`;
    const bonus = p.choices.length ? [note('Nouveau niveau : choisis son bonus.'), rows(p.choices.map((b) => row({ title: BONUSES[b].name, sub: BONUSES[b].note }, btn('Choisir', () => act(game.chooseBonus(p.id, b), 'bonus'), { kind: 'solid', key: `bonus:${b}`, aria: `Choisir : ${BONUSES[b].name}` }))))] : [];
    return [rows([row({ lead: portrait(p), title: p.name, sub }, ...(sure
      ? [btn('Confirmer le départ', () => act(game.letGo(p.id), 'letGo'), { kind: 'solid', key: `go:${p.id}` }), btn('Garder', () => { leaving = null; redraw(); }, { key: `keep:${p.id}` })]
      : [btn('Se séparer', () => { leaving = p.id; redraw(); }, { key: `ask:${p.id}`, aria: `Se séparer de ${p.name}` })]))]),
    ...(p.off ? [note('En congé ce soir : la caisse est trop basse. Tu ne dois rien.')] : []), ...bonus];
  }
  function openings(job) {
    const poor = game.state.cashCents < job.cost;
    return [note(poor ? `Embaucher coûte ${eurText(job.cost)}. Il te manque ${eurText(job.cost - game.state.cashCents)}.` : `Embaucher coûte ${eurText(job.cost)}, puis un salaire chaque soir.`),
      rows(job.candidates.map((c) => row({ lead: portrait(c), title: c.name, sub: `${eurText(c.pay)} par soir, ${speedText(c.speed)}. ${c.trait}.` },
        poor ? null : btn('Embaucher', () => act(game.hire(job.id, c.cand, rid()), 'hire'), { kind: 'solid', key: `hire:${job.id}:${c.cand}`, aria: `Embaucher ${c.name}, ${job.name.toLocaleLowerCase('fr')}` }))))];
  }
  // Personne dans ce métier : les candidats sont là. Déjà quelqu'un : ils attendent un clic, l'écran reste court.
  const more = (job) => (!job.people.length || hiring === job.id ? openings(job) : [btn('Prendre quelqu’un de plus', () => { hiring = job.id; redraw(); }, { key: `more:${job.id}`, aria: `Prendre quelqu’un de plus : ${job.name.toLocaleLowerCase('fr')}` })]);
  return {
    draw() {
      const { open, count, places, jobs } = game.team(); if (!open && !count) return [empty('team', STAFF_TEXT.closed)];
      return [note(`Équipe : ${count} sur ${places}. ${count < places ? 'Tu peux prendre plusieurs personnes dans le même métier.' : STAFF_TEXT[places < PLACES.most ? 'full' : 'max']}`),
        ...jobs.flatMap((job) => [heading(job.name), h('p', { class: 'pc-note' }, job.does), ...job.people.flatMap(member), ...(open && !job.block ? more(job) : [])])];
    },
    closed() { leaving = null; hiring = null; faces.clear(); },
  };
}
