// Le corps du héros : trois forces de 0 à 100, jamais en baisse, jamais achetées (bloc body de la sauvegarde). Règles pures, aucun tirage.
// Les forces sont gardées au centième, en entiers (500 : 5) : le serveur les relit sans arrondi. Le rendu ne lit que bodyView et lookOf.
import { STATS, STAT_LABEL, STAT_START, STAT_MAX, GAIN, DOSE, DOSE_TEXT, REPS } from '../data/training.js';
import { BODY_STEPS, OUTFITS_HERO, AUTO_OUTFIT, HAIRCUTS, BODY_TEXT } from '../data/reputation.js';
import { fmt } from '../data/texts.js';

const F = Object.freeze;
export const BODY_VERSION = 1;
const CENT = 100;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// depuis : jour où le corps est entré dans la partie ; jour, reps : répétitions du jour (fatigue) ; series : séries faites en tout ;
// charges : plus lourde charge d'une série juste, par exercice ; tenue, coupe : choix du joueur.
export const freshBody = (day = 1) => ({ v: BODY_VERSION, depuis: day, force: STAT_START * CENT, endurance: STAT_START * CENT, mobilite: STAT_START * CENT, jour: day, reps: 0, series: 0, charges: {}, tenue: 'auto', coupe: 'origine' });
// Une partie d'avant a body null : le héros y est à son départ.
const bodyOf = (state) => state.body ?? freshBody(state.day);

export const statOf = (state, id) => bodyOf(state)[id] / CENT;
export const bodySum = (body) => STATS.reduce((a, id) => a + body[id], 0);
// Palier visible, de 0 (le départ) à 7.
export const stepOf = (body) => BODY_STEPS.filter((s) => bodySum(body) >= s.sum).length;

// --- Fatigue du jour -------------------------------------------------------------------------------------------------------
export const repsToday = (state) => { const b = bodyOf(state); return b.jour === state.day ? b.reps : 0; };
// Effet de la n-ième répétition du jour (n à partir de 0), et moyenne sur les count suivantes.
const effectAt = (n) => { let from = 0; for (const d of DOSE) { from += d.reps; if (n < from) return d; } return null; };
export const effectOf = (done, count = REPS) => { let sum = 0; for (let i = 0; i < count; i += 1) sum += effectAt(done + i)?.effect ?? 0; return count ? sum / count : 0; };
// À dire avant de commencer : { id: 'full' | 'half' | 'little' | 'none', effect (0 à 1, de la prochaine série), fullLeft (séries), done (séries du jour), text }.
export function fatigueOf(state) {
  const done = repsToday(state); const id = effectAt(done)?.id ?? 'none'; const fullLeft = Math.ceil(Math.max(0, DOSE[0].reps - done) / REPS);
  return F({ id, effect: effectOf(done), fullLeft, done: Math.floor(done / REPS), text: id === 'full' && fullLeft === 1 ? DOSE_TEXT.fullOne : fmt(DOSE_TEXT[id], { n: fullLeft }) });
}

// --- Gain d'une série --------------------------------------------------------------------------------------------------------
// justesse : 0 à 1, sur huit répétitions (celles qui manquent valent 0) ; effect : fatigue ; share : part de cette force dans l'exercice ; load : poids de
// la charge choisie (LOADS[].gain), 1 à la charge conseillée.
export const gainOf = (stat, { justesse, effect = 1, share = 1, load = 1 }) => GAIN.base * clamp(justesse, 0, 1) * effect * share * load * Math.max(0, 1 - stat / GAIN.ceiling);

// Ajoute une série au corps : values, la valeur (0 à 1) de chaque répétition faite. Renvoie { gains, step (palier atteint, ou null) }.
export function trainBody(state, gains, values, load = 1) {
  const before = bodyOf(state); const done = repsToday(state); const was = stepOf(before);
  const earned = values.reduce((a, v, i) => a + clamp(v, 0, 1) * (effectAt(done + i)?.effect ?? 0), 0) / REPS;      // justesse × fatigue, répétition par répétition
  const added = Object.fromEntries(STATS.map((id) => {
    const gain = Math.floor(gainOf(before[id] / CENT, { justesse: 1, effect: earned, share: gains[id] ?? 0, load }) * CENT + 1e-9);
    return [id, Math.min(gain, STAT_MAX * CENT - before[id])];
  }));
  const after = { ...before, jour: state.day, reps: done + values.length, series: before.series + 1 };
  for (const id of STATS) after[id] = before[id] + added[id];
  state.body = after; const step = stepOf(after);
  return { gains: F(Object.fromEntries(STATS.map((id) => [id, added[id] / CENT]))), step: step > was ? step : null };
}

// --- Ce qu'on voit -----------------------------------------------------------------------------------------------------------
// Du départ (0) à l'athlète (1), pour une force ou une moyenne : le début se voit vite, puis chaque pas compte moins.
const SEEN = F({ athlete: 65, curve: 0.55 });
export const progress = (stat) => clamp((stat - STAT_START) / (SEEN.athlete - STAT_START), 0, 1) ** SEEN.curve;
const mix = (b, w) => progress(Object.entries(w).reduce((a, [id, k]) => a + (b[id] / CENT) * k, 0));
const MEAN = F({ force: 1 / 3, endurance: 1 / 3, mobilite: 1 / 3 });
const PARTS = F({
  forme: MEAN, posture: F({ mobilite: 0.6, force: 0.4 }), ventre: F({ endurance: 0.5, force: 0.3, mobilite: 0.2 }), epaules: F({ force: 0.8, mobilite: 0.2 }),
  bras: F({ force: 0.9, endurance: 0.1 }), jambes: F({ endurance: 0.6, force: 0.4 }), visage: F({ endurance: 0.4, mobilite: 0.3, force: 0.3 }),
});
export const outfitOf = (body) => { const step = stepOf(body); return body.tenue === 'auto' ? AUTO_OUTFIT.filter((o) => step >= o.palier).at(-1).id : body.tenue; };
// Tout ce que le rendu doit montrer : chaque part de 0 (le départ) à 1 (l'athlète), continue et jamais en baisse ; tenue et coupe portées.
export const lookOf = (body) => F({ ...Object.fromEntries(Object.entries(PARTS).map(([k, w]) => [k, mix(body, w)])), palier: stepOf(body), tenue: outfitOf(body), coupe: body.coupe });
export const START_LOOK = lookOf(freshBody());

// Effets dans la salle, en facteurs : marche (Endurance) et largeur du geste de ménage (Mobilité). 1 au départ.
const EFFECTS = F({ marche: F({ of: 'endurance', most: 0.15 }), menage: F({ of: 'mobilite', most: 0.35 }) });
export const effectsOf = (state) => F(Object.fromEntries(Object.entries(EFFECTS).map(([k, e]) => [k, 1 + (e.most * (statOf(state, e.of) - STAT_START)) / (STAT_MAX - STAT_START)])));

const choicesOf = (list, step) => F(list.map((o) => F({ ...o, ok: step >= o.palier })));
export function bodyView(state) {
  const b = bodyOf(state); const step = stepOf(b); const next = BODY_STEPS[step] ?? null; const from = step ? BODY_STEPS[step - 1].sum : 3 * STAT_START * CENT;
  return F({
    stats: F(STATS.map((id) => F({ id, name: STAT_LABEL[id], value: b[id] / CENT }))), series: b.series, palier: step, title: step ? BODY_STEPS[step - 1].title : null,
    next: next && F({ palier: step + 1, title: next.title, share: clamp((bodySum(b) - from) / (next.sum - from), 0, 1) }),
    look: lookOf(b), start: START_LOOK, effects: effectsOf(state), fatigue: fatigueOf(state), charges: F({ ...b.charges }),
    style: F({ tenue: b.tenue, coupe: b.coupe, tenues: choicesOf(OUTFITS_HERO, step), coupes: choicesOf(HAIRCUTS, step) }),
  });
}

// Tenue ou coupe, au PC, dans Style : { ok, message }. Un choix pas encore ouvert est refusé et le dit.
export function chooseStyle(state, { tenue = null, coupe = null } = {}) {
  const wanted = [[OUTFITS_HERO, 'tenue', tenue], [HAIRCUTS, 'coupe', coupe]].filter(([, , id]) => id !== null); const step = stepOf(bodyOf(state));
  if (!wanted.length) return { ok: false, code: 'unknown', message: BODY_TEXT.unknown };
  for (const [list, , id] of wanted) {
    const o = list.find((x) => x.id === id); if (!o) return { ok: false, code: 'unknown', message: BODY_TEXT.unknown };
    if (step < o.palier) return { ok: false, code: 'locked', message: BODY_TEXT.locked };
  }
  state.body = { ...bodyOf(state), ...Object.fromEntries(wanted.map(([, key, id]) => [key, id])) };
  return { ok: true, message: BODY_TEXT.style };
}
