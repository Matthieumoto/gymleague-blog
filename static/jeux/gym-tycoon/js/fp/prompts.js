// Invites de la première personne : texte affiché sous le réticule pour la cible visée (sim/reach.js), et état d'une
// machine (dans l'invite, ou l'infobulle de la vue plan). Fonctions pures, aucune règle : la cible et l'état viennent de la simulation.
// Rien à faire (machine, téléphone muet, mauvais côté du comptoir) : invite d'information, info: true, sans touche.
import { COPY } from '../data/intro.js';
import { DEMO_TEXT } from '../data/texts.js';

const PERSON_FALLBACK = 'du client';
const WRONG_SIDE = 'Passe derrière le comptoir pour servir';
const has = (list, id) => Array.isArray(list) && list.includes(id);
// Côté du comptoir : seul un false explicite dit « côté salle » (sans l'information, on garde l'invite habituelle).
const wrongSide = (o) => o.behindCounter === false;

const told = (text) => ({ text, info: true });

function personText(t, o) {
  if (has(o.decisionIds, t.id)) return `Répondre ${t.label ? `à ${t.label}` : 'au client'}`;   // la main levée se voit
  if (has(o.counterIds, t.id)) return wrongSide(o) ? told(WRONG_SIDE) : `Servir ${t.label ?? 'le client'} au comptoir`;
  return `Voir la fiche ${t.label ? `de ${t.label}` : PERSON_FALLBACK}`;
}

const TEXTS = Object.freeze({
  action: (t) => t.label,
  pc: () => 'Utiliser le PC du bureau',
  counter: (t, o) => {
    if (!o.counterBusy) return told('Comptoir (personne n’attend)');
    return wrongSide(o) ? told(WRONG_SIDE) : 'Servir le client au comptoir';
  },
  phone: (t, o) => (o.ringing ? 'Décrocher le téléphone' : told('Le téléphone ne sonne pas')),
  notebook: () => 'Lire le carnet',
  cap: () => COPY.cap, bell: () => 'Faire sonner la clochette',
  item: (t, o) => told(o.lent ? `${t.label}, ${DEMO_TEXT.tag.toLowerCase()}` : o.status ? `${t.label}, ${o.status.text.toLowerCase()}` : t.label),
  parcel: (t) => `Prendre le carton : ${t.label}`,
  stored: (t) => (t.ready ? `Prendre : ${t.label}` : told(`${t.label} : il lui faut son kit, au PC`)),
  person: personText,
});

// target : { kind, id, label } (aimAt) ou null. opts : counterBusy (quelqu'un attend au comptoir), behindCounter (le joueur
// est dans le passage), ringing (le téléphone sonne), decisionIds (clients qui lèvent la main), counterIds (clients au comptoir),
// status (itemStatus de la machine visée : libre, occupée ou hors service, dit dans l'invite et non par une boule au-dessus d'elle).
// Renvoie { text } (la touche agit) ou { text, info: true } (rien à faire).
export function promptFor(target, opts = {}) {
  const make = target && TEXTS[target.kind];
  if (!make) return null;
  const p = make(target, opts); return p?.info ? p : { text: p };
}

// État d'une machine posée, en une ligne : { tone: 'free' | 'busy' | 'broken', text }.
// block : Game.moveBlock, ce qui l'empêche de bouger ; quelqu'un l'attend ou l'a réservée : elle n'est pas libre non plus.
const HELD = Object.freeze(['claimed', 'reserved']);
export function itemStatus(item, block = null) {
  if (!item) return null;
  if (item.status === 'broken' || item.closed) return { tone: 'broken', text: 'Hors service' };
  if (item.occ) return { tone: 'busy', text: 'Occupé' };
  if (HELD.includes(block?.code)) return { tone: 'busy', text: 'Réservé' };
  return { tone: 'free', text: 'Libre' };
}
