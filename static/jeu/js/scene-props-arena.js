// Décors des lieux 5 à 7 : compétition régionale, championnat national, championnat d'Europe.
// Plateau, table des juges, bâche ou écrans plats, rampes d'éclairage. Bannières orange, blanc et graphite.
import { THREE } from './three-setup.js';
import { mat, metal, box, cyl, canvasTex, panel } from './scene-venue-kit.js';
import { platformSlab, judgesTable, lightingRamp, cameraFlashes, backdropTexture, flatScreenTexture, ORANGE } from './scene-props-stage.js';

const screenPanel = (group, w, h, tex, x, y, z) => {
  box(group, w + 0.2, h + 0.2, 0.1, mat('#17181b', { roughness: 0.4 }), x, y, z);
  return panel(group, w, h, new THREE.MeshBasicMaterial({ map: tex }), x, y, z + 0.06);
};

function regional(group, { def }) {
  platformSlab(group, def.platform, -3.4, 2.6, -2.2, 1.5, '#d9dce2', 'wood');
  const back = def.room.back;
  const tarp = new THREE.Mesh(new THREE.PlaneGeometry(10, 4), mat('#ffffff', { map: backdropTexture('CHAMPIONNAT RÉGIONAL'), roughness: 0.85 }));
  tarp.position.set(0.5, 2.6, back + 0.06); group.add(tarp);
  const bar = metal('#a9acb3', 0.4);
  box(group, 10.2, 0.08, 0.08, bar, 0.5, 4.64, back + 0.1); box(group, 10.2, 0.08, 0.08, bar, 0.5, 0.56, back + 0.1);
  const judges = judgesTable(group, -0.4, back + 1.15, '#ffffff', ORANGE);
  const rig = lightingRamp(group, [-2.8, -1.4, 0, 1.4, 2.8], 4.4, -1.2, 0.6);
  return { update(t) { judges.update(t); rig.update(t); }, onRep(t) { judges.flash(t); } };
}

// Drapeaux de bannière : orange, blanc, graphite, suspendus à une barre fine.
function banners(group, back) {
  const specs = [['#ff6a13', '#ffffff'], ['#f4f4f6', '#ff6a13'], ['#2a2b2e', '#ff6a13']];
  return specs.map(([main, stripe], i) => {
    const tex = canvasTex(64, 128, (g, w, h) => { g.fillStyle = main; g.fillRect(0, 0, w, h); g.fillStyle = stripe; g.fillRect(0, h * 0.72, w, h * 0.1); });
    const holder = new THREE.Group(); holder.position.set(-3.9 + i * 0.95, 3.6, back + 0.25); group.add(holder);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.7), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.y = -0.85; holder.add(flag);
    box(holder, 0.9, 0.05, 0.05, metal('#a9acb3', 0.35), 0, 0, 0);
    return { holder, phase: i * 1.7 };
  });
}

// Tableau d'affichage sur pied : tentatives en blanc sur graphite (aucun chronomètre).
function scoreboard(group, x, z) {
  const tex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, w, h);
    ['185', '192', '197'].forEach((v, i) => {
      g.fillStyle = '#f5f5f7'; g.font = '700 30px ui-monospace, monospace'; g.textAlign = 'left'; g.fillText(v, 22, 38 + i * 36);
      g.strokeStyle = '#f5f5f7'; g.lineWidth = 3; g.beginPath(); g.arc(w - 40, 28 + i * 36, 11, 0, 6.3);
      if (i === 2) { g.fillStyle = '#f5f5f7'; g.fill(); } else g.stroke();
      g.fillStyle = ORANGE; g.fillRect(100, 28 + i * 36, 70, 4);
    });
  });
  const frame = mat('#17181b', { roughness: 0.4 });
  [-1, 1].forEach((s) => box(group, 0.06, 1.3, 0.06, frame, x + s * 1.0, 0.65, z - 0.05));
  box(group, 2.2, 1.1, 0.08, frame, x, 1.55, z - 0.05);
  panel(group, 2.0, 0.95, new THREE.MeshBasicMaterial({ map: tex }), x, 1.55, z);
}

function national(group, { def }) {
  platformSlab(group, def.platform, -3.6, 3.0, -2.3, 1.7, ORANGE, 'dark');
  const back = def.room.back;
  screenPanel(group, 8.0, 3.0, flatScreenTexture('GYM LEAGUE', 'CHAMPIONNAT NATIONAL', 1024, 384), 0.5, 2.7, back + 0.08);
  scoreboard(group, 2.9, back + 1.4);
  const flags = banners(group, back);
  const judges = judgesTable(group, -0.5, back + 1.2, '#ffffff', ORANGE);
  const rig = lightingRamp(group, [-3, -1.5, 0, 1.5, 3], 4.0, -1.6, 0.6);
  return {
    update(t) {
      judges.update(t); rig.update(t);
      flags.forEach((f) => { f.holder.rotation.z = Math.sin(t * 0.8 + f.phase) * 0.025; });
    },
    onRep(t) { judges.flash(t); },
  };
}

function europe(group, { def }) {
  platformSlab(group, def.platform, -3.6, 3.2, -2.4, 1.8, ORANGE, 'dark');
  const back = def.room.back;
  const wall = mat('#1d1d20', { roughness: 0.5 });
  box(group, 16, 4.6, 0.12, wall, 0.5, 2.5, back + 0.08);
  [[-3.2, 'GYM LEAGUE', 'CHAMPIONNAT D’EUROPE'], [4.2, 'EUROPE', 'GYM LEAGUE']].forEach(([x, a, b]) => screenPanel(group, 6, 2.8, flatScreenTexture(a, b, 768, 360), x, 2.7, back + 0.16));
  const judges = judgesTable(group, -0.5, -2.8, '#ffffff', ORANGE);
  const rigA = lightingRamp(group, [-3.4, -1.7, 0, 1.7, 3.4], 4.0, -2.8, 0.7);
  const rigB = lightingRamp(group, [-3, -1.5, 0, 1.5, 3], 4.6, -0.8, 0.45);
  const flashes = cameraFlashes(group, 10, [-7, 0.8, back + 0.6], [7, 6, back + 1.4]);
  let calm = false;
  return {
    update(t) { judges.update(t); rigA.update(t); rigB.update(t); flashes.update(t, calm); },
    onRep(t) { judges.flash(t); flashes.burst(t, 3, calm); },
    setReduced(r) { calm = r; },
  };
}

export const PROPS_ARENA = { regional, national, europe };
