// Droits achetables (boutique) : catalogue et effets purs. Aucun paiement ici, aucun tirage aléatoire vendu.
export const SHOP_ITEMS = Object.freeze([
  Object.freeze({
    id: 'starter', name: 'Pack de départ', priceEuro: 2.99,
    description: '30 minutes de production offertes, une seule fois.',
  }),
  Object.freeze({
    id: 'boost2x', name: 'Boost ×2 permanent', priceEuro: 4.99,
    description: 'Tous tes gains sont doublés, pour toujours (conservé après un Rebirth).',
  }),
  Object.freeze({
    id: 'offline4h', name: '+4 h de plafond hors ligne', priceEuro: 1.99,
    description: 'Le coach continue de pousser 4 h de plus quand tu es absent.',
  }),
]);

export const ENTITLEMENT_IDS = Object.freeze(SHOP_ITEMS.map((i) => i.id));
export const ENTITLEMENT_BOOST = 2;
export const ENTITLEMENT_CAP_SECONDS = 4 * 3600;
export const STARTER_PACK_SECONDS = 30 * 60;

export const isKnownEntitlement = (id) => typeof id === 'string' && ENTITLEMENT_IDS.includes(id);
export const hasEntitlement = (state, id) => state.entitlements?.[id] === true;
export const entitlementMult = (state) => (hasEntitlement(state, 'boost2x') ? ENTITLEMENT_BOOST : 1);
export const entitlementCapSeconds = (state) => (hasEntitlement(state, 'offline4h') ? ENTITLEMENT_CAP_SECONDS : 0);
export const shopItem = (id) => SHOP_ITEMS.find((i) => i.id === id) ?? null;
export const formatEuro = (value) => `${value.toFixed(2).replace('.', ',')} €`;
