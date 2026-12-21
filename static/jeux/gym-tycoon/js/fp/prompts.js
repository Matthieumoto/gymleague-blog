// Invites de la première personne : texte affiché sous le réticule pour la cible visée (sim/reach.js), et état d'une
// machine pour l'infobulle. Fonctions pures, aucune règle : la cible et l'état viennent de la simulation.

const PERSON_FALLBACK = 'du client';

const TEXTS = Object.freeze({
  action: (t) => t.label,
  pc: () => 'Utiliser le PC du bureau',
  counter: (t, o) => (o.counterBusy ? 'Servir le client au comptoir' : 'Comptoir (personne n’attend)'),
  item: (t) => `Voir l’état : ${t.label}`,
  person: (t) => `Voir la fiche ${t.label ? `de ${t.label}` : PERSON_FALLBACK}`,
});

// target : { kind, label } (aimAt) ou null. opts.counterBusy : quelqu'un attend au comptoir.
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
