// Apparence d'un client, partie pure : tirée de son identifiant, donc la même à chaque visite et à chaque chargement de la partie.
// Corps, couleurs des vêtements, taille, carrure, façon d'attendre et charges soulevées. Aucun Three.js : testé sous Node.
import { CLIENTS, PEOPLE } from './people-data.js';

// Prénoms du jeu : le personnage doit ressembler à son prénom. Camille et Alix restent libres.
const WOMEN = Object.freeze(['Léa', 'Inaya', 'Manon', 'Sarah', 'Jade', 'Chloé', 'Zoé', 'Clara', 'Emma', 'Gaëlle', 'Iris', 'Lina', 'Nadia', 'Nora', 'Lucie']);
const MEN = Object.freeze(['Hugo', 'Théo', 'Yanis', 'Kévin', 'Louis', 'Rayan', 'Enzo', 'Adam', 'Bruno', 'Dylan', 'Fabien', 'Hamid', 'Jules', 'Karim', 'Mathis', 'Malik', 'Sami']);
export function sexOfName(name) { const first = String(name ?? '').trim().split(/[\s-]/)[0]; return WOMEN.includes(first) ? 'f' : MEN.includes(first) ? 'h' : null; }

// Couleurs de vêtements de sport courantes ; null = la couleur d'origine du personnage.
const TOPS = Object.freeze([null, null, null, 0x24344f, 0x2c2e32, 0x8b9096, 0xe4e4e1, 0x2f5d48, 0x7c2937, 0x7ea3c4, 0xd0561c, 0x8f7fb0, 0x1d7a80, 0xc9a23a]);
const BOTTOMS = Object.freeze([null, null, 0x26282c, 0x1f2a40, 0x555a61, 0x17181b, 0x44503f, 0x5a4b5e]);

// Hachage FNV-1a, puis mélange : deux identifiants voisins (« p12 », « p13 ») donnent des tirages sans rapport.
export function hashOf(text) {
  let h = 2166136261; for (const c of String(text)) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); return (h ^ (h >>> 16)) >>> 0;
}
// Tirage n° n d'une personne, entre 0 et 1.
const draw = (id, n) => hashOf(`${id}#${n}`) / 4294967296;
const pick = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))];
const round = (v, step) => Number((Math.round(v / step) * step).toFixed(3)) + 0;

const LOADS = Object.freeze({ f: Object.freeze({ curl: [5, 7.5, 10], swing: [8, 12, 16], portage: [12, 16] }), h: Object.freeze({ curl: [10, 12.5, 15], swing: [16, 20, 24], portage: [20, 24] }) });

// options : { name } prénom, pour accorder le corps ; { sexe } force « f » ou « h » ; { model } force un personnage.
export function lookOf(personId, { name, sexe = sexOfName(name), model } = {}) {
  const id = Object.hasOwn(PEOPLE, model ?? '') ? model : pick(CLIENTS.filter((c) => !sexe || PEOPLE[c].sexe === sexe), draw(personId, 0));
  const sex = PEOPLE[id].sexe; const build = (draw(personId, 4) + draw(personId, 5)) / 2;      // somme de deux tirages : les extrêmes sont rares
  const loads = Object.fromEntries(Object.entries(LOADS[sex]).map(([move, kgs]) => [move, pick(kgs, draw(personId, 7))]));
  return Object.freeze({ id, sexe: sex, haut: pick(TOPS, draw(personId, 1)), bas: pick(BOTTOMS, draw(personId, 2)), taille: round(0.955 + 0.09 * draw(personId, 3), 0.005), carrure: round(-0.5 + 1.2 * build, 0.05), idle: draw(personId, 6) < 0.5 ? 'attente' : 'attente2', tempo: 0.94 + 0.12 * draw(personId, 8), phase: draw(personId, 9), loads: Object.freeze(loads) });
}
