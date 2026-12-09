// Construit un lieu à la demande (matériaux, lumières, accessoires) et le libère proprement au changement.
import { THREE, disposeTree } from './three-setup.js';
import { VENUES, clampStage } from './scene-venue-data.js';
import { mat, box, roomShell, setTile } from './scene-venue-kit.js';
import { concreteTex, tilesTex, parquetTex, marbleTex, paintTex, blockTex } from './scene-textures.js';
import { buildPoster } from './scene-poster.js';
import { PROPS_HOME } from './scene-props-home.js';
import { PROPS_PRO } from './scene-props-pro.js';
import { PROPS_ARENA } from './scene-props-arena.js';
import { PROPS_GRAND } from './scene-props-grand.js';

const PROPS = { ...PROPS_HOME, ...PROPS_PRO, ...PROPS_ARENA, ...PROPS_GRAND };
const SHELL = 16; // côté de la coque (m)
const BASE_H = 0.12;
const BAND_Y = 1.05;

const TEXTURES = {
  concrete: (s, seed) => concreteTex(s.color, seed),
  tiles: (s, seed) => tilesTex(s.color, seed),
  parquet: (s, seed) => parquetTex(s.color, seed),
  marble: (s, seed) => marbleTex(s.color, '#aaa08e', seed),
  paint: (s, seed) => paintTex(s.color, seed),
  block: (s, seed) => blockTex(s.color, seed),
};

function surfaceMaterial(spec, w, h, seedBase) {
  const rough = spec.rough ?? 0.85;
  const map = TEXTURES[spec.kind]?.(spec, seedBase);
  if (!map) return mat(spec.color, { roughness: rough });
  setTile(map, w, h, spec.tile);
  const polished = spec.kind === 'marble' || spec.rough !== undefined;
  return mat('#ffffff', { map, roughness: rough, metalness: polished ? 0.05 : 0 });
}

// Plinthe sombre et, selon le lieu, un seul filet de marque au long des deux murs.
function roomTrim(group, room, trim) {
  if (!trim) return;
  const base = mat(trim.base, { roughness: 0.6 });
  const back = room.back; const left = room.left; const len = SHELL;
  box(group, len, BASE_H, 0.03, base, left + len / 2, BASE_H / 2, back + 0.015, { cast: false });
  box(group, 0.03, BASE_H, len, base, left + 0.015, BASE_H / 2, back + len / 2, { cast: false });
  if (!trim.band) return;
  const band = mat(trim.band, { roughness: 0.5 });
  box(group, len, 0.05, 0.012, band, left + len / 2, BAND_Y, back + 0.006, { cast: false });
  box(group, 0.012, 0.05, len, band, left + 0.006, BAND_Y, back + len / 2, { cast: false });
}

// Applique les lumières du lieu aux lumières permanentes de la scène et ajoute les accents au groupe.
function applyLights(def, group, rig) {
  const L = def.light;
  rig.hemi.color.set(L.sky); rig.hemi.groundColor.set(L.ground); rig.hemi.intensity = L.hemi;
  rig.key.color.set(L.key.color); rig.key.intensity = L.key.i; rig.key.position.set(...L.key.pos);
  rig.rim.color.set(L.rim.color); rig.rim.intensity = L.rim.i;
  rig.renderer.toneMappingExposure = L.exposure;
  rig.scene.environmentIntensity = L.env;
  rig.scene.background = new THREE.Color(def.background);
  L.accents.forEach((a) => {
    const p = new THREE.PointLight(a.color, a.i, a.dist, 1.6);
    p.position.set(...a.pos);
    group.add(p);
  });
}

export function buildVenue(index, rig) {
  const i = clampStage(index);
  const def = VENUES[i];
  const group = new THREE.Group();
  group.name = `venue-${def.key}`;
  const room = def.room;
  const floorMat = surfaceMaterial(def.floor, SHELL, SHELL, 20 + i);
  const wallMat = surfaceMaterial(def.wall, SHELL, room.height, 40 + i);
  roomShell(group, room, floorMat, wallMat);
  roomTrim(group, room, def.trim);
  applyLights(def, group, rig);
  if (def.poster) group.add(buildPoster());
  const props = PROPS[def.props]?.(group, { def, rig }) || {};
  const out = {
    def, group,
    update(t, dt, calm = false) { props.setReduced?.(calm); props.update?.(t, dt); },
    onRep(t) { props.onRep?.(t); },
  };
  out.dispose = () => { props.dispose?.(); disposeTree(group); group.removeFromParent(); };
  return out;
}
