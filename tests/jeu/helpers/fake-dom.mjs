// Mini DOM de test : juste assez pour exécuter les modules d'interface sous Node (pas de navigateur disponible).
class FakeClassList {
  constructor() { this.set = new Set(); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  toggle(c, force) { const on = force === undefined ? !this.set.has(c) : force; if (on) this.set.add(c); else this.set.delete(c); return on; }
  contains(c) { return this.set.has(c); }
}

export class FakeNode {
  constructor(tag = 'div') {
    this.tagName = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.style = { setProperty: (k, v) => { this.style[k] = v; } }; this.dataset = {};
    this.classList = new FakeClassList(); this._text = ''; this.hidden = false; this.disabled = false; this.isConnected = true; this.offsetWidth = 1;
    this.open = false; this.parent = null;
  }
  get textContent() { return this._text + this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(v) { this._text = String(v); this.children = []; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k === 'class') this.classList = Object.assign(new FakeClassList(), { set: new Set(String(v).split(/\s+/).filter(Boolean)) }); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, extra = {}) { (this.listeners[type] || []).forEach((fn) => fn({ target: this, currentTarget: this, detail: 1, pointerType: 'mouse', button: 0, stopPropagation() {}, ...extra })); }
  append(...kids) { kids.forEach((k) => { if (k instanceof FakeNode) k.parent = this; this.children.push(typeof k === 'string' || k instanceof FakeNode ? k : String(k)); }); }
  replaceChildren(...kids) { this._text = ''; this.children = []; this.append(...kids); }
  before() {}
  after() {}
  remove() { if (this.parent) this.parent.children = this.parent.children.filter((c) => c !== this); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  querySelectorAll(sel) {
    const out = [];
    const match = (n) => (sel.startsWith('.') ? n.classList.contains(sel.slice(1)) : sel.startsWith('[data-amount]') ? 'data-amount' in n.attrs : n.tagName === sel);
    const walk = (n) => n.children.forEach((c) => { if (c instanceof FakeNode) { if (match(c)) out.push(c); walk(c); } });
    walk(this);
    return out;
  }
  showModal() { this.open = true; }
  close() { this.open = false; this.dispatch('close'); }
  get clientWidth() { return 100; }
}

export function installFakeDom(ids) {
  const registry = new Map(ids.map((id) => [id, new FakeNode(id.includes('btn') ? 'button' : 'div')]));
  const doc = {
    getElementById: (id) => registry.get(id) ?? null,
    createElement: (tag) => new FakeNode(tag),
    createElementNS: (_ns, tag) => new FakeNode(tag),
    querySelectorAll: () => [],
    querySelector: () => null,
    visibilityState: 'visible',
    addEventListener() {},
  };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = (fn) => setTimeout(() => fn(performance.now()), 0);
  return { doc, registry };
}

export const HUD_IDS = [
  'stat-kg', 'stat-reps', 'stat-rate', 'stat-bar', 'rank-name', 'rank-next', 'rank-meter', 'sheet-count', 'goal-label', 'goal-meter',
  'goal-remaining', 'chip-rebirths', 'chip-trophies', 'chip-ladder', 'rebirth-btn', 'rebirth-sub', 'achievements-count', 'combo',
  'combo-label', 'combo-fill', 'boosts', 'wheel-btn', 'wheel-badge', 'wheel-label', 'quests-badge', 'outfits-badge', 'journal-badge', 'achievements-badge', 'ad-boost-btn', 'upgrade-list', 'quest-list', 'claim-box', 'claim-list', 'claim-title', 'claim-all',
  'toast', 'live', 'banner', 'shine', 'flash', 'dialog', 'golden',
];
