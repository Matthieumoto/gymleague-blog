// Outil « où en es-tu cette semaine » : câblage DOM. Le calcul est dans lib/seances-semaine-calc.js.
import { evaluer, REPERES, ECHELLE_MAX, positionJauge } from './lib/seances-semaine-calc.js';
import { creer, creerJauge, initialiser } from './lib/dom.js';

const ID = 'seances-semaine';
const INDICE = 'Renseigne tes minutes d\'endurance et tes jours de renforcement.';

const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

function phraseEndurance(e) {
  const detail = `${e.equivalent} min en équivalent modéré (${e.moderee} min modérées + ${e.soutenue} min soutenues × ${REPERES.equivalence})`;
  if (e.statut === 'sous') {
    return `Pour atteindre ${REPERES.moderee.min} min, il manque ${e.manque} min d'endurance modérée par semaine, ou ${e.manqueSoutenue} min d'endurance soutenue. Tu en es à ${detail}.`;
  }
  if (e.statut === 'dans') return `${detail}, pour ${REPERES.moderee.min} à ${REPERES.moderee.max} min visées par l'OMS.`;
  return `${detail}. Au-delà de ${REPERES.moderee.max} min, l'OMS indique que des bénéfices supplémentaires sont possibles.`;
}

function phraseRenforcement(r) {
  const repere = `l'OMS demande ${REPERES.joursMin} jours ou plus de renforcement musculaire par semaine`;
  return r.ok ? `${pluriel(r.jours, 'jour')} de renforcement : ${repere}.` : `Tu en fais ${r.jours} : ${repere}.`;
}

function phraseAcsm(a, jours) {
  const repere = `Repère ACSM (${a.label.toLowerCase()}) : ${a.min} à ${a.max} séances de musculation par semaine.`;
  if (a.statut === 'au-dessus') return `${repere} Avec ${pluriel(jours, 'jour')}, ta récupération et ton volume comptent autant que le nombre de séances.`;
  return `${repere} Tu en comptes ${jours}.`;
}

const VERDICTS_ENDURANCE = {
  dans: () => 'Tu es dans les repères',
  sous: (e) => `Il te manque ${e.manque} min`,
  'au-dessus': () => 'Tu es au-delà des repères',
};
const VERDICTS_ACSM = {
  dans: 'Tu es dans les repères',
  sous: 'Tu es sous la fourchette',
  'au-dessus': 'Tu es au-dessus de la fourchette',
};

function ligne(rubrique, statut, verdict, texte) {
  return creer(
    'li',
    { classe: 'outil-verdict' },
    creer('span', { classe: `outil-pastille outil-pastille-${statut}`, attrs: { 'aria-hidden': 'true' } }),
    creer(
      'div',
      {},
      creer('p', { classe: 'outil-etiquette', texte: rubrique }),
      creer('p', { classe: 'outil-verdict-titre', texte: verdict }),
      creer('p', { classe: 'outil-detail', texte }),
    ),
  );
}

function afficher(resultat) {
  const { endurance, renforcement, acsm } = resultat;
  const jauge = creerJauge({
    position: endurance.position,
    reperes: [
      { position: positionJauge(REPERES.moderee.min), etiquette: `${REPERES.moderee.min} min` },
      { position: positionJauge(REPERES.moderee.max), etiquette: `${REPERES.moderee.max} min` },
    ],
    zone: { debut: positionJauge(REPERES.moderee.min), fin: positionJauge(REPERES.moderee.max) },
  });
  return creer(
    'div',
    { classe: 'outil-resultat' },
    creer('p', { classe: 'outil-etiquette', texte: 'Endurance, en minutes modérées équivalentes par semaine' }),
    creer('p', { classe: 'outil-grand', texte: `${endurance.equivalent} min` }),
    jauge,
    creer('p', { classe: 'outil-legende', texte: `Échelle de 0 à ${ECHELLE_MAX} min. Zone orange : repère de l'OMS, ${REPERES.moderee.min} à ${REPERES.moderee.max} min. 1 minute soutenue compte pour ${REPERES.equivalence} minutes modérées.` }),
    creer(
      'ul',
      { classe: 'outil-verdicts' },
      ligne('Endurance', endurance.statut, VERDICTS_ENDURANCE[endurance.statut](endurance), phraseEndurance(endurance)),
      ligne(
        'Renforcement musculaire',
        renforcement.ok ? 'dans' : 'sous',
        renforcement.ok ? 'Tu es dans les repères' : `Il te manque ${pluriel(renforcement.manque, 'jour')}`,
        phraseRenforcement(renforcement),
      ),
      ligne('Séances de musculation (ACSM)', acsm.statut === 'au-dessus' ? 'dans' : acsm.statut, VERDICTS_ACSM[acsm.statut], phraseAcsm(acsm, renforcement.jours)),
    ),
  );
}

initialiser(ID, { evaluer, afficher, indice: INDICE });
