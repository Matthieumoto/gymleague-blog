// Faux DOM minimal pour tester la couche première personne sous Node (sans navigateur).
// Sélecteurs gérés : tag, .classe, #id, [attr], [attr="v"] et leurs combinaisons simples (sans descendant).
class FakeClassList {
  constructor(owner) { this.owner = owner; this.set = new Set(); }
  add(...c) { c.forEach((x) => this.set.add(x)); }
  remove(...c) { c.forEach((x) => this.set.delete(x)); }
  toggle(c, force) { const on = force === undefined ? !this.set.has(c) : force; if (on) this.set.add(c); else this.set.delete(c); return on; }
  contains(c) { return this.set.has(c); }
  toString() { return [...this.set].join(' '); }
}

export class FakeText {
  constructor(text) { this.nodeType = 3; this.data = String(text); this.parentNode = null; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}

const SELECTOR = /^([a-z0-9-]*)((?:[.#][\w-]+)*)((?:\[[\w-]+(?:="[^"]*")?\])*)$/i;
function compile(sel) {
  const m = SELECTOR.exec(sel.trim());
  if (!m) throw new Error(`sélecteur non géré par le faux DOM : ${sel}`);
  const [, tag, simple, attrs] = m;
  const classes = [...simple.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  const ids = [...simple.matchAll(/#([\w-]+)/g)].map((x) => x[1]);
  const attrTests = [...attrs.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].map((x) => [x[1], x[2]]);
  return (n) => (!tag || n.tagName === tag.toUpperCase())
    && classes.every((c) => n.classList.contains(c))
    && ids.every((id) => n.getAttribute('id') === id)
    && attrTests.every(([k, v]) => (v === undefined ? n.hasAttribute(k) : n.getAttribute(k) === v));
}

export class FakeElement {
  constructor(tag, doc) {
    this.nodeType = 1; this.tagName = String(tag).toUpperCase(); this.ownerDocument = doc; this.children = []; this.parentNode = null;
    this.attrs = new Map(); this.classList = new FakeClassList(this); this.dataset = {}; this.style = {}; this.listeners = {};
    this.hidden = false; this.value = ''; this.checked = false; this.disabled = false;
  }
  get className() { return this.classList.toString(); }
  set className(v) { this.classList.set = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get id() { return this.getAttribute('id') ?? ''; }
  get textContent() { return this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; if (String(v) !== '') this.append(new FakeText(v)); }
  get firstChild() { return this.children[0] ?? null; }
  setAttribute(k, v) { if (k === 'class') this.className = v; this.attrs.set(k, String(v)); }
  getAttribute(k) { return k === 'class' ? this.className : (this.attrs.get(k) ?? null); }
  hasAttribute(k) { return k === 'class' ? this.classList.set.size > 0 : this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  append(...kids) {
    for (const k of kids) {
      if (k.parentNode) k.parentNode.children = k.parentNode.children.filter((c) => c !== k);
      k.parentNode = this; this.children.push(k);
    }
  }
  replaceChildren(...kids) { this.children.forEach((c) => { c.parentNode = null; }); this.children = []; this.append(...kids); }
  remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((c) => c !== this); this.parentNode = null; }
  contains(n) { for (let p = n; p; p = p.parentNode) if (p === this) return true; return false; }
  focus() { this.ownerDocument.activeElement = this; }
  blur() { if (this.ownerDocument.activeElement === this) this.ownerDocument.activeElement = null; }
  click() { this.fire('click'); }
  // Évènement qui remonte aux parents (comme un vrai clic ou une touche).
  fire(type, init = {}) {
    const ev = { type, target: this, defaultPrevented: false, stopped: false, repeat: false, ...init };
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    ev.stopPropagation = () => { ev.stopped = true; };
    for (let n = this; n && !ev.stopped; n = n.parentNode) { ev.currentTarget = n; (n.listeners[type] || []).slice().forEach((fn) => fn(ev)); }
    return ev;
  }
  querySelectorAll(sel) {
    const test = compile(sel); const out = [];
    const walk = (n) => n.children.forEach((c) => { if (c.nodeType === 1) { if (test(c)) out.push(c); walk(c); } });
    walk(this); return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

export class FakeTarget {
  constructor() { this.listeners = {}; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  count(type) { return (this.listeners[type] || []).length; }
  fire(type, init = {}) {
    const ev = { type, target: this, defaultPrevented: false, repeat: false, ...init };
    ev.preventDefault = () => { ev.defaultPrevented = true; };
    ev.stopPropagation = () => {};
    (this.listeners[type] || []).slice().forEach((fn) => fn(ev));
    return ev;
  }
}

export function createFakeDocument() {
  const doc = new FakeTarget();
  Object.assign(doc, {
    activeElement: null, pointerLockElement: null, visibilityState: 'visible', exitCalls: 0,
    createElement: (tag) => new FakeElement(tag, doc),
    createElementNS: (ns, tag) => Object.assign(new FakeElement(tag, doc), { namespaceURI: ns }),
    createTextNode: (text) => new FakeText(text),
    exitPointerLock() { doc.exitCalls += 1; const was = doc.pointerLockElement; doc.pointerLockElement = null; if (was) doc.fire('pointerlockchange'); },
  });
  doc.body = doc.createElement('body');
  return doc;
}

// Installe un faux document global (h() de ui/dom.js lit document) ; restore() remet l'ancien.
export function installFakeDocument() {
  const before = globalThis.document;
  const doc = createFakeDocument();
  globalThis.document = doc;
  return { doc, restore: () => { if (before === undefined) delete globalThis.document; else globalThis.document = before; } };
}

// Faux minuteurs pilotés à la main : run(ms) avance le temps et lance ce qui est échu.
export function fakeTimers() {
  let now = 0; let seq = 0; const pending = new Map();
  const add = (fn, ms, every) => { seq += 1; pending.set(seq, { fn, at: now + ms, every }); return seq; };
  return {
    setTimeout: (fn, ms = 0) => add(fn, ms, 0),
    clearTimeout: (id) => pending.delete(id),
    setInterval: (fn, ms) => add(fn, ms, ms),
    clearInterval: (id) => pending.delete(id),
    get size() { return pending.size; },
    run(ms) {
      const end = now + ms;
      for (;;) {
        const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        const [id, t] = due; now = t.at;
        if (t.every) t.at += t.every; else pending.delete(id);
        t.fn();
      }
      now = end;
    },
  };
}
