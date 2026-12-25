// Client de l'API des jeux (app.gymleague.fr). Aucune exception : { status, data }, status 0 = serveur injoignable.
// L'identité vient du cookie de session du serveur. Jamais de mot de passe, de jeton de session ni de sauvegarde dans localStorage.

export const APP_ORIGIN = 'https://app.gymleague.fr';
const TIMEOUT_MS = 15000;

// gymleague.fr appelle app.gymleague.fr ; en local (ou si le jeu est servi par l'espace membre) l'appel reste sur la même origine.
export function apiBase(loc = globalThis.location) {
  const host = loc?.hostname ?? '';
  return host === 'gymleague.fr' || host === 'www.gymleague.fr' ? APP_ORIGIN : '';
}

export const loginUrl = (back = 'bench') => `${APP_ORIGIN}/login.php?retour=${encodeURIComponent(back)}`;
export const registerUrl = (back = 'bench') => `${APP_ORIGIN}/register.php?retour=${encodeURIComponent(back)}`;

export function newOperationId() {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function createAccountApi({ fetchImpl = globalThis.fetch?.bind(globalThis), base = apiBase(), timeoutMs = TIMEOUT_MS } = {}) {
  let csrf = '';
  let accountRef = '';
  let board = null; // identité du classement { id, proof }, en mémoire seulement

  async function call(path, { method = 'GET', body = null, keepalive = false } = {}) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetchImpl(`${base}/api/games/${path}`, {
        method,
        credentials: 'include',
        cache: 'no-store',
        redirect: 'error', // jamais de redirection HTML suivie en silence
        keepalive,
        headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json', 'X-GL-CSRF': csrf } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl?.signal,
      });
      let data = null;
      try { data = await res.json(); } catch { data = null; }
      return { status: res.status, data };
    } catch {
      return { status: 0, data: null };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  return {
    // { authenticated, accountRef } ou { error } ; le jeton CSRF des jeux est gardé en mémoire seulement.
    async session() {
      const r = await call('session.php');
      if (r.status !== 200 || !r.data?.ok) return { error: true, status: r.status };
      csrf = r.data.csrf ?? '';
      accountRef = r.data.accountRef ?? '';
      board = r.data.board ?? null;
      return { authenticated: r.data.authenticated === true, accountRef, serverNow: r.data.serverNow };
    },
    get accountRef() { return accountRef; },
    get board() { return board; },
    summary: () => call('summary.php'),
    load: (game) => call(`load.php?game=${encodeURIComponent(game)}`),
    start: (body) => call('start.php', { method: 'POST', body }),
    sync: (body, opts = {}) => call('sync.php', { method: 'POST', body, keepalive: opts.keepalive === true }),
    import: (body) => call('import.php', { method: 'POST', body }),
    reset: (body) => call('reset.php', { method: 'POST', body }),
  };
}
