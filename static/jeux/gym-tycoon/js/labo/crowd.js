// Anime la distribution du labo (cast.js) avec people3d.js : chaque image, l'état de chacun, puis les écrans des machines utilisées.
import { CAST, badgeAt, placeOf, shiftOf } from './cast.js';

const LAST_STEP = -1.03;             // radians : cap quelconque, laissé par la marche d'arrivée
const KMH = 3.6; const POWER = 1.6;  // watts par tour de pédale à la minute, pour l'affichage

export function createCrowd({ scene, people, stations, screens }) {
  let cast = []; let time = 0;
  // Visiteur tel que la simulation du jeu le décrit : place, cap, état.
  function stateOf(p) {
    const station = p.station ? stations.get(p.station) ?? null : null; const { x, z, heading } = placeOf(p, p.rank, time); const spot = { x, z, heading, state: 'idle' };
    if (p.role === 'walk') return { v: { ...spot, state: 'walk' }, station: null };
    if (p.role === 'pose') return { v: { ...spot, pose: p.pose }, station: null };
    if (p.role === 'badge') { const b = badgeAt(time); return { v: { ...spot, pose: b.pose, again: b.again }, station: null }; }
    // Comme le vrai jeu : pendant la séance, la place ne bouge pas, et le cap est celui du dernier pas de marche.
    if (p.role !== 'use' || !station) return { v: spot, station: null }; return { v: { ...spot, heading: LAST_STEP, state: 'use' }, station };
  }
  function display(p, person) {
    const model = stations.get(p.station)?.defId; const tempo = person?.action?.timeScale ?? 1; const elapsed = Math.floor(time + p.shift * 40);
    if (model === 'treadmill') { const v = (person?.moves.info('course', person.sex)?.vitesse ?? 0) * tempo * KMH; screens.get(`${p.station}:tapis`)?.set({ speed: Math.round(v * 10) / 10, distance: Math.round(v * elapsed / 36) / 100, time: elapsed }); }
    if (model === 'bike_upright') { const turns = 60 / (person?.moves.info('velo', person.sex)?.duree ?? 1) * tempo; screens.get(`${p.station}:velo`)?.set({ cadence: Math.round(turns), power: Math.round(turns * POWER), time: elapsed }); }
    if (p.role === 'badge') screens.get('borne:borne')?.set({ hello: badgeAt(time).ok });
  }
  return {
    get size() { return cast.length; }, get cast() { return cast; },
    // Garde les n premières personnes de la distribution ; attend que les nouvelles soient là.
    async resize(n) {
      const wanted = CAST.slice(0, n); for (const p of cast.filter((c) => !wanted.some((w) => w.id === c.id))) people.disposePerson(p.group);
      cast = wanted.map((w, i) => cast.find((c) => c.id === w.id) ?? { ...w, rank: i, shift: shiftOf(i), group: people.createPerson(w.id, { name: w.name }) }); for (const p of cast) if (!p.group.parent) scene.add(p.group);
      await people.ready();
    },
    update(dt) { time += dt; for (const p of cast) { const { v, station } = stateOf(p); people.updatePerson(p.group, v, dt, time, station); display(p, p.group.userData.person); } },
    find: (id) => cast.find((p) => p.id === id)?.group.userData.person ?? null,
  };
}
