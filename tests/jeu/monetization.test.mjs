import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MONETIZATION, adsConfigured, shopConfigured, createAds, applyEntitlements, startPurchase, fetchEntitlements, visibleShopItems, AD_SCRIPT_URL,
} from '../../static/jeu/js/monetization.js';
import { createInitialState } from '../../static/jeu/js/economy.js';
import { multiplier } from '../../static/jeu/js/economy.js';
import { offlineCapSeconds, offerAwayBonus } from '../../static/jeu/js/away.js';

const fakeDoc = () => {
  const scripts = [];
  return {
    scripts,
    createElement: () => { const listeners = {}; return { attrs: {}, listeners, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(k, f) { listeners[k] = f; } }; },
    head: { append: (s) => scripts.push(s) },
  };
};
const ON = Object.freeze({ ads: { enabled: true, client: 'ca-pub-1234567890' }, shop: { enabled: true, endpoint: 'https://exemple.test/boutique' } });
const PLAYER = 'abcdef0123456789';

test('par défaut : tout est désactivé et aucun script n\'est chargé', () => {
  assert.deepEqual(MONETIZATION, { ads: { enabled: false, client: '' }, shop: { enabled: false, endpoint: '' } });
  assert.equal(adsConfigured(), false);
  assert.equal(shopConfigured(), false);
  const doc = fakeDoc();
  const ads = createAds({ doc, win: {} });
  assert.equal(doc.scripts.length, 0);
  assert.equal(ads.available('away'), false);
  assert.deepEqual(visibleShopItems(), []);
});

test('pubs : script chargé seulement avec enabled ET un identifiant valide', () => {
  const none = fakeDoc();
  createAds({ doc: none, win: {}, config: { ads: { enabled: true, client: '' }, shop: MONETIZATION.shop } });
  createAds({ doc: none, win: {}, config: { ads: { enabled: true, client: '<script>' }, shop: MONETIZATION.shop } });
  createAds({ doc: none, win: {}, config: { ads: { enabled: false, client: 'ca-pub-1234567890' }, shop: MONETIZATION.shop } });
  assert.equal(none.scripts.length, 0);
  const doc = fakeDoc();
  const win = {};
  createAds({ doc, win, config: ON });
  assert.equal(doc.scripts.length, 1);
  assert.ok(doc.scripts[0].src.startsWith(AD_SCRIPT_URL));
  assert.ok(doc.scripts[0].src.includes('client=ca-pub-1234567890'));
  assert.equal(typeof win.adBreak, 'function');
});

test('pubs : offre masquée tant que le script n\'est pas chargé, ou s\'il échoue', () => {
  const doc = fakeDoc();
  const ads = createAds({ doc, win: {}, config: ON });
  assert.equal(ads.available('boost'), false);
  doc.scripts[0].listeners.load();
  assert.equal(ads.available('boost'), true);
  assert.equal(ads.available('inconnu'), false);
  const bad = fakeDoc();
  const failing = createAds({ doc: bad, win: {}, config: ON });
  bad.scripts[0].listeners.error();
  assert.equal(failing.available('away'), false);
});

const adsWith = (behaviour) => {
  const doc = fakeDoc();
  const win = {};
  const ads = createAds({ doc, win, config: ON, now: () => 0 });
  doc.scripts[0].listeners.load();
  win.adsbygoogle.push = () => {};
  win.adBreak = (o) => behaviour(o);
  return ads;
};

test('pubs : la récompense n\'est accordée que sur adViewed', async () => {
  const viewed = adsWith((o) => { o.beforeReward(() => {}); o.adViewed(); o.adBreakDone({ breakStatus: 'viewed' }); });
  assert.equal(await viewed.show('boost'), true);
  const dismissed = adsWith((o) => { o.beforeReward(() => {}); o.adDismissed(); o.adBreakDone({ breakStatus: 'dismissed' }); });
  assert.equal(await dismissed.show('boost'), false);
  const noAd = adsWith((o) => { o.adBreakDone({ breakStatus: 'notReady' }); });
  assert.equal(await noAd.show('spin'), false);
  assert.equal(noAd.available('spin'), false, 'masquée un moment après un échec');
  const crash = adsWith(() => { throw new Error('boom'); });
  assert.equal(await crash.show('away'), false);
});

test('offerAwayBonus : faux sans régie, sinon suit la pub', async () => {
  const gain = { kg: 100, seconds: 60, reps: 12 };
  assert.equal(await offerAwayBonus(gain), false);
  assert.equal(await offerAwayBonus(gain, { available: () => false, show: () => Promise.resolve(true) }), false);
  assert.equal(await offerAwayBonus(gain, { available: () => true, show: () => Promise.resolve(true) }), true);
  assert.equal(await offerAwayBonus({ kg: 0 }, { available: () => true, show: () => Promise.resolve(true) }), false);
});

test('droits : ids connus seulement, idempotent, effets sur la production et le plafond', () => {
  const s = createInitialState(0);
  const a = applyEntitlements(s, ['boost2x', 'pirate', 42, 'boost2x']);
  assert.deepEqual(Object.keys(a.entitlements), ['boost2x']);
  assert.equal(multiplier(a), multiplier(s) * 2);
  assert.equal(applyEntitlements(a, ['boost2x']), a, 'deuxième application : rien ne change');
  assert.equal(applyEntitlements(s, 'boost2x'), s);
  const b = applyEntitlements(s, ['offline4h']);
  assert.equal(offlineCapSeconds(b), offlineCapSeconds(s) + 4 * 3600);
});

test('pack de départ : donné une seule fois', () => {
  const s = createInitialState(0);
  const once = applyEntitlements(s, ['starter']);
  assert.ok(once.kg > 0);
  const twice = applyEntitlements(once, ['starter']);
  assert.equal(twice.kg, once.kg);
});

test('achat : validation, boutique désactivée, aucune requête de paiement', () => {
  assert.deepEqual(startPurchase('boost2x', { playerId: PLAYER }), { ok: false, reason: 'shop-disabled' });
  assert.deepEqual(startPurchase('pirate', { config: ON, playerId: PLAYER }), { ok: false, reason: 'unknown-item' });
  assert.deepEqual(startPurchase('boost2x', { config: ON, playerId: '' }), { ok: false, reason: 'no-player-id' });
  let opened = '';
  const res = startPurchase('boost2x', { config: ON, playerId: PLAYER, open: (u) => { opened = u; } });
  assert.equal(res.ok, true);
  assert.equal(opened, 'https://exemple.test/boutique?item=boost2x&player=abcdef0123456789');
  assert.equal(shopConfigured({ ads: ON.ads, shop: { enabled: true, endpoint: 'http://non-securise.test' } }), false);
  assert.equal(visibleShopItems(ON).length, 3);
});

test('droits du serveur : réponse filtrée, erreurs ignorées', async () => {
  const ok = await fetchEntitlements({ config: ON, playerId: PLAYER, fetchFn: async () => ({ ok: true, json: async () => ({ entitlements: ['boost2x', 'pirate'] }) }) });
  assert.deepEqual(ok, ['boost2x']);
  assert.deepEqual(await fetchEntitlements({ config: ON, playerId: PLAYER, fetchFn: async () => { throw new Error('réseau'); } }), []);
  assert.deepEqual(await fetchEntitlements({ config: ON, playerId: PLAYER, fetchFn: async () => ({ ok: false }) }), []);
  assert.deepEqual(await fetchEntitlements({ playerId: PLAYER, fetchFn: async () => { throw new Error('ne doit pas être appelé'); } }), []);
});
