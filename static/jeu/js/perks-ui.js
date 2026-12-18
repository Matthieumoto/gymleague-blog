// Tuiles des bonus à achat unique, au-dessus des améliorations. La ligne sous les tuiles décrit celle survolée ou ciblée.
import { h, setText } from './dom.js';
import { PERKS, nextPerks, perkCount, perkMult } from './perks.js';
import { formatKg } from './format.js';

export function createPerksUi(doc, { onBuy }) {
  const list = doc.getElementById('perk-list');
  const info = doc.getElementById('perk-info');
  if (!list || !info) return { render() {} }; // vieux index.html encore en cache
  let sig = '';
  let hovered = null;
  let last = null;
  const pct = (m) => Math.round((m - 1) * 100);
  const summary = (s) => `${perkCount(s)}/${PERKS.length} · main +${pct(perkMult(s, 'click'))} % · coach +${pct(perkMult(s, 'auto'))} % · tout +${pct(perkMult(s, 'all'))} %`;
  const describe = () => setText(info, hovered ? `${hovered.name} : ${hovered.description} (${formatKg(hovered.cost)} kg)` : summary(last));

  function tile(perk, affordable) {
    const point = (on) => () => { hovered = on ? perk : null; describe(); };
    return h('li', {}, h('button', {
      type: 'button', class: `perk perk-${perk.kind}${affordable ? ' is-affordable' : ''}`, 'data-perk': perk.id,
      'aria-disabled': affordable ? false : 'true', 'aria-label': `${perk.name} : ${perk.description}, ${formatKg(perk.cost)} kg`,
      title: `${perk.name} — ${perk.description} — ${formatKg(perk.cost)} kg`,
      onclick: () => onBuy(perk.id), onpointerenter: point(true), onpointerleave: point(false), onfocus: point(true), onblur: point(false),
    }, h('span', { class: 'perk-icon', 'aria-hidden': 'true' }, perk.icon), h('span', { class: 'perk-level num', 'aria-hidden': 'true' }, String(perk.tier + 1))));
  }

  return {
    render(state) {
      last = state;
      const next = nextPerks(state);
      const key = next.map((p) => `${p.id}:${state.kg >= p.cost}`).join('|');
      if (key !== sig) {
        sig = key;
        if (hovered && !next.includes(hovered)) hovered = null;
        list.replaceChildren(...next.map((p) => tile(p, state.kg >= p.cost)));
      }
      describe();
    },
  };
}
