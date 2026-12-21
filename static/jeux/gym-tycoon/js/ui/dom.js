// Construction DOM sans innerHTML : le texte variable passe toujours par textContent.
export function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat()) { if (kid === null || kid === undefined || kid === false) continue; el.append(kid.nodeType ? kid : document.createTextNode(String(kid))); }
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };
// Élément SVG : mêmes règles que h() (attributs posés un par un, aucun texte interprété comme du code).
const SVG_NS = 'http://www.w3.org/2000/svg';
export function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs ?? {})) { if (v === null || v === undefined || v === false) continue; el.setAttribute(k, v === true ? '' : String(v)); }
  for (const kid of kids.flat()) if (kid) el.append(kid);
  return el;
}
