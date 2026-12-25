// Point d'entrée : relie contrôleur, scène 3D, sons, interface et sauvegarde.
import { hussArrayBuffer } from './huss-data.js';
import {
  AUTOSAVE_MS, OFFLINE_MIN_ANNOUNCE_SECONDS, PUSH_DURATION_MS, AUTO_HUSS_VOLUME, GEAR_ORDER,
} from './config.js';
import { createInitialState, barWeight, muscleBuild, gearFlags, withMuted, kgPerSecond } from './economy.js';
import { unlockedOutfitIds, newlyUnlockedOutfits } from './outfits.js';
import { rankFor } from './ranks.js';
import { serialize } from './save.js';
import { createAccountApi, newOperationId } from './account-api.js?v=2'; // v=2 : apporte api.board, jamais une copie en cache d'avant
import { createGate } from './account-ui.js';
import { enterGame, stateFromServer, deviceLabel, GAME } from './enter.js';
import { createSync } from './sync.js';
import { statusLabel } from './boot-flow.js';
import { startPush, sampleMotion } from './kinematics.js';
import { createScene, MOUTH } from './scene.js';
import {
  createWords, wordForRep, wordSize, wordStyle,
} from './words.js';
import { createNumbers } from './numbers.js';
import { createBrowserAudio } from './audio.js';
import { createSynth } from './synth.js';
import { createHud } from './hud.js';
import { createBanners } from './banners.js';
import { createClaimFx } from './claim-fx.js';
import { createBurst } from './burst.js';
import { calendarView } from './calendar.js';
import { safeStorage } from './storage.js';
import { createController } from './controller.js';
import { createEventRouter } from './ui-events.js';
import { bindUi } from './bind-ui.js';
import { openAwayDialog } from './dialog-flow.js';
import { createAds, MONETIZATION, fetchEntitlements, shopConfigured } from './monetization.js';
import { offerAwayBonus } from './away.js';
import { createBreakReminder } from './pause.js';
import { rewardLabel } from './rewards.js';
import { formatKg, formatMult, formatTrophies } from './format.js';
import { trophyBonus } from './rebirth.js';
import { CHAPTERS } from './story.js';
import { initDashboard } from './classement-ui.js'; // dashboard-*.js ne servent plus qu'aux main.js encore en cache

const COACH_CHEER_MS = 380;
const REDUCED_AMPLITUDE = 0.3;
const RENDER_EVERY_MS = 150;
const MAX_DT_S = 0.5;
const THROTTLED_GAP_S = 3;
const GOLDEN_BOUNDS = Object.freeze({ x: [15, 85], y: [24, 68] });
const doc = document;
const storage = safeStorage();
const audio = createBrowserAudio(hussArrayBuffer);
const synth = createSynth({ getContext: () => audio.context, isMuted: () => audio.muted });
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const isReduced = () => reducedQuery.matches;

// Compte d'abord : le contrôleur, les minuteries et la première sauvegarde n'existent qu'après l'accusé du serveur.
const api = createAccountApi();
const gate = createGate(doc);
const entry = await enterGame({ doc, storage, api, gate });
const loaded = { state: entry.state, status: 'ok', offline: entry.gain };
const ctrl = createController({ state: loaded.state });
ctrl.setPlayerId(randomId());
const scene = createScene(doc.getElementById('scene'));
const words = createWords(scene.fx, isReduced);
const numbers = createNumbers(scene.fx, isReduced);
const banners = createBanners(doc);
const ads = createAds({ config: MONETIZATION });
const route = createEventRouter({ banners, scene, synth });
const breaker = createBreakReminder({ startMs: Date.now() });
const claimFx = createClaimFx(doc);
const hud = createHud(doc, { onBuy: purchase, onClaim: claim, onPerk: buyPerk });
const burst = createBurst(doc, { ping: (rate) => synth.play('tick', rate), reduced: isReduced });
const goldenEl = doc.getElementById('golden');

let anim = null;
let lastFrame = performance.now();
let lastRender = 0;
let cheerAt = -1e9;
let lastRank = rankFor(ctrl.state.totalKg).index;
let knownOutfits = new Set(unlockedOutfitIds(ctrl.state)); // tenues déjà connues : pas d'annonce au chargement
let lastTier = -1;
let viewSig = '';
let hiddenAt = 0;
let ui = null;

function randomId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const mouth = () => scene.mouth?.() ?? MOUTH;
const syncEl = doc.getElementById('sync-status');
let sync = null;
function onSyncStatus(info) {
  if (syncEl) { syncEl.textContent = statusLabel(info); syncEl.dataset.state = info.status; }
  if (info.status === 'conflict' || info.status === 'expired' || info.status === 'missing' || info.status === 'rejected') handleHalt(info);
}
function makeSync(e) {
  return createSync({ api, game: GAME, accountRef: e.accountRef, playSession: e.playSession, revision: e.revision,
    serialize: (t) => serialize(ctrl.state, t), hints: () => ({ kgPerSecond: kgPerSecond(ctrl.state) }), onStatus: onSyncStatus });
}
const save = () => sync?.request();
const saveNow = () => sync?.requestNow();
let haltBusy = false;

// Écriture refusée ou bail perdu : le jeu se met en pause derrière un écran explicite, rien n'est écrasé.
async function handleHalt(info) {
  if (haltBusy) return;
  haltBusy = true;
  ctrl.pause?.();
  try {
    if (info.status === 'conflict') {
      await gate.conflict(info.code);
      const fresh = await enterGame({ doc, storage, api, gate });
      adopt(fresh);
    } else if (info.status === 'expired') {
      for (;;) {
        await gate.expired();
        const s = await api.session();
        if (s.error) { await gate.retry('session'); continue; }
        if (!s.authenticated) continue;
        if (s.accountRef !== sync.accountRef) { await gate.wrongAccount(); location.reload(); return; }
        gate.hide();
        sync = makeSync({ accountRef: sync.accountRef, playSession: entry.playSession, revision: sync.revision });
        sync.requestNow();
        break;
      }
    } else {
      await gate.notice(info.status === 'missing' ? 'Partie introuvable' : 'Enregistrement refusé',
        info.status === 'missing' ? 'La partie a été réinitialisée ou supprimée depuis un autre écran.' : 'Le serveur a refusé cet enregistrement. Recharge la page pour reprendre depuis ton compte.');
      location.reload();
    }
  } finally { haltBusy = false; ctrl.resume?.(); }
}

// Nouvel état du compte (reprise sur cet appareil, réinitialisation) : on remplace tout, jamais de fusion.
function adopt(e) {
  entry.playSession = e.playSession;
  ctrl.replaceState(e.state);
  ctrl.setPlayerId(e.state.playerId || randomId());
  lastRank = rankFor(e.state.totalKg).index; lastTier = -1; anim = null; viewSig = ''; lastRender = 0;
  knownOutfits = new Set(unlockedOutfitIds(e.state));
  hideGolden();
  sync?.halt();
  sync = makeSync(e);
  if (e.gain && e.gain.seconds >= OFFLINE_MIN_ANNOUNCE_SECONDS) showAway(e.gain);
}

function checkRank() {
  const rank = rankFor(ctrl.state.totalKg);
  if (rank.index > lastRank) { banners.toast(`Nouveau rang : ${rank.name}`); synth.play('arpeggio'); }
  lastRank = rank.index;
}

// Nouvelle tenue débloquée : toast placé après le message en cours (histoire du chapitre, nouveau rang), jamais par-dessus.
function checkOutfits() {
  const fresh = newlyUnlockedOutfits(knownOutfits, ctrl.state);
  if (fresh.length === 0) return;
  fresh.forEach((o) => knownOutfits.add(o.id));
  const names = fresh.map((o) => `${o.name} (production ×${o.mult})`).join(', ');
  banners.toastLater(fresh.length > 1 ? `Nouvelles tenues : ${names}` : `Nouvelle tenue : ${names}`);
  synth.play('sparkle');
}

function checkProgress() { checkRank(); checkOutfits(); }

// Léger décalage aléatoire autour de la bouche : les mots rapides ne se superposent plus exactement.
const WORD_JITTER_PX = 36;
function emitWord(now, label, size, style) {
  const m = mouth();
  const origin = { ...m, x: m.x + (Math.random() - 0.5) * 2 * WORD_JITTER_PX };
  words.spawn(origin, label, size, now, Math.random() < 0.5 ? 1 : -1, style);
}

function rep() {
  const now = performance.now();
  const result = ctrl.rep(now);
  const weight = barWeight(ctrl.state);
  anim = startPush(anim, now);
  const style = wordStyle(result.tierIndex, result.crit);
  emitWord(now, wordForRep({ weight, crit: result.crit, tierIndex: result.tierIndex }), Math.round(wordSize(weight) * style.scale), style);
  numbers.spawn(mouth(), result.gain, result.ratio, result.crit, now, (Math.random() - 0.5) * 120);
  audio.play(1, result.crit ? 1.25 : 1);
  scene.onRep?.();
  if (result.crit) scene.celebrate?.('crit');
  if (result.tierIndex > lastTier && result.tierIndex >= 1) scene.celebrate?.('combo', Math.min(1, result.combo));
  lastTier = result.tierIndex;
  route(result.events);
  checkProgress();
}

function purchase(id, amount) {
  const result = ctrl.buy(id, amount);
  if (!result) return;
  hud.upgrades.pop(id);
  scene.celebrate?.('upgrade');
  synth.play('coin');
  const name = doc.querySelector(`.up[data-id="${id}"] .up-name`)?.textContent ?? id;
  banners.toast(result.count > 1 ? `${name} : +${result.count} niveaux` : `${name} : niveau ${result.level}`);
  route(result.events);
  checkProgress();
  lastRender = 0;
}

function buyPerk(id) {
  const result = ctrl.buyPerk(id);
  if (!result) return;
  scene.celebrate?.('upgrade');
  synth.play('sparkle');
  route(result.events);
  checkProgress();
  save();
  lastRender = 0;
}

// Les pièces partent de la fenêtre ouverte s'il y en a une, sinon du milieu de la scène.
function coinOrigin() {
  const box = doc.querySelector('dialog[open]')?.getBoundingClientRect?.();
  return box ? { x: box.left + box.width / 2, y: box.top + box.height / 2 } : claimOrigin();
}

// Grosse récompense (calendrier, roue, caisse) : pluie d'or, pièces vers le compteur, bannière.
function reward({ title = null, sub = '', big = false, delay = 0, origin = null }) {
  setTimeout(() => {
    scene.celebrate?.(big ? 'rebirth' : 'golden');
    synth.play(big ? 'jackpot' : 'arpeggio');
    if (title) banners.banner(title, { sub, kind: 'gold' });
    burst.play(origin ?? coinOrigin(), big ? 30 : 16);
    checkProgress();
    lastRender = 0;
  }, delay);
}

// Point écran de l'animation de réclamation : au centre de la fenêtre du pratiquant (la scène), taille adaptée à la scène.
const CLAIM_Y_RATIO = 0.42; // un peu au-dessus du milieu, pour ne pas cacher le pratiquant
const CLAIM_REF_PX = 560; // taille de scène pour laquelle l'animation est à 100 %
const CLAIM_SCALE_MIN = 0.55;
const CLAIM_SCALE_MAX = 1.15;
function claimOrigin() {
  const box = doc.getElementById('scene')?.getBoundingClientRect();
  if (!box || box.width === 0 || box.height === 0) return null;
  const size = Math.min(box.width, box.height * 1.3);
  return {
    x: box.left + box.width / 2,
    y: box.top + box.height * CLAIM_Y_RATIO,
    scale: Math.min(CLAIM_SCALE_MAX, Math.max(CLAIM_SCALE_MIN, size / CLAIM_REF_PX)),
  };
}

// Réclame une récompense de quête (index) ou toutes (null) : nombre de kg qui défile, gerbe de pièces, son.
function claim(index) {
  const result = ctrl.claim(index);
  if (!result) return;
  doc.getElementById('quests-dialog')?.close(); // la fenêtre des quêtes se ferme : l'animation se joue par-dessus le jeu
  claimFx.play({ kg: result.kg, count: result.count, frenzy: result.effects.length > 0, reduced: isReduced(), origin: claimOrigin() });
  synth.play(result.count > 1 ? 'arpeggio' : 'coin');
  scene.celebrate?.(result.kg > 0 ? 'golden' : 'upgrade');
  burst.play(claimOrigin());
  hud.popStat();
  route(result.events);
  checkProgress();
  save();
  lastRender = 0;
}

function onRebirth() {
  const before = ctrl.state.trophies;
  const result = ctrl.rebirth();
  if (!result) return;
  scene.celebrate?.('rebirth');
  synth.play('whoosh');
  banners.flash();
  banners.banner('REBIRTH !', { sub: `+${formatTrophies(result.preview.gain)}`, kind: 'rebirth' });
  banners.toast(`Rebirth ${ctrl.state.rebirths} : production permanente ×${formatMult(trophyBonus(ctrl.state.trophies)).slice(1)}`, { big: true });
  hud.animateTrophies(before, ctrl.state.trophies);
  route(result.events);
  checkOutfits();
  lastRender = 0;
  save();
}

async function onReset() {
  // Archive côté serveur puis nouvelle partie explicite ; les autres onglets perdent leur bail.
  const wasSync = sync;
  const flushed = await wasSync.saveAndWait();
  if (!flushed) { banners.toast('Impossible de confirmer l’enregistrement : réinitialisation annulée.'); return; }
  const r = await api.reset({ game: GAME, expectedRevision: wasSync.revision, confirm: 'reset', operationId: newOperationId() });
  if (r.status !== 200 || !r.data?.ok) { banners.toast('Réinitialisation impossible pour l’instant.'); return; }
  wasSync.halt();
  const fresh = withMuted(createInitialState(Date.now()), ctrl.state.muted);
  const created = await api.start({ game: GAME, operationId: newOperationId(), create: true, state: serialize(fresh, Date.now()), deviceLabel: deviceLabel() });
  if (created.status !== 200 || !created.data?.ok) { await gate.notice('Nouvelle partie impossible', 'La partie a été archivée. Recharge la page pour en démarrer une nouvelle.'); location.reload(); return; }
  const e = stateFromServer(created.data);
  adopt({ ...e, playSession: created.data.playSession, revision: created.data.revision, accountRef: wasSync.accountRef });
  banners.toast('Partie réinitialisée. L’ancienne est archivée sur ton compte.');
}

function applyView() {
  const s = ctrl.state;
  const sig = [s.stage, muscleBuild(s.levels.muscles), s.outfit, barWeight(s), s.trophies, s.levels.coach > 0, GEAR_ORDER.map((g) => gearFlags(s)[g]).join()].join('|');
  if (sig === viewSig) return;
  viewSig = sig;
  scene.setStage(s.stage);
  scene.setBuild(muscleBuild(s.levels.muscles)); // décimal : la scène fond la masse en douceur
  scene.setOutfit?.(s.outfit);
  scene.setWeight(barWeight(s));
  scene.setTrophies?.(s.trophies);
  scene.setGear?.(gearFlags(s));
  scene.describe(barWeight(s));
  scene.coach.setVisible(s.levels.coach > 0);
}

function showGolden() {
  const [x0, x1] = GOLDEN_BOUNDS.x;
  const [y0, y1] = GOLDEN_BOUNDS.y;
  goldenEl.style.left = `${x0 + Math.random() * (x1 - x0)}%`;
  goldenEl.style.top = `${y0 + Math.random() * (y1 - y0)}%`;
  goldenEl.hidden = false;
  goldenEl.classList.toggle('is-3d', Boolean(scene.golden));
  scene.golden?.show(parseFloat(goldenEl.style.left), parseFloat(goldenEl.style.top));
}
function hideGolden() { goldenEl.hidden = true; scene.golden?.hide(); }

function catchGolden() {
  const got = ctrl.claimGolden();
  if (!got) { hideGolden(); return; }
  const box = goldenEl.getBoundingClientRect?.();
  goldenEl.hidden = true;
  scene.golden?.catch();
  if (box) burst.play({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
  scene.celebrate?.('golden');
  synth.play('sparkle');
  banners.banner('HALTÈRE BONUS !', { sub: got.kg > 0 ? `+${formatKg(got.kg)} kg` : rewardLabel(got.reward), kind: 'gold' });
  route(got.events);
}

function autoFeedback(plan, now) {
  if (plan.cheer) cheerAt = now;
  if (plan.push && !(anim && now - anim.t0 < PUSH_DURATION_MS * 0.6)) anim = startPush(anim, now);
  if (plan.huss) {
    emitWord(now, 'HUSS', Math.round(wordSize(barWeight(ctrl.state)) * 0.6), null);
    audio.play(AUTO_HUSS_VOLUME);
  }
}

function showAway(gain, then) {
  const adDouble = ads.available('away') ? async () => {
    if (!(await offerAwayBonus(gain, ads))) return 0;
    const extra = ctrl.doubleAbsence(gain);
    route(extra.events);
    return extra.extra;
  } : null;
  openAwayDialog(ui.dialogs, gain, {
    reduced: isReduced(), adDouble,
    onCollect: () => { scene.celebrate?.('golden'); synth.play('coin'); burst.play(claimOrigin(), 24); save(); then?.(); },
  });
}

function absence(hiddenAtMs) {
  const result = ctrl.absence(hiddenAtMs, Date.now());
  lastFrame = performance.now();
  lastRender = 0;
  if (result.gain.kg > 0 && result.gain.seconds >= OFFLINE_MIN_ANNOUNCE_SECONDS) showAway(result.gain);
  route(result.events);
  checkProgress();
}

function frame(nowMs) {
  const raw = Math.max(0, (nowMs - lastFrame) / 1000);
  lastFrame = nowMs;
  if (raw > THROTTLED_GAP_S && !hiddenAt) absence(Date.now() - raw * 1000); // onglet gelé sans événement de visibilité
  const dt = Math.min(MAX_DT_S, raw);
  const f = ctrl.frame(dt, nowMs);
  if (f.wholeReps > 0) autoFeedback(f.plan, nowMs);
  if (f.goldenSpawn) showGolden();
  if (f.goldenExpired) hideGolden();
  if (f.events.length > 0) { route(f.events); checkProgress(); lastRender = 0; }
  const reduced = isReduced();
  const motion = sampleMotion(anim, nowMs);
  if (motion.done) anim = null;
  const amp = reduced ? 0 : Math.min(3, barWeight(ctrl.state) / 110) * motion.effort;
  scene.setPose({
    depth: motion.depth * (reduced ? REDUCED_AMPLITUDE : 1), effort: motion.effort, breath: reduced ? 0 : Math.sin(nowMs / 620) * 1.4,
    shakeX: Math.sin(nowMs * 0.09) * amp, shakeY: Math.cos(nowMs * 0.13) * amp * 0.6,
  });
  scene.coach.cheer(reduced ? 0 : Math.max(0, 1 - (nowMs - cheerAt) / COACH_CHEER_MS));
  words.update(nowMs);
  numbers.update(nowMs);
  hud.frame(ctrl.state, dt, { combo: ctrl.combo, tier: ctrl.comboTier, boost: ctrl.boostInfo(), reduced });
  if (nowMs - lastRender > RENDER_EVERY_MS) { hud.render(ctrl.state); applyView(); ui.refreshAds(); lastRender = nowMs; }
  requestAnimationFrame(frame);
}

function onVisibility() {
  if (doc.visibilityState === 'hidden') { hiddenAt = Date.now(); sync?.flushQuick(); return; }
  if (!hiddenAt) return;
  const was = hiddenAt;
  hiddenAt = 0;
  absence(was);
  syncEntitlements();
}

function bindInput() {
  const press = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    audio.unlock();
    rep();
  };
  doc.getElementById('scene').addEventListener('pointerdown', press);
  doc.getElementById('push').addEventListener('pointerdown', press);
  // Activation clavier / lecteur d'écran : « click » sans pointeur (detail = 0).
  doc.getElementById('push').addEventListener('click', (e) => { if (e.detail === 0) { audio.unlock(); rep(); } });
  goldenEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); audio.unlock(); catchGolden(); });
  goldenEl.addEventListener('click', (e) => { if (e.detail === 0) catchGolden(); });
  doc.addEventListener('keydown', () => audio.unlock(), { once: true });
  // Espace ou Entrée poussent depuis n'importe où (le bouton ou un menu ciblé garde son propre comportement ; rien sous une fenêtre ouverte).
  doc.addEventListener('keydown', (e) => {
    if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.target?.closest?.('button, a, input, select, textarea, dialog, [contenteditable]') || doc.querySelector('dialog[open]')) return;
    e.preventDefault();
    audio.unlock();
    rep();
  });
}

async function syncEntitlements() {
  if (!shopConfigured(MONETIZATION)) return;
  const list = await fetchEntitlements({ config: MONETIZATION, playerId: ctrl.state.playerId });
  const result = ctrl.applyEntitlements(list);
  if (result.changed) { banners.toast('Tes achats ont été appliqués.'); route(result.events); save(); lastRender = 0; }
}

// Première visite du jour : le calendrier s'ouvre tout seul (pas pour une toute première partie).
function offerCalendar() {
  if (ctrl.state.reps > 0 && calendarView(ctrl.state, Date.now(), new Date().getTimezoneOffset()).canClaim) ui.openCalendar();
}

function start() {
  new ResizeObserver(() => scene.fit()).observe(doc.getElementById('scene'));
  scene.fit();
  bindInput();
  ui = bindUi({ doc, ctrl, hud, banners, scene, synth, audio, ads, isReduced, save, route, onRebirth, onReset, onReward: reward });
  doc.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => { hiddenAt = Date.now(); sync?.flushQuick(); });
  window.addEventListener('beforeunload', (e) => { if (sync?.status === 'offline') { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('pageshow', (e) => { if (e.persisted && hiddenAt) { const was = hiddenAt; hiddenAt = 0; absence(was); } });
  sync = makeSync(entry);
  setInterval(save, AUTOSAVE_MS);
  doc.getElementById('save-quit')?.addEventListener('click', async () => {
    const ok = await sync.saveAndWait();
    if (ok) location.href = 'https://app.gymleague.fr/mes-jeux.php'; else banners.toast('Enregistrement non confirmé : ta partie n’est pas quittée.');
  });
  setInterval(() => {
    if (!hiddenAt && breaker.tick(Date.now())) banners.toast('Une pause ? Ton coach continue de pousser quand tu es absent, et rien ne se perd.', { big: true });
  }, 30000);
  hud.render(ctrl.state);
  applyView();
  if (loaded.status === 'corrupt' || loaded.status === 'future') banners.toast('Sauvegarde illisible : nouvelle partie.');
  route(ctrl.settle());
  if (ctrl.state.totalKg === 0 && ctrl.state.reps === 0) banners.toast(CHAPTERS[0].text, { big: true, ms: 9000 });
  const gain = loaded.offline;
  if (gain && gain.seconds >= OFFLINE_MIN_ANNOUNCE_SECONDS) showAway(gain, () => setTimeout(offerCalendar, 0)); else offerCalendar();
  syncEntitlements();
  initDashboard({ root: doc.getElementById('dashboard'), getState: () => ctrl.state, member: api.board });
  requestAnimationFrame(frame);
}

start();
