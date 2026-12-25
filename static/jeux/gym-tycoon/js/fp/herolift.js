// Pose du héros pendant une série, partie pure : la même pour ses propres yeux et pour le miroir. Aucun Three.js, aucune règle.
// heroPose(exercice, t) : exercice = référence de la machine (« bench »…) ; t avance de 2 par répétition : 0 charge en haut (bras tendus au banc),
// 1 en bas, 2 de nouveau en haut, 3 en bas… Au cardio, t compte les temps de l'effort et le mouvement tourne sans fin.
// Rend { move, time, on, gaze } : move, animation de assets/people/ (people-moves.js) ; time, instant dans cette animation (s) ; on, la machine fixe la
// place du corps (moves.place) ; gaze, regard de repos { yaw, pitch, back, up } : radians par rapport au corps debout, recul et hauteur de l'œil (m). null : pas un exercice.
// Dans la table, le regard est donné charge en haut puis charge en bas, [pitch, back, up] : les yeux suivent la charge, et l'œil recule ou se relève
// comme on lève la tête du banc. Sans cela, les mains sortiraient du champ au moment où l'on doit relâcher.
// Pendant une série, ui/liftbody.js mène seul le corps du héros (celui du miroir), sa machine et ses charges ; rien d'autre ne doit le bouger.
const F = Object.freeze;
// halves : pour chaque répétition d'un cycle, [instant charge en haut, instant charge en bas, instant où la remontée commence, instant charge en haut] ;
// loop : durée de l'animation, quand une répétition en passe la fin. Au pec deck, on n'ouvre pas les bras au-delà de ce que l'œil voit.
const gazeAt = (yaw, high, low = high) => F({ yaw, high: F(high), low: F(low) });
const strength = (move, on, halves, gaze, loop = Infinity) => F({ move, on, halves: F(halves.map(F)), gaze, loop });
const cardio = (move, on, cycle, gaze) => F({ move, on, cycle, gaze });

export const LIFTS = F({
  bench: strength('developpe', true, [[1.3, 2.8, 0, 1.3]], gazeAt(Math.PI, [0.85, -0.04, 0.02], [0.38, 0.1, 0.2])),
  pec_fly: strength('pecs', true, [[1.37, 2.1, 2.1, 1.37]], gazeAt(0, [-0.24, 0.16, 0.02], [-0.26, 0.22, 0.03])),
  lat_pulldown: strength('tirage', true, [[1.37, 3, 0, 1.37]], gazeAt(0, [0.22, 0.2, 0], [0.6, 0.2, 0])),
  cable_station: strength('poulie', true, [[1.35, 3, 0, 1.35]], gazeAt(0, [-0.84, 0.06, 0.02], [0.16, 0.04, 0.02])),
  rower: cardio('rameur', true, 2.5, gazeAt(0, [-0.42, 0.04, 0.02])),
  pullup_bar: strength('traction', true, [[0, 1.4, 1.4, 3.2]], gazeAt(0, [0.7, 0.16, -0.02], [-0.5, 0.2, 0.08]), 3.2),
  incline_bench: strength('incline', true, [[1.3, 2.8, 0, 1.3]], gazeAt(Math.PI, [0.95, -0.04, 0.02], [-0.3, 0.16, 0.2])),
  leg_curl: strength('legcurl', true, [[1.2, 3, 0, 1.2]], gazeAt(0, [-0.62, 0, 0])),
  // Un bras, puis l'autre : la descente de l'un prépare la montée du second. On relâche l'avant-bras à mi-hauteur : plus bas, la main quitte le champ.
  dumbbell_rack: strength('curl', false, [[0.85, 1.42, 1.42, 2.72], [2.72, 3.245, 3.245, 4.4]], gazeAt(0, [-0.6, 0.05, 0], [-0.7, 0.08, 0.02]), 3.55),
  kettlebell_rack: strength('swing', false, [[0.85, 1.7, 0, 0.85]], gazeAt(0, [-0.24, 0, 0], [-0.42, 0, 0])),
  treadmill: cardio('course', true, 0.7667, gazeAt(0, [-0.36, 0, 0])),
  bike_upright: cardio('velo', true, 0.85, gazeAt(0, [-0.72, 0, 0])),
  carry_lane: cardio('portage', false, 1.0667, gazeAt(0, [-0.34, -0.06, 0])),
});
export const liftOf = (def) => (Object.hasOwn(LIFTS, def ?? '') ? LIFTS[def] : null);
const lerp = (a, b, k) => a + (b - a) * k;

export function heroPose(def, t = 0) {
  const lift = liftOf(def); if (!lift) return null; const at = Number.isFinite(t) ? Math.max(0, t) : 0; const { move, on } = lift;
  const { yaw, high: up, low: down } = lift.gaze;
  const gaze = (k) => F({ yaw, pitch: lerp(up[0], down[0], k), back: lerp(up[1], down[1], k), up: lerp(up[2], down[2], k) });
  if (lift.cycle) return F({ move, on, gaze: gaze(0), time: (at * lift.cycle) % lift.cycle });
  const rep = Math.floor(at / 2); const phase = at - rep * 2; const [high, low, from, back] = lift.halves[rep % lift.halves.length];
  return F({ move, on, gaze: gaze(phase <= 1 ? phase : 2 - phase), time: (phase <= 1 ? lerp(high, low, phase) : lerp(from, back, phase - 1)) % lift.loop });
}
