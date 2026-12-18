// Messages à l'écran : toast, grande bannière (file d'attente), toast de succès brillant, flash blanc.
import { h } from './dom.js';

const TOAST_MS = 2800;
const BIG_TOAST_MS = 4200;
const BANNER_MS = 2500;
const SHINE_MS = 3300;
const SHINE_QUEUED_MS = 1400; // d'autres succès attendent : on enchaîne plus vite
const FLASH_MS = 900;
const TOAST_GAP_MS = 250; // pause entre deux messages mis en file

// Redémarre une animation CSS portée par la classe `is-on`.
function replay(node, cls, ms, timerKey, timers) {
  clearTimeout(timers[timerKey]);
  node.classList.remove(cls);
  void node.offsetWidth; // force le recalcul pour relancer l'animation
  node.classList.add(cls);
  timers[timerKey] = setTimeout(() => node.classList.remove(cls), ms);
}

export function createBanners(doc) {
  const $ = (id) => doc.getElementById(id);
  const toastEl = $('toast');
  const live = $('live');
  const bannerEl = $('banner');
  const shineEl = $('shine');
  const flashEl = $('flash');
  const timers = {};
  const queue = [];
  let bannerBusy = false;
  const shines = [];
  let shineBusy = false;
  let toastBusyUntil = 0; // instant où la zone de toast est libre, messages en file compris

  const announce = (message) => {
    live.textContent = '';
    setTimeout(() => { live.textContent = message; }, 40);
  };

  function fill(node, title, sub) {
    node.replaceChildren(title, ...(sub ? [h('small', {}, sub)] : []));
  }

  function nextBanner() {
    const item = queue.shift();
    if (!item) { bannerBusy = false; return; }
    bannerBusy = true;
    bannerEl.dataset.kind = item.kind;
    fill(bannerEl, item.title, item.sub);
    replay(bannerEl, 'is-on', BANNER_MS, 'banner', timers);
    announce(item.sub ? `${item.title}. ${item.sub}` : item.title);
    setTimeout(nextBanner, BANNER_MS + 100);
  }

  // Le calque « popover » passe au-dessus des fenêtres modales (calendrier), qui cacheraient sinon le message.
  function raise(node) {
    if (!node.showPopover) return;
    node.setAttribute('popover', 'manual');
    try { node.hidePopover(); } catch { /* déjà fermé */ }
    try { node.showPopover(); } catch { /* reste dans la page */ }
  }

  // Les succès s'enchaînent : aucun n'écrase le précédent.
  function nextShine() {
    const item = shines.shift();
    if (!item) { shineBusy = false; try { shineEl.hidePopover?.(); } catch { /* déjà fermé */ } return; }
    shineBusy = true;
    const ms = shines.length > 0 ? SHINE_QUEUED_MS : SHINE_MS;
    fill(shineEl, item.title, item.sub);
    raise(shineEl);
    shineEl.style.animationDuration = `${ms - 100}ms`;
    replay(shineEl, 'is-on', ms, 'shine', timers);
    announce(item.sub ? `${item.title}. ${item.sub}` : item.title);
    setTimeout(nextShine, ms + 50);
  }

  return {
    // Message bref : jamais à chaque clic.
    toast(message, { big = false, ms = 0 } = {}) {
      const duration = ms || (big ? BIG_TOAST_MS : TOAST_MS);
      toastEl.textContent = message;
      toastEl.classList.toggle('is-big', big);
      toastEl.classList.add('is-on');
      clearTimeout(timers.toast);
      timers.toast = setTimeout(() => toastEl.classList.remove('is-on'), duration);
      toastBusyUntil = Date.now() + duration;
      announce(message);
    },
    // Comme toast, mais après le message en cours (texte d'histoire, nouveau rang) au lieu de l'effacer ; les messages s'enchaînent.
    toastLater(message, opts = {}) {
      const wait = toastBusyUntil - Date.now();
      if (wait <= 0) { this.toast(message, opts); return; }
      const duration = opts.ms || (opts.big ? BIG_TOAST_MS : TOAST_MS);
      toastBusyUntil += TOAST_GAP_MS + duration;
      setTimeout(() => this.toast(message, opts), wait + TOAST_GAP_MS);
    },
    // Grande bannière : TU AS DÉPASSÉ…, chapitre atteint, Rebirth. Les bannières s'enchaînent sans se chevaucher.
    banner(title, { sub = '', kind = 'default' } = {}) {
      if (queue.length >= 3) queue.shift();
      queue.push({ title, sub, kind });
      if (!bannerBusy) nextBanner();
    },
    shine(title, sub = '') {
      shines.push({ title, sub });
      if (!shineBusy) nextShine();
    },
    flash() { replay(flashEl, 'is-on', FLASH_MS, 'flash', timers); },
    announce,
  };
}
