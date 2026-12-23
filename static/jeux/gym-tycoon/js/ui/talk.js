// Panneau bas de conversation : comptoir, appel téléphonique, décision (secours accessible en vue plan). La scène reste visible
// au-dessus, sans voile. Monté dans #sheet par sheets.js. Toutes les règles restent dans la façade Game ; les réponses en cours
// (promesse, paiement, monnaie) ne vivent que le temps de la session.
import { h, clear } from './dom.js';
import { icon } from '../fp/icons.js';
import { plainFace } from '../fp/face.js';
import { trapTab } from '../fp/focus.js';
import { CFG, eur } from '../data/config.js';
import { NEED_SHORT, needWords } from '../data/texts.js';
import { nameField } from './namefield.js';
import { SOUNDS } from '../fp/audio.js';
import { callVoices } from '../data/voices.js';

const NB = '\u00a0';
const BILLS = Object.freeze([5000, 6000, 10000]);
const PROMISES = Object.freeze([['', 'Aucune'], ['reserve', 'Réserver le banc'], ['alt', 'Une alternative']]);
const PAYMENTS = Object.freeze([['card', 'Carte'], ['cash', 'Espèces']]);
// Poste demandé : là, absent, ou absent mais remplaçable (« absent, tapis possible »), accordé (« poulie absente »).
const plural = (need) => (needWords(need).est === 'sont' ? 's' : '');
const absent = (need) => `absent${needWords(need).pris.startsWith('prise') ? 'e' : ''}${plural(need)}`;
const short = (need) => NEED_SHORT[need] ?? need;
const replaced = (l) => { const other = l.how.split(':')[1]; return `${absent(l.need)}, ${short(other)} possible${plural(other)}`; };
const COVER = Object.freeze({ exact: ['check', (l) => `disponible${plural(l.need)}`, 'yes'], missing: ['cross', (l) => absent(l.need), 'no'] });
const REPLACED = Object.freeze(['rotate', replaced, 'other']);
const NEW_DRAFT = Object.freeze({ promise: '', payment: 'card', given: String(BILLS[0]), change: '' });
const WAVE_BARS = 7; const PICKUP_LEAD = 0.7; const ANSWER_LEAD = 0.4;      // s : le combiné se décroche ; le joueur vient de répondre
const DECIDE = Object.freeze({ rotate: 'Lui faire faire un autre exercice en attendant', wait: 'Lui demander d’attendre', defer: 'Reporter cet exercice' });
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// « 8 », « 8,00 » ou « 8.5 » → centimes ; texte illisible : 0 (la simulation refuse et le dit).
export const centsOf = (text) => { const v = Number(String(text ?? '').trim().replace(',', '.')); return Number.isFinite(v) ? Math.round(v * 100) : 0; };

// root : #sheet ; tell(résultat, action, { written }) ; face(personne, nom) ; close(), redraw(), next() (client servi, au suivant) : sheets.js.
export function createTalk({ game, root, tell, close, redraw, next = redraw, face = plainFace, audio = null }) {
  let draft = { visit: null, ...NEW_DRAFT }; let refusal = '';

  // Qui parle. Sans personne connue (une voix qui n'a pas dit son nom) : le téléphone, aucun visage.
  function whoBlock({ person, name, note, badge, wave = false }, attrs = { class: 'talk-who' }) {
    const portrait = person ? h('span', { class: 'talk-portrait' }, face(person, name), h('span', { class: 'talk-badge', 'aria-hidden': 'true' }, icon(badge))) : h('span', { class: 'talk-nobody', 'aria-hidden': 'true' }, icon(badge));
    const bars = wave ? h('span', { class: 'talk-wave', 'aria-hidden': 'true' }, Array.from({ length: WAVE_BARS }, () => h('i'))) : null;
    return h('div', attrs, portrait, h('strong', {}, name), h('span', {}, note), bars);
  }
  // was : la voix sans nom qui vient de dire le sien. Ses répliques arrivent l'une après l'autre, et le visage prend la place du téléphone avec la
  // dernière (fp/story.css). data-meets : « true » pendant cette arrivée, « seen » si le joueur l'a abrégée.
  function panel({ title, wide = false, closable = false, focus = null, was = null, ...who }, ...body) {
    const el = h('section', { class: `talk${wide ? ' talk-wide' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1', dataset: { meets: String(Boolean(was)) } }, h('h2', { class: 'sr' }, title),
      was && whoBlock(was, { class: 'talk-who talk-was', 'aria-hidden': 'true' }), whoBlock(who), h('div', { class: 'talk-main' }, body),
      closable ? h('button', { type: 'button', class: 'talk-close', onclick: close }, icon('close'), h('span', { class: 'sr' }, 'Fermer')) : null);
    el.addEventListener('keydown', (e) => trapTab(el, e));
    clear(root).append(el); (focus ?? el).focus?.();
    return el;
  }
  const said = (...lines) => h('div', { class: 'talk-said' }, lines.map((l) => h('p', {}, l)));

  // --- comptoir ---
  // Choix segmenté : boutons radio natifs (flèches du clavier), étiquette de la ligne à gauche.
  function choice(field, label, options, onPick = () => {}) {
    const inputs = options.map(([value, text]) => h('label', {}, h('input', { type: 'radio', name: `talk-${field}`, value, checked: draft[field] === value, onchange: () => { draft = { ...draft, [field]: value }; onPick(value); } }), h('span', {}, text)));
    return h('div', { class: 'talk-row' }, h('span', { class: 'talk-label', 'aria-hidden': 'true' }, label), h('fieldset', { class: 'segs' }, h('legend', { class: 'sr' }, label), inputs));
  }
  function changeRow() {
    const input = h('input', { type: 'text', inputmode: 'decimal', class: 'talk-change', id: 'talk-change', placeholder: '0,00', autocomplete: 'off', value: draft.change, oninput: (e) => { draft = { ...draft, change: e.target.value }; } });
    return h('div', { class: 'talk-row' }, h('label', { class: 'talk-label', for: 'talk-change' }, 'À rendre'), h('span', { class: 'talk-money' }, input, h('span', { 'aria-hidden': 'true' }, '€')));
  }
  const needs = (lines) => h('ul', { class: 'talk-needs', 'aria-label': 'Ce que la personne vient faire' }, lines.map((l) => {
    const [mark, text, tone] = COVER[l.how] ?? REPLACED;
    return h('li', { dataset: { tone } }, h('span', { class: 'talk-need-mark', 'aria-hidden': 'true' }, icon(mark)), h('span', {}, `${upper(short(l.need))} `), h('span', { class: 'talk-need-how' }, text(l)));
  }));
  function act(visitId, action) {
    const r = game.serve(visitId, action); const stays = game.atCounter().some((v) => v.id === visitId);
    refusal = !r.ok && stays ? r.message ?? '' : '';
    tell(r, r.ok && r.message ? 'reply' : 'serve', { written: Boolean(refusal) });      // le client répond : ça se lit
    if (stays) { redraw(); return; }
    draft = { visit: null, ...NEW_DRAFT };
    if (game.atCounter().length) next(); else close();
  }
  const payRow = (cash) => choice('payment', 'Paiement', PAYMENTS, (m) => { cash.hidden = m !== 'cash'; });
  const promiseRow = () => choice('promise', 'Promesse', PROMISES);
  const button = (label, onclick, main = false) => h('button', { type: 'button', class: main ? 'goal-btn' : 'quiet', onclick }, label);
  // Pourquoi le dernier geste a été refusé (promesse impossible, monnaie fausse) : écrit au-dessus des boutons.
  function refused() { const el = h('p', { class: 'talk-refusal', role: 'alert' }, refusal); el.hidden = !refusal; return el; }

  // Dès le jour 2, première rencontre (offer 'try_first') : il demande à essayer. L'envoyer, ou lui dire franchement que le poste pour
  // lequel il vient manque (il ne signerait pas) et le laisser partir. Un poste facultatif absent se lit dans la liste, sans bouton : il
  // peut signer sans. Aucune vente ici. Le banc ne se promet qu'à qui vient pour lui.
  function tryFirst(v, info) {
    const lacks = info.missing.find((m) => m.required); const bench = info.person.steps.some((s) => s.need === 'bench');
    return [said(info.line), needs(info.coverage.lines), bench ? h('div', { class: 'talk-choices' }, promiseRow()) : null, refused(),
      h('div', { class: 'actions' }, button('L’envoyer essayer', () => act(v.id, { type: 'trial', promise: draft.promise || undefined }), true),
        button(lacks ? `Dire qu’il manque ${lacks.label}` : 'Laisser partir', () => act(v.id, { type: 'dismiss' })))];
  }
  // Premier soir : vendre, faire essayer ou congédier. Retour d'essai dès le jour 2 : il dit pourquoi il signe, puis on encaisse.
  function selling(v, info, price) {
    const p = info.person; const back = info.returning && Boolean(info.line) && game.state.day > 1;
    const cash = h('div', { class: 'talk-cash' }, choice('given', 'Billet reçu', BILLS.map((c) => [String(c), `${c / 100}${NB}€`])), changeRow());
    cash.hidden = draft.payment !== 'cash';
    const sell = () => act(v.id, { type: 'sell', payment: draft.payment, promise: draft.promise || undefined, givenCents: Number(draft.given), changeCents: centsOf(draft.change) });
    const intro = back ? [said(info.line, `Formule Libre : ${price} par mois.`)]
      : [said(`${p.name} ${info.returning ? 'revient et veut s’inscrire' : 'vient s’inscrire'}. Formule Libre : ${price} par mois.`), needs(info.coverage.lines)];
    return [...intro, h('div', { class: 'talk-choices' }, back ? null : promiseRow(), payRow(cash), cash), refused(),
      h('div', { class: 'actions' }, button('Encaisser et donner le badge', sell, true), info.trialPossible ? button('Proposer un essai', () => act(v.id, { type: 'trial', promise: draft.promise || undefined })) : null,
        button(back ? 'Laisser partir' : 'Congédier', () => act(v.id, { type: 'dismiss' })))];
  }
  const noteOf = (info) => (info.returning ? 'revient de son essai' : (info.person.visits?.length ?? 0) > 1 ? 'de retour' : 'première visite');
  function counter() {
    const v = game.atDesk() ?? game.atCounter()[0]; if (!v) { close(); return; }
    if (draft.visit !== v.id) { draft = { visit: v.id, ...NEW_DRAFT }; refusal = ''; }
    const info = game.counterInfo(v.id); const p = info.person; const price = eur(CFG.formulas.libre.priceCents).replace(' ', NB);
    panel({ title: `Comptoir · ${p.name}`, person: v.personId, name: p.name, note: noteOf(info), badge: 'bell', wide: true, closable: true }, ...(info.offer === 'try_first' ? tryFirst(v, info) : selling(v, info, price)));
  }

  // --- appel ---
  // Sa voix dit les répliques l'une après l'autre, le texte est là en entier : on peut répondre sans attendre. lead : s avant la première.
  let line = null;                   // appel en ligne : ses voix sont rendues et le combiné reposé quand le panneau se ferme
  function speak(el, part, lead) {
    const lines = [...(el.querySelector?.('.talk-said')?.children ?? [])]; const mark = (n) => lines.forEach((p, i) => { p.dataset.spoken = n === null ? '' : String(i === n); });
    audio?.speech?.recite(callVoices(line, part), { lead, onLine: mark, onEnd: () => mark(null) });
  }
  function leave() { if (!line) return; audio?.speech?.hush(); audio?.speech?.forget(callVoices(line)); audio?.play(SOUNDS.PHONE_HANGUP); line = null; }
  function call() {
    const c = game.ringing(); if (!c) { close(); return; } line = c.callId;
    const v = game.callView(c);
    const who = ({ from, role, person }) => ({ title: `${from}, ${role}`, person, name: from, note: role, badge: 'phone', wave: true });
    const answer = (a) => {
      const r = game.answerCall(c.id, a.id); tell(r, 'answerCall');
      if (!r.reply?.length) { close(); return; }
      const field = v.ask === 'name' ? nameField({ id: 'talk-name', label: 'Je m’appelle', cls: 'talk-name', value: game.state.hero?.name ?? '', onInput: showAll, onEnter: hangUp }) : null;
      const bye = h('button', { type: 'button', class: 'goal-btn', onclick: hangUp }, 'Raccrocher');
      // Le prénom d'abord : refusé, sa raison s'écrit et l'appel reste ouvert. Laissé vide, on raccroche.
      // Ses phrases arrivent encore : le premier appui (ou la première lettre) les montre toutes, il ne raccroche pas sur une question jamais lue.
      const arriving = () => shown.dataset.meets === 'true' && (field?.el.getAnimations?.() ?? []).length > 0;
      function showAll() { if (arriving()) shown.dataset.meets = 'seen'; }
      function hangUp() { if (arriving()) { showAll(); return; } const named = field ? game.nameHero(field.input.value) : { ok: true }; if (named.ok) { close(); return; } field.refuse(named.message); field.input.focus(); }
      const shown = panel({ ...who(game.callView(c)), was: v.stranger ? who(v) : null, focus: field?.input ?? bye }, said(...r.reply), field?.el, h('div', { class: 'actions' }, bye)); speak(shown, a.id, ANSWER_LEAD);
    };
    const buttons = v.answers.map((a, i) => h('button', { type: 'button', class: 'talk-answer', onclick: () => answer(a) }, h('kbd', { class: 'key', 'aria-hidden': 'true' }, String(i + 1)), h('span', {}, a.label)));
    const el = panel({ ...who(v), focus: buttons[0] }, said(...v.lines), h('div', { class: 'actions col' }, buttons)); speak(el, 'lines', PICKUP_LEAD);
    // Touches 1, 2… : réponse directe (rangée des chiffres ou pavé).
    el.addEventListener('keydown', (e) => { const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '')?.[1]; if (n && buttons[n - 1] && !e.repeat) { e.preventDefault(); buttons[n - 1].click(); } });
  }

  // --- décision, en vue plan ---
  function decision(v) {
    const view = game.decisionView(v.id); if (!view) { close(); return; }
    // Le temps court derrière le panneau : un choix devenu impossible depuis l'ouverture se grise au lieu de partir.
    const go = (id) => { if (!game.decisionView(v.id)?.choices.some((c) => c.id === id)) { redraw(); return; } tell(game.intervene(v.id, id), 'intervene'); close(); };
    const rows = Object.keys(DECIDE).map((id) => { const why = view.blocked.find((c) => c.id === id)?.hint; const text = h('span', {}, why ? `${DECIDE[id]}. ${why}.` : DECIDE[id]);
      return why || view.choices.some((c) => c.id === id) ? h('button', { type: 'button', class: 'talk-answer', disabled: Boolean(why), onclick: () => go(id) }, icon(id), text) : null; });
    panel({ title: `${view.name} attend`, person: v.personId, name: view.name, note: 'lève la main', badge: 'hand' }, said(`${view.name} attend ${view.label || 'un poste'} depuis un moment. Que fais-tu ?`),
      h('div', { class: 'actions col' }, rows));
  }
  return { counter, call, decision, leave };
}
