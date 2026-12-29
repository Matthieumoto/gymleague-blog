// Sauvegarde serrée : la même partie, écrite sans répéter les noms des champs ni les phrases. Rien ne change en mémoire ni dans le déroulé ; seul le texte
// envoyé au compte est plus court. Une sauvegarde entière d'avant est lue telle quelle. Miroir de lecture : includes/games_tycoon_serre.php.
// Contrat : docs/jeux/etat-v2.md §4 règle 26. Tout ce qui n'a pas exactement la forme attendue reste écrit en entier : rien ne se perd.
import { CARDS, knownModel, modelOf, same } from './cards.js';
import { TRANSIENT } from './purge.js';

export const PACK = 2;                  // version du format, écrite sur la fiche repère
export const MARK = 'm';                // clé de cette fiche dans people : { m: 2, mots }. Un jeu d'avant la refuse et n'ouvre rien (sim/cards.js, knownCards)
const isRow = Array.isArray;
const int = (n) => Number.isSafeInteger(n) && n >= 0; const finite = Number.isFinite; const text = (x) => typeof x === 'string';
export const LIST_MAX = 400; const list = (l, ok) => isRow(l) && l.length <= LIST_MAX && l.every((x) => ok(x));      // mêmes bornes que le serveur : au-delà, forme entière
// Lexique : phrases, prénoms, étapes de séance, écrits une fois et cités par leur rang. Rang 0 : null. Champ absent : null dans la ligne.
function lexicon() {
  const all = [null]; const rank = new Map([['null', 0]]);
  return { all, of(value) { if (value === undefined) return null; const key = JSON.stringify(value); let i = rank.get(key); if (i === undefined) { i = all.length; all.push(value); rank.set(key, i); } return i; } };
}
// Une valeur que le serveur refuserait (trop longue, trop garnie) : la partie s'écrit alors en entier. Mesure prudente, un caractère peut peser plusieurs octets.
export const WORDS = Object.freeze({ max: 20000, text: 600, nodes: 200 });
function sizeOf(w) { if (text(w)) return w.length > WORDS.text ? Infinity : 1; if (!w || typeof w !== 'object') return 1; return Object.entries(w).reduce((n, [k, v]) => n + (k.length > WORDS.text ? Infinity : sizeOf(v)), 1); }
const fits = (all) => all.length <= WORDS.max && all.every((w) => sizeOf(w) <= WORDS.nodes);
const copyOf = (value) => (value && typeof value === 'object' ? structuredClone(value) : value);
// Identifiant « v12 » : 12. Autre forme : le texte. null : 0. Absent : null.
const numbered = { v: /^v[1-9]\d{0,14}$/, c: /^c[1-9]\d{0,14}$/, i: /^i[1-9]\d{0,14}$/, th: /^th[1-9]\d{0,14}$/ };
const short = (id, prefix) => (id === undefined ? null : id === null ? 0 : numbered[prefix].test(id) ? Number(id.slice(prefix.length)) : id);
const long = (n, prefix) => (n === null ? undefined : n === 0 ? null : typeof n === 'number' ? `${prefix}${n}` : n);
// Champs hors de la ligne : [nom, valeur, nom, valeur…], par leur rang au lexique.
const extras = (o, known, skip, words) => Object.entries(o).filter(([k, v]) => v !== undefined && !known.has(k) && !skip(k, v)).flatMap(([k, v]) => [words.of(k), words.of(v)]);
function withExtras(o, more, words) { for (let i = 0; i < more.length; i += 2) o[words[more[i]]] = copyOf(words[more[i + 1]]); return o; }
const set = (o, fields) => { for (const [k, v] of Object.entries(fields)) if (v !== undefined) o[k] = v; return o; };

// --- Pensées : [numéro, jour, heure, visite, phrase] ; dans le journal de la partie, la personne ferme la ligne -------------------------------------
const THOUGHT_KEYS = ['id', 'day', 't', 'personId', 'visitId', 'cause', 'text', 'need'];
const plainThought = (t) => Object.keys(t).length === THOUGHT_KEYS.length && THOUGHT_KEYS.every((k) => t[k] !== undefined) && numbered.th.test(t.id) && int(t.day) && int(t.t) && text(t.personId) && (t.visitId === null || text(t.visitId));
const thoughtRow = (t, words) => [short(t.id, 'th'), t.day, t.t, short(t.visitId, 'v'), words.of([t.cause, t.text, t.need])];
const thoughtOf = ([n, day, t, visit, word], personId, words) => { const [cause, text, need] = words[word]; return { id: long(n, 'th'), day, t, personId, visitId: long(visit, 'v'), cause, text, need }; };

// --- Personnes : le type (sim/cards.js) redonne le reste -----------------------------------------------------------------------------------------
const PERSON = new Set(['id', 'archetype', 'name', 'status', 'contractId', 'memory', 'causes', 'motiveOpen', 'freq', 'lastVisitDay', 'lastIntent', 'fidelity', 'writes', 'visits', 'thoughts']);
const FIDELITY = ['moyen', 'fidele'];
const THOUGHT_SIZE = 5;
function packPerson(id, p, words) {
  const model = modelOf(p.archetype);
  const flat = model && p.id === id && Object.keys(model).every((k) => p[k] !== undefined) && FIDELITY.includes(p.fidelity) && typeof p.writes === 'boolean' && finite(p.memory) && finite(p.freq) && (p.contractId === null || text(p.contractId))
    && (p.lastVisitDay === undefined || int(p.lastVisitDay)) && (p.lastIntent === undefined || finite(p.lastIntent)) && list(p.causes, (c) => c !== undefined) && list(p.visits, text) && list(p.thoughts, (t) => plainThought(t) && t.personId === id) && p.thoughts.length * THOUGHT_SIZE <= LIST_MAX;
  if (!flat) return p;
  return [words.of(p.archetype), words.of(p.name), words.of(p.status), short(p.contractId, 'c'), p.memory, p.causes.map(words.of), words.of(p.motiveOpen), p.freq, p.lastVisitDay ?? null, p.lastIntent ?? null,
    FIDELITY.indexOf(p.fidelity) + (p.writes ? 2 : 0), p.visits.map((v) => short(v, 'v')), p.thoughts.flatMap((t) => thoughtRow(t, words)), extras(p, PERSON, (k, v) => k in model && same(v, model[k]), words)];
}
function fullPerson(id, row, words) {
  const [type, name, status, contract, memory, causes, motive, freq, lastVisitDay, lastIntent, bits, visits, thoughts, more] = row;
  const said = Array.from({ length: thoughts.length / THOUGHT_SIZE }, (_, i) => thoughtOf(thoughts.slice(i * THOUGHT_SIZE, (i + 1) * THOUGHT_SIZE), id, words));
  return withExtras(set({ ...modelOf(words[type]), id, name: words[name], status: words[status], contractId: long(contract, 'c'), memory, causes: causes.map((i) => words[i]), motiveOpen: words[motive], freq,
    fidelity: FIDELITY[bits & 1], writes: bits >= 2, visits: visits.map((n) => long(n, 'v')), thoughts: said }, { lastVisitDay: lastVisitDay ?? undefined, lastIntent: lastIntent ?? undefined }), more, words);
}

// --- Visites finies, client parti : sans leur déroulé, que plus rien ne relit (sim/purge.js) ---------------------------------------------------------
const FLAGS = ['noLocker', 'member', 'trial', 'badge', 'callback', 'willing', 'reserved', 'willingToSign'];      // un bit chacun, dans cet ordre
const VISIT = new Set(['id', 'personId', 'day', 't0', 'state', 'steps', 'waitSec', 'cleanSamples', 'service', 'lockerId', 'score', 'closed', ...FLAGS]);
const DONE = { decision: null, promiseId: null };
const STEP_SIZE = 7; const STEP = new Set(['status', 'waitSec', 'deferred', 'cause', 'chosen', 'alt']);
function stepRow(s, words) {
  const plan = Object.fromEntries(Object.entries(s).filter(([k]) => !STEP.has(k)));
  return [words.of(plan), words.of(s.status), s.waitSec, words.of(s.cause), words.of(s.chosen), words.of(s.alt), s.deferred ? 1 : 0];
}
const stepOf = ([plan, status, waitSec, cause, chosen, alt, deferred], words) => set({ ...copyOf(words[plan]), status: words[status], waitSec, deferred: deferred === 1, cause: words[cause] }, { chosen: words[chosen], alt: words[alt] });
function packVisit(id, v, present, words) {
  const flat = v.closed === true && v.state === 'gone' && !present && v.id === id && FLAGS.every((k) => typeof v[k] === 'boolean' || (k === 'willingToSign' && v[k] === undefined))
    && list(v.steps, (s) => typeof s.deferred === 'boolean' && finite(s.waitSec) && s.status !== undefined && s.cause !== undefined) && v.steps.length * STEP_SIZE <= LIST_MAX && list(v.cleanSamples, finite) && Object.keys(DONE).every((k) => v[k] !== undefined)
    && [v.waitSec, v.service, v.t0].every(finite) && int(v.day) && text(v.personId) && (v.score === null || finite(v.score)) && (v.lockerId === undefined || v.lockerId === null || text(v.lockerId));
  if (!flat) return v;
  const bits = FLAGS.reduce((a, k, i) => a + (v[k] ? 2 ** i : 0), v.willingToSign === undefined ? 2 ** FLAGS.length : 0);
  return [v.personId, v.day, v.t0, v.steps.flatMap((s) => stepRow(s, words)), v.waitSec, v.cleanSamples, v.service, bits, short(v.lockerId, 'i'), v.score, extras(v, VISIT, (k, x) => TRANSIENT.has(k) || (k in DONE && x === DONE[k]), words)];
}
function fullVisit(id, row, words) {
  const [personId, day, t0, steps, waitSec, cleanSamples, service, bits, locker, score, more] = row; const flags = Object.fromEntries(FLAGS.map((k, i) => [k, Boolean(bits & 2 ** i)])); if (bits & 2 ** FLAGS.length) delete flags.willingToSign;
  return withExtras({ id, personId, day, t0, state: 'gone', steps: Array.from({ length: steps.length / STEP_SIZE }, (_, i) => stepOf(steps.slice(i * STEP_SIZE, (i + 1) * STEP_SIZE), words)), waitSec, cleanSamples, service, lockerId: long(locker, 'i'), ...DONE, closed: true, score, ...flags }, more, words);
}

// --- Contrats [personne, premier jour, périodes payées, statut, fin demandée, paiement] ; abonnements [contrat, période, jour, heure, motif] ----------------
// Prix et durée figés, comme les types : si le tarif change (data/config.js), les lignes déjà écrites gardent le leur et les nouvelles s'écrivent en entier.
const DUES = Object.freeze({ formula: 'libre', priceCents: 4200 }); const PERIOD_DAYS = 30; const CONTRACT_SIZE = 9; export const PERIODS = 400; export const PERIODS_TOTAL = 100000;      // par contrat, puis tous contrats réunis
const paid = (start, n) => Array.from({ length: n }, (_, p) => start + PERIOD_DAYS * p);
function packContract(id, c) {
  if (Object.keys(c).length !== CONTRACT_SIZE || c.id !== id || !text(c.personId) || !int(c.startDay) || c.formula !== DUES.formula || c.priceCents !== DUES.priceCents || c.paidPeriods.length > PERIODS || !same(c.paidPeriods, paid(c.startDay, c.paidPeriods.length))) return c;
  const end = c.payment !== 'card' ? [c.status, c.cancelAt, c.payment] : c.cancelAt !== null ? [c.status, c.cancelAt] : c.status !== 'active' ? [c.status] : [];
  return [c.personId, c.startDay, c.paidPeriods.length, ...end];
}
const fullContract = (id, [personId, startDay, n, status = 'active', cancelAt = null, payment = 'card']) => ({ id, personId, ...DUES, startDay, paidPeriods: paid(startDay, n), status, cancelAt, payment });
const entryOf = ([ref, period, day, t, note]) => ({ id: `subscription:c${ref}:${period}`, type: 'subscription', ref: `c${ref}`, period, day, t, cents: DUES.priceCents, note });
function packEntry(e) { if (e.type !== 'subscription' || !numbered.c.test(e.ref) || ![e.period, e.day, e.t].every(int) || !text(e.note)) return e; const row = [Number(e.ref.slice(1)), e.period, e.day, e.t, e.note]; const back = entryOf(row); return Object.keys(e).length === Object.keys(back).length && Object.keys(back).every((k) => back[k] === e[k]) ? row : e; }

const mapOf = (map, f) => Object.fromEntries(Object.entries(map ?? {}).map(([id, x]) => [id, f(id, x)]));
// Partie prête à écrire. Personne d'un type connu : tout reste entier, la fiche repère n'aurait rien à dire.
export function packState(state) {
  if (!CARDS.on || !Object.values(state.people).some((p) => modelOf(p.archetype))) return state;
  const words = lexicon(); const { visitors } = state;
  const people = mapOf(state.people, (id, p) => packPerson(id, p, words)); const visits = mapOf(state.visits, (id, v) => packVisit(id, v, visitors[id], words));
  const thoughts = state.thoughts.map((t) => (plainThought(t) ? [...thoughtRow(t, words), t.personId] : t));
  const periods = Object.values(state.contracts ?? {}).reduce((n, c) => n + c.paidPeriods.length, 0);
  if (!fits(words.all) || periods > PERIODS_TOTAL) return state;
  return { ...state, people: { [MARK]: { m: PACK, mots: words.all }, ...people }, visits, thoughts, visitors: mapOf(visitors, (id, v) => (state.visits[id] === v ? 0 : v)),
    contracts: mapOf(state.contracts, packContract), ledger: state.ledger.map(packEntry) };
}
// Faux si la partie vient d'un format ou d'un type de client que ce jeu ne connaît pas : rien ne doit s'ouvrir (sim/migrate.js).
export function knownPack({ people }) {
  const mark = people?.[MARK]; if (mark === undefined) return true;
  return mark?.m === PACK && isRow(mark.mots) && Object.values(people).every((p) => !isRow(p) || knownModel(mark.mots[p[0]]));
}
// Sauvegarde relue : une partie entière ressort telle quelle.
export function unpackState(s) {
  const mark = s.people?.[MARK]; if (mark?.m !== PACK) return s;
  const words = mark.mots; const full = (map, f) => mapOf(map, (id, x) => (isRow(x) ? f(id, x, words) : x)); const { [MARK]: _repere, ...people } = s.people; const visits = full(s.visits, fullVisit);
  return { ...s, people: full(people, fullPerson), visits, thoughts: s.thoughts.map((t) => (isRow(t) ? thoughtOf(t, t[THOUGHT_SIZE], words) : t)), visitors: mapOf(s.visitors, (id, v) => (v === 0 ? visits[id] : v)),
    contracts: full(s.contracts, fullContract), ledger: s.ledger.map((e) => (isRow(e) ? entryOf(e) : e)) };
}
