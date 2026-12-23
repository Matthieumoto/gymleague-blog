// Carte de la photo avant / après : l'image, l'enregistrer, la partager si le navigateur sait le faire, fermer. Rien ne part tout seul : chaque
// bouton est un geste du joueur. Ouverte une fois la salle propre, puis à la demande depuis l'application Style du PC.
import { h } from './dom.js';
import { trapTab } from '../fp/focus.js';
import { PHOTO, altText } from '../fp/photo-layout.js';
import { PHOTO_TEXT } from '../data/renov-text.js';

// Le navigateur accepte-t-il de partager ce fichier ?
export function canShare(file, nav = globalThis.navigator) { try { return Boolean(file && nav?.canShare?.({ files: [file] }) && typeof nav.share === 'function'); } catch { return false; } }

// photo : createPhoto ou createHeroPhoto ; text : ses mots ; id : repère du titre dans la page ; still() : animations réduites ; onClose() : la carte vient
// de se fermer. open(info) : info.title et info.alt remplacent le titre et la description de l'image.
export function createPhotoCard({ root, photo, text: TEXT = PHOTO_TEXT, id = 'photo-title', still = () => false, onClose = () => {}, urls = globalThis.URL, nav = globalThis.navigator }) {
  let shot = null; let url = null; let isOpen = false; let turn = 0; let back = null;
  const img = h('img', { class: 'photo-img', alt: '', width: PHOTO.w, height: PHOTO.h }); const wait = h('p', { class: 'photo-wait' }, TEXT.wait); const status = h('p', { class: 'photo-status', role: 'status' });
  const save = h('button', { type: 'button', class: 'goal-btn', onclick: () => download() }, TEXT.save); const share = h('button', { type: 'button', class: 'quiet', onclick: () => send() }, TEXT.share); const close = h('button', { type: 'button', class: 'quiet', onclick: () => api.close() }, TEXT.close);
  const title = h('h2', { id }, TEXT.title ?? ''); const el = h('div', { class: 'photo-card', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': id }, h('div', { class: 'photo-panel' }, h('div', { class: 'photo-frame' }, img, wait), h('div', { class: 'photo-side' }, title, h('p', {}, TEXT.lead), h('div', { class: 'photo-actions' }, save, share, close), status))); el.hidden = true; root.append(el);
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); api.close(); return; } trapTab(el, e); });
  function forget() { if (url) urls.revokeObjectURL(url); url = null; shot = null; img.hidden = true; img.removeAttribute?.('src'); }
  function download() { if (!shot) return; const a = h('a', { href: url, download: shot.file.name }); root.append(a); a.click(); a.remove(); status.textContent = TEXT.sent; }
  async function send() { if (!shot) return; try { await nav.share({ files: [shot.file], title: title.textContent }); } catch (err) { if (err?.name !== 'AbortError') status.textContent = TEXT.refused; } }
  const api = {
    el, get isOpen() { return isOpen; },
    // La prise de vue dure moins d'une seconde : la carte s'ouvre d'abord, l'image arrive ensuite.
    async open(info) {
      if (isOpen) return; isOpen = true; turn += 1; const mine = turn; forget(); back = globalThis.document?.activeElement ?? null; if (info.title) title.textContent = info.title; status.textContent = ''; wait.textContent = TEXT.wait; wait.hidden = false; save.disabled = true; share.hidden = true; el.dataset.still = String(still()); el.hidden = false; close.focus();
      try { const made = await photo.take(info); if (mine !== turn || !isOpen) return; shot = made; url = urls.createObjectURL(made.file); img.src = url; img.alt = info.alt ?? altText(info.club); img.hidden = false; wait.hidden = true; save.disabled = false; share.hidden = !canShare(made.file, nav); save.focus(); } catch (err) { console.error('Gym Tycoon : photo impossible', err); if (mine === turn) wait.textContent = TEXT.failed; }
    },
    close() { if (!isOpen) return; isOpen = false; turn += 1; el.hidden = true; forget(); back?.focus?.(); back = null; onClose(); },
    dispose() { api.close(); el.remove(); },
  };
  return api;
}
