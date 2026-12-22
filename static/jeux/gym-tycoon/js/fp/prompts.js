// Invites de la première personne : texte affiché sous le réticule pour la cible visée (sim/reach.js), et état d'une
// machine pour l'infobulle. Fonctions pures, aucune règle : la cible et l'état viennent de la simulation.

const PERSON_FALLBACK = 'du client';
const WRONG_SIDE = 'Passe derrière le comptoir pour servir';
const has = (list, id) => Array.isArray(list) && list.includes(id);
// Côté du comptoir : seul un false explicite dit « côté salle » (sans l'information, on garde l'invite habituelle).
const wrongSide = (o) => o.behindCounter === false;

function personText(t, o) {
  if (has(o.decisionIds, t.id)) return `Répondre ${t.label ? `à ${t.label}` : 'au client'}`;   // la main levée se voit
  if (has(o.counterIds, t.id)) return wrongSide(o) ? WRONG_SIDE : `Servir ${t.label ?? 'le client'} au comptoir`;
  return `Voir la fiche ${t.label ? `de ${t.label}` : PERSON_FALLBACK}`;
}

const TEXTS = Object.freeze({
  action: (t) => t.label,
  pc: () => 'Utiliser le PC du bureau',
  counter: (t, o) => {
    if (!o.counterBusy) return 'Comptoir (personne n’attend)';
    return wrongSide(o) ? WRONG_SIDE : 'Servir le client au comptoir';
  },
  phone: (t, o) => (o.ringing ? 'Décrocher le téléphone' : 'Le téléphone ne sonne pas'),
  item: (t, o) => (o.status ? `${t.label}, ${o.status.text.toLowerCase()}` : `Voir l’état : ${t.label}`),
  person: personText,
});

// target : { kind, id, label } (aimAt) ou null. opts : counterBusy (quelqu'un attend au comptoir), behindCounter (le joueur
// est dans le passage), ringing (le téléphone sonne), decisionIds (clients qui lèvent la main), counterIds (clients au comptoir),
// status (itemStatus de la machine visée : libre, occupée ou hors service, dit dans l'invite et non par une boule au-dessus d'elle).
export function promptFor(target, opts = {}) {
  const make = target && TEXTS[target.kind];
  return make ? { text: make(target, opts) } : null;
}

// État d'une machine posée, en une ligne : { tone: 'free' | 'busy' | 'broken', text }.
export function itemStatus(item) {
  if (!item) return null;
  if (item.status === 'broken' || item.closed) return { tone: 'broken', text: 'Hors service' };
  if (item.occ) return { tone: 'busy', text: 'Occupé' };
  return { tone: 'free', text: 'Libre' };
}
