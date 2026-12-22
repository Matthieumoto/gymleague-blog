// Focus d'un panneau modal : Tab et Maj+Tab bouclent à l'intérieur au lieu de partir vers la page cachée derrière.
const FOCUSABLE_TAGS = new Set(['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A']);

// Éléments où le focus peut aller, dans l'ordre du document (ni masqués, ni désactivés) ; tabindex="0" en ajoute un (en-tête de
// fenêtre), tabindex="-1" en retire un.
export function focusables(root) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children ?? []) {
      if (c.nodeType !== 1 || c.hidden) continue;
      const tab = c.getAttribute('tabindex');
      if ((FOCUSABLE_TAGS.has(c.tagName) && !c.disabled && tab !== '-1') || tab === '0') out.push(c);
      walk(c);
    }
  };
  walk(root);
  return out;
}
export function trapTab(el, e) {
  if (e.key !== 'Tab') return;
  const list = focusables(el);
  if (!list.length) return;
  const active = el.ownerDocument?.activeElement; const first = list[0]; const last = list[list.length - 1];
  const outside = active === el || !el.contains(active);
  if (e.shiftKey && (active === first || outside)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && (active === last || outside)) { e.preventDefault(); first.focus(); }
}
