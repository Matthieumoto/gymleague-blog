// Petits utilitaires DOM / SVG du jeu (indépendants du module de scène).
const SVG_NS = 'http://www.w3.org/2000/svg';

export function setAttrs(node, attrs) {
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
  return node;
}

export function svgEl(tag, attrs = {}, children = []) {
  const node = document.createElementNS(SVG_NS, tag);
  setAttrs(node, attrs);
  children.forEach((c) => node.append(c));
  return node;
}

// h('button', { class: 'x', type: 'button' }, 'texte', autreNoeud) : jamais de innerHTML sur du texte variable.
export function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v === false || v === null || v === undefined) return;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? '' : String(v));
  });
  children.flat().forEach((c) => { if (c !== null && c !== undefined && c !== false) node.append(c); });
  return node;
}

export function setText(node, value) {
  if (node && node.textContent !== value) node.textContent = value;
}
