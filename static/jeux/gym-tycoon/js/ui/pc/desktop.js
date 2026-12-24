// Bureau du PC, « Fonte » : il prend toute la page quand le joueur est assis (ou depuis la vue plan). Fond d'écran, barre de menus,
// icônes, mission, fenêtres et Dock. Il coordonne ; les règles des fenêtres sont dans windows.js, le contenu dans apps/, et toute
// commande passe par la façade Game. Rien n'est sauvegardé : fenêtres et places vivent le temps de la page.
import { h, clear } from '../dom.js';
import { focusables } from '../../fp/focus.js';
import { stepText } from '../../fp/steps.js';
import { stepNow } from '../../fp/stepnow.js';
import { spokenAmount } from '../../fp/amounts.js';
import { momentOf } from '../../fp/moment.js';
import { APPS, APP_BY_ID } from './apps/index.js';
import { appIcon } from './icons.js';
import { badgesOf, pcClosing, stepApp } from './notify.js';
import { createLauncher } from './launcher.js';
import { createMenubar } from './menubar.js';
import { createMission } from './mission.js';
import { createWindowView } from './window.js';
import { wallpaper } from './wallpaper.js';
import { createDesk, openWindow, closeWindow, focusWindow, moveWindow, nudgeWindow, minimizeWindow, toggleMax, resizeDesk, rectOf, activeId, windowOf } from './windows.js';

export const DESK_MS = Object.freeze({ open: 260, close: 180 });
const ICON_COLS = 2; const NOOP = () => {};
const pageOf = (win) => ({ width: win.innerWidth, height: win.innerHeight, rem: parseFloat(win.getComputedStyle(win.document.documentElement).fontSize) || 16 });
const setText = (el, v) => { if (el.textContent !== v) el.textContent = v; };

// say(résultat, action, { written }) : retour d'une commande (ui/tell.js) ; startPlacing(machine) ; settingsForm() ; onLeave() : le joueur part
// (« Se lever », jour suivant, pose) ; onClosed() : le bureau a fini de se refermer ; onStep, onQuest : sons des fêtes ; page() : { width, height, rem } en pixels.
export function createDesktop({ game, say, face, machine, rid, startPlacing, startBuilding = null, startTraining = NOOP, settingsForm, onLeave, onClosed = NOOP, sound = NOOP, onStep = NOOP, onQuest = NOOP, openPhoto = NOOP, timers = globalThis, still = () => false, win = globalThis.window, page = () => pageOf(win) }) {
  const plan = game.plan(); let desk = null; let open = false; let timer = null; let club = ''; let badges = {}; let wanted = null; let closing = null; let spec = null; let opener = null; let day = null;
  const views = new Map(); const programs = new Map();

  const live = h('p', { class: 'sr', role: 'status', 'aria-live': 'polite' }); 
  // paid : la phrase dit déjà le montant ; le mouvement de caisse qui suit ne l'écrase pas.
  let paid = false; const announce = (text, o = {}) => { live.textContent = text; paid = Boolean(o.paid); };
  const menubar = createMenubar({ timers, still, onStand: () => onLeave(), onStep: () => { if (wanted) openApp(wanted); }, onAmount: (cents) => { if (paid) paid = false; else announce(spokenAmount(cents)); } });
  const wall = h('div', { class: 'pc-back', 'aria-hidden': 'true' });
  const icons = createLauncher({ apps: APPS, kind: 'desk', label: 'Bureau', cols: ICON_COLS, onOpen: (id) => openApp(id) });
  const dock = createLauncher({ apps: APPS, kind: 'dock', label: 'Dock', onOpen: (id) => openApp(id) });
  const mission = createMission({ timers, onStep, onQuest, onOpen: (id) => openApp(id), board: () => game.board?.() ?? null });
  const screen = h('div', { class: 'fp-monitor-screen' });
  const el = h('div', { class: 'fp-monitor pc', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'PC du bureau', 'data-calm': 'true' }, wall, menubar.el, icons.el, mission.el, screen, dock.el, mission.banner, live);
  el.hidden = true;

  // --- applications ---
  const tools = {
    game, face, machine, rid, timers, settingsForm, announce, stepApp: () => wanted, leave: () => onLeave(), redraw: () => refresh(), openApp: (id, o) => openApp(id, o),
    openPhoto: () => openPhoto(),
    // Le bouton « Placer » : le PC se referme d'un coup et la machine passe en main.
    place: (p) => startPlacing(p), build: startBuilding,
    // « Encore une série ? » : le PC se referme d'un coup, le joueur est à la machine.
    train: (itemId) => startTraining(itemId),
    // before(résultat) : ce que l'application retient avant d'être redessinée ; written : le refus s'écrit déjà dans la fenêtre.
    say(result, action, { before, written = false } = {}) { before?.(result); say(result, action, { written }); if (result?.ok === false && result.message) announce(result.message); refresh(); return result; },
  };
  const program = (id) => { if (!programs.has(id)) programs.set(id, APP_BY_ID[id].create(tools)); return programs.get(id); };
  // Nouveau dessin d'une fenêtre : défilement gardé, focus rendu au même bouton, sinon au corps de la fenêtre.
  function draw(id) {
    const view = views.get(id); if (!view) return;
    const active = el.ownerDocument?.activeElement; const inside = view.el.contains(active) && active !== view.head; const key = inside ? active.getAttribute?.('data-key') : null; const top = view.body.scrollTop;
    const app = program(id); if (app.tools) clear(view.tools).append(app.tools());
    clear(view.body).append(...app.draw()); view.body.scrollTop = app.rewind?.() ? 0 : top;
    // Rayon changé : le focus suit l'onglet choisi.
    const same = key?.startsWith('seg:') ? '[aria-selected="true"]' : `[data-key="${key}"]`;
    if (inside) ((key && view.el.querySelector(same)) || view.body).focus?.({ preventScroll: true });
  }
  function refresh() { if (!open) return; wanted = stepApp(game.state, plan); closing = pcClosing(game.state, plan); spec = stepNow(game.state)?.spec ?? null; badges = badgesOf(game, wanted); for (const w of desk.windows) draw(w.id); sync(); }

  // --- fenêtres ---
  const dockSpot = (id) => dock.button(id)?.getBoundingClientRect?.() ?? null;
  const apply = (next) => { if (next !== desk) { desk = next; sync(); } };
  function createView(id) {
    const a = APP_BY_ID[id];
    const view = createWindowView({ id, title: a.title, mark: appIcon(id, { day: game.state.day, small: true }), timers, still, dock: () => dockSpot(id), on: {
      focus: () => apply(focusWindow(desk, id)), close: () => closeApp(id), minimize: () => { apply(minimizeWindow(desk, id)); dock.focus(id); }, zoom: () => apply(toggleMax(desk, id)), nudge: (dx, dy) => apply(nudgeWindow(desk, id, dx, dy)),
      grab: () => { const r = rectOf(desk, id); return { x: r.x, y: r.y, rem: page().rem }; }, move: (x, y) => apply(moveWindow(desk, id, x, y)),
    } });
    views.set(id, view); screen.append(view.el);
    return view;
  }
  // Applique l'état des fenêtres à la page.
  function sync() {
    const active = activeId(desk);
    desk.windows.forEach((w, i) => (views.get(w.id) ?? createView(w.id)).place(rectOf(desk, w.id), { z: i + 1, active: w.id === active, max: w.max, fixed: desk.compact, min: w.min }));
    el.dataset.compact = String(desk.compact); icons.el.hidden = desk.compact;
    const s = game.state; const state = { badges, open: desk.windows.map((w) => w.id), day: s.day }; icons.update(state); dock.update(state); const hidden = game.grounds?.().shown === false ? ['expand'] : []; icons.hide(hidden); dock.hide(hidden);
    if (day !== s.day) { day = s.day; views.get('today')?.setMark(appIcon('today', { day, small: true })); }
    const look = `${s.clubName}|${s.paint.color}`; if (look !== club) { club = look; clear(wall).append(wallpaper({ name: s.clubName, color: s.paint.color })); }
  }
  // side 'right' : contre le bord droit (Finances, à côté d'Aujourd'hui). show : ce que l'application doit montrer d'abord (une offre du catalogue).
  function openApp(id, { side = null, show = null } = {}) {
    if (!open || !APP_BY_ID[id]) return;
    if (show) program(id).show?.(show);
    const fresh = !windowOf(desk, id); desk = openWindow(desk, id, APP_BY_ID[id].size, { side });
    if (fresh) { createView(id); draw(id); sound(); } else if (show) draw(id);
    sync(); views.get(id).head.focus({ preventScroll: true });
  }
  function closeApp(id) {
    const view = views.get(id); if (!view) return;
    programs.get(id)?.closed?.(); views.delete(id); view.close(); desk = closeWindow(desk, id); sync(); dock.focus(id);
  }

  // --- clavier : Tab reste dans le PC (sortie, étape, icônes, mission, fenêtres du devant vers le fond, Dock) ---
  function stops() {
    const inWindows = desk.windows.filter((w) => !w.min).reverse().flatMap((w) => focusables(views.get(w.id).el));
    return [menubar.stand, menubar.step.hidden ? null : menubar.step, ...(icons.el.hidden ? [] : focusables(icons.el)), ...focusables(mission.el), ...inWindows, ...focusables(dock.el)].filter(Boolean);
  }
  el.addEventListener('keydown', (e) => {
    el.dataset.calm = 'false'; if (e.key !== 'Tab') return;
    const list = stops(); const active = el.ownerDocument?.activeElement; let at = list.indexOf(active); e.preventDefault();
    // Focus sur un élément hors de la liste (corps d'une fenêtre) : on repart de l'en-tête de sa fenêtre.
    if (at < 0) at = list.findIndex((x) => [...views.values()].some((v) => v.head === x && v.el.contains(active)));
    list[at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + list.length) % list.length].focus();
  });
  const onResize = () => { if (desk) apply(resizeDesk(desk, page())); };
  win?.addEventListener?.('resize', onResize);

  // Au clavier, le focus retourne au bouton qui a ouvert le PC (vue plan) ; à la souris, il reste libre et Tab change de vue.
  function finish() {
    timers.clearTimeout(timer); timer = null; const back = el.dataset.calm === 'false' && opener?.tagName === 'BUTTON' ? opener : null; opener = null;
    el.hidden = true; el.dataset.state = 'closed'; onClosed(); back?.focus();
  }
  return {
    el,
    // Le bureau couvre la page : inutile de dessiner la salle dessous.
    get covers() { return open; },
    get windows() { return desk?.windows ?? []; },
    openApp,
    open() {
      timers.clearTimeout(timer); open = true; paid = false; opener = el.ownerDocument?.activeElement ?? null; desk = desk ? resizeDesk(desk, page()) : createDesk(page()); menubar.reset();
      el.hidden = false; el.dataset.calm = 'true'; el.dataset.state = 'opening'; timer = timers.setTimeout(() => { timer = null; el.dataset.state = 'open'; }, still() ? 0 : DESK_MS.open);
      refresh(); sound();
      // Focus sur l'application utile : son icône, ou celle du Dock si des fenêtres couvrent le bureau.
      (activeId(desk) || desk.compact ? dock : icons).focus(wanted ?? 'today');
    },
    // instant : une pose commence, le PC disparaît tout de suite.
    close({ instant = false } = {}) {
      if (!open) return;
      open = false; programs.forEach((p) => p.closed?.()); timers.clearTimeout(timer);
      if (instant || still()) { finish(); return; }
      el.dataset.state = 'closing'; timer = timers.setTimeout(finish, DESK_MS.close);
    },
    draw: refresh,
    // À chaque image. objective : Game.objective() ; point : lieu de l'étape (« dans la réserve »).
    update({ now, objective, point = null }) {
      const s = game.state; const app = wanted && open ? APP_BY_ID[wanted] : null; mission.update(objective, { plan, point, closing, spec, shown: open, app: app && { id: app.id, title: app.title } });
      if (!open) return;
      const active = activeId(desk); const t = (objective || closing?.app) && active ? stepText(objective, { plan, point, closing, spec }) : null;
      menubar.set({ club: s.clubName, app: active ? APP_BY_ID[active].title : 'Bureau', moment: momentOf(s).phrase, cashCents: s.cashCents, now, step: t && { title: t.title, index: t.index, count: t.count, open: app?.title ?? null, done: mission.done } });
    },
    dispose() { timers.clearTimeout(timer); win?.removeEventListener?.('resize', onResize); views.forEach((v) => v.dispose()); menubar.dispose(); mission.dispose(); el.remove(); },
  };
}
