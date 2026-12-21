import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, buy } from '../../static/jeu/js/economy.js';
import { serialize, parse } from '../../static/jeu/js/save.js';
import { SAVE_KEY, LEGACY_SAVE_KEY } from '../../static/jeu/js/config.js';
import { createSync, SYNC_MIN_GAP_MS } from '../../static/jeu/js/sync.js';
import { decideEntry, statusLabel, clockLabel } from '../../static/jeu/js/boot-flow.js';
import { inspectLocal, importPayload, markHandled, handledHashes, HANDLED_KEY } from '../../static/jeu/js/local-save.js';
import { apiBase, createAccountApi } from '../../static/jeu/js/account-api.js';
import { stateFromServer } from '../../static/jeu/js/enter.js';

const mem = (init = {}) => { const d = { ...init }; return { d, getItem: (k) => (k in d ? d[k] : null), setItem: (k, v) => { d[k] = String(v); }, removeItem: (k) => { delete d[k]; } }; };
const rich = () => ({ ...createInitialState(1000), kg: 5e5, totalKg: 5e5, levels: { ...createInitialState(1000).levels, coach: 2 } });

// Faux minuteurs : on avance l'horloge à la main.
function clock() {
  let t = 1_000_000; const timers = [];
  return {
    now: () => t, setTimer: (fn, ms) => { const id = timers.push({ fn, at: t + ms, live: true }) - 1; return id; },
    clearTimer: (id) => { if (timers[id]) timers[id].live = false; },
    async advance(ms) { t += ms; for (const x of timers.filter((y) => y.live && y.at <= t)) { x.live = false; x.fn(); await Promise.resolve(); await new Promise((r) => setImmediate(r)); } },
  };
}

function fakeApi(handler) {
  const calls = [];
  return { calls, sync: async (body) => { calls.push(body); return handler(body, calls.length); } };
}

test('decideEntry : jamais de partie vide par défaut', () => {
  const local = { usable: { hash: 'h1' } };
  assert.equal(decideEntry({ session: { error: true } }).action, 'retry');
  assert.equal(decideEntry({ session: { authenticated: false } }).action, 'login');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { error: true } }).action, 'retry');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { exists: false }, local: {} }).action, 'new');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { exists: false }, local }).action, 'import_choice');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { exists: false }, local, handled: ['h1'] }).action, 'new');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { exists: true }, local }).action, 'compare');
  assert.equal(decideEntry({ session: { authenticated: true }, server: { exists: true }, local, handled: ['h1'] }).action, 'resume');
});

test('états de synchronisation affichés en français', () => {
  assert.equal(statusLabel({ status: 'syncing' }), 'Synchronisation…');
  assert.equal(clockLabel(Date.UTC(2026, 0, 5, 17, 42), 'Europe/Paris'), '18 h 42');
  assert.equal(statusLabel({ status: 'saved', savedAt: Date.UTC(2026, 0, 5, 17, 42) }, 'Europe/Paris'), 'Enregistré à 18 h 42');
  assert.match(statusLabel({ status: 'offline', retryInMs: 4000 }), /Hors connexion · changements en attente/);
  assert.equal(statusLabel({ status: 'conflict' }), 'Partie ouverte ailleurs');
});

test('apiBase : gymleague.fr appelle app.gymleague.fr, le reste reste sur la même origine', () => {
  assert.equal(apiBase({ hostname: 'gymleague.fr' }), 'https://app.gymleague.fr');
  assert.equal(apiBase({ hostname: 'www.gymleague.fr' }), 'https://app.gymleague.fr');
  assert.equal(apiBase({ hostname: 'localhost' }), '');
});

test('client API : identifiants, pas de redirection suivie, CSRF en en-tête, jamais d’exception', async () => {
  const seen = [];
  const api = createAccountApi({ base: 'https://x.test', fetchImpl: async (url, init) => { seen.push({ url, init }); return { status: 200, json: async () => ({ ok: true, authenticated: true, csrf: 'tok', accountRef: 'r1' }) }; } });
  const s = await api.session();
  assert.equal(s.authenticated, true);
  await api.sync({ a: 1 });
  const post = seen[1];
  assert.equal(post.init.credentials, 'include'); assert.equal(post.init.redirect, 'error'); assert.equal(post.init.headers['X-GL-CSRF'], 'tok');
  assert.ok(!post.url.includes('tok'), 'aucune clé dans l’URL');
  const down = createAccountApi({ fetchImpl: async () => { throw new Error('réseau'); } });
  assert.deepEqual(await down.load('bench_clicker'), { status: 0, data: null });
});

test('sync : regroupe les demandes, une seule requête en vol, accusé met à jour la révision', async () => {
  const c = clock(); const states = []; const statuses = [];
  const api = fakeApi((b) => ({ status: 200, data: { ok: true, revision: b.expectedRevision + 1, savedAt: c.now() } }));
  const s = createSync({ api, game: 'bench_clicker', accountRef: 'r', playSession: 'a'.repeat(32), revision: 1, serialize: (t) => { states.push(t); return `{"n":${states.length}}`; }, onStatus: (i) => statuses.push(i.status), ...c });
  for (let i = 0; i < 50; i += 1) s.request(); // 50 clics : une seule requête
  await c.advance(SYNC_MIN_GAP_MS + 10);
  assert.equal(api.calls.length, 1);
  assert.equal(s.revision, 2);
  assert.equal(statuses.at(-1), 'saved');
  s.request(); await c.advance(SYNC_MIN_GAP_MS + 10);
  assert.equal(api.calls[1].expectedRevision, 2);
});

test('sync : réponse perdue → même clé et même contenu rejoués, jamais de contenu mélangé', async () => {
  const c = clock(); let n = 0; let version = 0;
  const api = fakeApi(() => { n += 1; return n === 1 ? { status: 0, data: null } : { status: 200, data: { ok: true, revision: 2, savedAt: c.now() } }; });
  const s = createSync({ api, game: 'bench_clicker', accountRef: 'r', playSession: 'b'.repeat(32), revision: 1, serialize: () => `{"v":${(version += 1)}}`, ...c });
  s.request(); await c.advance(SYNC_MIN_GAP_MS + 5);
  assert.equal(s.status, 'offline'); assert.ok(s.hasUnconfirmed);
  s.request(); // le jeu continue pendant la panne
  await c.advance(2100);
  assert.equal(api.calls.length, 2);
  assert.equal(api.calls[1].operationId, api.calls[0].operationId);
  assert.equal(api.calls[1].state, api.calls[0].state, 'la nouvelle tentative renvoie exactement le contenu non confirmé');
  assert.equal(s.revision, 2);
  await c.advance(SYNC_MIN_GAP_MS + 5); // la modification faite pendant la panne part ensuite, sous une nouvelle clé
  assert.equal(api.calls.length, 3);
  assert.notEqual(api.calls[2].operationId, api.calls[0].operationId);
});

test('sync : 409 bail perdu, 401 session expirée, 404 partie disparue stoppent les écritures', async () => {
  for (const [status, code, expected] of [[409, 'lease_revoked', 'conflict'], [409, 'revision_mismatch', 'conflict'], [401, 'session', 'expired'], [404, 'no_save', 'missing'], [422, 'regression', 'rejected']]) {
    const c = clock();
    const api = fakeApi(() => ({ status, data: { ok: false, code } }));
    const s = createSync({ api, game: 'bench_clicker', accountRef: 'r', playSession: 'c'.repeat(32), revision: 1, serialize: () => '{}', ...c });
    s.request(); await c.advance(SYNC_MIN_GAP_MS + 5);
    assert.equal(s.status, expected, `${status}/${code}`);
    s.request(); await c.advance(5000);
    assert.equal(api.calls.length, 1, 'plus aucune écriture après arrêt');
  }
});

test('sync : sauvegarder et quitter attend l’accusé du serveur', async () => {
  const c = clock(); let release;
  const api = { calls: [], sync: (b) => new Promise((r) => { api.calls.push(b); release = () => r({ status: 200, data: { ok: true, revision: 2, savedAt: c.now() } }); }) };
  const s = createSync({ api, game: 'bench_clicker', accountRef: 'r', playSession: 'd'.repeat(32), revision: 1, serialize: () => '{}', ...c });
  let resolved = false; const p = s.saveAndWait().then((v) => { resolved = v; });
  await Promise.resolve(); assert.equal(resolved, false, 'pas résolu avant l’accusé');
  release(); await p; assert.equal(resolved, true);
});

test('sync : tentative en panne puis session expirée, rien n’est envoyé au compte suivant', async () => {
  const c = clock();
  const api = fakeApi(() => ({ status: 401, data: { ok: false } }));
  const s = createSync({ api, game: 'bench_clicker', accountRef: 'compte-A', playSession: 'e'.repeat(32), revision: 1, serialize: () => '{}', ...c });
  s.requestNow(); await new Promise((r) => setImmediate(r));
  assert.equal(s.halted, true); assert.equal(s.accountRef, 'compte-A');
});

test('inspection locale : absente, valide, v1 de repli, corrompue, version future ; aucune écriture', () => {
  const st = serialize(rich(), 5000);
  const none = inspectLocal(mem());
  assert.equal(none.usable, null); assert.equal(none.hasAny, false);
  const store = mem({ [SAVE_KEY]: st });
  const ok = inspectLocal(store); assert.equal(ok.usable.source, 'v2'); assert.equal(ok.v1.status, 'absent');
  const v1 = JSON.stringify({ v: 1, kg: 10, totalKg: 10, reps: 3, repFrac: 0, levels: {}, lastSeen: 4000, muted: false });
  const rec = inspectLocal(mem({ [SAVE_KEY]: '{oups', [LEGACY_SAVE_KEY]: v1 }));
  assert.equal(rec.v2.status, 'corrupt'); assert.equal(rec.usable.source, 'v1'); assert.equal(rec.usable.recovery, true);
  const future = inspectLocal(mem({ [SAVE_KEY]: JSON.stringify({ v: 9 }) })); assert.equal(future.v2.status, 'future'); assert.equal(future.usable, null);
  const snapshot = JSON.stringify(store.d); inspectLocal(store); assert.equal(JSON.stringify(store.d), snapshot, 'lecture seule');
  markHandled(store, ok.usable.hash); assert.deepEqual(handledHashes(store), [ok.usable.hash]); assert.ok(HANDLED_KEY);
});

test('import : tous les champs de serialize survivent, au-delà de 1e34, sans droits achetés', () => {
  const big = { ...rich(), kg: 4.5e36, totalKg: 9.9e36, trophies: 12, rebirths: 3, entitlements: { 'no-ads': true } };
  const raw = serialize(big, 7777);
  const local = inspectLocal(mem({ [SAVE_KEY]: raw })).usable;
  const p = importPayload(local, 9999);
  const back = parse(p.state, 10000).state;
  const orig = parse(raw, 10000).state;
  for (const k of ['kg', 'totalKg', 'seasonKg', 'reps', 'repFrac', 'manualReps', 'levels', 'trophies', 'rebirths', 'stage', 'records', 'playSeconds', 'achievements', 'counters', 'quests', 'pending', 'samples', 'lastSpinAt', 'lastDay', 'streak', 'lastSeen', 'muted', 'outfit', 'outfitsSeen', 'achievementsSeen', 'journalSeen', 'perks', 'calendar', 'bonusSpins', 'playerId']) {
    assert.deepEqual(back[k], orig[k], `champ ${k}`);
  }
  assert.equal(back.totalKg, 9.9e36);
  assert.deepEqual(back.entitlements, {}, 'aucun droit premium importé sur déclaration');
  assert.equal(p.original, raw, 'brut conservé');
});

test('absence : calculée une fois, sur la fenêtre serveur (heure serveur), plafond respecté', () => {
  const s = serialize({ ...rich() }, 1000);
  const res = { state: s, away: { fromMs: 1_000_000, toMs: 1_000_000 + 3600_000 }, serverNow: 0 };
  const a = stateFromServer(res, 5);
  assert.ok(a.gain.kg > 0 && a.gain.seconds === 3600);
  assert.equal(a.state.totalKg, 5e5 + a.gain.kg);
  const none = stateFromServer({ ...res, away: { fromMs: 1_000_000, toMs: 1_000_000 } }, 5);
  assert.equal(none.gain, null);
  const capped = stateFromServer({ ...res, away: { fromMs: 0, toMs: 100 * 3600_000 } }, 5);
  assert.ok(capped.gain.capped && capped.gain.seconds <= 24 * 3600);
  assert.equal(stateFromServer({ state: '{x', away: {} }, 5).error, 'corrupt');
});
