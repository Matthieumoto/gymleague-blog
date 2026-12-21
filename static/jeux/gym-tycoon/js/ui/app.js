// Interface de Gym Tycoon : première personne par défaut (fpview.js), vue plan (Tab) avec barre d'état, points d'action,
// pose des machines. Aucune feuille ne s'ouvre seule (décision 6 du plan) : clochette, sonnerie, main levée, indicateurs et
// liste « En attente » appellent le joueur, qui se déplace. On s'assoit au PC (écran du moniteur), on sert depuis l'arrière
// du comptoir, on décroche le téléphone du bureau (E ou T), on répond à une main levée par un choix en cercle (souris
// capturée, temps qui court). La pose lancée depuis le PC se fait en main, en première personne (Tab : vue plan). En mode
// local, ?apercu=drap ajoute le banc sous un drap à retirer puis à essuyer. Toutes les règles restent dans la façade Game.
import { h, clear } from './dom.js';
import { createRenderer } from './render.js';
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
import { Game } from '../game.js';
import { DEFS } from '../data/catalog.js';
import { clockStr, eur } from '../data/config.js';
import { relayoutMessage } from '../sim/relayout.js';
import { bindInput, describeMode, simRuns, MODES } from '../fp/input.js';
import { INITIAL_VIEW, VIEWS, nextView, wantsCursor, cursorAction, escapeTarget } from '../fp/view.js';
import { itemStatus } from '../fp/prompts.js';
import { SOUNDS } from '../fp/audio.js';
import { phoneSpot } from '../fp/layout.js';
import { createSync } from '../../../../jeu/js/sync.js';
import { createAccountApi, newOperationId, loginUrl, registerUrl } from '../../../../jeu/js/account-api.js';
import { enter, unreadableScreen, GAME } from './account.js';

const $ = (id) => document.getElementById(id);
const rid = () => newOperationId();
const ITEM_TIP_MS = 3000;
const NOTICE_MS = 12000;   // avis important au chargement (objets rangés par le nouveau plan du local)
const typing = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
const onControl = () => document.activeElement && document.activeElement !== document.body && document.activeElement.id !== 'stage';

const gate = (title, text, actions = []) => {
  const root = $('gate'); root.hidden = false;
  clear(root).append(h('div', { class: 'card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'gt' }, h('h2', { id: 'gt' }, title), h('p', {}, text), actions.length ? h('div', { class: 'actions' }, actions) : null));
  root.querySelector('a,button')?.focus();
};
const btn = (label, onclick, cls = 'solid') => h('button', { type: 'button', class: cls, onclick }, label);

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
    if (entry.screen === 'login') return gate('Connecte-toi pour jouer', 'Ta partie est enregistrée sur ton compte Gym League : tu la retrouves sur n’importe quel ordinateur.', [h('a', { class: 'solid', href: loginUrl('tycoon') }, 'Se connecter'), h('a', { class: 'quiet', href: registerUrl('tycoon') }, 'Créer un compte')]);
    if (entry.screen === 'closed') return gate('Pas encore ouvert', 'Gym Tycoon est en cours de test et n’est pas encore ouvert à tous. Ta connexion est bien prise en compte.', [h('a', { class: 'quiet', href: 'https://app.gymleague.fr/mes-jeux.php' }, 'Mes jeux')]);
    if (entry.screen) return gate('Impossible de joindre ton compte', 'Le serveur ne répond pas pour l’instant. Ta partie n’est pas perdue.', [btn('Réessayer', () => location.reload())]);
  }
  $('gate').hidden = true;
  run(entry);
}

function run(entry) {
  const game = entry.game; const st = () => game.state;
  const canvas = $('stage'); const tip = $('tip'); const card = $('who');
  const plan = game.plan(); const renderer = createRenderer(canvas, plan);
  let sync = null; let view = INITIAL_VIEW; let focus = null; let selfSync = false;
  let input = null;

  // --- sauvegarde ---
  function halt(info) {
    game.pause('halt');
    gate(info.status === 'conflict' ? 'Partie ouverte ailleurs' : info.status === 'expired' ? 'Session expirée' : 'Enregistrement refusé',
      info.status === 'conflict' ? 'Cette partie est maintenant jouée sur un autre écran. Recharge pour reprendre depuis ton compte : rien n’est écrasé.' : info.status === 'expired' ? 'Reconnecte-toi pour continuer : ta progression est conservée.' : 'Le serveur a refusé cet enregistrement. Recharge la page pour reprendre depuis ton compte.',
      [info.status === 'expired' ? h('a', { class: 'solid', href: loginUrl('tycoon') }, 'Se reconnecter') : btn('Recharger', () => location.reload())]);
  }
  if (!entry.local) {
    sync = createSync({ api: entry.api, game: GAME, accountRef: entry.accountRef, playSession: entry.playSession, revision: entry.revision,
      serialize: () => game.serialize(), hints: () => ({}),
      onStatus: (i) => { $('save').textContent = { saved: 'Enregistré', syncing: 'Enregistrement…', offline: 'Hors ligne : nouvel essai', idle: '' }[i.status] ?? ''; if (['conflict', 'expired', 'missing', 'rejected'].includes(i.status)) halt(i); } });
    game.on((kind) => { if (kind === 'cmd') sync.requestNow(); else if (game.dirty) sync.request(); });
    setInterval(() => sync.request(), 20000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') sync.flushQuick(); });
    window.addEventListener('pagehide', () => sync.flushQuick());
  }
  async function quit() { if (sync) { const ok = await sync.saveAndWait(); if (!ok) return say({ message: 'Enregistrement non confirmé : tu restes dans le jeu.' }); } location.href = 'https://app.gymleague.fr/mes-jeux.php'; }

  // --- première personne : réglages, HUD, son, menu pause ---
  // Reprendre (menu pause) et voile : resume() demande la capture en pause comme sous un voile (un clic seul ne reprend pas en pause).
  const shell = createFpShell({ root: document.body, onResume: () => input.resume(), onStand: () => standUp(),
    menuActions: [{ id: 'plan', label: 'Vue plan (Tab)', onClick: () => setView('toggle') }, { id: 'quit', label: 'Sauvegarder et quitter', onClick: quit }],
    onSaveError: (m) => say({ message: m }) });
  const fp = createFpView({ game, renderer, hud: shell.hud, audio: shell.audio, getSettings: () => shell.settings });
  // Lieux de J1b : siège du PC, choix en cercle d'une main levée, signaux « En attente » et indicateurs en bord d'écran.
  const seat = createSeatControl({ pc: plan.pc, eyeHeight: plan.player.eyeHeight });
  const radial = createRadialControl({ game, hud: shell.hud, onResult: (r) => say(r) });
  const signalsView = createSignalsView({ hud: shell.hud });
  const phoneAt = phoneSpot(plan);
  // Pose en main (D9) et aperçu du drap (D10, mode local).
  const place = createPlaceControl({ game, renderer, hud: shell.hud });
  const previewCtl = createPreviewControl({ preview: game.preview, hud: shell.hud, audio: shell.audio, view: game.preview ? renderer.setPreview(game.preview) : null, say: (m) => say({ message: m }) });
  // Sauvegarde d'avant le plan actuel du local : objets rangés dans le stock au chargement (Game.restore), dits au joueur.
  const relaid = relayoutMessage(game.relayout);
  if (relaid) shell.hud.flash(relaid, { ms: NOTICE_MS });

  // --- barre d'état (vue plan) ---
  const speedBtns = ['normal', 'fast', 'calm'].map((s) => h('button', { type: 'button', class: 'chip', 'data-speed': s, onclick: () => game.setSpeed(s) }, { normal: '×1', fast: '×2', calm: 'Calme' }[s]));
  $('speeds').append(...speedBtns);
  $('quit').onclick = quit;

  function toast(text) { const t = $('toast'); t.textContent = text; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 4200); }
  // Message d'une commande : bref message du HUD en première personne, bandeau en vue plan.
  function say(r) { if (r?.message) { if (view.view === VIEWS.FP) shell.hud.flash(r.message); else toast(r.message); } return r; }

  // Une feuille du PC fermée de l'intérieur (jour suivant, pose) fait aussi se lever le joueur.
  const sheets = createSheets({ game, root: $('sheet'), say, rid, startPlacing: (p) => startPlacing(p), onChange: () => { if (seat.seated && sheets.kind !== 'pc') standUp(); syncCursor(); } });
  $('pc').onclick = () => sheets.open('pc');

  // --- écrans et souris : tout écran ouvert libère la souris ; Échap ferme celui du dessus ---
  // Assis au PC (et pendant le glissement de la caméra), la souris est libre comme sous une feuille.
  // Pose en main : la souris reste capturée en première personne ; seule la pose en vue plan demande le curseur.
  const screens = () => ({ view: view.view, placing: place.active && view.view === VIEWS.PLAN, sheet: sheets.kind ?? (seat.busy ? 'seat' : null), sheetClosable: sheets.closable, card: Boolean(focus) });
  function syncCursor() {
    if (!input) return;
    const act = cursorAction(input.state.sheetOpen, wantsCursor(screens()));
    if (act) { selfSync = true; input[act](); selfSync = false; }
  }
  function closeTop() {
    if (seat.busy) { standUp(); return; }
    const t = escapeTarget(screens());
    if (t === 'placing') stopPlacing(); else if (t === 'sheet') sheets.close(); else if (t === 'card') hideWho(); else if (t === 'plan') setView('toggle');
  }
  function setView(type) {
    const next = nextView(view, type); if (next === view) return;
    const changed = next.view !== view.view; view = next;
    if (changed) { renderer.setView(view.view); document.body.classList.toggle('fp', view.view === VIEWS.FP); shell.hud.setPlanView(view.view === VIEWS.PLAN); tip.hidden = true; if (view.view === VIEWS.FP) $('toast').hidden = true; renderer.resize(); }
    syncCursor();
  }
  // Le temps ne court que si le joueur est aux commandes (simRuns) : jamais sous un voile ni dans le menu pause.
  const followInput = (s) => { if (simRuns(s)) game.resume('fp-pause'); else game.pause('fp-pause'); };
  function onInputChange(v, s, prev) {
    shell.hud.show(v);
    // Souris libérée (Échap, autre fenêtre) pendant le cercle ou la pose en main : l'écran s'annule et le voile « Clique pour
    // reprendre » s'affiche (fp/input.js : perte de capture pendant un écran modal), pas le menu pause.
    if (s.mode !== MODES.PLAY && radial.open) radial.cancel();
    if (prev.mode === MODES.PLAY && s.mode !== MODES.PLAY && place.active && view.view === VIEWS.FP) stopPlacing();
    followInput(s);
    if (!selfSync && prev.sheetOpen && !s.sheetOpen) { closeTop(); syncCursor(); }
  }

  // --- interaction en visant (E ou clic gauche) : une commande par appui ---
  function showItemTip(id) {
    const it = st().items.find((i) => i.id === id); const status = itemStatus(it); if (!status) return;
    clear(tip).append(h('strong', {}, DEFS[it.def].name), h('small', {}, h('span', { class: `dot ${status.tone}` }), status.text));
    const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${r.width / 2 + 24}px, ${r.height / 2 + 24}px)`; tip.hidden = false;
    clearTimeout(showItemTip.t); showItemTip.t = setTimeout(() => { tip.hidden = true; }, ITEM_TIP_MS);
  }
  // --- PC (D6) : s'asseoir, l'écran du moniteur montre les onglets ; Échap ou « Se lever » ramène la caméra ---
  function sitAtPc() {
    if (view.view !== VIEWS.FP) { sheets.open('pc'); return; }
    const r = canvas.getBoundingClientRect();
    if (seat.sit(fp.body, { fov: shell.settings.fov, aspect: r.width / Math.max(1, r.height) })) syncCursor();
  }
  function onSeat(event) {
    if (event === 'seated') { sheets.open('pc', { into: shell.hud.monitorScreen }); shell.hud.setMonitor({ open: true, title: 'PC du bureau' }); }
    else if (event === 'stood') syncCursor();
  }
  function standUp() {
    if (!seat.busy) return;
    const mounted = sheets.kind === 'pc' && sheets.mounted;
    seat.stand(); shell.hud.setMonitor(null);
    if (mounted) sheets.close(); else syncCursor();
  }
  // --- téléphone (D5) : E en le visant, ou T depuis le bureau ou à 2,5 m ; ailleurs, l'indicateur de l'appel clignote ---
  function pickUp() { shell.audio.play(SOUNDS.PHONE_PICKUP, { at: phoneAt }); sheets.open('call'); }
  function phoneKey() {
    const r = game.pickUpPhone(fp.eye);
    if (r.open === 'call') { pickUp(); return r; }
    if (r.code === 'not_here') signalsView.nudge('call', performance.now());
    return say(r);
  }
  const OPEN = {
    pc: () => sitAtPc(),
    counter: () => (game.atCounter().length ? sheets.open('counter') : say({ message: 'Personne n’attend au comptoir.' })),
    call: () => pickUp(),
    // Main levée (D7) : choix en cercle sans libérer la souris ; en vue plan, la feuille de secours.
    decision: (r) => { if (view.view === VIEWS.FP) radial.start(r.id); else sheets.open('decision', { visitId: r.id }); },
    item: (r) => showItemTip(r.id),
    person: (r) => { focus = r.id; showWho(); },
    // Banc d'aperçu (D10) : maintenir E retire le drap, maintenir le clic (ou E) l'essuie au chiffon.
    preview: (r, action) => previewCtl.begin(action, r.stage),
  };
  // action : 'interact' (E) ou 'use' (clic gauche), pour les gestes maintenus.
  function interactAimed(action = 'interact') {
    const r = fp.interact(); if (!r) return null;
    shell.audio.play(SOUNDS.CLICK);
    if (r.result.open) OPEN[r.result.open]?.(r.result, action); else say(r.result);
    return r;
  }
  // Souris : le cercle ouvert la prend (choix du secteur), assis au PC elle ne tourne pas la tête.
  const lookRouter = (dx, dy) => { if (radial.open) radial.move(dx, dy); else if (!seat.busy) fp.look(dx, dy); };
  // Écran modal sans curseur (souris capturée) : choix en cercle, pose en main.
  const isModal = () => radial.open || (place.active && view.view === VIEWS.FP);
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
    place.key(act); if (act === 'snap') showMagnet();
    return true;
  }
  input = bindInput({ target: canvas, getSettings: () => shell.settings, onChange: onInputChange, onAction, onLook: lookRouter,
    onLockError: (m) => shell.hud.flash(m), onKeySeen: shell.onKeySeen, onGesture: () => shell.audio.unlock(), captureKey: (e) => placeKey(e) || radial.key(e.code), isModal });
  shell.hud.show(describeMode(input.state)); followInput(input.state); document.body.classList.add('fp');

  // --- pose en main (D9), lancée depuis le PC : première personne par défaut, Tab garde la pose en vue plan ---
  // Le bouton « Placer » est un clic de l'utilisateur : la souris y est recapturée et la machine suit le réticule.
  function startPlacing(p) {
    if (seat.busy) { seat.reset(); shell.hud.setMonitor(null); }
    place.start(p); game.pause('place'); showMagnet(); syncCursor();
    if (view.view === VIEWS.FP) input.click();
  }
  function stopPlacing() { place.cancel(); $('place-bar').hidden = true; game.resume('place'); syncCursor(); }
  // Clic de pose : Game.place (validatePlacement) ; la fabrication bleue joue dans le rendu. Refus : message, la pose continue.
  function commitPlace() {
    const r = place.commit(fp.body); say(r);
    if (r.ok) { shell.audio.play(SOUNDS.CLICK); $('place-bar').hidden = true; game.resume('place'); syncCursor(); }
    return r;
  }
  // Fin de pose dans un clic : retour en première personne avec la souris capturée (geste de l'utilisateur).
  const backToPlay = () => { if (view.view === VIEWS.FP) input.click(); };
  $('place-rot').onclick = () => place.key('rotate');
  // Aimant : pas de 50 cm (alignement net) ou de 25 cm (placement fin), gardé d'une pose à l'autre.
  let gridOn = false;
  const magnet = $('place-snap');
  function showMagnet() { const fine = place.step !== 0.5; magnet.textContent = fine ? 'Aimant : 25 cm' : 'Aimant : 50 cm'; magnet.setAttribute('aria-pressed', String(!fine)); renderer.setGrid(gridOn, place.step); }
  magnet.onclick = () => { place.key('snap'); showMagnet(); }; showMagnet();
  $('view-left').onclick = () => renderer.rotate(-1); $('view-right').onclick = () => renderer.rotate(1);
  $('view-in').onclick = () => renderer.zoom(0.85); $('view-out').onclick = () => renderer.zoom(1 / 0.85);
  $('view-grid').onclick = () => { gridOn = !gridOn; $('view-grid').setAttribute('aria-pressed', String(gridOn)); renderer.setGrid(gridOn, place.step); };
  $('place-cancel').onclick = () => { stopPlacing(); backToPlay(); };
  canvas.addEventListener('pointermove', (e) => {
    if (view.view !== VIEWS.PLAN) return;
    if (!place.active) {
      const hit = renderer.pickItem(e.clientX, e.clientY); const it = hit && st().items.find((i) => i.id === hit.id);
      if (!it || it.stored) { tip.hidden = true; return; }
      const status = itemStatus(it);
      clear(tip).append(h('strong', {}, DEFS[it.def].name), h('small', {}, h('span', { class: `dot ${status.tone}` }), status.text));
      const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(e.clientX - r.left + 16, r.width - 250)}px, ${Math.max(8, e.clientY - r.top - 12)}px)`; tip.hidden = false;
      return;
    }
    tip.hidden = true; const p = renderer.floorPoint(e.clientX, e.clientY, place.step); if (p) place.moveTo(p);
  });
  canvas.addEventListener('pointerleave', () => { if (view.view === VIEWS.PLAN) tip.hidden = true; });
  canvas.addEventListener('wheel', (e) => { if (view.view !== VIEWS.PLAN) return; e.preventDefault(); renderer.zoom(e.deltaY > 0 ? 1.08 : 1 / 1.08); }, { passive: false });
  // Fiche d'un client : clic sur sa silhouette (vue plan) ou E en le visant (première personne).
  const STATE_LABEL = { entering: 'entre dans la salle', counter_wait: 'attend au comptoir', counter_return: 'revient au comptoir', to_locker: 'va aux casiers', dressing: 'se change', to_locker_back: 'repasse aux casiers', choose: 'choisit sa prochaine machine', to_station: 'va vers une machine', queued: 'attend une machine', use: 's’entraîne', wait_decision: 'attend ta décision', leaving: 's’en va' };
  function hideWho() { focus = null; card.hidden = true; syncCursor(); }
  function showWho() {
    const s = st(); const v = focus && s.visitors[focus];
    if (!v || v.state === 'gone') { if (focus || !card.hidden) hideWho(); return; }
    const p = s.people[v.personId]; const ths = (p.thoughts ?? []).slice(-3).reverse();
    clear(card); card.append(
      h('div', { class: 'who-head' }, h('strong', {}, p.name), h('button', { type: 'button', class: 'x', 'aria-label': 'Fermer', onclick: () => { hideWho(); backToPlay(); } }, '×')),
      h('p', { class: 'muted' }, `${p.name} ${STATE_LABEL[v.state] ?? '…'}.`),
      ths.length ? h('ul', { class: 'who-th' }, ths.map((t) => h('li', {}, `« ${t.text} »`))) : h('p', { class: 'muted' }, 'Pas encore d’avis.'),
    ); card.hidden = false; syncCursor();
  }
  canvas.addEventListener('click', (e) => {
    if (view.view !== VIEWS.PLAN) return;
    if (!place.active) {
      const id = renderer.pick(e.clientX, e.clientY);
      if (id && game.decisionView(id)) { sheets.open('decision', { visitId: id }); return; }   // secours accessible de la main levée
      focus = id; showWho(); return;
    } const p = renderer.floorPoint(e.clientX, e.clientY, place.step); if (p) place.moveTo(p);
    commitPlace();
  });
  document.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const free = input.state.mode === MODES.MENU || (input.state.mode === MODES.CURSOR && !sheets.kind && !focus);
    if (e.code === shell.settings.keys.plan && free && !onControl()) {
      // Tab pendant une pose en vue plan : retour à la pose en main, souris recapturée (touche = geste de l'utilisateur).
      e.preventDefault(); setView('toggle'); if (place.active && view.view === VIEWS.FP) input.click(); return;
    }
    if (view.view !== VIEWS.PLAN) return;
    const act = place.keyAction(e.code, e.key);
    if (act === 'rotate') place.key('rotate');
    if (act === 'cancel' && e.code === 'Backspace' && place.active) stopPlacing();   // Échap passe par closeTop
    if (e.key === 'q' || e.key === 'Q') renderer.rotate(-1);
    if (e.key === 'e' || e.key === 'E') renderer.rotate(1);
    if (e.key === 'g' || e.key === 'G') $('view-grid').click();
    if (act === 'snap') magnet.click();
  });

  // Fantôme et consigne de la pose (après le corps : la visée part de l'œil de cette image).
  const PLAN_HINT = 'Clique dans la salle pour poser. R pivote, Tab : en main, Échap annule.';
  function framePlacing(fpShown) {
    const bar = $('place-bar'); const showBar = place.active && !fpShown;
    if (bar.hidden === showBar) bar.hidden = !showBar;
    if (!place.active) return;
    const b = fp.body;
    const look = place.frame(fpShown ? { view: 'fp', eye: fp.eye, yaw: b.yaw, pitch: b.pitch, player: b } : { view: 'plan', player: b });
    const msg = look ? (look.ok ? 'Clique pour poser ici. R pivote, Tab : en main.' : look.message) : PLAN_HINT;
    if (!fpShown && $('place-msg').textContent !== msg) $('place-msg').textContent = msg;
  }

  // --- boucle ---
  const overlay = createOverlay({ game, renderer, hotsEl: $('hots'), namesEl: $('names'), onAction: (id) => say(game.interact(id)) });
  new ResizeObserver(() => renderer.resize()).observe($('stage-wrap')); renderer.resize();
  let last = performance.now();
  function loop(now) {
    const dt = (now - last) / 1000; last = now;
    game.advance(dt);
    const s = st(); const fpShown = view.view === VIEWS.FP;
    // Aucune feuille ne s'ouvre seule (D1) ; une feuille devenue sans objet se ferme.
    if (sheets.kind === 'counter' && !game.atCounter().length) sheets.close();
    if (sheets.kind === 'decision' && sheets.visitId && !game.decisionView(sheets.visitId)) sheets.close();
    onSeat(seat.tick(dt));
    radial.sync();
    const signals = game.signals();
    const playing = fpShown && input.state.mode === MODES.PLAY && !radial.open;
    fp.frame(dt, { actions: input.actions, playing, visible: fpShown, quiet: !simRuns(input.state), camera: seat.camera(), signals, aim: !place.active });
    framePlacing(fpShown);
    previewCtl.tick(dt, playing ? { aimedId: fp.target?.id ?? null, uv: renderer.previewHit() } : {});
    renderer.sync(s, { poses: game.visitorPoses(), k: game.interpolation() }); renderer.draw();
    // barre d'état et HUD
    $('club').textContent = s.clubName; $('day').textContent = `J${s.day}`; $('clock').textContent = clockStr(s.t); $('cash').textContent = eur(s.cashCents);
    shell.hud.setStatus({ clock: `J${s.day} · ${clockStr(s.t)}`, cash: eur(s.cashCents) });
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(game.speed === b.dataset.speed));
    const box = canvas.getBoundingClientRect(); const viewport = { width: box.width, height: box.height };
    const camera = fpShown ? { ...fp.cameraView(), aspect: viewport.width / Math.max(1, viewport.height) } : null;
    // Touche T affichée sur la ligne de l'appel seulement quand elle décroche d'ici (bureau ou 2,5 m du téléphone).
    const phoneKeyLabel = fpShown && game.ringing() && game.canPickUpPhone(fp.eye) ? shell.keyLabel(shell.settings.keys.phone) : null;
    signalsView.update({ signals, camera, viewport, now, phoneKey: phoneKeyLabel });
    const o = overlay.update(s, { eye: fpShown ? fp.body : null, camera, viewport });
    const objText = o ? `${o.title} · ${o.index}/${o.count} — ${o.text}` : 'Journée libre : accueille, équipe, fidélise.';
    if ($('objective').textContent !== objText) $('objective').textContent = objText;
    if (focus && (now - (showWho.at ?? 0)) > 500) { showWho.at = now; showWho(); }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  // Crochets de test : hôtes de développement seulement (e2e du compte sur 127.0.0.1), jamais en production ;
  // ceux de la première personne exigent en plus le mode local (?local=1).
  if (!isDevHost(location.hostname)) return;
  window.__tycoon = { game, renderer };
  if (entry.local) {
    window.__tycoon.fp = createFpHooks({ fp, input, interact: interactAimed, paused: () => game.paused, onLook: lookRouter,
      setView: (v) => { if (view.view !== v) setView('toggle'); },
      screens: () => ({ view: view.view, sheet: sheets.kind, placing: place.active, card: Boolean(focus), radial: radial.open, seat: seat.phase,
        place: place.active ? { x: place.state.x, z: place.state.z, rot: place.state.rot, step: place.step, tone: place.look?.tone ?? null, message: place.look?.message ?? null } : null,
        preview: game.preview ? { stage: game.preview.stage, percent: game.preview.percent, tool: previewCtl.tool, rubbing: previewCtl.rubbing, holding: previewCtl.holding } : null }) });
  }
}
boot();
