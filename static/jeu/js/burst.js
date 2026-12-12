// Gerbe de pièces : elles jaillissent d'un point et filent une à une vers le compteur de kg, avec un « ding » qui monte.
const COINS = 14;
const BASE_MS = 620;
const STAGGER_MS = 45;
const SPREAD_PX = 110;

export function createBurst(doc, { ping = () => {}, reduced = () => false } = {}) {
  const target = () => doc.getElementById('stat-kg');
  let layer = null;
  // Les fenêtres modales sont au-dessus de tout : les pièces volent dans un calque « popover » remis au sommet à chaque gerbe.
  function top() {
    if (!layer) {
      layer = doc.createElement('div');
      layer.className = 'coin-layer';
      layer.setAttribute('popover', 'manual');
      doc.body.append(layer);
    }
    if (layer.showPopover) {
      try { layer.hidePopover(); } catch { /* déjà fermé */ }
      try { layer.showPopover(); } catch { /* reste dans la page */ }
    }
    return layer;
  }
  return {
    // `origin` : { x, y } en pixels de la fenêtre.
    play(origin, count = COINS) {
      const el = target();
      if (!el || !origin || reduced() || !doc.body?.append || !el.getBoundingClientRect) return;
      const to = el.getBoundingClientRect();
      const tx = to.left + to.width / 2;
      const ty = to.top + to.height / 2;
      const host = top();
      for (let i = 0; i < count; i += 1) {
        const coin = doc.createElement('span');
        coin.className = 'coin';
        coin.setAttribute('aria-hidden', 'true');
        host.append(coin);
        if (!coin.animate) { coin.remove(); return; }
        const angle = Math.random() * Math.PI * 2;
        const r = SPREAD_PX * (0.35 + Math.random() * 0.65);
        const at = (x, y, s, turn) => ({ transform: `translate(${x}px, ${y}px) scale(${s}) rotateY(${turn}deg)` });
        const anim = coin.animate(
          [at(origin.x, origin.y, 0.3, 0), { ...at(origin.x + Math.cos(angle) * r, origin.y + Math.sin(angle) * r, 1.15, 360), offset: 0.38 }, at(tx, ty, 0.6, 1080)],
          { duration: BASE_MS + i * STAGGER_MS, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'both' },
        );
        anim.onfinish = () => {
          coin.remove();
          ping(1 + i * 0.06);
          el.animate?.([{ scale: '1.25' }, { scale: '1' }], { duration: 160 });
        };
      }
    },
  };
}
