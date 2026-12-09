// Barre olympique et disques 3D coaxiaux. Les disques ne sont reconstruits que si la charge change.
import { THREE } from './three-setup.js';
import { canvasTex } from './scene-venue-kit.js';
import { packPlates, SLEEVE, CLIP_THICKNESS } from './scene-plate-tiers.js';
import { BAR } from './scene-pose.js';

const SHAKE_UNIT = 0.006; // mètres par unité de secousse du jeu
const TEXT_BY_TIER = { chrome: '#1d2026', gold: '#4a2f00', obsidian: '#e6d8ff' };
const AXIS_X = Math.PI / 2;

const steel = new THREE.MeshStandardMaterial({ color: '#c9ccd2', metalness: 1, roughness: 0.22 });
const sleeveMat = new THREE.MeshStandardMaterial({ color: '#dfe2e8', metalness: 1, roughness: 0.16 });
const clipMat = new THREE.MeshStandardMaterial({ color: '#1b1c20', metalness: 0.6, roughness: 0.4 });
const hubMat = new THREE.MeshStandardMaterial({ color: '#b9bdc4', metalness: 1, roughness: 0.25 });
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 36);

function knurlTex() {
  return canvasTex(128, 32, (g, w, h) => {
    g.fillStyle = '#6f7379'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#a4a8ae'; g.lineWidth = 1.5;
    for (let i = -h; i < w + h; i += 5) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i + h, 0); g.lineTo(i, h); g.stroke();
    }
  }, { repeat: [14, 1] });
}

export function createBarbell() {
  const group = new THREE.Group();
  const plateGroup = new THREE.Group();
  group.add(plateGroup);
  const matCache = new Map();
  const labelCache = new Map();
  const ringCache = new Map();
  const packCache = new Map();
  let glowBoost = 0;
  let currentKey = null;
  const owned = [];
  const track = (o) => { owned.push(o); return o; };

  const along = (geo, m, x) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.rotation.z = AXIS_X;
    mesh.position.x = x;
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  along(track(new THREE.CylinderGeometry(BAR.shaftRadius, BAR.shaftRadius, BAR.sleeveStart * 2, 16)), steel, 0);
  const knurlMat = track(new THREE.MeshStandardMaterial({ map: track(knurlTex()), metalness: 0.85, roughness: 0.42 }));
  along(track(new THREE.CylinderGeometry(BAR.shaftRadius * 1.05, BAR.shaftRadius * 1.05, BAR.gripHalf * 2, 24)), knurlMat, 0);
  const sleeveLen = BAR.halfLength - BAR.sleeveStart;
  for (const side of [1, -1]) {
    along(track(new THREE.CylinderGeometry(BAR.sleeveRadius, BAR.sleeveRadius, sleeveLen, 24)), sleeveMat, side * (BAR.sleeveStart + sleeveLen / 2));
    along(track(new THREE.CylinderGeometry(0.036, 0.036, 0.03, 20)), clipMat, side * (BAR.sleeveStart + 0.015));
  }

  function plateMaterial(tier, type) {
    const key = `${tier.id}:${type.kg}`;
    if (!matCache.has(key)) {
      const color = tier.tint || type.color;
      const m = new THREE.MeshStandardMaterial({
        color, metalness: tier.metal, roughness: tier.rough,
        emissive: tier.glowColor || (tier.tint ? color : '#ffd9a0'), emissiveIntensity: tier.glow, envMapIntensity: 1.2,
      });
      m.userData.baseGlow = tier.glow;
      matCache.set(key, m);
    }
    return matCache.get(key);
  }
  function labelMaterial(tier, type) {
    const color = TEXT_BY_TIER[tier.id] || type.text;
    const key = `${color}:${type.kg}`;
    if (!labelCache.has(key)) {
      const tex = canvasTex(128, 128, (g) => {
        g.strokeStyle = color; g.globalAlpha = 0.55; g.lineWidth = 4;
        g.beginPath(); g.arc(64, 64, 58, 0, 6.3); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = '800 54px system-ui, sans-serif';
        g.fillText(String(type.kg).replace('.', ','), 64, 56);
        g.font = '700 22px system-ui, sans-serif';
        g.fillText('KG', 64, 94);
      });
      labelCache.set(key, new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    }
    return labelCache.get(key);
  }
  function rimGeo(radius) {
    const k = radius.toFixed(3);
    if (!ringCache.has(k)) {
      ringCache.set(k, new THREE.TorusGeometry(radius - 0.006, 0.009, 6, 40));
      ringCache.set(`l${k}`, new THREE.CircleGeometry(radius * 0.7, 28));
    }
    return [ringCache.get(k), ringCache.get(`l${k}`)];
  }

  function addPlate(p, side, tier) {
    const body = plateMaterial(tier, p.type);
    const [ring, labelGeo] = rimGeo(p.radius);
    const mesh = new THREE.Mesh(UNIT_CYL, body);
    mesh.scale.set(p.radius, p.thickness, p.radius);
    mesh.rotation.z = AXIS_X;
    mesh.position.x = side * p.xc;
    mesh.castShadow = true; mesh.receiveShadow = true;
    plateGroup.add(mesh);
    const hub = new THREE.Mesh(UNIT_CYL, hubMat);
    hub.scale.set(0.046, p.thickness + 0.012, 0.046);
    hub.rotation.z = AXIS_X; hub.position.x = side * p.xc;
    plateGroup.add(hub);
    for (const s of [-1, 1]) {
      const r = new THREE.Mesh(ring, body);
      r.rotation.y = AXIS_X; r.position.x = side * p.xc + s * (p.thickness / 2);
      r.castShadow = true;
      plateGroup.add(r);
    }
    const label = new THREE.Mesh(labelGeo, labelMaterial(tier, p.type));
    label.rotation.y = side * AXIS_X;
    label.position.x = side * (p.x1 + 0.0035);
    plateGroup.add(label);
  }

  function applyGlow() {
    matCache.forEach((m) => { m.emissiveIntensity = m.userData.baseGlow + glowBoost * 0.45; });
  }

  function setWeight(kg) {
    const key = Math.round(Math.max(20, kg) * 100);
    if (key === currentKey) return;
    currentKey = key;
    if (!packCache.has(key)) packCache.set(key, packPlates(key / 100));
    const pack = packCache.get(key);
    while (plateGroup.children.length) plateGroup.remove(plateGroup.children[0]);
    for (const side of [1, -1]) {
      pack.plates.forEach((p) => addPlate(p, side, pack.tier));
      const clip = new THREE.Mesh(UNIT_CYL, clipMat);
      clip.scale.set(0.034, CLIP_THICKNESS, 0.034);
      clip.rotation.z = AXIS_X;
      clip.position.x = side * (Math.max(pack.endX, SLEEVE.start) + CLIP_THICKNESS / 2);
      clip.castShadow = true;
      plateGroup.add(clip);
    }
    applyGlow();
  }

  return {
    group,
    setWeight,
    // Éclat temporaire des disques (0 = aucun), utilisé par les célébrations.
    setGlow(v) {
      if (Math.abs(v - glowBoost) < 0.005) return;
      glowBoost = v;
      applyGlow();
    },
    place(point, shakeX = 0, shakeY = 0) {
      group.position.set(point.x, point.y + shakeY * SHAKE_UNIT, point.z + shakeX * SHAKE_UNIT);
    },
    dispose() {
      owned.forEach((o) => o.dispose());
      matCache.forEach((m) => m.dispose());
      labelCache.forEach((m) => { m.map.dispose(); m.dispose(); });
    },
  };
}
