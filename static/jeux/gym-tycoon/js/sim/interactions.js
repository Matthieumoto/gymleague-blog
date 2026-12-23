// Interactions du tutoriel et du quotidien (touche E). Fonctions pures sur l'état : le rendu 3D ne fait que les déclencher.
// when : l'action existe ; block : pourquoi elle est refusée pour l'instant, ou null ; run : ce qu'elle fait.
// Rejouer une interaction déjà faite ne coûte rien et ne change rien (idempotent).
import { at } from '../data/config.js';
import { emit } from './state.js';
import { emptyForGood, eveningRunning, firstNight, lowerCurtain } from './evening.js';
import { cleanName } from './names.js';
import { updateQuests } from './quests.js';

const F = (s, k) => Boolean(s.quests.flags[k]);
const wc = (s) => s.items.find((i) => i.def === 'wc' && !i.stored);
const ok = (message = '') => ({ ok: true, message });
const no = (message) => ({ ok: false, message });
const needsWater = (s) => (F(s, 'water') ? null : 'Ouvre d’abord l’arrivée d’eau.');

export const INTERACTIONS = Object.freeze({
  curtain:  { label: 'Relever le rideau à moitié', when: (s) => !F(s, 'curtain'), run: (s) => { s.quests.flags.curtain = true; return ok('Le rideau est à moitié levé.'); } },
  // Disponible toute la soirée : tant qu'il ne peut pas se baisser, le refus dit pourquoi (sim/evening.js).
  curtain_down: { label: 'Baisser le rideau', when: eveningRunning, run: lowerCurtain },
  breaker:  { label: 'Rétablir le courant', when: (s) => !F(s, 'power'), run: (s) => { s.quests.flags.power = true; return ok('Le néon bat deux fois puis s’allume.'); } },
  trolley:  { label: 'Sortir le châssis du banc de la réserve', when: (s) => !F(s, 'chassisOut'), run: (s) => { s.quests.flags.chassisOut = true; return ok('Le châssis est sorti de la réserve : tu peux le placer une fois remis en service.'); } },
  water:    { label: 'Ouvrir l’arrivée d’eau', when: (s) => !F(s, 'water'), run: (s) => { s.quests.flags.water = true; for (const i of s.items) if (i.def === 'wc') i.water = true; return ok('L’eau arrive.'); } },
  clean_wc: { label: 'Nettoyer la cuvette', when: (s) => Boolean(wc(s)) && !F(s, 'cleanWc'), block: needsWater, run: (s) => { s.quests.flags.cleanWc = true; const w = wc(s); w.dirt = Math.max(0.05, w.dirt - 0.4); return ok('Cuvette propre.'); } },
  clean_sink: { label: 'Nettoyer le lavabo', when: (s) => Boolean(wc(s)) && !F(s, 'cleanSink'), block: needsWater, run: (s) => { s.quests.flags.cleanSink = true; const w = wc(s); w.dirt = 0.05; return ok('Lavabo propre.'); } },
  // Pas la première nuit : il vient de se cacher, il n'annonce pas l'ouverture (et le geste qui lance la soirée serait déjà fait).
  hours:    { label: 'Poser les horaires sur la vitrine', when: (s) => !F(s, 'hours') && !firstNight(s), run: (s) => { s.quests.flags.hours = true; return ok('Ouvert tous les jours de 17 h 30 à 19 h 30.'); } },
  ticket:   { label: 'Accrocher le vieux ticket au mur', when: (s) => F(s, 'ticketFound') && !F(s, 'ticketHung'), run: (s) => { s.quests.flags.ticketHung = true; return ok('Le ticket est au mur du bureau.'); } },
  leak_close: { label: 'Fermer la cabine WC', when: (s) => F(s, 'leakStarted') && !F(s, 'leakClosed'), run: (s) => { s.quests.flags.leakClosed = true; const w = wc(s); if (w) w.closed = true; return ok('Cabine fermée.'); } },
  leak_clean: { label: 'Éponger et nettoyer le sol', when: (s) => F(s, 'leakClosed') && !F(s, 'leakCleaned'), run: (s) => { s.quests.flags.leakCleaned = true; const w = wc(s); if (w) { w.dirt = 0.05; w.leak = false; } return ok('Le sol est sec.'); } },
  leak_open:  { label: 'Rouvrir la cabine WC', when: (s) => F(s, 'leakCleaned') && !F(s, 'leakFixed'), run: (s) => { s.quests.flags.leakFixed = true; const w = wc(s); if (w) w.closed = false; s.quests.flags.leakFixedAt = Math.round(s.t); return ok('Cabine rouverte.'); } },
});

// Le geste peut-il commencer ? Lecture pure : une action tenue (data/renov.js HELD_ACTIONS) ne se maintient pas pour rien.
export function canInteract(state, id) { const d = Object.hasOwn(INTERACTIONS, id ?? '') ? INTERACTIONS[id] : null; return Boolean(d) && d.when(state) && !d.block?.(state); }
export function availableInteractions(state) { return Object.entries(INTERACTIONS).filter(([, d]) => d.when(state)).map(([id, d]) => ({ id, label: d.label })); }
export function interact(state, id) {
  const d = INTERACTIONS[id]; if (!d) return no('Rien à faire ici.');
  if (!d.when(state)) return { ok: true, message: '', noop: true };
  const why = d.block?.(state); if (why) return no(why);
  const r = d.run(state); if (r.ok) { emit(state, 'Interacted', { target: id }); updateQuests(state); } return r;
}

// Peinture et nom : gratuits, sans prélèvement, rejouables autant de fois que voulu. Un nom trop long est refusé, jamais coupé (sim/names.js).
export function paintClub(state, { color, name }) {
  if (!/^#[0-9a-fA-F]{6}$/.test(color ?? '')) return no('Couleur invalide.');
  const read = cleanName(name); if (!read.ok) return no(read.code === 'empty' ? 'Donne un nom à ta salle.' : read.message);
  state.paint = { color, name: read.name }; state.clubName = read.name;
  state.quests.flags.painted = true; state.quests.flags.named = true;
  updateQuests(state); return ok();
}

// Incident scripté une seule fois, le premier soir : fuite à 18 h 26, ou dès que la salle est vide et que plus personne n'est attendu
// (tout le monde refusé) : sinon la soirée finirait avant elle et Q05 resterait en attente.
export function scriptedEvents(state) {
  if (state.day === 1 && (state.t >= at(18, 26) || emptyForGood(state)) && wc(state) && !F(state, 'leakStarted') && F(state, 'clockRunning')) {
    state.quests.flags.leakStarted = true; const w = wc(state); w.dirt = 1; w.leak = true;
    emit(state, 'LeakStarted', {});
  }
  if (state.closedDays.includes(1) && !F(state, 'ticketFound')) state.quests.flags.ticketFound = true;
}
