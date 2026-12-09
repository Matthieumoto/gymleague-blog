// Éléments communs aux lieux de compétition : plateau, table des 3 juges (lampes), rampe d'éclairage, flashs, bâches et écrans plats.
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, canvasTex, setTile, softSprite, instanced, UNIT_CYL } from './scene-venue-kit.js';
import { parquetTex, tilesTex, marbleTex } from './scene-textures.js';

export const ORANGE = '#ff6a13';

// Plateau surélevé : tranche sombre, dessus bois / caoutchouc / marbre, liseré fin tout autour.
export function platformSlab(group, height, x0, x1, z0, z1, trimColor, kind = 'wood') {
  const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
  const w = x1 - x0; const d = z1 - z0;
  box(group, w, height, d, mat('#2a2b2e', { roughness: 0.6 }), cx, height / 2, cz);
  const surfaces = {
    wood: () => mat('#ffffff', { map: setTile(parquetTex('#bfa27c', 31), w, d, 2.2), roughness: 0.5 }),
    dark: () => mat('#ffffff', { map: setTile(tilesTex('#2c2d31', 12), w, d, 1), roughness: 0.45 }),
    marble: () => mat('#ffffff', { map: setTile(marbleTex('#ebe5d9', '#aaa08e', 17), w, d, 2.4), roughness: 0.2 }),
  };
  const top = new THREE.Mesh(new THREE.PlaneGeometry(w, d), surfaces[kind]());
  top.rotation.x = -Math.PI / 2; top.position.set(cx, height + 0.002, cz); top.receiveShadow = true; group.add(top);
  const trim = metal(trimColor, 0.3);
  const t = 0.04;
  [[w, t, cx, z0 + t / 2], [w, t, cx, z1 - t / 2]].forEach(([ww, tt, x, z]) => box(group, ww, 0.012, tt, trim, x, height + 0.006, z));
  [[t, d, x0 + t / 2, cz], [t, d, x1 - t / 2, cz]].forEach(([tt, dd, x, z]) => box(group, tt, 0.012, dd, trim, x, height + 0.006, z));
  return { top };
}

// Table des 3 juges : nappe, trois lampes. `flash()` les allume en blanc un court instant.
export function judgesTable(group, cx, z, cloth, accent) {
  const lamps = [];
  box(group, 3.1, 0.06, 0.9, mat('#f2f2f4', { roughness: 0.5 }), cx, 0.8, z);
  box(group, 3.1, 0.74, 0.04, mat(cloth, { roughness: 0.8 }), cx, 0.4, z + 0.42);
  box(group, 3.1, 0.05, 0.05, mat(accent, { roughness: 0.5 }), cx, 0.76, z + 0.45);
  [-1, 0, 1].forEach((k) => {
    const x = cx + k * 0.95;
    box(group, 0.3, 0.05, 0.16, mat('#2a2b2e'), x, 0.855, z + 0.3);
    box(group, 0.12, 0.16, 0.04, mat('#3b3c40'), x, 0.96, z + 0.28);
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18), new THREE.MeshStandardMaterial({ color: '#34353a', emissive: '#ffffff', emissiveIntensity: 0.05, roughness: 0.4 }));
    lens.rotation.x = Math.PI / 2; lens.position.set(x, 1.0, z + 0.32); group.add(lens);
    lamps.push(lens);
  });
  let on = -10;
  return {
    flash(t) { on = t; },
    update(t) {
      const u = Math.max(0, 1 - (t - on) / 0.7);
      lamps.forEach((l) => { l.material.emissiveIntensity = 0.05 + u * u * 4; l.material.color.set(u > 0.05 ? '#ffffff' : '#34353a'); });
    },
  };
}

// Rampe d'éclairage : poutre en treillis suspendue et projecteurs noirs à lentille blanche (pas de faisceau dessiné).
export function lightingRamp(group, xs, y, z, tilt = 0.5) {
  const steel = metal('#a9acb3', 0.4);
  const len = xs[xs.length - 1] - xs[0] + 1;
  const cx = (xs[0] + xs[xs.length - 1]) / 2;
  box(group, len, 0.1, 0.1, steel, cx, y, z, { cast: false });
  box(group, len, 0.1, 0.1, steel, cx, y - 0.28, z, { cast: false });
  const rods = [xs[0] - 0.3, xs[xs.length - 1] + 0.3].map((x) => ({ p: [x, y + 1.4, z], s: [0.02, 2.8, 0.02] }));
  const bodies = xs.map((x) => ({ p: [x, y - 0.5, z], s: [0.13, 0.3, 0.13], r: [-tilt, 0, 0] }));
  const lenses = xs.map((x) => ({ p: [x, y - 0.5 - Math.cos(tilt) * 0.15, z + Math.sin(tilt) * 0.15], s: [0.105, 0.012, 0.105], r: [-tilt, 0, 0] }));
  instanced(group, UNIT_CYL, steel, rods);
  instanced(group, UNIT_CYL, mat('#17181b', { roughness: 0.4, metalness: 0.4 }), bodies);
  const lensMat = new THREE.MeshBasicMaterial({ color: '#fff8ee' });
  instanced(group, UNIT_CYL, lensMat, lenses);
  return { update() {} };
}

// Flashs d'appareils photo au fond de la salle : quelques points blancs qui s'éclairent un instant.
export function cameraFlashes(group, count, min, max) {
  const sprites = [];
  const tex = softSprite();
  for (let i = 0; i < count; i += 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.position.set(min[0] + Math.random() * (max[0] - min[0]), min[1] + Math.random() * (max[1] - min[1]), min[2] + Math.random() * (max[2] - min[2]));
    s.userData = { born: -10 };
    group.add(s); sprites.push(s);
  }
  let nextAuto = 0;
  const fire = (t) => { const s = sprites[Math.floor(Math.random() * sprites.length)]; s.userData.born = t; s.position.x = min[0] + Math.random() * (max[0] - min[0]); s.position.y = min[1] + Math.random() * (max[1] - min[1]); };
  return {
    burst(t, n, reduced) { for (let i = 0; i < (reduced ? 1 : n); i += 1) fire(t); },
    update(t, reduced) {
      if (t > nextAuto) { nextAuto = t + 0.8 + Math.random() * 1.8; if (!reduced) fire(t); }
      sprites.forEach((s) => {
        const u = (t - s.userData.born) / 0.2;
        const a = u >= 0 && u < 1 ? (1 - u) ** 2 : 0;
        s.material.opacity = a * 0.8; s.scale.setScalar(0.2 + a * 0.6);
      });
    },
  };
}

// Bâche de fond type « step and repeat » : mot-symbole répété, bande orange en pied. Toujours lisible quel que soit le cadrage.
export function backdropTexture(label) {
  return canvasTex(512, 256, (g, w, h) => {
    g.fillStyle = '#f6f6f7'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d1d1f'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 2; col += 1) {
        const x = (col + 0.5) * (w / 2) + (row % 2 ? w / 4 : 0) - (row % 2 ? w / 2 * 0 : 0);
        const y = 38 + row * 62;
        g.font = '800 26px system-ui, sans-serif';
        g.fillText('GYM LEAGUE', x, y);
        g.fillStyle = ORANGE; g.fillRect(x - 8, y + 18, 16, 3); g.fillStyle = '#1d1d1f';
      }
    }
    g.fillStyle = ORANGE; g.fillRect(0, h - 36, w, 12);
    g.fillStyle = '#1d1d1f'; g.font = '700 14px system-ui, sans-serif'; g.fillText(label, w / 2, h - 12);
  });
}

// Écran plat : fond graphite, mot-symbole blanc, filet orange (dessiné une fois, aucun redessin).
export function flatScreenTexture(line1, line2, w = 512, h = 256) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5f5f7'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${Math.round(h * 0.22)}px system-ui, sans-serif`; g.fillText(line1, w / 2, h * 0.42);
    g.fillStyle = ORANGE; g.fillRect(w / 2 - w * 0.08, h * 0.58, w * 0.16, 4);
    g.fillStyle = '#9a9aa0'; g.font = `600 ${Math.round(h * 0.09)}px system-ui, sans-serif`; g.fillText(line2, w / 2, h * 0.7);
  });
}

export { cyl };
