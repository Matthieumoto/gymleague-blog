// Place montrée d'une personne, partie pure : elle suit la place donnée par la simulation comme un vrai corps. On ne pivote pas en
// toupie : le cap tourne à vitesse limitée, l'avance attend tant que le corps n'est pas à peu près dans le bon sens, puis le retard se
// rattrape en pressant le pas. Repère de Three : x, z, cap = rotation.y, l'avant regarde vers -z. Testé sous Node.
const RAD = Math.PI / 180;
export const TURN = Object.freeze({ free: 230 * RAD, loaded: 150 * RAD, settle: 420 * RAD });      // radians par seconde ; settle : installation sur une machine
const EASE = 9;                      // 1/s : fin de rotation en douceur
const HOLD = 60 * RAD;               // écart de cap à partir duquel on n'avance plus
const FREE = 35 * RAD;               // et sous lequel on repart
const AIM = 0.12;                    // m : au-delà de ce retard, on regarde où l'on va, pas le cap donné
const JUMP = 0.7;                    // m en une image : téléportation, pas un pas
const FAR = 1.6;                     // m de retard : on ne court pas après, on y est
const CATCH = 3;                     // 1/s : rattrapage du retard
const HURRY = 1.35;                  // le pas ne dépasse pas 1,35 fois celui de la simulation
const STROLL = 1.1;                  // m/s : allure de référence pour finir un trajet
const PUSH = Object.freeze({ up: 5, down: 9 });      // m/s² : mise en route, arrêt
const MEASURE = 10;                  // 1/s : lissage de la vitesse mesurée
const WALK = Object.freeze({ start: 0.22, stop: 0.1, gap: 0.05, near: 0.02 });      // m/s et m
const PIVOT = Object.freeze({ start: 0.5, stop: 0.14, step: 0.16 });      // radians ; m par radian : petits pas pendant une rotation sur place
const SLIDE = Object.freeze({ speed: 0.3, front: 0.5 });      // m/s : derniers centimètres vers un but qui n'est pas devant soi ; cosinus

export const nearest = (from, to) => { const d = (to - from) % (Math.PI * 2); return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const clamp = (v, m) => Math.min(m, Math.max(-m, v));
const ease = (dt, rate) => 1 - Math.exp(-rate * dt);

// Un pas de rotation vers `to`, à `rate` radians par seconde au plus.
export const turnTo = (yaw, to, dt, rate = TURN.free) => yaw + clamp(nearest(yaw, to) * ease(dt, EASE), rate * dt);

// Corps posé d'un coup, sans élan.
export const bodyAt = (x, z, yaw = 0) => Object.freeze({ x, z, yaw, gx: x, gz: z, pace: 0, speed: 0, walking: false, turning: false, held: false, steps: 0, jumped: true });

// body : corps à l'image précédente ; goal : { x, z } de la simulation ; heading : cap voulu à l'arrêt (rotation.y), ou null ; loaded :
// charges en main. Renvoie le corps suivant. walking : il avance ; turning : il tourne sur place ; steps : vitesse (m/s) à donner aux jambes.
export function stepBody(body, goal, dt, { heading = null, loaded = false } = {}) {
  const [mx, mz] = [goal.x - body.gx, goal.z - body.gz]; const moved = Math.hypot(mx, mz); const [dx, dz] = [goal.x - body.x, goal.z - body.z]; const late = Math.hypot(dx, dz);
  if (moved > JUMP || late > FAR) return bodyAt(goal.x, goal.z, heading ?? body.yaw);
  if (!(dt > 0)) return Object.freeze({ ...body, gx: goal.x, gz: goal.z, jumped: false });
  const pace = body.pace + (moved / dt - body.pace) * ease(dt, MEASURE); const ahead = (yaw) => (late > 1e-9 ? (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / late : 1);      // sens de l'avance par rapport au regard
  // La simulation ne bouge plus et le but est de côté ou dans le dos : un petit pas glissé, sinon le corps l'attendrait pour toujours, une jambe en l'air.
  const slide = pace < WALK.stop && late < AIM && ahead(body.yaw) < SLIDE.front; const walking = !slide && (body.walking ? pace > WALK.stop || late > WALK.near : pace > WALK.start || late > WALK.gap);
  const wanted = walking && late > AIM ? Math.atan2(-dx, -dz) : heading ?? (walking && moved > 1e-4 ? Math.atan2(-mx, -mz) : body.yaw);
  const gap = Math.abs(nearest(body.yaw, wanted)); const yaw = turnTo(body.yaw, wanted, dt, loaded ? TURN.loaded : TURN.free); const spin = Math.abs(yaw - body.yaw) / dt; const held = walking && (body.held ? gap > FREE : gap > HOLD);
  const aim = held || !walking ? 0 : Math.min(pace + CATCH * late, Math.max(pace, STROLL) * HURRY); const speed = body.speed + Math.min(PUSH.up * dt, Math.max(-PUSH.down * dt, aim - body.speed));
  const run = walking ? Math.min(late, Math.max(0, speed) * dt * Math.min(1, Math.max(0, ahead(yaw) * 1.6))) : slide ? Math.min(late, SLIDE.speed * dt) : late;      // jamais à reculons
  const k = late > 1e-9 ? run / late : 0; const real = run / dt; const turning = body.turning ? gap > PIVOT.stop : gap > PIVOT.start;
  const steps = body.steps + (Math.max(real, turning ? spin * PIVOT.step : 0) - body.steps) * ease(dt, MEASURE);
  return Object.freeze({ x: body.x + dx * k, z: body.z + dz * k, yaw, gx: goal.x, gz: goal.z, pace, speed: Math.max(0, speed), walking: walking && !held, turning, held, steps, jumped: false });
}

// Couloir de portage : pendant la séance, la simulation laisse le client sur place ; il fait donc ici ses allers-retours, dans le
// repère du poste (le couloir suit l'axe z). half : demi-longueur parcourue (m) ; t : secondes depuis le début ; side : bout de départ, -1 ou 1.
export const CARRY = Object.freeze({ speed: 0.95, pause: 2.1, turn: 0.45, margin: 0.42 });
export function carryAt(t, half, side = 1) {
  const go = 2 * half / CARRY.speed; const lap = go + CARRY.pause; const n = Math.floor(t / lap); const u = t - n * lap; const from = n % 2 ? -side : side; const done = Math.min(1, u / go);
  const z = from * half * (1 - 2 * done); const back = u > go + CARRY.turn;      // demi-tour pendant la pause, avant de repartir
  return Object.freeze({ z, yaw: (from > 0) !== back ? 0 : Math.PI, resting: u >= go });
}

// Écarte les gens que la simulation met au même endroit (celui qui attend un poste est posé sur celui qui s'en sert). points : [{ x, z, still }],
// still : ne bouge pas (sur une machine, au comptoir). Renvoie le décalage de chacun, { x, z }. Même entrée, même réponse : rien ne tremble.
const SPACE = Object.freeze({ need: 0.62, most: 0.75, passes: 5, golden: 2.4 });
export function spread(points) {
  const at = points.map((p) => ({ x: p.x, z: p.z }));
  for (let pass = 0; pass < SPACE.passes; pass += 1) {
    for (let i = 0; i < at.length; i += 1) for (let j = i + 1; j < at.length; j += 1) {
      const [a, b] = [points[i], points[j]]; if (a.still && b.still) continue; let [dx, dz] = [at[j].x - at[i].x, at[j].z - at[i].z]; let d = Math.hypot(dx, dz); if (d >= SPACE.need) continue;
      if (d < 0.01) { const turn = (i + j) * SPACE.golden; [dx, dz, d] = [Math.cos(turn) * 0.01, Math.sin(turn) * 0.01, 0.01]; } const push = SPACE.need - d; const share = a.still ? 0 : b.still ? 1 : 0.5;
      at[i].x -= (dx / d) * push * share; at[i].z -= (dz / d) * push * share; at[j].x += (dx / d) * push * (1 - share); at[j].z += (dz / d) * push * (1 - share);
    }
  }
  return at.map((p, i) => { const [x, z] = [p.x - points[i].x, p.z - points[i].z]; const far = Math.hypot(x, z); const k = far > SPACE.most ? SPACE.most / far : 1; return { x: x * k, z: z * k }; });
}
