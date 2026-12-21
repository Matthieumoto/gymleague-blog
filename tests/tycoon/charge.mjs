// Mesure de charge de la simulation : 4, 20 et 60 personnes en même temps dans la salle (sans rendu).
//   node tests/tycoon/charge.mjs
import { S, scene } from './helpers.mjs';
const items = [['bench', 3, 5, 0], ['bench', 5.5, 5, 0], ['dumbbell_rack', 8, 6, 0], ['treadmill', 9, 8.5, 0], ['treadmill', 10.5, 8.5, 0], ['bike_upright', 6, 8.5, 0], ['carry_lane', 4, 8, 0], ['lockers', 11.75, 5, 1], ['wc', 1.5, 8, 0]];
const archs = [[{ need: 'run', min: 20, required: true, alts: { bike: 0.75 } }], [{ need: 'bench', min: 12, required: true }, { need: 'dumbbells', min: 10 }], [{ need: 'bike', min: 20, required: true }], [{ need: 'carry', min: 15, required: true }]];
const out = [];
for (const n of [4, 20, 60]) {
  const sc = await scene({ items, day: 2, people: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: `M${i}`, steps: archs[i % 4], arriveIn: i * 5 })) });
  const ticks = 3600; const t0 = performance.now(); let peak = 0; let maxIn = 0;
  for (let i = 0; i < ticks; i += 1) { const a = performance.now(); sc.run(1); peak = Math.max(peak, performance.now() - a); maxIn = Math.max(maxIn, Object.keys(sc.state.visitors).length); }
  const total = performance.now() - t0;
  out.push({ personnes: n, presentsMax: maxIn, ticks, msParTickMoyen: +(total / ticks).toFixed(3), msTickPire: +peak.toFixed(2), msPour1HeureDeJeu: Math.round(total) });
}
console.table(out);
