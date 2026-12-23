// Apparence d'un client, partie pure : tirée de son identifiant, donc la même à chaque visite et à chaque chargement de la partie.
// Corps, couleurs des vêtements, nuance des cheveux et de la peau, lunettes, taille, carrure, façon d'attendre et charges soulevées.
// Aucun Three.js : testé sous Node.
import { CLIENTS, PEOPLE } from './people-data.js';
import { BODIES, OUTFITS } from '../data/bodies.js';

// Prénoms du jeu (data/people.js) : le personnage doit ressembler à son prénom. Camille et Alix restent libres. Enzo n'est plus tiré au hasard,
// mais reste ici : les clients des parties en cours gardent leur corps.
const WOMEN = new Set(`
  Léa Inaya Manon Sarah Jade Chloé Zoé Clara Emma Gaëlle Iris Lina Nadia Nora Lucie Agathe Aïcha Alice Amandine Amélie Amina Anaïs Angèle Astrid Aurélie
  Aya Béatrice Brigitte Caroline Catherine Céline Charlotte Christelle Claire Coralie Delphine Diane Élise Éloïse Émilie Estelle Eva Fanny Fatima
  Florence Gwenaëlle Hélène Imane Isabelle Jamila Julie Juliette Justine Khadija Laetitia Laura Leïla Lilou Lola Lydia Maëlle Maëva Margaux Marianne
  Marie Marine Marion Mathilde Mélanie Mélissa Morgane Myriam Nathalie Nina Noémie Océane Olivia Patricia Pauline Rachida Romane Sabrina Salomé Samira
  Sandrine Sofia Solène Sophie Valérie Virginie Yasmine Yvette
`.trim().split(/\s+/));
const MEN = new Set(`
  Hugo Théo Yanis Kévin Louis Rayan Loris Enzo Adam Bruno Fabien Hamid Jules Karim Mathis Ahmed Alain Alexandre André Anthony Antoine Arnaud Arthur Axel
  Baptiste Bastien Benjamin Benoît Bertrand Bilal Cédric Christophe Clément Corentin Damien Daniel David Denis Didier Driss Édouard Émile Éric Étienne
  Farid Florian Franck François Frédéric Gabriel Gauthier Gérard Gilles Grégory Guillaume Hakim Henri Ibrahim Ilyès Ismaël Jacques Jean Jérémy Jérôme
  Joël Jordan Julien Kamel Laurent Léo Léon Loïc Lucas Ludovic Mamadou Martin Matthieu Maxime Mehdi Mickaël Mohamed Moussa Nabil Nathan Nicolas Noé
  Olivier Omar Oscar Pascal Paul Philippe Pierre Quentin Raphaël Rémi Romain Sébastien Simon Stéphane Thomas Tristan Valentin Victor Vincent Wassim
  Yohan Youssef Zakaria Malik Sami Dylan Marc
`.trim().split(/\s+/));
export function sexOfName(name) { const first = String(name ?? '').trim().split(/[\s-]/)[0]; return WOMEN.has(first) ? 'f' : MEN.has(first) ? 'h' : null; }

// Couleurs de vêtements de sport, bien distinctes les unes des autres ; null = la couleur d'origine du personnage, une seule fois : il n'y a que
// dix corps, deux personnes du même corps ne doivent presque jamais porter le même haut.
export const TOPS = Object.freeze([null, 0x1b2a49, 0x2c2e32, 0x8b9096, 0xd9d9d4, 0x2f5d48, 0x7c2937, 0x7ea3c4, 0xd0561c, 0x8f7fb0, 0x1d7a80, 0xc9a23a, 0x2a55a5, 0xc02a32, 0xd98ba0, 0x6b7d3a, 0x5c3b80, 0x8a5a3c, 0x3f9b6b, 0xdcc49a, 0x4f6d8c, 0xe07b5a, 0x9fc6b0, 0xb0508a, 0x3e4128, 0x54b0c4, 0xa7b84a, 0x5f1f4a, 0xf0d95a, 0x6d6257]);
export const BOTTOMS = Object.freeze([null, 0x17181b, 0x2b3a55, 0x555a61, 0x44503f, 0x5a4b5e, 0x8a8d90, 0x3f2f26, 0x1f4a4a, 0x6b2a35, 0xb5a88f]);

// Nuances : facteurs [rouge, vert, bleu] appliqués à la couleur d'origine. Une chevelure claire peut foncer, une brune s'éclaircir un peu.
const HAIRS = Object.freeze([null, [0.5, 0.48, 0.5], [0.76, 0.72, 0.72], [1.3, 1.08, 0.88], [1.65, 1.2, 0.85], [2.1, 1.7, 1.3], [1.5, 0.95, 0.7], [1.45, 1.42, 1.44]]);
// femme-tshirt : sa couleur d'origine seulement. Les cheveux peints sur son crâne ne sont pas marqués mats dans orm.webp : une nuance ne
// teindrait que les mèches et le chignon, en plaques sur un crâne resté blond.
const OWN_HAIRS = Object.freeze({ 'femme-tshirt': Object.freeze([null]), 'femme-afro': Object.freeze([null, [0.55, 0.5, 0.5], [1.35, 1.1, 0.85], [1.6, 1.05, 0.72]]), 'homme-veste': Object.freeze([null, [0.7, 0.68, 0.7], [1.4, 1.15, 0.95], [1.2, 1.15, 1.15]]), 'femme-mure': Object.freeze([null, [0.6, 0.52, 0.46], [1.35, 1.35, 1.4], [1.2, 0.95, 0.75]]) });
const SKINS = Object.freeze([null, null, [0.9, 0.86, 0.83], [1.07, 1.06, 1.05], [0.95, 0.9, 0.85], [1.04, 0.99, 0.95]]);
const GLASSES = 0.18;                // une personne sur cinq ou six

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

// Corps du client : son premier choix, tiré de son identifiant, ou le suivant de sa liste si quelqu'un l'a déjà dans la salle. taken : nombre
// de personnes présentes par corps. Quand tous sont pris, le moins porté l'emporte. Ce choix est à garder ensuite (people3d.js le fait).
export function bodyFor(personId, { sexe = null, taken = {} } = {}) {
  const list = CLIENTS.filter((c) => !sexe || PEOPLE[c].sexe === sexe); const start = list.indexOf(pick(list, draw(personId, 0))); const order = list.map((_, i) => list[(start + i) % list.length]);
  return order.reduce((best, c) => ((taken[c] ?? 0) < (taken[best] ?? 0) ? c : best));
}

// Corps d'un client dans le jeu : celui écrit à l'avance (data/bodies.js), sinon le premier choix tiré de son identifiant et accordé à son
// prénom. Il ne dépend de personne d'autre : le même après un rechargement, sans rien sauvegarder.
export const bodyOfClient = (personId, name) => (Object.hasOwn(BODIES, personId) ? BODIES[personId] : bodyFor(personId, { sexe: sexOfName(name) }));

// options : { name } prénom, pour accorder le corps ; { sexe } force « f » ou « h » ; { model } force un personnage ; { taken } corps déjà présents.
export function lookOf(personId, { name, sexe = sexOfName(name), model, taken } = {}) {
  const id = Object.hasOwn(PEOPLE, model ?? '') ? model : bodyFor(personId, { sexe, taken });
  const sex = PEOPLE[id].sexe; const build = (draw(personId, 4) + draw(personId, 5)) / 2;      // somme de deux tirages : les extrêmes sont rares
  const loads = Object.fromEntries(Object.entries(LOADS[sex]).map(([move, kgs]) => [move, pick(kgs, draw(personId, 7))]));
  const worn = Object.hasOwn(OUTFITS, personId) ? OUTFITS[personId] : { haut: pick(TOPS, draw(personId, 1)), bas: pick(BOTTOMS, draw(personId, 2)), cheveux: pick(OWN_HAIRS[id] ?? HAIRS, draw(personId, 10)) };
  return Object.freeze({ id, sexe: sex, haut: worn.haut, cheveux: worn.cheveux, peau: pick(SKINS, draw(personId, 11)), lunettes: draw(personId, 12) < GLASSES, bas: worn.bas, taille: round(0.955 + 0.09 * draw(personId, 3), 0.005), carrure: round(-0.5 + 1.2 * build, 0.05), idle: draw(personId, 6) < 0.5 ? 'attente' : 'attente2', tempo: 0.94 + 0.12 * draw(personId, 8), phase: draw(personId, 9), loads: Object.freeze(loads) });
}
