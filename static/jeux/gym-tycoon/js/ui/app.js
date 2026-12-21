// Interface de Gym Tycoon : première personne par défaut (fpview.js), vue plan (Tab) avec barre d'état, points d'action,
// pose des machines ; comptoir, téléphone et PC en feuilles (sheets.js). Toutes les règles restent dans la façade Game.
import { h, clear } from './dom.js';
import { createRenderer } from './render.js';
import { createSheets } from './sheets.js';
import { createOverlay } from './overlay.js';
import { createFpView } from './fpview.js';
import { createFpShell } from './fpshell.js';
import { createFpHooks, isDevHost } from './fphooks.js';
import { Game } from '../game.js';
import { DEFS } from '../data/catalog.js';
import { clockStr, eur } from '../data/config.js';
import { validatePlacement } from '../sim/geometry.js';
import { relayoutMessage } from '../sim/relayout.js';
import { bindInput, describeMode, simRuns, MODES } from '../fp/input.js';
import { INITIAL_VIEW, VIEWS, nextView, wantsCursor, cursorAction, escapeTarget } from '../fp/view.js';
import { itemStatus } from '../fp/prompts.js';
import { SOUNDS } from '../fp/audio.js';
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
  const local = isDevHost(location.hostname) && new URLSearchParams(location.search).has('local');
  let entry;
  if (local) entry = { game: Game.fresh({ dev: true }), api: null, local: true };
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
  const renderer = createRenderer(canvas, game.plan());
  let placing = null; let sync = null; let view = INITIAL_VIEW; let focus = null; let selfSync = false;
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
  const shell = createFpShell({ root: document.body, onResume: () => input.resume(),
    menuActions: [{ id: 'plan', label: 'Vue plan (Tab)', onClick: () => setView('toggle') }, { id: 'quit', label: 'Sauvegarder et quitter', onClick: quit }],
    onSaveError: (m) => say({ message: m }) });
  const fp = createFpView({ game, renderer, hud: shell.hud, audio: shell.audio, getSettings: () => shell.settings });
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

  const sheets = createSheets({ game, root: $('sheet'), say, rid, startPlacing: (p) => startPlacing(p), onChange: () => syncCursor() });
  $('pc').onclick = () => sheets.open('pc');

  // --- écrans et souris : tout écran ouvert libère la souris ; Échap ferme celui du dessus ---
  const screens = () => ({ view: view.view, placing: Boolean(placing), sheet: sheets.kind, sheetClosable: sheets.closable, card: Boolean(focus) });
  function syncCursor() {
    if (!input) return;
    const act = cursorAction(input.state.sheetOpen, wantsCursor(screens()));
    if (act) { selfSync = true; input[act](); selfSync = false; }
  }
  function closeTop() {
    const t = escapeTarget(screens());
    if (t === 'placing') stopPlacing(); else if (t === 'sheet') sheets.close(); else if (t === 'card') hideWho(); else if (t === 'plan') setView('toggle');
  }
  function setView(type) {
    const next = nextView(view, type); if (next === view) return;
    const changed = next.view !== view.view; view = next;
    if (changed) { renderer.setView(view.view); document.body.classList.toggle('fp', view.view === VIEWS.FP); tip.hidden = true; renderer.resize(); }
    syncCursor();
  }
  // Le temps ne court que si le joueur est aux commandes (simRuns) : jamais sous un voile ni dans le menu pause.
  const followInput = (s) => { if (simRuns(s)) game.resume('fp-pause'); else game.pause('fp-pause'); };
  function onInputChange(v, s, prev) {
    shell.hud.show(v);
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
  const OPEN = {
    pc: () => sheets.open('pc'),
    counter: () => (game.atCounter().length ? sheets.open('counter') : say({ message: 'Personne n’attend au comptoir.' })),
    item: (r) => showItemTip(r.id),
    person: (r) => { focus = r.id; showWho(); },
  };
  function interactAimed() {
    const r = fp.interact(); if (!r) return null;
    shell.audio.play(SOUNDS.CLICK);
    if (r.result.open) OPEN[r.result.open]?.(r.result); else say(r.result);
    return r;
  }
  input = bindInput({ target: canvas, getSettings: () => shell.settings, onChange: onInputChange,
    onLook: (dx, dy) => fp.look(dx, dy), onLockError: (m) => shell.hud.flash(m), onKeySeen: shell.onKeySeen, onGesture: () => shell.audio.unlock(),
    onAction: (action, phase) => { if (action === 'plan') setView('toggle'); else if (phase === 'start') interactAimed(); } });
  shell.hud.show(describeMode(input.state)); followInput(input.state); document.body.classList.add('fp');

  // --- pose (vue plan, lancée depuis le PC) ---
  function startPlacing(p) { placing = { ...p, rot: p.rot ?? 0, x: 6, z: 5, ok: false }; $('place-bar').hidden = false; $('place-msg').textContent = 'Clique dans la salle pour poser. R pour pivoter, Échap pour annuler.'; game.pause('place'); setView('placeStart'); }
  function stopPlacing() { placing = null; $('place-bar').hidden = true; renderer.setGhost(null); game.resume('place'); setView('placeEnd'); }
  // Fin de pose dans un clic : retour en première personne avec la souris capturée (geste de l'utilisateur).
  const backToPlay = () => { if (view.view === VIEWS.FP) input.click(); };
  $('place-rot').onclick = () => { if (placing) placing.rot = (placing.rot + 1) % 4; };
  // Aimant : pas de 50 cm (alignement net) ou de 25 cm (placement fin).
  let snapStep = 0.5; let gridOn = false;
  const magnet = $('place-snap');
  const showMagnet = () => { magnet.textContent = snapStep === 0.5 ? 'Aimant : 50 cm' : 'Aimant : 25 cm'; magnet.setAttribute('aria-pressed', String(snapStep === 0.5)); renderer.setGrid(gridOn, snapStep); };
  magnet.onclick = () => { snapStep = snapStep === 0.5 ? 0.25 : 0.5; showMagnet(); }; showMagnet();
  $('view-left').onclick = () => renderer.rotate(-1); $('view-right').onclick = () => renderer.rotate(1);
  $('view-in').onclick = () => renderer.zoom(0.85); $('view-out').onclick = () => renderer.zoom(1 / 0.85);
  $('view-grid').onclick = () => { gridOn = !gridOn; $('view-grid').setAttribute('aria-pressed', String(gridOn)); renderer.setGrid(gridOn, snapStep); };
  $('place-cancel').onclick = () => { stopPlacing(); backToPlay(); };
  canvas.addEventListener('pointermove', (e) => {
    if (view.view !== VIEWS.PLAN) return;
    if (!placing) {
      const hit = renderer.pickItem(e.clientX, e.clientY); const it = hit && st().items.find((i) => i.id === hit.id);
      if (!it || it.stored) { tip.hidden = true; return; }
      const status = itemStatus(it);
      clear(tip).append(h('strong', {}, DEFS[it.def].name), h('small', {}, h('span', { class: `dot ${status.tone}` }), status.text));
      const r = canvas.getBoundingClientRect(); tip.style.transform = `translate(${Math.min(e.clientX - r.left + 16, r.width - 250)}px, ${Math.max(8, e.clientY - r.top - 12)}px)`; tip.hidden = false;
      return;
    }
    tip.hidden = true; const p = renderer.floorPoint(e.clientX, e.clientY, snapStep); if (p) { placing.x = p.x; placing.z = p.z; }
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
    if (!placing) { focus = renderer.pick(e.clientX, e.clientY); showWho(); return; } const p = renderer.floorPoint(e.clientX, e.clientY, snapStep); if (p) { placing.x = p.x; placing.z = p.z; }
    const r = game.place({ uid: placing.uid, itemId: placing.itemId, x: placing.x, z: placing.z, rot: placing.rot, player: fp.body }); say(r);
    if (r.ok) { stopPlacing(); backToPlay(); }
  });
  document.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    const free = input.state.mode === MODES.MENU || (input.state.mode === MODES.CURSOR && !sheets.kind && !placing && !focus);
    if (e.code === shell.settings.keys.plan && free && !onControl()) { e.preventDefault(); setView('toggle'); return; }
    if (view.view !== VIEWS.PLAN) return;
    if ((e.key === 'r' || e.key === 'R') && placing) placing.rot = (placing.rot + 1) % 4;
    if (e.key === 'q' || e.key === 'Q') renderer.rotate(-1);
    if (e.key === 'e' || e.key === 'E') renderer.rotate(1);
    if (e.key === 'g' || e.key === 'G') $('view-grid').click();
    if ((e.key === 'm' || e.key === 'M') && placing) magnet.click();
  });

  // --- boucle ---
  const overlay = createOverlay({ game, renderer, hotsEl: $('hots'), namesEl: $('names'), onAction: (id) => say(game.interact(id)) });
  new ResizeObserver(() => renderer.resize()).observe($('stage-wrap')); renderer.resize();
  let last = performance.now();
  function loop(now) {
    const dt = (now - last) / 1000; last = now;
    game.advance(dt);
    const s = st(); const fpShown = view.view === VIEWS.FP;
    // ouverture automatique des feuilles de décision (J1b en fera des lieux) ; jamais par-dessus le menu pause
    if (!sheets.kind && !placing && input.state.mode !== MODES.PAUSE) {
      if (game.ringing()) sheets.open('call'); else if (game.waitingDecision()) sheets.open('decision'); else if (game.atCounter().length) sheets.open('counter');
    }
    if (sheets.kind === 'counter' && !game.atCounter().length) sheets.close();
    if (placing) { const c = validatePlacement(s, placing.def, placing.x, placing.z, placing.rot, placing.itemId ?? null, { player: fp.body }); placing.ok = c.ok; $('place-msg').textContent = c.ok ? 'Clique pour poser ici. R pour pivoter.' : c.message; renderer.setGhost(placing.def, placing.x, placing.z, placing.rot, c.ok); }
    fp.frame(dt, { actions: input.actions, playing: fpShown && input.state.mode === MODES.PLAY, visible: fpShown, quiet: !simRuns(input.state) });
    renderer.sync(s, { poses: game.visitorPoses(), k: game.interpolation() }); renderer.draw();
    // barre d'état et HUD
    $('club').textContent = s.clubName; $('day').textContent = `J${s.day}`; $('clock').textContent = clockStr(s.t); $('cash').textContent = eur(s.cashCents);
    shell.hud.setStatus({ clock: `J${s.day} · ${clockStr(s.t)}`, cash: eur(s.cashCents) });
    for (const b of speedBtns) b.setAttribute('aria-pressed', String(game.speed === b.dataset.speed));
    const o = overlay.update(s, { eye: fpShown ? fp.body : null });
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
  if (entry.local) window.__tycoon.fp = createFpHooks({ fp, input, interact: interactAimed, screens: () => ({ view: view.view, sheet: sheets.kind, placing: Boolean(placing), card: Boolean(focus) }), paused: () => game.paused });
}
boot();
