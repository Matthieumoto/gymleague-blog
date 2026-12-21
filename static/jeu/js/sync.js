// Synchronisation serveur d'une partie. Le rendu reste libre : on regroupe les demandes, une seule requête est en vol,
// et une écriture non confirmée est rejouée AVEC LA MÊME CLÉ ET LE MÊME CONTENU jusqu'à l'accusé (le serveur dédoublonne).
// États : idle | syncing | saved | offline | conflict | expired | missing
import { newOperationId } from './account-api.js';

export const SYNC_MIN_GAP_MS = 1500;
export const SYNC_RETRY_MS = Object.freeze([2000, 4000, 8000, 15000, 30000]);

export function createSync({
  api, game, accountRef, playSession, revision, serialize, hints = () => ({}), onStatus = () => {},
  now = () => Date.now(), setTimer = setTimeout, clearTimer = clearTimeout,
}) {
  let rev = revision;
  let status = 'idle';
  let savedAt = null;
  let dirty = false;
  let pending = null; // { opId, body } : écriture envoyée ou à renvoyer telle quelle
  let inFlight = false;
  let timer = null;
  let lastSent = -Infinity;
  let failures = 0;
  let halted = false;
  let waiters = [];

  const set = (s, extra = {}) => { status = s; onStatus({ status: s, savedAt, revision: rev, ...extra }); };

  function settle() {
    const ready = !dirty && !pending && !inFlight;
    if (ready) { waiters.forEach((w) => w(status === 'saved' || status === 'idle')); waiters = []; }
  }

  function schedule(delay) {
    if (halted || timer !== null) return;
    timer = setTimer(() => { timer = null; flush(); }, Math.max(0, delay));
  }

  async function flush({ keepalive = false } = {}) {
    if (halted || inFlight) return;
    if (!pending) {
      if (!dirty) { settle(); return; }
      dirty = false;
      pending = { opId: newOperationId(), body: { game, expectedRevision: rev, playSession, state: serialize(now()), hints: hints() } };
    }
    pending.body.operationId = pending.opId;
    inFlight = true;
    lastSent = now();
    set('syncing');
    const res = await api.sync(pending.body, { keepalive });
    inFlight = false;
    const d = res.data;
    if (res.status === 200 && d?.ok) {
      rev = d.revision;
      savedAt = d.savedAt ?? now();
      pending = null;
      failures = 0;
      if (dirty) { set('syncing'); schedule(SYNC_MIN_GAP_MS); } else { set('saved'); settle(); }
      return;
    }
    if (res.status === 401) { halted = true; set('expired'); return; }
    if (res.status === 409 && (d?.code === 'lease_revoked' || d?.code === 'revision_mismatch')) { halted = true; set('conflict', { code: d.code }); return; }
    if (res.status === 404 && d?.code === 'no_save') { halted = true; set('missing'); return; }
    if (res.status === 403 || res.status === 422 || res.status === 400 || res.status === 413 || res.status === 409) {
      halted = true; set('rejected', { code: d?.code ?? String(res.status) }); return;
    }
    // Panne réseau, 429, 5xx : on garde l'écriture, on réessaie avec temporisation bornée.
    const wait = res.status === 429 ? 30000 : SYNC_RETRY_MS[Math.min(failures, SYNC_RETRY_MS.length - 1)];
    failures += 1;
    set('offline', { retryInMs: wait });
    schedule(wait);
  }

  return {
    // Demande de sauvegarde : regroupée, au plus une toutes les SYNC_MIN_GAP_MS.
    request() {
      if (halted) return;
      dirty = true;
      if (!inFlight && !pending) schedule(Math.max(0, lastSent + SYNC_MIN_GAP_MS - now()));
    },
    // Après achat, attribution, quête, Rebirth, embauche, clôture : tout de suite (sans doubler une requête en vol).
    requestNow() {
      if (halted) return;
      dirty = true;
      if (timer !== null) { clearTimer(timer); timer = null; }
      if (!inFlight) flush();
    },
    // Perte de visibilité : tentative courte, sans garantie de livraison.
    flushQuick() {
      if (halted) return;
      dirty = true;
      if (timer !== null) { clearTimer(timer); timer = null; }
      if (!inFlight) flush({ keepalive: true });
    },
    // « Sauvegarder et quitter » : résout true seulement après l'accusé du serveur.
    saveAndWait() {
      if (halted) return Promise.resolve(false);
      return new Promise((resolve) => {
        waiters.push(resolve);
        this.requestNow();
      });
    },
    retryNow() { if (!halted && !inFlight) { if (timer !== null) { clearTimer(timer); timer = null; } flush(); } },
    halt() { halted = true; if (timer !== null) { clearTimer(timer); timer = null; } waiters.forEach((w) => w(false)); waiters = []; },
    get status() { return status; },
    get revision() { return rev; },
    get savedAt() { return savedAt; },
    get hasUnconfirmed() { return dirty || pending !== null || inFlight; },
    get accountRef() { return accountRef; },
    get halted() { return halted; },
  };
}
