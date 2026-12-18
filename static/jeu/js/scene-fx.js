// Effets ponctuels : célébrations. Particules en réserve, lumières éclair, caméra rebondissante.
import { THREE } from './three-setup.js';
import { createPool } from './scene-particles.js';
import { beam } from './scene-venue-kit.js';

const REDUCED_FACTOR = 0.35;
const tmp = new THREE.Color();
const rgbOf = (hex) => { tmp.set(hex); return [tmp.r, tmp.g, tmp.b]; };
const rand = (a, b) => a + Math.random() * (b - a);
const GOLD = [rgbOf('#ffd24a'), rgbOf('#fff1a8'), rgbOf('#ffb21e')];
const SPARK = [rgbOf('#fff6c8'), rgbOf('#ffd24a'), rgbOf('#ff9a2e')];
const CONFETTI = ['#ff6a13', '#ffd23f', '#f5f5f7', '#d2d2d7', '#ff8a1a', '#1d1d1f'].map(rgbOf);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Rebond amorti : démarre à 1, oscille, retombe à 0.
const bounce = (t, speed = 11, decay = 5) => Math.exp(-decay * t) * Math.cos(speed * t);

export function createFx(scene, hooks) {
  const root = new THREE.Group();
  scene.add(root);
  const sparks = createPool(root, 520, true);
  const confetti = createPool(root, 200, false);
    const flash = new THREE.PointLight('#ffffff', 0, 7, 1.5);
  root.add(flash);
  const state = { glow: 0, flash: 0, punch: null, pull: null, exposure: 0, sweep: null };
  const reduced = () => hooks.reduced();
  const amount = (n) => Math.max(1, Math.round(n * (reduced() ? REDUCED_FACTOR : 1)));

  function lightFlash(hex, power) {
    flash.color.set(hex); state.flash = Math.max(state.flash, power);
    const p = hooks.centerPos(); flash.position.set(p.x, p.y + 0.6, p.z + 0.4);
  }
  function radial(pool, n, o, c, speed, lifeRange, size, g = -7) {
    for (let i = 0; i < n; i += 1) {
      const th = Math.random() * 6.283; const ph = Math.acos(rand(-0.3, 1));
      const s = rand(speed * 0.4, speed);
      const col = typeof c === 'function' ? c() : c;
      pool.spawn(o.x, o.y, o.z, Math.sin(ph) * Math.cos(th) * s, Math.cos(ph) * s, Math.sin(ph) * Math.sin(th) * s,
        rand(lifeRange[0], lifeRange[1]), size * rand(0.7, 1.3), col[0], col[1], col[2], g);
    }
  }
  const kick = (amp, speed = 11, decay = 5) => { if (!reduced()) state.punch = { t0: performance.now(), amp, speed, decay }; };

  const effects = {
    crit() {
      const b = hooks.barPos();
      radial(sparks, amount(56), b, () => pick(SPARK), 5.4, [0.5, 1], 0.07);
      [1, -1].forEach((s) => radial(sparks, amount(14), { x: s * 0.85, y: b.y, z: b.z }, () => pick(SPARK), 3.4, [0.4, 0.8], 0.06));
      state.glow = 1; lightFlash('#ffd98a', 12); kick(0.075);
    },
    combo(power) {
      const p = Math.min(1, Math.max(0, power));
      const b = hooks.barPos();
      const cols = [rgbOf('#ffe27a'), rgbOf('#ff9a2e'), rgbOf(p > 0.6 ? '#ff7a2e' : '#ff6a13')];
      for (let i = 0; i < amount(14 + 56 * p); i += 1) {
        const c = pick(cols);
        sparks.spawn(b.x + rand(-0.95, 0.95), b.y + rand(-0.15, 0.2), b.z + rand(-0.12, 0.12), rand(-0.3, 0.3), rand(0.9, 2.6 + p * 1.5), rand(-0.3, 0.3),
          rand(0.5, 1.1), rand(0.06, 0.12) * (0.8 + p), c[0], c[1], c[2], 1.2);
      }
      radial(sparks, amount(10 + 24 * p), b, () => pick(SPARK), 3.2, [0.4, 0.8], 0.05);
      state.glow = Math.max(state.glow, 0.45 + 0.4 * p); lightFlash('#ff9a3d', 10 + 16 * p); kick(0.025 + 0.03 * p, 14, 6);
    },
    golden() {
      for (let i = 0; i < amount(90); i += 1) {
        const c = pick(GOLD);
        sparks.spawn(rand(-2, 2), rand(3.2, 4.6), rand(-1.8, 1), rand(-0.1, 0.1), rand(-2.6, -1.3), rand(-0.1, 0.1), rand(1.8, 2.8), rand(0.05, 0.1), c[0], c[1], c[2], -0.3);
      }
      for (let i = 0; i < amount(26); i += 1) {
        const c = pick(GOLD);
        confetti.spawn(rand(-1.8, 1.8), rand(3.2, 4.2), rand(-1.5, 0.8), rand(-0.2, 0.2), rand(-1.8, -1), 0, rand(2, 3), 0.075, c[0], c[1], c[2], -0.2, 1);
      }
      lightFlash('#ffd24a', 14); state.glow = Math.max(state.glow, 0.4); kick(0.03, 9, 4);
    },
    upgrade() {
      const c0 = rgbOf('#f2f4f8'); const c1 = rgbOf('#ffffff');
      for (let i = 0; i < amount(52); i += 1) {
        const a = (i / 52) * 6.283 + Math.random() * 0.1; const s = rand(2.2, 3.2); const c = i % 2 ? c0 : c1;
        sparks.spawn(0, 0.45, -0.2, Math.cos(a) * s, rand(0.6, 1.8), Math.sin(a) * s, rand(0.5, 0.9), rand(0.06, 0.1), c[0], c[1], c[2], -2);
      }
      lightFlash('#f2f4f8', 22); kick(0.045, 13, 6);
    },
    chapter() {
      for (let i = 0; i < amount(150); i += 1) {
        const c = pick(CONFETTI); const side = i % 2 ? 1 : -1;
        confetti.spawn(side * rand(1.2, 2.6), rand(3, 4.4), rand(-1.8, 1.2), -side * rand(0.3, 1.1), rand(-0.8, 0.4), rand(-0.3, 0.3), rand(2.6, 3.8), rand(0.07, 0.12), c[0], c[1], c[2], -1.6, 1);
      }
      lightFlash('#fff0b0', 20);
      if (!reduced()) state.sweep = { t0: performance.now(), dur: 1800 };
      kick(0.05, 10, 4);
    },
    rebirth() {
      const o = { x: 0, y: 0.8, z: -0.2 };
      radial(sparks, amount(240), o, () => pick([...GOLD, ...CONFETTI]), 9, [0.9, 1.8], 0.09, -2);
      for (let i = 0; i < amount(70); i += 1) {
        const c = pick(CONFETTI);
        confetti.spawn(rand(-0.5, 0.5), 0.8, rand(-0.6, 0.2), rand(-3, 3), rand(2, 6), rand(-3, 3), rand(1.6, 2.6), 0.1, c[0], c[1], c[2], -4, 1);
      }
      lightFlash('#ffffff', 60); state.glow = 1;
      hooks.overlayFlash(reduced() ? 0.35 : 1);
      if (!reduced()) { state.exposure = 2.4; state.pull = { t0: performance.now(), dur: 1900, amp: 0.38 }; }
    },
  };

  return {
    celebrate(kind, power = 1) { effects[kind]?.(power); },
    // Fait vivre les effets : t en secondes, now en ms.
    update(now, dt) {
      sparks.update(dt); confetti.update(dt);
      state.glow = Math.max(0, state.glow - dt * 1.6);
      hooks.setGlow(state.glow);
      state.flash = Math.max(0, state.flash - dt * 55 * Math.max(0.15, state.flash / 30));
      flash.intensity = state.flash;
      let factor = 1;
      if (state.punch) {
        const t = (now - state.punch.t0) / 1000;
        factor -= state.punch.amp * bounce(t, state.punch.speed, state.punch.decay);
        if (t > 1.2) state.punch = null;
      }
      if (state.pull) {
        const u = (now - state.pull.t0) / state.pull.dur;
        if (u >= 1) state.pull = null;
        else factor += state.pull.amp * Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 1.5 * (1 + 0.15 * bounce(u, 18, 4));
      }
      hooks.setCameraFactor(reduced() ? 1 : factor);
      state.exposure = Math.max(0, state.exposure - dt * 3.2);
      hooks.setExposureBoost(state.exposure);
      this.tickSweep(now);
    },
    tickSweep(now) {
      const s = state.sweep;
      if (!s) return;
      const u = (now - s.t0) / s.dur;
      if (u >= 1) { state.sweep.group?.removeFromParent(); state.sweep = null; return; }
      if (!s.group) {
        s.group = new THREE.Group();
        beam(s.group, [0, 4.6, 0], [0, 0.2, 0], 0.05, 0.9, '#fff3c0', 0.22);
        beam(s.group, [0, 4.6, 0], [0, 0.2, 0], 0.05, 0.9, '#f4f4f6', 0.12);
        s.group.children[1].rotation.z = 0.15;
        s.group.position.set(0, 0, -0.2);
        root.add(s.group);
      }
      s.group.rotation.z = Math.sin(u * 9) * 0.5 * (1 - u);
      s.group.rotation.y = u * 6;
      s.group.children.forEach((b) => { b.material.opacity = 0.2 * Math.sin(Math.PI * u); });
    },
    // Étincelles en étoile là où la plaque dorée vient d'être attrapée.
    pickup(p) {
      const o = { x: p.x, y: p.y - root.position.y, z: p.z };
      radial(sparks, amount(70), o, () => pick(SPARK), 2.6, [0.35, 0.9], 0.055, -1.5);
      lightFlash('#ffe27a', 10);
    },
    setScale(v) { sparks.setScale(v); confetti.setScale(v); },
    setRigY(y) { root.position.y = y; },
    dispose() { sparks.dispose(); confetti.dispose(); root.removeFromParent(); },
  };
}
