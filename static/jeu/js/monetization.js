// Monétisation côté navigateur UNIQUEMENT, désactivée par défaut. Aucun code de paiement ici.
// - Publicités récompensées : API « H5 Games Ad Placement » de Google (adBreak / adConfig, type 'reward').
//   Le script n'est chargé que si ads.enabled ET un identifiant d'éditeur valide est fourni.
// - Boutique : coquille d'interface, masquée tant que shop.enabled est faux. Le paiement et la vérification
//   des achats relèvent d'un serveur (voir docs/jeu/game-design.md, section « Monétisation »).
import { SHOP_ITEMS, isKnownEntitlement, hasEntitlement, STARTER_PACK_SECONDS } from './entitlements.js';
import { grantKg, lumpAmount } from './economy.js';

export const MONETIZATION = Object.freeze({
  ads: Object.freeze({ enabled: false, client: '' }),
  shop: Object.freeze({ enabled: false, endpoint: '' }),
});

// Emplacements de pub récompensée : le joueur choisit toujours de regarder, jamais de minuterie ni de compte à rebours.
export const PLACEMENTS = Object.freeze({
  away: Object.freeze({ id: 'away', name: 'away-x2', label: 'Doubler les gains d\'absence' }),
  boost: Object.freeze({ id: 'boost', name: 'boost-x2-10min', label: 'Production ×2 pendant 10 min', seconds: 600, mult: 2 }),
  spin: Object.freeze({ id: 'spin', name: 'spin-free', label: 'Un tour de roue gratuit' }),
});

const CLIENT_PATTERN = /^ca-pub-\d{6,32}$/;
export const AD_SCRIPT_URL = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js';
const RETRY_AFTER_MS = 90000;

export const adsConfigured = (config = MONETIZATION) => config.ads.enabled === true && CLIENT_PATTERN.test(config.ads.client);
export const shopConfigured = (config = MONETIZATION) => {
  if (config.shop.enabled !== true) return false;
  try { return new URL(config.shop.endpoint).protocol === 'https:'; } catch { return false; }
};

// Régie de pubs. `win`/`doc` sont injectés (tests). Tant que rien n'est configuré : aucune requête, available() est faux.
export function createAds({ config = MONETIZATION, win = globalThis.window, doc = globalThis.document, now = () => Date.now() } = {}) {
  let loaded = false;
  let failed = false;
  const blockedUntil = {};
  if (adsConfigured(config) && win && doc) {
    win.adsbygoogle = win.adsbygoogle || [];
    const push = (o) => win.adsbygoogle.push(o);
    win.adBreak = push;
    win.adConfig = push;
    const script = doc.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `${AD_SCRIPT_URL}?client=${encodeURIComponent(config.ads.client)}`;
    script.setAttribute('data-ad-client', config.ads.client);
    script.addEventListener('load', () => { loaded = true; });
    script.addEventListener('error', () => { failed = true; });
    doc.head.append(script);
    win.adConfig({ preloadAdBreaks: 'on', sound: 'on' });
  }
  return {
    available(placement) {
      return adsConfigured(config) && loaded && !failed && PLACEMENTS[placement] !== undefined && now() >= (blockedUntil[placement] ?? 0);
    },
    // Promesse résolue à true UNIQUEMENT si l'API signale que la récompense est due (adViewed).
    show(placement) {
      const spec = PLACEMENTS[placement];
      if (!spec || !this.available(placement)) return Promise.resolve(false);
      return new Promise((resolve) => {
        let rewarded = false;
        let settled = false;
        const done = (value) => { if (!settled) { settled = true; resolve(value); } };
        try {
          win.adBreak({
            type: 'reward', name: spec.name,
            beforeReward: (showAd) => showAd(),
            adViewed: () => { rewarded = true; },
            adDismissed: () => done(false),
            adBreakDone: (info) => {
              if (!rewarded && info?.breakStatus !== 'dismissed') blockedUntil[placement] = now() + RETRY_AFTER_MS;
              done(rewarded);
            },
          });
        } catch {
          blockedUntil[placement] = now() + RETRY_AFTER_MS;
          done(false);
        }
      });
    },
  };
}

// Applique des droits achetés (liste d'identifiants venue du serveur) : ids connus seulement, idempotent.
// « starter » ne rapporte qu'une fois : sa marque dans entitlements empêche de le redonner.
export function applyEntitlements(state, list) {
  const wanted = Array.isArray(list) ? [...new Set(list.filter(isKnownEntitlement))] : [];
  const fresh = wanted.filter((id) => !hasEntitlement(state, id));
  if (fresh.length === 0) return state;
  let next = Object.freeze({
    ...state, entitlements: Object.freeze({ ...state.entitlements, ...Object.fromEntries(fresh.map((id) => [id, true])) }),
  });
  if (fresh.includes('starter')) next = grantKg(next, lumpAmount(next, STARTER_PACK_SECONDS));
  return next;
}

// Démarre un achat : renvoie l'adresse de paiement à ouvrir (fournie par ton serveur), jamais de paiement ici.
export function startPurchase(itemId, { config = MONETIZATION, playerId = '', open = null } = {}) {
  if (!isKnownEntitlement(itemId)) return { ok: false, reason: 'unknown-item' };
  if (!shopConfigured(config)) return { ok: false, reason: 'shop-disabled' };
  if (!/^[a-f0-9]{8,64}$/.test(playerId)) return { ok: false, reason: 'no-player-id' };
  const url = new URL(config.shop.endpoint);
  url.searchParams.set('item', itemId);
  url.searchParams.set('player', playerId);
  if (typeof open === 'function') open(url.href);
  return { ok: true, url: url.href };
}

// Droits du joueur auprès du serveur (vérifiés par webhook de paiement côté serveur). Réponse attendue : { entitlements: [id, ...] }.
export async function fetchEntitlements({ config = MONETIZATION, playerId = '', fetchFn = globalThis.fetch } = {}) {
  if (!shopConfigured(config) || !/^[a-f0-9]{8,64}$/.test(playerId) || typeof fetchFn !== 'function') return [];
  try {
    const url = new URL(config.shop.endpoint);
    url.searchParams.set('player', playerId);
    const res = await fetchFn(url.href, { credentials: 'omit', headers: { accept: 'application/json' } });
    if (!res.ok) return [];
    const body = await res.json();
    return Array.isArray(body?.entitlements) ? body.entitlements.filter(isKnownEntitlement) : [];
  } catch {
    return [];
  }
}

export const visibleShopItems = (config = MONETIZATION) => (shopConfigured(config) ? SHOP_ITEMS : []);
