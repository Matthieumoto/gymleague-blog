// Animation de réclamation : le nombre de kg gagnés défile de 0 à sa valeur, avec une gerbe de pièces.
// Posée dans la fenêtre des quêtes (la fenêtre modale cache tout ce qui est en dehors). Sans animation si le mouvement réduit est demandé.
import { h } from './dom.js';
import { formatKg } from './format.js';

const COUNT_MS = 900;
const LIFETIME_MS = 2200;
const PARTICLES = 18;
const BURST_MIN_PX = 90;
const BURST_SPREAD_PX = 120;
const MAX_DELAY_MS = 120;

const easeOut = (u) => 1 - (1 - u) ** 3;
export const gainText = (kg) => `+${formatKg(kg)} kg`;

function countUp(node, kg) {
  const start = performance.now();
  const step = (now) => {
    const u = Math.min(1, (now - start) / COUNT_MS);
    node.textContent = gainText(kg * easeOut(u));
    if (u < 1 && node.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function bit(i, rand) {
  const angle = (i / PARTICLES) * Math.PI * 2 + rand() * 0.4;
  const dist = BURST_MIN_PX + rand() * BURST_SPREAD_PX;
  const node = h('i', { class: 'claim-bit' });
  node.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
  node.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
  node.style.setProperty('--d', `${Math.round(rand() * MAX_DELAY_MS)}ms`);
  return node;
}

export function createClaimFx(doc, { rand = Math.random } = {}) {
  const layer = doc.getElementById('claim-fx');
  return {
    // kg : total gagné ; count : nombre de récompenses réclamées ; frenzy : une frénésie démarre aussi.
    play({ kg = 0, count = 1, frenzy = false, reduced = false } = {}) {
      if (!layer) return false;
      const gained = Number.isFinite(kg) && kg > 0;
      const num = h('span', { class: 'claim-num num' }, gained ? gainText(reduced ? kg : 0) : 'Frénésie !');
      const sub = h('span', { class: 'claim-sub' }, count > 1 ? `${count} récompenses` : (gained && frenzy ? 'et une frénésie' : 'Récompense'));
      const nodes = [h('div', { class: 'claim-pop' }, num, sub)];
      if (!reduced) for (let i = 0; i < PARTICLES; i += 1) nodes.push(bit(i, rand));
      layer.append(...nodes);
      if (gained && !reduced) countUp(num, kg);
      setTimeout(() => nodes.forEach((n) => n.remove()), LIFETIME_MS);
      return true;
    },
  };
}
