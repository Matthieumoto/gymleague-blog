// L'histoire, câblée pour app.js : l'intro (jouée une fois, ou revue), la première nuit, le lendemain et son bonnet, le carnet annoncé, et la touche
// « laisser passer le temps ». app.js ne connaît que ce module. Aucune règle : tout se lit dans la partie (sim/evening.js, fp/moment.js), rien de ce
// qui se passe ici n'est sauvegardé (contrat docs/jeux/J3B-HISTOIRE.md, H57).
import { COPY, VOICES } from '../data/intro.js';
import { PAGES } from '../data/notebook.js';
import { wantsIntro } from '../fp/intro.js';
import { NIGHT, momentOf } from '../fp/moment.js';
import { START, nightEnds, nightStands, pushesOut, stepNight } from '../fp/nightend.js';
import { SOUNDS } from '../fp/audio.js';
import { firstNight } from '../sim/evening.js';
import { callText } from '../sim/quests.js';
import { createIntro } from './intro/intro.js';
import { createNextDay } from './nextday.js';
import { createWaitControl } from './waitctl.js';
import { createLullControl } from './lullctl.js';
import { gateOpen } from './gate.js';

const PAUSE = 'intro'; const OWN = Object.freeze([PAUSE, 'fp-pause']);      // le temps du jeu est arrêté pendant l'intro ; OWN : pauses qui ne l'arrêtent pas, elle
const HALT = 'halt';                 // partie ouverte ailleurs, session finie, envoi refusé : la partie ne reprendra pas (app.js)
const MORNING = Object.freeze({ x: 6, z: 2.4, yaw: Math.PI, pitch: -0.45 });      // le matin : debout face à la porte, le bonnet dans le champ
const GAZE = 0.17;                   // m : le regard s'arrête juste devant le bonnet, l'invite passe dessous et ne le cache pas
const CARD_LATE = 1;                 // s : la carte de mission arrive un peu après le retour de l'image
const PUSH_SEC = 1;                  // s à pousser vers la rue avant « Pas tout de suite. »
const KEYS_FIRST = 1.5;             // s : le trousseau tinte, puis on entend le mot de Marc
const KEYS_MS = 7000;                // le mot de Marc reste le temps de le lire
const PAGE = Object.freeze({ least: 0.8, cap: 9, note: 7.5 });      // s de calme avant d'annoncer une page ; le matin, le bonnet passe d'abord, puis le mot de Marc
const NO_STEP = Object.freeze({});

// L'intro joue-t-elle dans cette partie ? intro=non dans l'adresse la coupe, sur l'hôte de développement seulement (robots).
export const opensWithIntro = (state, params, dev) => wantsIntro(state) && !(dev && params.get('intro') === 'non');

// shell : fpshell.js ; input : fp/input.js ; fp : fpview.js ; start : pose de départ du joueur ; isPlan(), toFirst() : vue plan, et retour en première
// personne ; drop(action) : la touche n'a plus rien à tenir ; onIntro() : l'intro va jouer, les repères du jeu s'effacent ;
// pageWaits() : une page du carnet attend d'être lue ; toDo() : il reste une machine à poser ou à essuyer, ou une étape à faire (l'horloge attend plus longtemps) ;
// offered() : « S'entraîner » est sous ses yeux (elle n'avance pas) ; passing() : une livraison est en cours (elle n'avance pas non plus).
export function createStory({ game, renderer, shell, still, input, fp, start, isPlan = () => false, toFirst = () => {}, onIntro = () => {}, pageWaits = () => false, toDo = () => false, offered = () => false, passing = () => false, root = document.body, make = createIntro, makeNextDay = createNextDay }) {
  const { hud, audio } = shell; const state = () => game.state; const door = game.plan().door; const capAt = game.plan().cap;
  let intro = null; let later = []; let night = null; let woken = false; let sink = null; let cardIn = 0; let pushed = 0; let told = false; let page = null; let noted = false; let marked = false;
  const wait = createWaitControl({ game, shell, drop: () => input.drop('wait') }); const lull = createLullControl({ game, shell, toDo: () => isPlan() || toDo(), hold: () => !isPlan() && offered(), show: () => !isPlan() && passing(), root });
  const nextday = makeNextDay({ root, still, speech: audio.speech, isAct: (code) => code === shell.settings.keys.interact, onDark: wake, onDone: () => { night = null; woken = false; cardIn = CARD_LATE; } });

  // --- Intro ---
  // replay : null (première fois), 'full' ou 'dark' (« Revoir l'intro », fp/intro.js REPLAY).
  function play(replay = null) {
    if (intro?.active) return; wait.stop(); game.pause(PAUSE); onIntro(); renderer.tool?.set(null); hud.setTool(null);      // ni flèches ni balai en main dans la rue
    intro = make({ renderer, audio, settings: () => shell.settings, still, replay, covered: gateOpen, keyName: shell.keyLabel, gesture: () => { audio.unlock(); input.resume(); }, onDone: ({ skipped }) => rejoin(replay, skipped) });
  }
  // La salle revient au jeu. L'intro finit à la place de départ : aucune coupe, la tête reste tournée comme elle l'était.
  function rejoin(replay, skipped) {
    game.resume(PAUSE); const { yaw, pitch } = skipped ? { yaw: 0, pitch: 0 } : intro.head; if (!replay || (replay === 'full' && !skipped)) fp.teleport({ ...start, yaw: start.yaw + yaw, pitch: start.pitch + pitch });
    cardIn = CARD_LATE; hud.refocus(); for (const f of later.splice(0)) f();
  }
  const suspended = () => [...game.pauses].some((r) => !OWN.includes(r));

  // --- Le lendemain ---
  // Sous le noir : la nuit est relâchée, les draps s'en vont, le joueur est debout face à la porte. S'il y a déjà posé quelque chose, il se tient à côté.
  function wake() {
    renderer.holdNight(false); renderer.clearDrapes(); if (isPlan()) toFirst();
    const { x, z } = game.stepPlayer(MORNING, { x: 0, z: 1e-6 }); fp.teleport({ x, z, yaw: x === MORNING.x ? MORNING.yaw : Math.atan2(capAt.x - x, capAt.z - z), pitch: MORNING.pitch }); woken = true; sink = { x, z };
  }
  function cancelNight() { night = null; renderer.holdNight(false); }
  function nightFrame(dt, { goal, photoOpen, photoDue, busy }) {
    if (!night || nextday.active) return; if (!nightStands(state())) { cancelNight(); return; }
    const r = stepNight(night, dt, { cheer: goal === 'quest', photoOpen, photoDue, free: !busy }); night = r.night; if (r.fall) nextday.play();
  }
  // La lumière revient : le regard descend jusqu'au bonnet. Le joueur a déjà bougé (il a repris la main plus tard) : son regard est à lui.
  function sinkFrame(playing) {
    if (!sink || (nextday.active && !nextday.rising)) return; if (Math.hypot(fp.body.x - sink.x, fp.body.z - sink.z) > 0.01) { sink = null; return; }
    if (!playing && !still()) return; sink = null; fp.turnTo({ ...capAt, z: capAt.z + GAZE }, { still: still() });
  }

  // --- Première nuit : on ne ressort pas encore ---
  function streetFrame(dt, { playing, actions }) {
    if (told || !playing || !firstNight(state()) || !state().quests.flags.curtain) return;
    pushed = pushesOut(fp.body, actions, door) ? pushed + dt : 0; if (pushed >= PUSH_SEC) { told = true; hud.flash(COPY.notYet); }
  }

  // --- Carnet : une mission finie ouvre une page. Un bruit de papier, un carnet près de l'heure, et une ligne la première fois ---
  function pageFrame(dt, free) {
    if (!page || !free) return; page.calm += dt; if (page.calm < (game.capShown() ? PAGE.cap : page.need)) return;
    page = null; audio.play(SOUNDS.PAPER, { gain: 0.7 }); hud.markPage(); marked = true; if (!noted) hud.flash(COPY.note); noted = true;
  }

  return {
    play, replay: () => play(wantsIntro(state()) ? 'full' : 'dark'),
    // Une image de l'intro. true : elle joue, le reste de l'image n'a pas lieu.
    // La partie ne reprendra pas, ou une image est impossible : l'intro finit sur-le-champ, l'écran n'est jamais laissé noir.
    introFrame(dt) {
      if (!intro?.active) return false; if (game.pauses.has(HALT)) { intro.finish(); return true; }
      try { intro.frame(dt, { paused: suspended() }); } catch (err) { console.error('Gym Tycoon : intro interrompue', err); intro.finish(); } return true;
    },
    get intro() { return intro?.active ? intro : null; },
    // À dire au joueur dès qu'il peut le lire.
    whenFree(f) { if (intro?.active) later = [...later, f]; else f(); },
    // Évènements de la simulation depuis l'image d'avant (fpview.js) : la nuit finit, une page s'ouvre.
    events(list) {
      if (nightEnds(state(), list)) { night = START; renderer.holdNight(true); wait.stop(); }
      if (list.some((e) => e.type === 'QuestDone' && PAGES.some((p) => p.after === e.quest))) page = { calm: 0, need: PAGE.least };
    },
    // E, T et le clic n'ouvrent plus rien, de la fin de la nuit au retour de la lumière.
    get locked() { return night !== null || nextday.active; },
    // Le joueur ne bouge ni ne tourne la tête sous le noir ; il ne marche pas non plus à l'aveugle pendant que l'heure défile.
    get frozen() { return nextday.active; }, actions: (held) => (nextday.active || lull.active ? NO_STEP : held),
    // La carte de mission et les flèches attendent leur tour ; goal : phase de la carte (la fête, elle, se voit).
    hushed: (goal) => cardIn > 0 || nextday.active || (night !== null && goal !== 'quest'),
    // Ce que l'affichage dit du moment : la nuit dure jusqu'au noir, même si la mission est finie.
    get moment() { return night && !woken ? Object.freeze({ clock: '', day: null, cash: true, phrase: NIGHT }) : momentOf(state()); },
    // Une image du jeu. playing : le joueur est aux commandes ; actions : touches tenues ; busy : un écran, un siège, le cercle, une pose, un geste ou le menu
    // pause ; goal : phase de la carte de mission ; photoOpen, photoDue : photo avant / après.
    frame(dt, { playing = false, actions = NO_STEP, busy = false, goal = 'idle', photoOpen = false, photoDue = false }) {
      if (cardIn > 0 && !nextday.active) cardIn -= dt;
      nightFrame(dt, { goal, photoOpen, photoDue, busy }); sinkFrame(playing); renderer.story.cap(game.capShown() && (night === null || woken)); const waits = pageWaits(); renderer.story.page(waits); if (marked && !waits) { marked = false; hud.markPage(false); }      // lue : la marque s'en va
      root.dataset.night = String((night !== null && !woken) || firstNight(state()));
      const free = playing && !busy && night === null && !nextday.active; streetFrame(dt, { playing: free, actions }); pageFrame(dt, free && goal === 'idle'); const idle = (playing || isPlan()) && !busy && night === null && !nextday.active && goal === 'idle'; wait.frame(dt, { free: free && !lull.active, hands: idle && !lull.active, leaping: lull.active }); lull.frame(dt, { free: idle, moving: Object.values(actions).some(Boolean), aimed: fp.target != null, asked: wait.active });
    },
    takeCap() { if (!game.pickUpCap().ok) return; audio.play(SOUNDS.KEYS); audio.speech?.recite([VOICES.keys], { lead: KEYS_FIRST }); hud.subtitle(callText(state(), null, COPY.keys), { ms: KEYS_MS }); if (page) page = { calm: 0, need: PAGE.note }; },
    // Touche « laisser passer le temps » : phase de fp/input.js.
    wait(phase) { if (phase === 'start') { if (night === null && !nextday.active) wait.begin(); else input.drop('wait'); } else wait.end(); },
    // Vitesse choisie en vue plan : dit pourquoi elle attend, s'il le faut.
    sped() { wait.explain(); },
    get waiting() { return wait.active || lull.active; }, get lull() { return lull.active; },
  };
}
