// Applications du PC, dans l'ordre du bureau et du Dock. size : taille voulue de la fenêtre, en rem. create(outils) renvoie
// { draw() → contenu, tools?() → éléments de l'en-tête, closed?() → la fenêtre s'est fermée }.
import { createToday } from './today.js';
import { createCatalog } from './catalog.js';
import { createStock } from './stock.js';
import { createReviews } from './reviews.js';
import { createMoney } from './money.js';
import { createStyle } from './style.js';
import { createRepute } from './repute.js';
import { createTeam } from './team.js';
import { createExpand } from './expand.js';
import { createDeco } from './deco.js';
import { createSettings } from './settings.js';

const app = (id, title, w, h, create) => Object.freeze({ id, title, size: Object.freeze({ w, h }), create });
export const APPS = Object.freeze([
  app('today', 'Aujourd’hui', 34, 30, createToday), app('catalog', 'Catalogue', 64, 36, createCatalog), app('stock', 'Stock et salle', 46, 33, createStock), app('reviews', 'Avis', 44, 38, createReviews),
  app('team', 'Équipe', 42, 38, createTeam), app('repute', 'Réputation', 34, 38, createRepute), app('expand', 'Agrandir', 38, 40, createExpand), app('money', 'Finances', 36, 36, createMoney), app('deco', 'Déco', 44, 33, createDeco), app('style', 'Style', 26, 34, createStyle), app('settings', 'Réglages', 42, 33, createSettings),
]);
export const APP_BY_ID = Object.freeze(Object.fromEntries(APPS.map((a) => [a.id, a])));
