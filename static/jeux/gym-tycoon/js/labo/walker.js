// Visite à pied : clic pour capturer la souris, ZQSD ou flèches pour marcher, Maj pour courir. Sans capture (navigateur intégré),
// on regarde autour de soi en faisant glisser la souris. Calculs de regard et de marche : fp/controls.js.
import { look, moveIntent, smoothToward } from '../fp/controls.js';
import { EYE, walk } from './plan.js';

const CODES = Object.freeze({ KeyW: 'forward', ArrowUp: 'forward', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', ShiftLeft: 'run', ShiftRight: 'run' });
const RISE = 5;                      // 1/s : retour à la hauteur des yeux en quittant un point de vue
const FREE_FOV = 70;
const SLIDE = 4;                     // pixels : au-delà, c'est un glisser, pas un clic

// count : nombre de points de vue ouverts par les touches 1, 2, 3…
export function createWalker(canvas, first, { onView = () => {}, count = 5 } = {}) {
  let pose = { ...first }; let locked = false; let drag = null; let pressed = null; const keys = {};
  const held = () => ({ forward: false, back: false, left: false, right: false, run: false, ...keys });
  const turn = (dx, dy) => { pose = { ...pose, ...look(pose, dx, dy) }; };

  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; pressed = drag; });
  window.addEventListener('pointermove', (e) => { if (locked) { turn(e.movementX, e.movementY); return; } if (!drag) return; turn(drag.x - e.clientX, drag.y - e.clientY); drag = { x: e.clientX, y: e.clientY }; });
  window.addEventListener('pointerup', () => { drag = null; });
  canvas.addEventListener('click', (e) => { const slid = pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > SLIDE; if (slid || locked || typeof canvas.requestPointerLock !== 'function') return; const p = canvas.requestPointerLock(); p?.catch?.(() => {}); });   // refus : le glisser reste disponible
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; document.body.classList.toggle('visite', locked); });
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (Object.hasOwn(CODES, e.code)) { keys[CODES[e.code]] = true; e.preventDefault(); return; }
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code); if (digit && Number(digit[1]) <= count) onView(Number(digit[1]) - 1);
  });
  window.addEventListener('keyup', (e) => { if (Object.hasOwn(CODES, e.code)) keys[CODES[e.code]] = false; });
  window.addEventListener('blur', () => { for (const k of Object.keys(keys)) keys[k] = false; });

  return {
    get pose() { return pose; },
    goTo(view) { pose = { ...view }; },
    update(dt) {
      const m = moveIntent(held(), pose.yaw); if (!m.moving) return pose;
      const at = walk(pose, m.x * dt, m.z * dt); pose = { ...pose, ...at, y: smoothToward(pose.y, EYE, dt, RISE), fov: smoothToward(pose.fov, FREE_FOV, dt, RISE) };
      return pose;
    },
  };
}
