// Outils des tests de la sauvegarde allégée : une partie équipée, jouée d'avance, et ses envois jugés par le vrai PHP.
import { S, clubEquipe } from '../helpers.mjs';
import { juger } from './serveur.mjs';

export const MAX_ETAT = 1048576; export const MAX_ENVOI = 1200000; export const copie = (x) => JSON.parse(JSON.stringify(x));
export const refus = (envois) => juger(envois).map((r, i) => r && `envoi ${i} : ${r}`).filter(Boolean).slice(0, 5);
const regle = async (books, cards, f) => { const { BOOKS } = await S('sim/books.js'); const { CARDS } = await S('sim/cards.js'); const avant = [BOOKS.on, CARDS.on]; [BOOKS.on, CARDS.on] = [books, cards]; try { return await f(); } finally { [BOOKS.on, CARDS.on] = avant; } };
export const allege = (f) => regle(true, true, f);
// Registre jamais clos : pour les règles qui se lisent sur chaque écriture depuis le premier jour. Avec clôture, c'est le vrai serveur qui juge.
export const sansCloture = (f) => regle(false, false, f);
// Machines achetées et posées au fil de la partie : la salle se remplit.
export async function acheter(g, i) {
  const envie = ['lockers_mod', 'lot_force', 'lot_cardio', 'treadmill_refurb', 'lat_pulldown_buy', 'leg_curl_buy', 'pec_fly_buy', 'lockers_mod', 'lot_hybrid', 'wc_kit']; const { OFFERS } = await S('data/catalog.js');
  g.state.flags.catalogOpen = true; const id = envie[i.n]; if (id && g.state.cashCents > OFFERS[id].priceCents + 20000) { g.buy(id, `z${i.n}`); i.n += 1; }
  for (const it of [...g.state.inventory]) placer: for (let rot = 0; rot < 4; rot += 1) for (let x = 1; x < 12; x += 0.5) for (let z = 2; z < 10; z += 0.5) if (g.canPlace(it.def, x, z, rot).ok) { g.place({ uid: it.uid, x, z, rot }); break placer; }
}
export async function partie(seed, jours, pas = 5) { const g = await clubEquipe({ seed }); const i = { n: 0 }; const etats = []; for (let j = pas; j <= jours; j += pas) { g.devSkipTo(j); await acheter(g, i); etats.push(g.serialize()); } return { g, etats }; }
export const suite = (etats) => [{ sorte: 'base', etat: etats[0] }, ...etats.slice(1).map((etat) => ({ sorte: 'envoi', etat }))];
