// Pose du héros pendant une série, partie pure : la même pour ses propres yeux et pour le miroir. Aucun Three.js, aucune règle.
// heroPose(exercice, t) : exercice = référence de la machine (« bench »…) ; t avance de 2 par répétition : 0 charge en haut (bras tendus au banc),
// 1 en bas, 2 de nouveau en haut, 3 en bas… Au cardio, t compte les temps de l'effort et le mouvement tourne sans fin.
// Rend { move, time, on, gaze } : move, animation de assets/people/ (people-moves.js) ; time, instant dans cette animation (s) ; on, la machine fixe la
// place du corps (moves.place) ; gaze, regard de repos { yaw, pitch, back } : radians par rapport au corps debout, et recul de l'œil (m). null : pas un exercice.
// Dans la table, pitch est donné charge en haut puis charge en bas : les yeux suivent un peu la charge. back : sans ce recul, les mains sortiraient du champ.
// Pendant une série, ui/liftbody.js mène seul le corps du héros (celui du miroir), sa machine et ses charges ; rien d'autre ne doit le bouger.
const F = Object.freeze;
// halves : pour chaque répétition d'un cycle, [instant charge en haut, instant charge en bas, instant où la remontée commence, instant charge en haut].
const gazeAt = (yaw, high, low = high, back = 0) => F({ yaw, high, low, back });
const strength = (move, on, halves, gaze) => F({ move, on, halves: F(halves.map(F)), gaze });
const cardio = (move, on, cycle, gaze) => F({ move, on, cycle, gaze });

export const LIFTS = F({
  bench: strength('developpe', true, [[1.3, 2.8, 0, 1.3]], gazeAt(Math.PI, 1.05, 0.72, -0.08)),
  pec_fly: strength('pecs', true, [[1.37, 3, 0, 1.37]], gazeAt(0, -0.22, -0.14, 0.1)),
  lat_pulldown: strength('tirage', true, [[1.37, 3, 0, 1.37]], gazeAt(0, 0.22, 0.6, 0.2)),
  leg_curl: strength('legcurl', true, [[1.2, 3, 0, 1.2]], gazeAt(0, -0.62)),
  // Un bras, puis l'autre : la descente de l'un prépare la montée du second.
  dumbbell_rack: strength('curl', false, [[0.85, 1.75, 1.75, 2.72], [2.72, 3.55, 0, 0.85]], gazeAt(0, -0.42)),
  kettlebell_rack: strength('swing', false, [[0.85, 1.7, 0, 0.85]], gazeAt(0, -0.24, -0.42)),
  treadmill: cardio('course', true, 0.7667, gazeAt(0, -0.36)),
  bike_upright: cardio('velo', true, 0.85, gazeAt(0, -0.72)),
  carry_lane: cardio('portage', false, 1.0667, gazeAt(0, -0.34, -0.34, -0.06)),
});
export const liftOf = (def) => (Object.hasOwn(LIFTS, def ?? '') ? LIFTS[def] : null);
const lerp = (a, b, k) => a + (b - a) * k;

export function heroPose(def, t = 0) {
  const lift = liftOf(def); if (!lift) return null; const at = Number.isFinite(t) ? Math.max(0, t) : 0; const { move, on } = lift;
  const gaze = (low) => F({ yaw: lift.gaze.yaw, pitch: lerp(lift.gaze.high, lift.gaze.low, low), back: lift.gaze.back });
  if (lift.cycle) return F({ move, on, gaze: gaze(0), time: (at * lift.cycle) % lift.cycle });
  const rep = Math.floor(at / 2); const phase = at - rep * 2; const [high, low, from, back] = lift.halves[rep % lift.halves.length];
  return F({ move, on, gaze: gaze(phase <= 1 ? phase : 2 - phase), time: phase <= 1 ? lerp(high, low, phase) : lerp(from, back, phase - 1) });
}
