// S'entraîner sur ses propres machines (règles R1 à R3). La série en cours vit en mémoire (façade), jamais dans la sauvegarde ; à la fin, ce qui est
// fait entre dans le corps, et parfois dans la réputation. L'interface mesure la justesse de chaque répétition ; ici elle est bornée, puis comptée.
// Un client passe avant : la simulation ne sait pas que le héros est sur la machine, rien ne change pour les visiteurs. Aucun tirage.
import { covered } from './duty.js';
import { EXERCISES, REPS, JUDGE, WINDOW, LOADS, LAYERS, STATS, TRAIN_TEXT } from '../data/training.js';
import { DEFS } from '../data/catalog.js';
import { fmt } from '../data/texts.js';
import { moveBlock, announce } from './state.js';
import { statOf, fatigueOf, trainBody, gainOf, effectOf, repsToday } from './body.js';
import { heroTrained } from './reputation.js';
import { reservedAgainst } from './stations.js';
import { aimsOf } from './aims.js';

const F = Object.freeze;
const refuse = (code, more = {}) => ({ ok: false, code, message: TRAIN_TEXT[code], ...more });
const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
export const exerciseOf = (def) => (Object.hasOwn(EXERCISES, def ?? '') ? EXERCISES[def] : null);

// --- Machines possibles ------------------------------------------------------------------------------------------------------
// Quelqu'un attend le joueur, main levée ou au comptoir : ce n'est pas un creux.
const CALLING = F(['counter_wait', 'counter_return', 'wait_decision']);
const called = (state) => Object.values(state.visitors).some((v) => CALLING.includes(v.state) && (v.state === 'wait_decision' ? v.askPlayer : v.counterWait > 0 && !covered(state, v)));
// Un client veut cette machine : il s'en sert, il y va, il l'attend, ou elle lui est réservée. La série finit sa répétition et s'arrête.
export const wantedBy = (state, itemId) => { const it = state.items.find((i) => i.id === itemId); return Boolean(it) && (Boolean(it.occ) || (it.queue ?? []).length > 0 || Boolean(reservedAgainst(state, it, null))); };
export function trainBlock(state, itemId, { held = null } = {}) {
  const it = state.items.find((i) => i.id === itemId && !i.stored); if (!it || !exerciseOf(it.def)) return 'unknown';
  if (held === itemId) return 'held';
  if (it.serviceable === false) return 'no_kit';
  if (it.status === 'broken') return 'broken';
  if (called(state)) return 'called';
  return moveBlock(state, itemId)?.code ?? null;
}

// --- Charge et rythme ----------------------------------------------------------------------------------------------------------
const tidy = (n) => Math.round(n * 100) / 100;
export function advisedLoad(state, exercise) {
  const { of, at, per, step, min } = exercise.load; return tidy(Math.max(min + step, Math.round((at + per * statOf(state, of)) / step) * step));
}
const loadText = (exercise, value) => fmt(exercise.load.text, { n: String(value).replace('.', ',') });
// Records du héros, dans l'ordre des machines : { def, name, text }.
export const recordsOf = (state) => F(Object.keys(EXERCISES).filter((def) => state.body?.charges?.[def]).map((def) => F({ def, name: EXERCISES[def].name, text: loadText(EXERCISES[def], state.body.charges[def]) })));
// Trois charges : une en dessous, la conseillée, une au-dessus. window : fenêtres en secondes autour du bon moment ; gain : son poids dans le gain.
export const loadsOf = (state, exercise) => F(LOADS.map((l) => {
  const value = tidy(advisedLoad(state, exercise) + l.step * exercise.load.step);
  return F({ id: l.id, name: l.name, value, gain: l.gain, text: loadText(exercise, value), window: F({ juste: tidy(WINDOW.juste * l.wide), presque: tidy(WINDOW.presque * l.wide) }) });
}));
// Justesse d'une répétition d'après l'écart au bon moment, en secondes : 1 dans la première fenêtre, puis elle descend jusqu'au bord de la seconde.
export function qualityOf(offset, window) {
  const d = Math.abs(offset); if (!Number.isFinite(d) || d > window.presque) return 0; if (d <= window.juste) return 1;
  return JUDGE.juste - (JUDGE.juste - JUDGE.presque) * ((d - window.juste) / (window.presque - window.juste)) - 1e-9;
}
export const verdictOf = (quality) => (quality >= JUDGE.juste ? 'juste' : quality >= JUDGE.presque ? 'presque' : 'rate');

// Avant de commencer : { ok, code, message, itemId, def, name (exercice), machine, verb, kind, reps, tempo, loads, load (conseillée), best, fatigue, gains }.
// gains : ce qu'une série juste donnerait maintenant, par force, à la charge conseillée ; loads[].most : en tout, à cette charge, arrondi comme le corps le compte.
// loads[].aims : où relâcher, répétition par répétition (sim/aims.js).
export function trainView(state, itemId, { held = null } = {}) {
  const it = state.items.find((i) => i.id === itemId && !i.stored); const ex = exerciseOf(it?.def); if (!ex) return F(refuse('unknown'));
  const code = trainBlock(state, itemId, { held }); const effect = effectOf(repsToday(state));
  const gains = F(Object.fromEntries(STATS.map((id) => [id, tidy(gainOf(statOf(state, id), { justesse: 1, effect, share: ex.gains[id] ?? 0 }))])));
  const loads = F(loadsOf(state, ex).map((l) => F({ ...l, most: tidy(STATS.reduce((a, id) => a + Math.floor(gainOf(statOf(state, id), { justesse: 1, effect, share: ex.gains[id] ?? 0, load: l.gain }) * 100 + 1e-9) / 100, 0)), aims: aimsOf(ex, l.window, state.body?.series) })));
  const best = state.body?.charges[ex.def] ?? null;
  return F({ ok: !code, code, message: code ? TRAIN_TEXT[code] : '', itemId, def: it.def, name: ex.name, machine: DEFS[it.def].name, verb: ex.verb, kind: ex.kind, reps: REPS, tempo: ex.tempo, loads, load: 'advised',
    best: best && F({ value: best, text: loadText(ex, best) }), fatigue: fatigueOf(state), gains });
}
// Machines posées où l'on peut s'entraîner, libres ou non.
export const trainable = (state, { held = null } = {}) => F(state.items.filter((i) => !i.stored && exerciseOf(i.def)).map((i) => {
  const code = trainBlock(state, i.id, { held }); return F({ itemId: i.id, def: i.def, name: EXERCISES[i.def].name, machine: DEFS[i.def].name, gains: EXERCISES[i.def].gains, ok: !code, code, message: code ? TRAIN_TEXT[code] : '' });
}));

// --- La série ------------------------------------------------------------------------------------------------------------------
// Commence : { ok, set } ou un refus. set : { itemId, def, load, assist, values, streak, best } ; il ne change jamais, chaque répétition en rend un autre.
export function startSet(state, itemId, { load = 'advised', assist = false, held = null } = {}) {
  const view = trainView(state, itemId, { held }); if (!view.ok) return { ok: false, code: view.code, message: view.message };
  const chosen = view.loads.find((l) => l.id === load); if (!chosen) return refuse('wrong_load');
  return { ok: true, message: '', view, set: F({ itemId, def: view.def, load: chosen, assist: Boolean(assist), values: F([]), streak: 0, layer: 0 }) };
}
// Une répétition faite. quality : 0 à 1, mesurée par l'interface, bornée ici ; série « sans rythme » : la même pour toutes.
export function addRep(set, quality) {
  const q = set.assist ? JUDGE.assist : clamp01(quality); const verdict = verdictOf(q); const streak = verdict === 'juste' ? set.streak + 1 : 0;
  const values = F([...set.values, Math.max(JUDGE.floor, q)]); const layer = LAYERS.filter((n) => streak >= n).length;
  return { set: F({ ...set, values, streak, layer }), rep: F({ index: values.length, left: REPS - values.length, verdict, quality: q, streak, layer }) };
}
// Fin de la série, entière ou non : ce qui est fait compte. reason : 'whole' | 'wanted' | 'left' | 'gone'. Sans aucune répétition, rien ne change.
export function finishSet(state, set, reason) {
  const done = set.values.length; const base = { ok: true, message: TRAIN_TEXT[reason], reason, itemId: set.itemId, def: set.def, reps: done };
  const justesse = set.values.reduce((a, v) => a + v, 0) / REPS; const whole = done === REPS; const clean = whole && justesse >= JUDGE.clean;
  if (!done) return F({ ...base, justesse: 0, clean: false, gains: F(Object.fromEntries(STATS.map((id) => [id, 0]))), palier: null, reputation: 0, record: null, fatigue: fatigueOf(state) });
  const { gains, step } = trainBody(state, EXERCISES[set.def].gains, set.values, set.load.gain);
  const known = state.body.charges[set.def] ?? 0; const record = clean && set.load.value > known ? F({ value: set.load.value, text: set.load.text, first: known === 0 }) : null;
  if (record) state.body = { ...state.body, charges: { ...state.body.charges, [set.def]: record.value } };
  const result = F({ ...base, justesse: tidy(justesse), clean, gains, palier: step, reputation: heroTrained(state, { clean, step }), record, fatigue: fatigueOf(state) });
  announce(state, 'SetDone', { def: set.def, clean, reps: done, palier: step, reputation: result.reputation });
  return result;
}

// « Encore une série ? », une fois le rideau baissé : la machine libre qui travaille la force la plus en retard. null : rien à proposer, ou le corps
// a tout pris pour aujourd'hui.
export function oneMoreSet(state) {
  if (state.phase !== 'closed') return null; const fatigue = fatigueOf(state); if (!['full', 'half'].includes(fatigue.id)) return null;
  const need = (m) => STATS.reduce((a, id) => a + (m.gains[id] ?? 0) * statOf(state, id), 0); const free = trainable(state).filter((m) => m.ok).sort((a, b) => need(a) - need(b));
  return free.length ? F({ itemId: free[0].itemId, def: free[0].def, name: free[0].name, machine: free[0].machine, fatigue }) : null;
}
