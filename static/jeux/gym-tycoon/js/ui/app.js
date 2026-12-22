// Interface de Gym Tycoon : première personne par défaut (fpview.js), vue plan (Tab, planview.js), pose des machines. Aucune
// feuille ne s'ouvre seule (décision 6 du plan) : clochette, sonnerie, main levée, repères et liste « En attente » appellent le
// joueur, qui se déplace. On s'assoit au PC, on sert depuis l'arrière du comptoir, on décroche le téléphone du bureau (E ou T),
// on répond à une main levée par un choix en cercle (souris capturée, temps qui court). J1c : une action réussie ne dit plus
// rien, elle montre un effet et joue un son (tell.js) ; des flèches au sol mènent à l'objectif du tutoriel (guidectl.js).
// En mode local, ?apercu=drap ajoute le banc sous un drap. Toutes les règles restent dans la façade Game.
import { h, clear } from './dom.js';
import { openScene, testQuality } from './opening.js';
import { createSheets } from './sheets.js';
import { createOverlay } from './overlay.js';
import { createFpView } from './fpview.js';
import { createFpShell } from './fpshell.js';
import { createFpHooks, isDevHost } from './fphooks.js';
import { createSeatControl } from './seatctl.js';
import { createRadialControl } from './radialctl.js';
import { createSignalsView } from './signalsview.js';
import { createPlaceControl } from './placectl.js';
import { createPreviewControl } from './previewctl.js';
import { createPlanView } from './planview.js';
import { createWhoCard } from './whocard.js';
import { createGuideControl } from './guidectl.js';
import { createHudLayout } from './hudlayout.js';
import { createThumbs } from './thumbs.js';
import { createStill } from './motion.js';
import { createTell } from './tell.js';
import { Game } from '../game.js';
import { CFG, clockStr } from '../data/config.js';
import { relayoutMessage } from '../sim/relayout.js';
import { bindInput, describeMode, simRuns, MODES } from '../fp/input.js';
import { INITIAL_VIEW, VIEWS, nextView, wantsCursor, cursorAction, escapeTarget } from '../fp/view.js';
import { createObjectiveCard } from '../fp/objective-card.js';
import { stepText } from '../fp/steps.js';
import { SOUNDS } from '../fp/audio.js';
import { phoneSpot } from '../fp/layout.js';
import { CAUSE, createGraphicsWatch } from './graphics-watch.js';
import { createSync } from '../../../../jeu/js/sync.js';
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { enter, unreadableScreen, GAME } from './account.js';

const $ = (id) => document.getElementById(id);
const rid = () => newOperationId();
const NOTICE_MS = 12000;   // avis important au chargement (objets rangés par le nouveau plan du local)
const HOME_URL = 'https://app.gymleague.fr/mes-jeux.php';
const SAVE_TEXT = Object.freeze({ saved: 'Enregistré', syncing: 'Enregistrement…', offline: 'Hors ligne : nouvel essai', idle: '' });
const typing = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
const onControl = () => document.activeElement && document.activeElement !== document.body && document.activeElement.id !== 'stage';

const gate = (title, text, actions = [], cause = '') => {
  const root = $('gate'); root.hidden = false; root.dataset.cause = cause;
  clear(root).append(h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gt' }, h('h2', { id: 'gt' }, title), h('p', {}, text), actions.length ? h('div', { class: 'actions' }, actions) : null));
  root.querySelector('a,button')?.focus();
};
const btn = (label, onclick, cls = 'goal-btn') => h('button', { type: 'button', class: cls, onclick }, label);

async function boot() {
  const params = new URLSearchParams(location.search);
  const local = isDevHost(location.hostname) && params.has('local');
  let entry;
  // Aperçu « drap et chiffon » : mode local seulement (?local=1&apercu=drap), jamais sauvegardé.
  if (local) entry = { game: Game.fresh({ dev: true, preview: params.get('apercu') }), api: null, local: true };
  else {
    gate('Gym Tycoon', 'Connexion à ton compte…');
    // Une sauvegarde illisible ne doit pas bloquer le chargement : écran clair, aucune partie ouverte, donc aucune écriture.
    try { entry = await enter(createAccountApi()); } catch (err) { console.error('Gym Tycoon : partie impossible à ouvrir', err); entry = unreadableScreen(null, err); }
    if (entry.screen === 'version' || entry.screen === 'unreadable') return gate(entry.title, entry.text, [btn('Recharger', () => location.reload())]);
    if (entry.screen === 'login') return gate('Connecte-toi pour jouer', 'Ta partie est enregistrée sur ton compte Gym League : tu la retrouves sur n’importe quel ordinateur.', [h('a', { class: 'goal-btn', href: loginUrl('tycoon') }, 'Se connecter'), h('a', { class: 'quiet', href: registerUrl('tycoon') }, 'Créer un compte')]);
    if (entry.screen === 'closed') return gate('Pas encore ouvert', 'Gym Tycoon est en cours de test et n’est pas encore ouvert à tous. Ta connexion est bien prise en compte.', [h('a', { class: 'quiet', href: HOME_URL }, 'Mes jeux')]);
    if (entry.screen) return gate('Impossible de joindre ton compte', 'Le serveur ne répond pas pour l’instant. Ta partie n’est pas perdue.', [btn('Réessayer', () => location.reload())]);
  }
  $('gate').hidden = true;
  let opening;
  try { opening = await openScene({ canvas: $('stage'), game: entry.game, forced: testQuality(params, local) }); } catch (err) {
    console.error('Gym Tycoon : affichage 3D impossible', err);
    return gate('Affichage 3D impossible', 'Ton navigateur n’a pas pu ouvrir la salle en 3D. Active l’accélération graphique ou essaie un autre navigateur, puis recharge. Ta partie n’est pas perdue.', [btn('Recharger', () => location.reload())]);
  }
  run(entry, opening);
}

function run(entry, opening) {
  const game = entry.game; const st = () => game.state; const canvas = $('stage');
  const plan = game.plan(); const { renderer } = opening; const thumbs = createThumbs({ stage: renderer.stage }); const still = createStill();
  let sync = null; let view = INITIAL_VIEW; let selfSync = false; let input = null;
  const isPlan = () => view.view === VIEWS.PLAN; const isFp = () => view.view === VIEWS.FP;

  // --- sauvegarde ---
  function halt(info) {
    game.pause('halt');
    gate(info.status === 'conflict' ? 'Partie ouverte ailleurs' : info.status === 'expired' ? 'Session expirée' : 'Enregistrement refusé',
      info.status === 'conflict' ? 'Cette partie est maintenant jouée sur un autre écran. Recharge pour reprendre depuis ton compte : rien n’est écrasé.' : info.status === 'expired' ? 'Reconnecte-toi pour continuer : ta progression est conservée.' : 'Le serveur a refusé cet enregistrement. Recharge la page pour reprendre depuis ton compte.',
      [info.status === 'expired' ? h('a', { class: 'goal-btn', href: loginUrl('tycoon') }, 'Se reconnecter') : btn('Recharger', () => location.reload())]);
  }
  // État de l'enregistrement : toujours écrit pour les lecteurs d'écran, montré seulement s'il y a un problème.
  function showSave(status) { $('save').textContent = SAVE_TEXT[status] ?? ''; $('save').dataset.problem = String(status === 'offline'); }
  if (!entry.local) {
    sync = createSync({ api: entry.api, game: GAME, accountRef: entry.accountRef, playSession: entry.playSession, revision: entry.revision,
      serialize: () => game.serialize(), hints: () => ({}),
      onStatus: (i) => { showSave(i.status); if (['conflict', 'expired', 'missing', 'rejected'].includes(i.status)) halt(i); } });
    game.on((kind) => { if (kind === 'cmd') sync.requestNow(); else if (game.dirty) sync.request(); });
    setInterval(() => sync.request(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync.flushQuick(); });
    window.addEventListener('pagehide', () => sync.flushQuick());
  }
  async function quit() { if (sync) { const ok = await sync.saveAndWait(); if (!ok) return tell({ ok: false, message: 'Enregistrement non confirmé : tu restes dans le jeu.' }); } location.href = HOME_URL; }

  // --- HUD, son, objectif ---
  // Reprendre (menu pause) et voile : resume() demande la capture en pause comme sous un voile (un clic seul ne reprend pas en pause).
  const goal = createObjectiveCard({ el: $('objective'), onStep: () => shell.audio.play(SOUNDS.STEP_DONE), onQuest: () => shell.audio.play(SOUNDS.CHIME) });
  const shell = createFpShell({ root: document.body, onResume: () => input.resume(), onStand: () => standUp(), face: thumbs.face, machine: thumbs.machine, layers: [goal.banner], still,
    menuActions: [{ id: 'plan', label: 'Vue plan', key: 'plan', onClick: () => setView('toggle') }, { id: 'quit', label: 'Sauvegarder et quitter', foot: true, onClick: quit }],
    onSaveError: (m) => tell({ ok: false, message: m }) });
  const { hud, audio } = shell;
  const tell = createTell({ game, hud, audio });
  const fp = createFpView({ game, renderer, hud, audio, getSettings: () => shell.settings });
  renderer.present.then(() => thumbs.warm(['marc']));      // l'appel du début
  renderer.onEnter((id, name) => { thumbs.face(id, name); });      // les autres visages quand leur corps est déjà dans la salle : rien d'inutile n'est chargé
  // Lieux de J1b : siège du PC, choix en cercle d'une main levée, signaux « En attente » et repères en bord d'écran.
  const seat = createSeatControl({ pc: plan.pc, eyeHeight: plan.player.eyeHeight });
  const radial = createRadialControl({ game, hud, onResult: (r, o) => tell(r, o?.type === 'choose' ? 'intervene' : null) });
  const signalsView = createSignalsView({ hud });
  const phoneAt = phoneSpot(plan);
  const layout = createHudLayout({ els: { card: $('objective'), waiting: hud.waitingEl, status: hud.statusEl, amount: hud.amountEl } });
  const guide = createGuideControl({ game, view3d: renderer.guide, beacon: hud.beacon, still });
  // Pose en main (D9) et aperçu du drap (D10, mode local).
  const place = createPlaceControl({ game, renderer, hud });
  const previewCtl = createPreviewControl({ preview: game.preview, hud, audio, view: game.preview ? renderer.setPreview(game.preview) : null, say: (m, o) => (o?.silent ? hud.announce(m) : hud.flash(m)) });
  // Sauvegarde d'avant le plan actuel du local : objets rangés dans le stock au chargement (Game.restore), dits au joueur.
  const relaid = relayoutMessage(game.relayout);
  if (relaid) hud.flash(relaid, { ms: NOTICE_MS });

  // Une feuille du PC fermée de l'intérieur (jour suivant, pose) fait aussi se lever le joueur.
  const sheets = createSheets({ game, root: $('sheet'), say: tell, rid, face: thumbs.face, startPlacing: (p) => startPlacing(p), onChange: () => { if (seat.seated && sheets.kind !== 'pc') standUp(); syncCursor(); } });
  const who = createWhoCard({ game, root: $('who'), face: thumbs.face, onClose: () => backToPlay(), onChange: () => syncCursor() });

  // --- écrans et souris : tout écran ouvert libère la souris ; Échap ferme celui du dessus ---
  // Assis au PC (et pendant le glissement de la caméra), la souris est libre comme sous une feuille.
  // Pose en main : la souris reste capturée en première personne ; seule la pose en vue plan demande le curseur.
  const screens = () => ({ view: view.view, placing: place.active && isPlan(), sheet: sheets.kind ?? (seat.busy ? 'seat' : null), sheetClosable: sheets.closable, card: who.open });
  function syncCursor() {
    if (!input) return;
    const act = cursorAction(input.state.sheetOpen, wantsCursor(screens()));
    if (act) { selfSync = true; input[act](); selfSync = false; }
  }
  function closeTop() {
    if (seat.busy) { standUp(); return; }
    const t = escapeTarget(screens());
    if (t === 'placing') stopPlacing(); else if (t === 'sheet') sheets.close(); else if (t === 'card') who.hide(); else if (t === 'plan') setView('toggle');
  }
  function setView(type) {
    const next = nextView(view, type); if (next === view) return;
    const changed = next.view !== view.view; view = next;
    if (changed) { renderer.setView(view.view); document.body.classList.toggle('fp', isFp()); hud.setPlanView(isPlan()); planView.hideTip(); hud.clearFlash(); renderer.resize(); }
    syncCursor();
  }
  // Le temps ne court que si le joueur est aux commandes (simRuns) : jamais sous un voile ni dans le menu pause.
  const followInput = (s) => { if (simRuns(s)) game.resume('fp-pause'); else game.pause('fp-pause'); };
  function pauseInfo() {
    const s = st(); const o = game.objective(); const t = stepText(o, { plan, point: guide.target?.point });
    hud.setPauseInfo({ where: `${s.clubName}, jour ${s.day}, ${clockStr(s.t)}`, mission: t.mission, title: t.title, done: Math.max(0, t.index - 1), total: t.count });
  }
  function onInputChange(v, s, prev) {
    if (v.pause) pauseInfo();
    hud.show(v); document.body.classList.toggle('veiled', Boolean(v.veil || v.pause));
    // Souris libérée (Échap, autre fenêtre) pendant le cercle ou la pose en main : l'écran s'annule et le voile « Clique pour
    // reprendre » s'affiche (fp/input.js : perte de capture pendant un écran modal), pas le menu pause.
    if (s.mode !== MODES.PLAY && radial.open) radial.cancel();
    if (prev.mode === MODES.PLAY && s.mode !== MODES.PLAY && place.active && isFp()) stopPlacing();
    followInput(s);
    if (!selfSync && prev.sheetOpen && !s.sheetOpen) { closeTop(); syncCursor(); }
  }

  // --- PC (D6) : s'asseoir, l'écran du moniteur montre les onglets ; Échap ou « Se lever » ramène la caméra ---
  function sitAtPc() {
    if (!isFp()) { sheets.open('pc'); return; }
    const r = canvas.getBoundingClientRect();
    if (seat.sit(fp.body, { fov: shell.settings.fov, aspect: r.width / Math.max(1, r.height) })) syncCursor();
  }
  function onSeat(event) {
    if (event === 'seated') { sheets.open('pc', { into: hud.monitorScreen }); hud.setMonitor({ open: true, title: 'PC du bureau' }); }
    else if (event === 'stood') syncCursor();
  }
  function standUp() {
    if (!seat.busy) return;
    const mounted = sheets.kind === 'pc' && sheets.mounted;
    seat.stand(); hud.setMonitor(null);
    if (mounted) sheets.close(); else syncCursor();
  }
  // --- téléphone (D5) : E en le visant, ou T depuis le bureau ou à 2,5 m ; ailleurs, le repère de l'appel s'anime ---
  function pickUp() { audio.play(SOUNDS.PHONE_PICKUP, { at: phoneAt }); sheets.open('call'); }
  function phoneKey() {
    const r = game.pickUpPhone(fp.eye);
    if (r.open === 'call') { pickUp(); return r; }
    if (r.code === 'not_here') signalsView.nudge('call', performance.now());
    return tell(r, 'phone');
  }
  const OPEN = {
    pc: () => sitAtPc(),
    counter: () => (game.atCounter().length ? sheets.open('counter') : tell({ message: 'Personne n’attend au comptoir.' })),
    call: () => pickUp(),
    // Main levée (D7) : choix en cercle sans libérer la souris ; en vue plan, la feuille de secours.
    decision: (r) => { if (isFp()) { goal.cut(); radial.start(r.id); } else sheets.open('decision', { visitId: r.id }); },
    item: (r) => planView.showItem(r.id),
    person: (r) => who.show(r.id),
    // Banc d'aperçu (D10) : maintenir E retire le drap, maintenir le clic (ou E) l'essuie au chiffon.
    preview: (r, action) => previewCtl.begin(action, r.stage),
  };
  // action : 'interact' (E) ou 'use' (clic gauche), pour les gestes maintenus. Une commande par appui.
  function interactAimed(action = 'interact') {
    const r = fp.interact(); if (!r) return null;
    if (r.result.open) { audio.play(SOUNDS.CLICK); OPEN[r.result.open]?.(r.result, action); } else tell(r.result, r.target.id);
    return r;
  }
  // Souris : le cercle ouvert la prend (choix du secteur), assis au PC elle ne tourne pas la tête.
  const lookRouter = (dx, dy) => { if (radial.open) radial.move(dx, dy); else if (!seat.busy) fp.look(dx, dy); };
  // Écran modal sans curseur (souris capturée) : choix en cercle, pose en main.
  const isModal = () => radial.open || (place.active && isFp());
  function onAction(action, phase) {
    const free = !radial.open && !seat.busy;
    if (action === 'cancel') { if (radial.open) radial.cancel(); else if (place.active) stopPlacing(); return; }   // clic droit
    if (action === 'plan') { if (free) setView('toggle'); return; }
    if (action === 'phone') { if (free && !place.active) phoneKey(); return; }
    if (phase === 'end') { previewCtl.end(action); return; }
    if (phase !== 'start') return;
    if (radial.open) radial.confirm(); else if (place.active) commitPlace(); else if (!seat.busy) interactAimed(action);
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
    if (seat.busy) { seat.reset(); hud.setMonitor(null); }
    place.start(p); game.pause('place'); planView.syncMagnet(); syncCursor();
    if (isFp()) input.click();
  }
  function stopPlacing() { place.cancel(); planView.placing(false); game.resume('place'); syncCursor(); }
  // Clic de pose : Game.place (validatePlacement) ; la fabrication bleue joue dans le rendu. Refus : la raison est déjà écrite
  // sous le réticule (ou dans la barre de pose), la pose continue.
  function commitPlace() {
    const at = place.state; const written = place.look?.message; const r = place.commit(fp.body);
    tell(r, 'place', { point: at && { x: at.x, z: at.z }, written: !r.ok && r.message === written });
    if (r.ok) { planView.placing(false); game.resume('place'); syncCursor(); }
    return r;
  }
  // Fin de pose dans un clic : retour en première personne avec la souris capturée (geste de l'utilisateur).
  const backToPlay = () => { if (isFp()) input.click(); };
  const planView = createPlanView({ game, renderer, canvas, $, place, isPlan, onCommit: commitPlace, onCancelPlacing: () => { stopPlacing(); backToPlay(); },
    // Clic sur un client : sa fiche, ou la feuille de décision s'il lève la main (secours accessible du choix en cercle).
    onPerson: (id) => { if (id && game.decisionView(id)) sheets.open('decision', { visitId: id }); else if (id) who.show(id); else who.hide(); },
    onPc: () => sheets.open('pc'), onQuit: quit, onBack: () => { setView('toggle'); backToPlay(); } });

  input = bindInput({ target: canvas, getSettings: () => shell.settings, onChange: onInputChange, onAction, onLook: lookRouter,
    onLockError: (m) => hud.flash(m, { tone: 'refusal' }), onKeySeen: shell.onKeySeen, onGesture: () => audio.unlock(), captureKey: (e) => placeKey(e) || radial.key(e.code), isModal });
  hud.show(describeMode(input.state)); followInput(input.state); document.body.classList.add('fp', 'veiled');

  document.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const free = input.state.mode === MODES.MENU || (input.state.mode === MODES.CURSOR && !sheets.kind && !who.open);
    if (e.code === shell.settings.keys.plan && free && !onControl()) {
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
  const overlay = createOverlay({ game, renderer, hotsEl: $('hots'), namesEl: $('names'), onAction: (id) => tell(game.interact(id), id) });
  new ResizeObserver(() => renderer.resize()).observe($('stage-wrap')); renderer.resize();
  const evening = (s) => (s.t - CFG.open.dayStart) / (CFG.open.dayEnd - CFG.open.dayStart);
  let last = performance.now();
  const graphics = createGraphicsWatch({ renderer, game, forced: opening.forced, note: $('fp-note-quality'), say: (m) => hud.flash(m, { ms: NOTICE_MS }), release: () => document.exitPointerLock?.(), gate: (t, m) => gate(t, m, [btn('Recharger', () => location.reload())], CAUSE), close: () => { if ($('gate').dataset.cause === CAUSE) $('gate').hidden = true; } });
  function loop(now) {
    const dt = (now - last) / 1000; last = now; graphics.frame(dt, { playing: input.state.mode === MODES.PLAY, quality: shell.settings.quality });
    game.advance(dt);
    const s = st(); const fpShown = isFp();
    // Aucune feuille ne s'ouvre seule (D1) ; une feuille devenue sans objet se ferme.
    if (sheets.kind === 'counter' && !game.atCounter().length) sheets.close();
    if (sheets.kind === 'decision' && sheets.visitId && !game.decisionView(sheets.visitId)) sheets.close();
    onSeat(seat.tick(dt));
    radial.sync();
    const signals = game.signals(); const busy = Boolean(sheets.kind) || seat.busy || radial.open;
    const playing = fpShown && input.state.mode === MODES.PLAY && !radial.open;
    fp.frame(dt, { actions: input.actions, playing, visible: fpShown, quiet: !simRuns(input.state), camera: seat.camera(), signals, aim: !place.active, isGoal: guide.isGoal });
    framePlacing(fpShown);
    previewCtl.tick(dt, playing ? { aimedId: fp.target?.id ?? null, uv: renderer.previewHit() } : {});
    const box = canvas.getBoundingClientRect(); const viewport = { width: box.width, height: box.height }; const room = layout.measure(now, viewport);
    const camera = fpShown ? { ...fp.cameraView(), aspect: viewport.width / Math.max(1, viewport.height) } : null;
    guide.frame(now, { enabled: shell.settings.guides, view: view.view, busy, placing: place.active, pos: fp.body, camera, viewport, avoid: room.avoid, signals, aimedId: fp.target?.id ?? null });
    renderer.sync(s, { poses: game.visitorPoses(), k: game.interpolation() }); renderer.draw(); thumbs.pump();
    // HUD : heure et caisse, liste, repères, noms, objectif
    hud.setStatus({ clock: clockStr(s.t), cashCents: s.cashCents, now, day: s.day, share: evening(s), stopped: game.paused }); hud.setClub(s.clubName);
    // Touche T affichée sur la ligne de l'appel seulement quand elle décroche d'ici (bureau ou 2,5 m du téléphone).
    const phoneKeyLabel = fpShown && game.ringing() && game.canPickUpPhone(fp.eye) ? shell.keyLabel(shell.settings.keys.phone) : null;
    signalsView.update({ signals, camera, viewport, now, phoneKey: phoneKeyLabel, edges: room.edges });
    const objective = overlay.update(s, { eye: fpShown ? fp.body : null, camera, viewport, avoid: room.avoid });
    goal.update(objective, { plan, point: guide.target?.point ?? null });
    if (busy) goal.cut();
    goal.setHidden(Boolean(sheets.kind) || seat.busy);
    hud.effects.frame((p) => renderer.screenOf(p.x, p.z, p.y));
    if (!fpShown) { planView.frame(); const k = shell.keyLabel(shell.settings.keys.plan); if ($('back-key').textContent !== k) $('back-key').textContent = k; }
    who.refresh(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop); opening.start((m) => hud.flash(m, { ms: NOTICE_MS }));
  // Crochets de test : hôtes de développement seulement (e2e du compte sur 127.0.0.1), jamais en production ;
  // ceux de la première personne exigent en plus le mode local (?local=1).
  if (!isDevHost(location.hostname)) return;
  window.__tycoon = { game, renderer };
  if (entry.local) {
    window.__tycoon.fp = createFpHooks({ fp, input, interact: interactAimed, paused: () => game.paused, onLook: lookRouter,
      setView: (v) => { if (view.view !== v) setView('toggle'); },
      screens: () => ({ view: view.view, sheet: sheets.kind, placing: place.active, card: who.open, radial: radial.open, seat: seat.phase, guide: guide.target && { id: guide.target.id, shown: renderer.guide.visible },
        place: place.active ? { x: place.state.x, z: place.state.z, rot: place.state.rot, step: place.step, tone: place.look?.tone ?? null, message: place.look?.message ?? null } : null,
        preview: game.preview ? { stage: game.preview.stage, percent: game.preview.percent, tool: previewCtl.tool, rubbing: previewCtl.rubbing, holding: previewCtl.holding } : null }) });
  }
}
boot();
