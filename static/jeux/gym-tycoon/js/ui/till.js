// Caisse en mouvement : à chaque encaissement le tiroir jaillit, reste ouvert le temps de ranger la monnaie, puis on le repousse ; le ticket
// sort ligne à ligne et les trois écrans affichent la vente. Aucune règle : tout se déduit du registre de la partie.
const SALE_SEC = 5;                  // s : le montant reste affiché
export const DRAWER = Object.freeze({ open: 0.24, hold: 2.1, shut: 0.34, back: 0.035 });      // s : sortie, attente, retour ; part du rebond en bout de course
const PRINT = Object.freeze({ from: 0.2, sec: 0.9, lines: 9, still: 0.05 });                   // s : début, durée ; saccades de l'imprimante

// Ouverture du tiroir (0 fermé, 1 sorti) t secondes après l'encaissement. from : où il était ; still : ni rebond ni élan.
export function drawerAt(t, { from = 0, still = false } = {}) {
  const { open, hold, shut, back } = DRAWER; if (t < 0) return 0;
  if (t < open) { const k = t / open; return still ? 1 : from + (1 - from) * (1 - (1 - k) ** 3); }
  if (t < open + hold) { const k = (t - open) / 0.22; return still || k >= 1 ? 1 : 1 - back * Math.sin(k * Math.PI) * (1 - k); }
  const k = (t - open - hold) / shut; return k >= 1 ? 0 : still ? 1 : 1 - k * k;      // repoussé : il accélère, puis bute
}
// Part de papier encore dans l'imprimante (1 : rien n'est sorti).
export function paperAt(t, still = false) { const k = Math.min(1, Math.max(0, (t - PRINT.from) / PRINT.sec)); return t < 0 || still ? 0 : 1 - Math.floor(k * PRINT.lines) / PRINT.lines; }

// rig : pièces de la caisse (rigs.js) ; screen(genre) : écran allumé, ou undefined ; still() : animations réduites ; onOpen() : le tiroir s'ouvre.
export function createTill({ rig, screen, still = () => false, onOpen = () => {} }) {
  let seen = null; let total = 0; let since = -1; let from = 0; let drawer = 0;
  return {
    get open() { return drawer; },
    update({ ledger, clubName = '' }, dt) {
      let sale = false; for (let i = seen ?? ledger.length; i < ledger.length; i += 1) if (ledger[i].type === 'subscription') { total = ledger[i].cents; sale = true; }
      seen = ledger.length; if (since >= 0) since += dt;
      // Deux ventes de suite : le tiroir encore ouvert le reste, son attente repart.
      if (sale) { if (drawer < 0.5) onOpen(); from = drawer; since = drawer > 0.95 ? DRAWER.open : 0; }
      if (since > SALE_SEC) since = -1; const calm = still();
      drawer = drawerAt(since, { from, still: calm }); rig?.set('tiroir', drawer); rig?.set('ticket', paperAt(since, calm));
      const shown = since >= 0 ? total : 0; screen('caisse')?.set({ total: shown, name: clubName }); screen('client')?.set({ total: shown }); screen('terminal')?.set({ paid: shown > 0 });
    },
  };
}
