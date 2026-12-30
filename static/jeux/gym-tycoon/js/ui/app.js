// Interface de Gym Tycoon : première personne par défaut (fpview.js), vue plan (Tab, planview.js), pose des machines. Aucune
// feuille ne s'ouvre seule (décision 6 du plan) : clochette, sonnerie, main levée, repères et liste « En attente » appellent le
// joueur, qui se déplace. On s'assoit au PC (son bureau prend toute la page, ui/pc/), on sert depuis l'arrière du comptoir, on
// décroche le téléphone du bureau (E ou T), on répond à une main levée par un choix en cercle (souris capturée, temps qui court).
// J1c : une action réussie ne dit plus rien, elle montre un effet et joue un son (tell.js) ; des flèches au sol mènent à l'objectif
// du tutoriel (guidectl.js), et le joueur arrive face à elles (fp/start.js). Tout se joue aussi au clavier seul.
// L'intro, la première nuit, le lendemain, le bonnet et la touche qui fait passer le temps vivent dans story.js.
// En mode local, ?apercu=salle ouvre la salle abandonnée, prête à nettoyer (sim/preview.js) ; ?intro=non coupe l'intro. Toutes les règles restent dans la façade Game.
import { h } from './dom.js';
import { btn, closeGate, gate, haltGate, HALTING, reload } from './gate.js';
import { openScene, testQuality } from './opening.js';
import { createSheets } from './sheets.js';
import { createDesktop } from './pc/desktop.js';
import { toPlace } from './pc/notify.js';
import { createOverlay } from './overlay.js';
import { createFpView } from './fpview.js';
import { createFpShell } from './fpshell.js';
import { createFpHooks, isDevHost } from './fphooks.js';
import { createSeatControl } from './seatctl.js';
import { createRadialControl } from './radialctl.js';
import { createSignalsView } from './signalsview.js';
import { createPlaceControl } from './placectl.js'; import { createBuildControl } from './buildctl.js';
import { createMoveControl } from './movectl.js'; import { createDeliveryControl } from './deliveryctl.js';
import { createPlanView } from './planview.js';
import { createWhoCard } from './whocard.js'; import { createStatsCard } from './statscard.js';
import { createGuideControl } from './guidectl.js';
import { createRenovation } from './renovation.js';
import { createStory, opensWithIntro } from './story.js';
import { createProgress, progressViews } from './progress.js';
import { bindLeave } from './leave.js'; import { leaveFetch } from './leavefetch.js';
import { createCurtainControl } from './curtainctl.js';
import { createLeaveNotes } from './leavenotes.js';
import { createAmbience } from './ambience.js';
import { createWipeNote, wipeable } from '../fp/wipenote.js';
import { createHudLayout, narrowFor } from './hudlayout.js';
import { createThumbs } from './thumbs.js';
import { createStill } from './motion.js';
import { createTell } from './tell.js';
import { Game } from '../game.js';
import { DEFS } from '../data/catalog.js';
import { relayoutMessage } from '../sim/relayout.js';
import { firstArrived } from '../sim/places.js';
import { bindInput, describeMode, simRuns, MODES } from '../fp/input.js';
import { INITIAL_VIEW, VIEWS, nextView, wantsCursor, cursorAction, escapeTarget, staysOpen, tabLeaves } from '../fp/view.js';
import { createGoalCard } from '../fp/goal-card.js';
import { stepText } from '../fp/steps.js';
import { guideNow, zoneReached } from '../fp/guide.js';
import { eveningShare, holdText } from '../fp/closing.js';
import { startPose } from '../fp/start.js';
import { SOUNDS } from '../fp/audio.js';
import { COPY } from '../data/intro.js';
import { phoneSpot, shutterSpot } from '../fp/layout.js';
import { CAUSE, createGraphicsWatch } from './graphics-watch.js';
import { createSync } from '../../../../jeu/js/sync.js';
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { enter, unreadableScreen, GAME } from './account.js';

const $ = (id) => document.getElementById(id);
const rid = () => newOperationId();
const NOTICE_MS = 12000;   // avis important au chargement (objets rangés par le nouveau plan du local)
const HOME_URL = 'https://app.gymleague.fr/mes-jeux.php';
const SAVE_TEXT = Object.freeze({ saved: 'Enregistré', syncing: 'Enregistrement…', offline: 'Hors ligne : nouvel essai', idle: '' });
const QUIET = Object.freeze(['renov', 'wipe', 'cap', 'notebook', 'bell']);      // gestes et objets qui ont leur propre bruit
const typing = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
const onControl = () => document.activeElement && document.activeElement !== document.body && document.activeElement.id !== 'stage';

async function boot() {
  const params = new URLSearchParams(location.search); const dev = isDevHost(location.hostname);
  const local = dev && params.has('local');
  let entry;
  if (local) entry = { game: Game.fresh({ dev: true, preview: params.get('apercu') }), api: null, local: true };
  else {
    gate('Gym Tycoon', 'Connexion à ton compte…');
    // Une sauvegarde illisible ne doit pas bloquer le chargement : écran clair, aucune partie ouverte, donc aucune écriture.
    try { entry = await enter(createAccountApi({ fetchImpl: leaveFetch() })); } catch (err) { console.error('Gym Tycoon : partie impossible à ouvrir', err); entry = unreadableScreen(null, err); }
    if (entry.screen === 'version' || entry.screen === 'unreadable') return gate(entry.title, entry.text, [reload()]);
    if (entry.screen === 'login') return gate('Connecte-toi pour jouer', 'Ta partie est enregistrée sur ton compte Gym League : tu la retrouves sur n’importe quel ordinateur.', [h('a', { class: 'goal-btn', href: loginUrl('tycoon') }, 'Se connecter'), h('a', { class: 'quiet', href: registerUrl('tycoon') }, 'Créer un compte')]);
    if (entry.screen === 'closed') return gate('Pas encore ouvert', 'Gym Tycoon est en cours de test et n’est pas encore ouvert à tous. Ta connexion est bien prise en compte.', [h('a', { class: 'quiet', href: HOME_URL }, 'Mes jeux')]);
    if (entry.screen) return gate('Impossible de joindre ton compte', 'Le serveur ne répond pas pour l’instant. Ta partie n’est pas perdue.', [btn('Réessayer', () => location.reload())]);
  }
  closeGate();
  let opening; const intro = opensWithIntro(entry.game.state, params, dev);
  try { opening = await openScene({ canvas: $('stage'), game: entry.game, forced: testQuality(params, local), intro }); } catch (err) {
    console.error('Gym Tycoon : affichage 3D impossible', err);
    return gate('Affichage 3D impossible', 'Ton navigateur n’a pas pu ouvrir la salle en 3D. Active l’accélération graphique ou essaie un autre navigateur, puis recharge. Ta partie n’est pas perdue.', [reload()]);
  }
  run(entry, opening, intro);
}

function run(entry, opening, intro) {
  const game = entry.game; const st = () => game.state; const canvas = $('stage');
  const plan = game.plan(); const { renderer } = opening; const thumbs = createThumbs({ stage: renderer.stage }); const still = createStill();
  let sync = null; let view = INITIAL_VIEW; let selfSync = false; let input = null;
  let veiled = true;                 // voile ou menu pause affiché : le joueur n'est pas aux commandes
  let navigating = false;            // vue plan parcourue au clavier : Tab y passe d'un bouton à l'autre
  const isPlan = () => view.view === VIEWS.PLAN; const isFp = () => view.view === VIEWS.FP;

  // --- sauvegarde ---
  // État de l'enregistrement : toujours écrit pour les lecteurs d'écran, montré seulement s'il y a un problème.
  function showSave(status) { $('save').textContent = SAVE_TEXT[status] ?? ''; $('save').dataset.problem = String(status === 'offline'); }
  if (!entry.local) { let sentDay = 0; let keptAt = null;
    sync = createSync({ api: entry.api, game: GAME, accountRef: entry.accountRef, playSession: entry.playSession, revision: entry.revision,
      serialize: () => { sentDay = game.state.day; return game.serialize(); }, hints: () => ({}),
      onStatus: (i) => { showSave(i.status); if (i.savedAt !== keptAt) { keptAt = i.savedAt; game.received(sentDay); } if (HALTING.includes(i.status)) { game.pause('halt'); document.exitPointerLock?.(); haltGate(i.status); } } });
    const page = bindLeave({ finish: () => renov.end(), flush: () => sync.flushQuick() });
    game.on((kind) => { if (page.leaving) return; if (kind === 'cmd') sync.requestNow(); else if (game.dirty) sync.request(); });
    setInterval(() => sync.request(), 20000);
  }
  async function quit() { if (sync) { const ok = await sync.saveAndWait(); if (!ok) return tell({ ok: false, message: 'Enregistrement non confirmé : tu restes dans le jeu.' }); } location.href = HOME_URL; }

  // --- HUD, son, objectif ---
  // Reprendre (menu pause) et voile : resume() demande la capture en pause comme sous un voile (un clic seul ne reprend pas en pause).
  const cheers = { onStep: () => shell.audio.play(SOUNDS.STEP_DONE), onQuest: () => shell.audio.play(SOUNDS.CHIME) };
  const goal = createGoalCard({ el: $('objective'), board: () => game.board(), onGoal: cheers.onQuest, ...cheers });
  // Bureau du PC : posé sous le voile et les messages. « Se lever », le jour suivant et une pose le referment ; la caméra ne revient
  // qu'une fois l'écran refermé.
  const pc = createDesktop({ game, rid, still, ...cheers, face: thumbs.face, machine: thumbs.machine, say: (r, action, o) => tell(r, action, o), sound: () => shell.audio.play(SOUNDS.CLICK), settingsForm: () => shell.settingsForm(), startTraining: (id) => startTraining(id),
    openPhoto: () => renov.openPhoto(), startPlacing: (p) => startPlacing(p), startBuilding: () => { sheets.close({ instant: true }); if (isFp()) setView('toggle'); build.start(); }, onLeave: () => sheets.close(), onClosed: () => { if (seat.seated) { seat.stand(); syncCursor(); } } });
  const stats = createStatsCard({ game, keyLabel: () => shell.keyLabel(shell.settings.keys.stats) }); const growth = progressViews();      // série du héros, réputation de la salle
  const shell = createFpShell({ root: document.body, onResume: () => input.resume(), face: thumbs.face, machine: thumbs.machine, layers: [goal.banner, ...growth.layers, stats.el, pc.el], still,
    menuActions: [{ id: 'plan', label: 'Vue plan', key: 'plan', onClick: (e) => setView('toggle', { keyboard: e?.detail === 0 }) }, { id: 'intro', label: COPY.replay, onClick: () => story.replay() }, { id: 'quit', label: 'Sauvegarder et quitter', foot: true, onClick: quit }],
    onSaveError: (m) => tell({ ok: false, message: m }) });
  const { hud, audio } = shell;
  const tell = createTell({ game, hud, audio });
  // Pendant le tutoriel et en fin de soirée, le joueur arrive face aux flèches ; sinon à l'entrée, face à la salle.
  const start = startPose({ spawn: game.spawn(), target: guideNow(st(), { plan }).target, path: (a, b) => game.playerPath(a, b) });
  const leaveNotes = createLeaveNotes({ game, hud });      // un client repart sans signer : sa raison, en une ligne
  const fp = createFpView({ game, renderer, hud, audio, getSettings: () => shell.settings, start, onSaid: leaveNotes.said, onEvents: (list) => { leaveNotes.events(list); story.events(list); progress.events(list); }, extra: (t, invite) => progress.invite(t, invite) });
  const progress = createProgress({ views: growth, game, renderer, shell, fp, still, held: () => input.pressing, drop: () => dropHolds(), tell });
  renderer.present.then(() => thumbs.warm(['marc']));      // l'appel du début
  renderer.onEnter((id, name) => { thumbs.face(id, name); });      // les autres visages quand leur corps est déjà dans la salle : rien d'inutile n'est chargé
  renderer.onCue((name, at, how) => audio.play(name, { at, ...how }));      // tiroir de la caisse, livraison
  window.addEventListener('pagehide', (e) => { if (!e.persisted) thumbs.dispose(); });
  // Lieux de J1b : siège du PC, choix en cercle d'une main levée, signaux « En attente » et repères en bord d'écran.
  const seat = createSeatControl({ pc: plan.pc, eyeHeight: plan.player.eyeHeight, still });
  const radial = createRadialControl({ game, hud, onResult: (r, o) => tell(r, o?.type === 'choose' ? 'intervene' : null) });
  const signalsView = createSignalsView({ hud });
  const ambience = createAmbience({ audio });
  const wipeNote = createWipeNote({ game, seen: () => shell.settings.wipeSeen, onSeen: () => shell.remember('wipeSeen') });      // première machine à essuyer, dite une fois
  const phoneAt = phoneSpot(plan); const doorAt = shutterSpot(plan);
  const layout = createHudLayout({ els: { card: $('objective'), waiting: hud.waitingEl, status: hud.statusEl, amount: hud.amountEl, growth: growth.repute.el, flash: hud.flashEl, banner: goal.banner, edges: hud.edgesEl } });
  const guide = createGuideControl({ game, view3d: renderer.guide, beacon: hud.beacon, still, fetch: () => delivery.waiting });
  // Rideau du soir : maintenir E ou le clic en visant la commande ; à la fin du geste, une seule commande part et le regard va à la porte,
  // où les lames descendent. Lâché trop tôt (sauf jeu mis en pause ou réglage « basculer », où l'appui l'arrête exprès), on dit de maintenir.
  const dropHolds = () => { input.drop('interact'); input.drop('use'); };
  const curtain = createCurtainControl({ game, hud, onAway: dropHolds,
    onDone: () => { const r = fp.interact(); dropHolds(); if (!r) return; refuse(r.result, r.target.id); if (r.result.ok && !still()) fp.turnTo(doorAt); },
    onShort: () => { if (input.state.mode !== MODES.PLAY || shell.settings.holdMode === 'toggle') return; hud.nudgePrompt(); hud.flash(holdText(shell.keyLabel(shell.settings.keys.interact))); } });
  // Ménage : salle abandonnée, machines, photo avant / après. Fermée, la photo rend la main au joueur, ou au PC s'il était devant.
  const renov = createRenovation({ game, renderer, shell, still, dropHolds, onFloor: () => zoneReached(guide.target, fp.body), onAction: () => { const r = fp.interact(); if (r) refuse(r.result, r.target.id); },
    onCard: (open) => { syncCursor(); if (!open && !sheets.kind && !seat.busy) backToPlay(); } });
  // Pose en main (D9).
  const place = createPlaceControl({ game, renderer, hud }); const delivery = createDeliveryControl({ game, renderer, place, still, onLand: () => { if (pc.covers) pc.draw(); } });      // la camionnette apporte les achats
  const move = createMoveControl({ game, fp, hud, tell, place, start: (p) => startPlacing(p), stop: () => stopPlacing(), brought: delivery.brought });      // prendre en main une machine posée, un carton
  // Sauvegarde d'avant le plan actuel du local : objets rangés dans le stock au chargement (Game.restore), dits au joueur.
  const relaid = relayoutMessage(game.relayout, { key: shell.keyLabel(shell.settings.keys.move) });
  if (relaid) hud.flash(relaid, { ms: NOTICE_MS });

  const sheets = createSheets({ game, root: $('sheet'), say: tell, pc, face: thumbs.face, onChange: () => syncCursor(), onDone: () => backToPlay(), notebook: { audio, still, settings: () => shell.settings, onPlain: (on) => shell.set('plainHand', on) } });
  const who = createWhoCard({ game, root: $('who'), face: thumbs.face, onClose: () => backToPlay(), onChange: () => syncCursor() });

  // --- écrans et souris : tout écran ouvert libère la souris ; Échap ferme celui du dessus ---
  // Assis au PC (et pendant le glissement de la caméra), la souris est libre comme sous une feuille.
  // Pose en main : la souris reste capturée en première personne ; seule la pose en vue plan demande le curseur.
  const screens = () => ({ view: view.view, placing: (place.active || build.active) && isPlan(), sheet: sheets.kind ?? (seat.busy ? 'seat' : null), sheetClosable: sheets.closable, card: who.open || renov.photoOpen });
  function syncCursor() {
    if (!input) return;
    const act = cursorAction(input.state.sheetOpen, wantsCursor(screens()));
    if (act) { selfSync = true; input[act](); selfSync = false; }
  }
  function closeTop() {
    if (renov.photoOpen) { renov.closePhoto(); return; }      // devant tout le reste, PC compris
    if (seat.busy) { standUp(); return; }
    const t = escapeTarget(screens());
    if (t === 'placing') (build.active ? build.stop : stopPlacing)(); else if (t === 'sheet') sheets.close(); else if (t === 'card') who.hide(); else if (t === 'plan') setView('toggle');
  }
  // keyboard : la vue plan s'ouvre d'une touche sur un bouton ; le focus y va, et Tab passe d'un bouton à l'autre. Dans le noir du lendemain, seule
  // l'histoire change de vue (inDark).
  function setView(type, { keyboard = false, inDark = false } = {}) {
    if (story.frozen && !inDark) return; progress.reset(); const next = nextView(view, type); if (next === view) return;
    const changed = next.view !== view.view; view = next;
    if (changed) { build.stop(); renderer.setView(view.view); document.body.classList.toggle('fp', isFp()); hud.setPlanView(isPlan()); planView.hideTip(); hud.clearFlash(); renderer.resize(); }
    syncCursor(); navigating = keyboard && isPlan(); if (navigating) planView.land();
  }
  // Le temps ne court que si le joueur est aux commandes (simRuns) : jamais sous un voile ni dans le menu pause.
  const followInput = (s) => { if (simRuns(s)) game.resume('fp-pause'); else game.pause('fp-pause'); };
  function pauseInfo() {
    const s = st(); const o = game.objective(); const t = stepText(o, { plan, point: guide.target?.point, closing: guide.closing, spec: guide.spec });
    hud.setPauseInfo({ where: `${s.clubName}, ${story.moment.phrase}`, mission: t.mission, title: t.title, done: Math.max(0, t.index - 1), total: t.count });
  }
  function onInputChange(v, s, prev) {
    const leaving = !selfSync && prev.sheetOpen && !s.sheetOpen;
    // Un appel ou une décision attend une réponse : Échap ne le ferme pas, et le voile ne passe pas devant (il prendrait le focus).
    if (leaving && !seat.busy && staysOpen(screens())) { selfSync = true; input.openSheet(); selfSync = false; return; }
    if (v.pause) pauseInfo();
    veiled = Boolean(v.veil || v.pause); hud.show(v); document.body.classList.toggle('veiled', veiled);
    // Souris libérée (Échap, autre fenêtre) pendant le cercle ou la pose en main : l'écran s'annule et le voile « Clique pour
    // reprendre » s'affiche (fp/input.js : perte de capture pendant un écran modal), pas le menu pause.
    if (s.mode !== MODES.PLAY) { if (radial.open) radial.cancel(); renov.end(); }
    if (prev.mode === MODES.PLAY && s.mode !== MODES.PLAY && place.active && isFp()) stopPlacing();
    followInput(s);
    if (leaving) { closeTop(); syncCursor(); if (!wantsCursor(screens())) backToPlay({ quiet: true }); }      // Échap a fermé l'écran : le jeu reprend, sans voile si le navigateur rend la souris
  }

  // --- PC (D6) : s'asseoir, puis le bureau prend toute la page ; Échap ou « Se lever » le referme, puis ramène la caméra ---
  // Les images du catalogue se préparent pendant que la caméra glisse, une par image : l'ouverture du jeu n'en paie rien.
  function sitAtPc() {
    thumbs.warm([], Object.keys(DEFS));
    if (!isFp()) { sheets.open('pc'); return; }
    const r = canvas.getBoundingClientRect();
    if (seat.sit({ ...fp.body, y: fp.eye.y }, { fov: shell.settings.fov, aspect: r.width / Math.max(1, r.height) })) syncCursor();
  }
  function onSeat(event) {
    if (event === 'seated') sheets.open('pc'); else if (event === 'stood') { syncCursor(); backToPlay({ quiet: true }); }      // la souris revient au jeu : pas de voile à chaque sortie du PC
  }
  function standUp() {
    if (!seat.busy) return;
    if (sheets.kind === 'pc') { sheets.close(); return; }       // la caméra se lève quand l'écran a fini de se refermer
    seat.stand(); syncCursor();
  }
  // --- téléphone (D5) : E en le visant, ou T depuis le bureau ou à 2,5 m ; ailleurs, le repère de l'appel s'anime ---
  function pickUp() { audio.play(SOUNDS.PHONE_PICKUP, { at: phoneAt }); sheets.open('call'); }
  function phoneKey() {
    const r = game.pickUpPhone(fp.eye);
    if (r.open === 'call') { pickUp(); return r; }
    if (r.code === 'not_here') signalsView.nudge('call', performance.now());
    return fp.target?.id === 'phone' ? refuse(r, 'phone') : tell(r, 'phone');
  }
  const OPEN = {
    pc: () => sitAtPc(),
    // Le panneau s'ouvre pour la personne en face. Elle fait ses derniers pas : il l'attend. Elle traverse encore la salle : on le dit.
    counter: () => {
      const first = game.atCounter()[0];
      if (firstArrived(st())) { sheets.open('counter', { coming: !game.atDesk() }); return; }
      refuse({ ok: false, message: first ? `${game.state.people[first.personId]?.name ?? 'Le client'} arrive au comptoir.` : 'Personne n’attend au comptoir.' }, 'counter');
    },
    call: () => pickUp(),
    // Main levée (D7) : choix en cercle sans libérer la souris ; en vue plan, la feuille de secours.
    decision: (r) => { if (isFp()) { hud.clearFlash(); radial.start(r.id); } else sheets.open('decision', { visitId: r.id }); },
    item: (r) => { if (!progress.start(r.id, { wiping: true })) hud.nudgePrompt(); },      // propre et libre : on s'y entraîne ; sinon, son état se lit déjà dans l'invite
    person: (r) => who.show(r.id), take: (r) => startPlacing(r.take),
    // Ménage (J3a) : tenir E ou le clic ; le bruit de l'outil suffit, sans clic d'écran.
    renov: (r) => renov.begin('renov', r.id), wipe: (r) => renov.begin('wipe', r.id),
    notebook: () => sheets.open('notebook'), cap: () => story.takeCap(), bell: () => fp.ringBell(),
  };
  // Refus d'une cible visée : quand l'invite en donne déjà la raison, elle se secoue et le son suffit.
  function refuse(result, id) {
    const written = result.ok === false && Boolean(fp.prompt?.info); if (written) hud.nudgePrompt();
    return tell(result, id, { written });
  }
  // E ou clic gauche : une commande par appui, ou un geste tenu (rideau, ménage). null : rien de visé, ou un geste qui commence.
  function interactAimed() {
    const aimed = fp.aim(); if (curtain.begin(aimed?.id) || renov.beginAction(aimed)) return null;      // la commande part à la fin du geste
    const r = fp.interact(); if (!r) return null;
    const { open } = r.result; if (open && !QUIET.includes(open) && !fp.prompt?.info) audio.play(SOUNDS.CLICK);      // une invite d'information n'ouvre rien
    if (open) OPEN[open]?.(r.result); else refuse(r.result, r.target.id);
    return r;
  }
  // Souris : le cercle ouvert la prend (choix du secteur), assis au PC elle ne tourne pas la tête.
  const lookRouter = (dx, dy) => { if (story.frozen) return; if (radial.open) radial.move(dx, dy); else if (progress.busy) progress.look(dx, dy); else if (!seat.busy) fp.look(dx, dy); };
  // Écran modal sans curseur (souris capturée) : choix en cercle, pose en main.
  const isModal = () => radial.open || (place.active && isFp());
  const gesturing = () => renov.holding || curtain.holding;      // geste maintenu en cours
  function onAction(action, phase) {
    if (progress.busy) return; const free = !radial.open && !seat.busy;      // en pleine série, la touche tenue est celle du rythme (ui/trainctl.js)
    if (action === 'jump') { if (free && isFp() && !place.active && !story.locked && !story.lull && !gesturing()) fp.jump(); return; }      // ni assis, ni en série, ni les mains prises
    if (action === 'train') { if (free && !place.active && !story.locked && !gesturing()) progress.start(fp.target, { aloud: true }); return; }
    if (action === 'cancel') { if (radial.open) radial.cancel(); else if (place.active) stopPlacing(); return; }   // clic droit
    if (action === 'plan') { if (free) setView('toggle'); return; }
    if (action === 'wait') { story.wait(phase); return; }
    if (action === 'move') { if (free && !story.locked && !gesturing()) move.key(); return; }
    if (action === 'stats') { if (free && !story.locked) { who.hide(); stats.toggle(); } return; } if (action === 'phone') { if (free && !place.active && !story.locked) phoneKey(); return; }
    if (phase === 'end') { curtain.end(); renov.end(); return; }
    if (phase !== 'start') return; if (story.locked) { input.drop(action); return; }      // la nuit finit : plus rien ne s'ouvre jusqu'au matin
    let done = true;
    if (radial.open) radial.confirm(); else if (place.active) commitPlace(); else if (!seat.busy) done = Boolean(interactAimed());
    // Action immédiate : rien n'est tenu. Appui dans le vide : la touche reste tenue, et le geste part si la poussière passe sous le réticule.
    if (!gesturing() && (done || shell.settings.holdMode === 'toggle')) input.drop(action);
  }
  // Pose en main (souris capturée) : R pivote, M change l'aimant, Retour arrière (ou Échap) annule ; sinon le cercle prend
  // ses touches.
  function placeKey(e) {
    if (!place.active) return false;
    const act = place.keyAction(e.code, e.key);
    if (act === 'cancel') { stopPlacing(); return true; }
    if (!act || e.repeat) return Boolean(act);
    place.key(act); if (act === 'snap') planView.syncMagnet();
    return true;
  }

  // --- pose en main (D9), lancée depuis le PC : première personne par défaut, Tab garde la pose en vue plan ---
  // Le bouton « Placer » est un clic de l'utilisateur : la souris y est recapturée et la machine suit le réticule.
  function startPlacing(p) {
    seat.reset(); if (sheets.kind === 'pc') sheets.close({ instant: true });
    place.start(p); game.pause('place'); planView.syncMagnet(); syncCursor();
    if (isFp()) input.click();
  }
  // « Encore une série ? », au PC : devant la machine, d'un coup.
  function startTraining(id) { if (!isFp()) setView('toggle'); seat.reset(); sheets.close({ instant: true }); progress.goTo(id); syncCursor(); input.click(); }
  // Annulée : la machine reparaît à sa place ; le joueur qui s'y tenait fait un pas de côté.
  function stopPlacing() { const id = place.state?.itemId ?? null; place.cancel(); const aside = game.standClear(fp.body, id); if (aside) fp.teleport(aside); planView.placing(false); game.resume('place'); syncCursor(); }
  // Clic de pose : Game.place (validatePlacement) ; la fabrication bleue joue dans le rendu. Refus : la raison est déjà écrite
  // sous le réticule (ou dans la barre de pose), la pose continue.
  function commitPlace() {
    const at = place.state; const written = place.look?.message; const r = place.commit(fp.body);
    tell(r, 'place', { point: at && { x: at.x, z: at.z }, written: !r.ok && r.message === written });
    if (r.ok) { planView.placing(false); game.resume('place'); syncCursor(); }
    return r;
  }
  // Fin de pose dans un clic : retour en première personne avec la souris capturée (geste de l'utilisateur).
  const backToPlay = (o) => { if (isFp()) input.click(o); };
  const build = createBuildControl({ game, renderer, $, body: () => fp.body, workers: () => [...delivery.trail, ...Object.values(renderer.staff?.at ?? {})], onStart: () => syncCursor(), onStop: () => syncCursor() }); const planView = createPlanView({ game, renderer, canvas, $, place, build, isPlan, onCommit: commitPlace, onCancelPlacing: () => { stopPlacing(); backToPlay(); },
    // Clic sur un client : sa fiche, ou la feuille de décision s'il lève la main (secours accessible du choix en cercle).
    onMachine: move.take, onSpeed: () => story.sped(), onPerson: (id) => { if (id && game.decisionView(id)) sheets.open('decision', { visitId: id }); else if (id) who.show(id); else who.hide(); },
    onPc: () => { if (story.locked) return; const r = game.pcAccess(); if (r.ok) sheets.open('pc'); else tell(r, 'pc'); }, onQuit: quit, onBack: () => { setView('toggle'); backToPlay(); } });

  input = bindInput({ target: canvas, getSettings: () => shell.settings, onChange: onInputChange, onAction, onLook: lookRouter,
    onLockError: (m) => hud.flash(m, { tone: 'refusal' }), onKeySeen: shell.onKeySeen, onGesture: () => audio.unlock(), captureKey: (e) => placeKey(e) || progress.key(e.code) || radial.key(e.code), isModal });
  hud.show(describeMode(input.state)); followInput(input.state); document.body.classList.add('fp', 'veiled');
  const story = createStory({ game, renderer, shell, still, input, fp, start, isPlan, toFirst: () => setView('toggle', { inDark: true }), onIntro: () => { progress.reset(); guide.hide(); }, pageWaits: () => sheets.notebook.hasNew, toDo: () => toPlace(st()).length > 0 || Boolean(guide.target && guide.target.id !== 'counter') || Boolean(wipeable(game)) || progress.toLearn, passing: () => delivery.passing }); if (intro) story.play();

  document.addEventListener('pointerdown', () => { navigating = false; });
  document.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const free = input.state.mode === MODES.MENU || (input.state.mode === MODES.CURSOR && !sheets.kind && !who.open && !renov.photoOpen);
    if (e.code === shell.settings.keys.plan && free && !onControl()) {
      if (e.code === 'Tab' && !tabLeaves({ view: view.view, shift: e.shiftKey, navigating })) { navigating = true; return; }
      // Tab pendant une pose en vue plan : retour à la pose en main, souris recapturée (touche = geste de l'utilisateur).
      e.preventDefault(); setView('toggle'); if (place.active && isFp()) input.click(); return;
    }
    if (isPlan() && !sheets.kind) planView.key(e);
  });

  // Fantôme et consigne de la pose (après le corps : la visée part de l'œil de cette image).
  function framePlacing(fpShown) {
    if (!place.active) return;
    const b = fp.body;
    const look = place.frame(fpShown ? { view: 'fp', eye: fp.eye, yaw: b.yaw, pitch: b.pitch, player: b } : { view: 'plan', player: b });
    planView.placing(!fpShown, look);
  }

  // --- boucle ---
  const overlay = createOverlay({ game, renderer, hotsEl: $('hots'), namesEl: $('names'), onAction: (id, e) => { if (story.locked) return; tell(game.interact(id), id); if (e?.detail === 0) planView.land(); } });
  new ResizeObserver(() => renderer.resize()).observe($('stage-wrap')); renderer.resize();
  const evening = eveningShare;      // part de la soirée, d'après les heures du jour
  let last = performance.now();
  const graphics = createGraphicsWatch({ renderer, game, forced: opening.forced, note: $('fp-note-quality'), say: (m) => hud.flash(m, { ms: NOTICE_MS }), release: () => document.exitPointerLock?.(), gate: (t, m) => gate(t, m, [reload()], CAUSE), close: () => closeGate(CAUSE) });
  function loop(now) {
    const dt = (now - last) / 1000; last = now; graphics.frame(dt, { playing: input.state.mode === MODES.PLAY && !story.intro, quality: shell.settings.quality });
    if (story.introFrame(dt)) { renderer.sync(st(), { poses: game.visitorPoses(), k: game.interpolation(), parcels: game.parcels() }); renderer.draw(); requestAnimationFrame(loop); return; }
    game.advance(dt);
    const s = st(); const fpShown = isFp();
    // Aucune feuille ne s'ouvre seule (D1) ; une feuille devenue sans objet se ferme.
    if (sheets.kind === 'counter' && !game.atCounter().length) sheets.close();
    sheets.tick(dt);
    if (sheets.kind === 'decision' && sheets.visitId && !game.decisionView(sheets.visitId)) sheets.close();
    onSeat(seat.tick(dt));
    radial.sync();
    const signals = game.signals(); const busy = Boolean(sheets.kind) || seat.busy || radial.open || renov.photoOpen || progress.busy;
    const playing = fpShown && input.state.mode === MODES.PLAY && !radial.open;
    if (playing && !progress.busy) fp.turn(input.turn, Math.min(0.1, dt)); progress.frame(dt, { playing, free: playing && goal.phase === 'idle' && !(busy && !progress.busy) && !story.locked && !renov.quiet });
    fp.frame(dt, { actions: story.actions(input.actions), playing, visible: fpShown, quiet: !simRuns(input.state) || sheets.kind === 'call', camera: seat.camera() ?? progress.camera(), signals, aim: !place.active && !story.locked, isGoal: guide.isGoal, gesture: gesturing() || renov.quiet, invite: renov.prompt });
    if (playing && input.pressing && !gesturing() && !place.active && !story.locked && !progress.busy) renov.slide(fp.target);      // appuyé trop tôt, puis amené dessus
    renov.frame(dt, { playing, target: playing ? fp.target : null, sight: fp.sight(), idle: goal.phase === 'idle' });
    const hushed = story.hushed(goal.phase); story.frame(dt, { playing, actions: input.actions, busy: busy || place.active || gesturing() || who.open || renov.quiet || input.state.mode === MODES.PAUSE, goal: goal.phase, photoOpen: renov.photoOpen, photoDue: renov.photoDue, reading: overlay.reading });
    ambience.update(s, { running: simRuns(input.state), screen: busy || story.waiting }); curtain.tick(dt, playing ? fp.target?.id : null); leaveNotes.update(now, { busy: busy || veiled });
    framePlacing(fpShown); move.frame(playing && !busy && !place.active); delivery.frame(dt, { running: simRuns(input.state) && !build.active, ready: !busy && !veiled, pos: fpShown ? fp.body : null });
    const box = canvas.getBoundingClientRect(); const viewport = { width: box.width, height: box.height }; const room = layout.measure(now, viewport);
    const camera = fpShown ? { ...fp.cameraView(), aspect: viewport.width / Math.max(1, viewport.height) } : null;
    guide.frame(now, { enabled: shell.settings.guides, view: view.view, busy: busy || renov.quiet || hushed, placing: place.active, pos: fp.body, camera, viewport, avoid: room.avoid, signals, aimed: fp.target, working: renov.zone, quiet: goal.phase === 'quest' });
    renderer.sync(s, { poses: game.visitorPoses(), k: game.interpolation(), answering: radial.visitId, parcels: game.parcels(), haste: game.haste }); if (!pc.covers) renderer.draw(); thumbs.pump();      // sous le bureau du PC, la salle n'est pas dessinée
    // HUD : heure et caisse, liste, repères, noms, objectif
    hud.setStatus({ ...story.moment, cashCents: s.cashCents, now, share: evening(s), stopped: game.paused, quiet: pc.covers }); hud.setClub(s.clubName);
    // Touche T affichée sur la ligne de l'appel seulement quand elle décroche d'ici (bureau ou 2,5 m du téléphone).
    const phoneKeyLabel = fpShown && game.ringing() && game.canPickUpPhone(fp.eye) ? shell.keyLabel(shell.settings.keys.phone) : null;
    const waiting = wipeNote.update(dt, { signals, playing, wiping: renov.wiping });
    signalsView.update({ signals: waiting, camera, viewport, now, phoneKey: phoneKeyLabel, edges: room.edges });
    const objective = overlay.update(s, { eye: fpShown ? fp.body : null, camera, viewport, avoid: room.avoid, answering: radial.visitId, serving: sheets.kind === 'counter' && !sheets.awaiting ? (game.atDesk() ?? game.atCounter()[0])?.id : null });
    // Étape ou mission finie : fêtée quand le joueur la voit (ni écran, ni voile devant) ; au PC, c'est lui qui la fête.
    const point = guide.target?.point ?? null; goal.update(objective, { plan, point, placing: place.active, hold: busy || veiled || renov.quiet, skip: pc.covers, closing: guide.closing, spec: guide.spec }); pc.update({ now, objective, point });
    goal.setHidden(Boolean(sheets.kind) || seat.busy || hushed || renov.photoOpen || (radial.open && narrowFor(viewport, room.rem)));
    hud.effects.frame((p) => renderer.screenOf(p.x, p.z, p.y));
    if (!fpShown) { planView.frame(); const k = shell.keyLabel(shell.settings.keys.plan); if ($('back-key').textContent !== k) $('back-key').textContent = k; }
    who.refresh(now); stats.frame(now, playing && !busy && !who.open && !place.active);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop); opening.start((m) => story.whenFree(() => hud.flash(m, { ms: NOTICE_MS })));
  // Crochets de test : hôtes de développement seulement (e2e du compte sur 127.0.0.1), jamais en production ;
  // ceux de la première personne exigent en plus le mode local (?local=1).
  if (!isDevHost(location.hostname)) return;
  window.__tycoon = { game, renderer };
  if (entry.local) {
    window.__tycoon.fp = createFpHooks({ fp, input, interact: interactAimed, paused: () => game.paused, onLook: lookRouter,
      setView: (v) => { if (view.view !== v) setView('toggle'); },
      screens: () => ({ view: view.view, sheet: sheets.kind, placing: place.active, card: who.open, clean: { holding: renov.holding, tool: renov.tool, quiet: renov.quiet, photo: renov.photoOpen }, radial: radial.open, train: progress.phase, seat: seat.phase, story: { intro: story.intro?.phase ?? null, locked: story.locked, waiting: story.waiting, lull: story.lull }, guide: guide.target && { id: guide.target.id, shown: renderer.guide.visible },
        place: place.active ? { def: place.state.def, x: place.state.x, z: place.state.z, rot: place.state.rot, step: place.step, tone: place.look?.tone ?? null, message: place.look?.message ?? null } : null }) });
  }
}
boot();
