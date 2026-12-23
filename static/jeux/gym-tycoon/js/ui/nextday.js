// Le lendemain : noir, une phrase, puis la lumière revient sur la salle préparée dessous. Une vue, aucune règle : l'interface dit quand la jouer et
// prépare la salle dans onDark (la nuit est relâchée, les draps s'en vont, le joueur est placé). E, Entrée, Espace ou un clic abrège.
import { h } from './dom.js';
import { COPY, VOICES } from '../data/intro.js';

// ms. settle : sous le noir, le temps d'une image ou deux avant de rendre la lumière, même abrégé.
export const NEXTDAY_MS = Object.freeze({ fall: 600, read: 2400, settle: 250, rise: 800 }); const VOICE_MS = Object.freeze({ step: 120, most: 2400 });      // la lumière attend la fin de la voix, pas plus longtemps que most
const FADES = Object.freeze(['fall', 'rise']);
const SENTENCE = /^(.+?\.) (.+)$/;    // « Le lendemain. » en grand, la suite dessous

// root : élément de la page ; still() : animations réduites, sans fondu ; isAct(code) : la touche d'action du joueur, si ce n'est pas E ; onDark() : le
// noir est complet ; onDone() : la lumière est revenue ; speech : les voix (fp/speech.js), la phrase est dite. → { play(), skip(), active, rising }
export function createNextDay({ root, still = () => false, isAct = (code) => code === 'KeyE', onDark = () => {}, onDone = () => {}, speech = null, timers = globalThis, win = globalThis.window }) {
  const text = h('p', { role: 'status', 'aria-live': 'polite' }); const el = h('div', { class: 'nextday' }, text); el.hidden = true; root.append(el);
  let step = null; let timer = null; let hurried = false; let ready = false;
  const after = (name, next, less = 0) => { timer = timers.setTimeout(next, still() && FADES.includes(name) ? 0 : NEXTDAY_MS[name] - less); };
  function enter(next) { timers.clearTimeout(timer); timer = null; step = next; el.dataset.step = next ?? ''; el.hidden = !next; }

  function dark() {
    enter('dark'); const [, first, rest] = SENTENCE.exec(COPY.next); text.replaceChildren(h('strong', {}, first), h('span', {}, ` ${rest}`));
    // Une panne de la préparation ne doit pas laisser l'écran noir.
    try { onDark(); } catch (err) { console.error('Gym Tycoon : lendemain mal préparé', err); }
    speech?.say(VOICES.next); after('settle', () => { ready = true; if (hurried) rise(); else after('read', () => linger(VOICE_MS.most), NEXTDAY_MS.settle); });
  }
  function linger(left) { if (speech?.speaking && left > 0) timer = timers.setTimeout(() => linger(left - VOICE_MS.step), VOICE_MS.step); else rise(); }
  function rise() { listen(false); if (hurried) speech?.hush(0.1); enter('rise'); after('rise', () => { enter(null); text.replaceChildren(); onDone(); }); }
  function skip() { hurried = true; if (step === 'dark' && ready) rise(); }

  // L'écran prend ces gestes pour lui, avant le jeu : rien ne s'ouvre dans le noir. Une touche restée enfoncée n'abrège pas.
  const take = (e) => { e.preventDefault(); e.stopImmediatePropagation?.(); if (!e.repeat) skip(); };
  const onKey = (e) => { if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || isAct(e.code)) take(e); };
  function listen(on) { const act = on ? 'addEventListener' : 'removeEventListener'; win?.[act]?.('keydown', onKey, true); win?.[act]?.('mousedown', take, true); }
  return {
    get active() { return step !== null; },
    // La lumière revient.
    get rising() { return step === 'rise'; },
    play() { if (step) return; hurried = false; ready = false; listen(true); speech?.preload([VOICES.next, VOICES.keys]); enter('fall'); after('fall', dark); },
    skip,
  };
}
