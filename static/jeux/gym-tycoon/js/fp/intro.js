// L'intro, partie pure (contrat docs/jeux/J3B-HISTOIRE.md, annexe D) : une horloge qui attend trois gestes, et des courbes. Aucun DOM, aucun
// Three.js, aucun hasard, rien de sauvegardé. Repère du plan : x vers la droite, z s'éloigne de la façade, la rue est à z < 0 ; cap 0 = +z,
// −π/2 = vers la gauche de la rue. Ce qui se voit : ui/intro/ ; les textes : data/intro.js.
import { CFG } from '../data/config.js';
import { LINES } from '../data/intro.js';

const Q = Math.PI / 2; const DEG = Math.PI / 180;
export const LAMP = Object.freeze({ x: -16.5, y: 4.59, z: -2.72 });      // lampadaire de la rencontre (rue.glb, lampes[2])
export const GATES = Object.freeze([{ id: 'bonnet', at: 34.2, end: 34.25, wait: 2.5 }, { id: 'rideau', at: 56.6, end: 58.4, wait: 4 }, { id: 'yeux', at: 71.4, end: 72.8, wait: 3 }].map(Object.freeze));
export const END = 80;
// « Revoir l'intro », partie commencée : l'image s'arrête avant le rideau, la suite montrerait la salle d'aujourd'hui. Le son continue sur le noir.
export const REPLAY = Object.freeze({ dark: 51, end: 71.3 });
export const HEAD = Object.freeze({ yaw: 34 * DEG, pitch: 20 * DEG, back: 0.35 });      // tête libre, bornée ; elle revient seule (1/s)
const track = (...keys) => Object.freeze(keys.map(Object.freeze));

// [seconde, valeur] ; courbe lisse, sans dépassement (Hermite monotone).
export function at(keys, t) {
  const n = keys.length; if (t <= keys[0][0]) return keys[0][1]; if (t >= keys[n - 1][0]) return keys[n - 1][1]; let i = 1; while (keys[i][0] < t) i += 1;
  const [t0, v0] = keys[i - 1]; const [t1, v1] = keys[i]; const h = t1 - t0; const s = (v1 - v0) / h; const slope = (a, b) => (a * b <= 0 ? 0 : (2 * a * b) / (a + b));
  const before = i > 1 ? (v0 - keys[i - 2][1]) / (t0 - keys[i - 2][0]) : 0; const after = i < n - 1 ? (keys[i + 1][1] - v1) / (keys[i + 1][0] - t1) : 0; const m0 = slope(before, s); const m1 = slope(s, after);
  const u = (t - t0) / h; const u2 = u * u; const u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * h * m1;
}
// Il baisse les yeux quand ils lui parlent (18,4 à 21,3 s) : le regard des dialogues est descendu par rapport à l'annexe D, qui datait des aplats.
const CAM = Object.freeze({
  x: track([0, 15.4], [18.6, -9.2], [20.4, -10.3], [31, -10.3], [31.5, -9.65], [32.6, -9.5], [43.4, -9.5], [43.8, -9.3], [49.6, 4.4], [51, 5.95], [53.5, 6.1], [58.4, 6.1], [60.5, 5.1], [68, 5], [75, 5.4], [END, 5.536]),
  z: track([0, -1.45], [20.4, -1.45], [43.4, -1.4], [49.2, -1.5], [50.6, -1.15], [51.4, -0.75], [53.2, 1.75], [58.4, 1.8], [60.5, 3.3], [68, 3.5], [75, 2.8], [END, 2.65]),
  y: track([0, 1.6], [31, 1.6], [31.6, 1.36], [32.6, 1.42], [34.25, 1.42], [35.5, 1.02], [38, 1.05], [41, 1.36], [43, 1.45], [44.8, 1.58], [50.4, 1.55], [51.3, 0.86], [52.6, 0.84], [54.4, 1.42], [59, 1.42], [61, 1.05], [69, 1.05], [73.5, 1.65], [END, 1.65]),
  yaw: track([0, -Q], [4.7, -Q], [6.9, -Q + 0.62], [7.9, -Q + 0.62], [10.4, -Q], [31, -Q], [31.7, -Q + 0.08], [33, -Q], [40.95, -Q], [42.3, -Q - 0.36], [43.45, -Q - 0.36], [43.46, Q], [49, Q], [50.7, 0], [53.4, 0], [56.6, Math.PI], [58.2, Math.PI], [60.5, Math.PI - 0.72], [67.5, Math.PI - 0.86], [69.4, Math.PI - 0.8], [73.6, 0.25], [75.6, 0.15], [79.5, 2.0944], [END, 2.0944]),
  pitch: track([0, -0.13], [12, -0.1], [17, 0], [18.4, 0], [21.3, -0.72], [30.8, -0.7], [31.25, -0.62], [32, -0.8], [34.25, -0.78], [35.5, -0.66], [38, -0.6], [40, -0.56], [42.8, -0.6], [44, -0.1], [49, -0.02], [50.8, -0.12], [52.6, -0.2], [55, 0], [59, -0.05], [69, 0], [75, 0], [79.5, -0.2], [END, -0.2]),
});
// Le joueur n'a pas touché au bonnet : il reste debout. Les deux courbes rejoignent les autres avant et après.
const STANDING = Object.freeze({
  y: track([0, 1.6], [31, 1.6], [31.6, 1.36], [32.6, 1.42], [34.25, 1.42], [43, 1.45], [44.8, 1.58], [50.4, 1.55], [51.3, 0.86], [52.6, 0.84], [54.4, 1.42], [59, 1.42], [61, 1.05], [69, 1.05], [73.5, 1.65], [END, 1.65]),
  pitch: track([0, -0.13], [12, -0.1], [17, 0], [18.4, 0], [21.3, -0.72], [30.8, -0.7], [31.25, -0.62], [32, -0.8], [34.25, -0.78], [36, -0.7], [40, -0.66], [42.8, -0.62], [44, -0.1], [49, -0.02], [50.8, -0.12], [52.6, -0.2], [55, 0], [59, -0.05], [69, 0], [75, 0], [79.5, -0.2], [END, -0.2]),
});
const VEIL = track([0, 1], [1.6, 1], [4.6, 0], [42.9, 0], [43.3, 1], [43.7, 1], [44.3, 0], [END, 0]);
const TEARS = track([0, 0], [33, 0], [38, 0.22], [43, 0.6], [46, 1], [51, 0.8], [56, 0.55], [71.4, 0.5], [72.8, 0], [END, 0]);
const WIPE = track([71.4, 0], [72.8, 1]);                     // la manche passe devant les yeux, de gauche à droite
const EYES = track([0, 1.05], [50.5, 1.05], [53.5, 0.8], [56, 0.95], [61, 1.7], [68, 1.8], [76, 2.1], [END, 2.1]);
const DOWN = track([56.6, 1.1], [58.25, 0], [END, 0]);
const TWO = Object.freeze([
  { x: track([0, -14.7], [15.5, -14.7], [19, -12.45], [29.8, -12.45], [30.9, -11.55], [34.4, -11.5], [35.5, -10.85], [39.9, -10.85], [41, -11.3], [43.4, -11.2], [52, -7], [58, 2], [62.6, 11.1], [67.8, 11.1], [73, 17.5]), z: track([0, -2.35], [15.5, -2.35], [19, -1.95], [30.9, -1.65], [34.4, -1.62], [35.5, -1.75], [39.9, -1.75], [43.4, -1.7], [57, -1.75], [62.4, -0.95], [67.8, -0.95], [71, -1.6]), yaw: track([0, 2.6], [15, 2.6], [16, Q], [62.2, Q], [63.4, 0.35], [67.3, 0.35], [68.4, Q]) },
  { x: track([0, -14.1], [14.6, -14.1], [18.5, -12.2], [43.6, -12.2], [52, -8.2], [58, 1], [62.8, 7.4], [67.2, 7.4], [73, 15.4]), z: track([0, -1.15], [14.6, -1.15], [18.3, -0.8], [43.6, -0.8], [57, -1.05], [70, -1.05]), yaw: track([0, 4.0], [14.1, 4.0], [15.1, Q + 0.12], [43.6, Q + 0.12], [47, Q], [70, Q]) },
]);
const PUSH = track([30.5, 0], [31.1, 0.25], [31.3, 1], [31.65, 1], [32.5, 0]);
// Le bonnet : arraché, posé dans la lumière du lampadaire, puis poussé. Il descend le trottoir, traverse et finit sous la première voiture garée en face
// (rue.glb) ; le regard du joueur le suit. y : au-dessus du trottoir, négatif sur la chaussée.
const CAP = Object.freeze({ x: track([31.3, -9.95], [31.8, -10.72], [40.9, -10.72], [41.25, -12], [41.7, -13.45], [42.2, -14.75], [42.75, -15.4], [END, -15.4]), y: track([31.3, 1.7], [31.8, 0.02], [40.9, 0.02], [41.14, 0.03], [41.32, -0.1], [42.4, -0.055], [END, -0.055]), z: track([31.3, -1.4], [31.8, -1.86], [40.9, -1.86], [41.25, -3.4], [41.7, -5.15], [42.2, -6.75], [42.75, -7.95], [END, -7.95]),
  tilt: track([31.3, -2.2], [31.8, 0], [END, 0]), spin: track([31.3, 1.6], [31.8, Math.PI - 0.5], [40.9, Math.PI - 0.5], [42.2, 6.4], [END, 6.4]), flat: track([31.3, 1.5], [31.8, 1], [35.35, 1], [35.55, 0.5], [40.85, 0.5], [41.2, 0.85], [END, 0.85]) });
const UNDER_CAR = -7.55;             // m : au-delà, la caisse de la voiture le cache tout entier
// Pied droit de « L'un » : il se lève, se pose sur le bonnet, puis l'envoie vers la chaussée. x, z : cheville ; y : semelle au-dessus du sol.
const FOOT = Object.freeze({ k: track([34.6, 0], [35, 1], [41.6, 1], [42.1, 0]), x: track([34.6, -11.2], [35.35, -10.85], [40.85, -10.85], [41.3, -11.1], [42, -11.3]), y: track([34.6, 0.02], [35.05, 0.2], [35.5, 0.032], [40.85, 0.032], [41.1, 0.06], [41.5, 0.03], [42, 0]), z: track([34.6, -1.72], [35.35, -1.86], [40.85, -1.86], [41.3, -2.25], [42, -1.85]) });
// Animations réduites : [début, instant montré]. Le plan de la rencontre est pris les yeux déjà baissés ; aucun fondu ne tombe pendant une attente.
export const SHOTS = Object.freeze([[0, 3], [6, 7.4], [10, 14], [18, 24], [31.2, 32.6], [34.7, 36.5], [40.8, 42.6], [44, 47.6], [50.4, 50.9], [53.6, 56.6], [59, 63], [69.5, 75.5], [76.5, 80]].map(([from, pose]) => Object.freeze({ from, pose })));
const GRIP = Object.freeze({ from: 55.9, to: 58.4 });         // s : la main du joueur sur la dernière lame du rideau
const CUT = 0.45;                    // s : fondu d'un plan fixe à l'autre
const WALK = Object.freeze({ step: 0.72, rise: 0.016 }); const RUN = Object.freeze({ step: 1.02, rise: 0.03 }); const RUNNING = 1.7;      // foulée, balancement (m) ; m/s

// De près, le haut de l'image s'arrête à la base du cou : on ne voit jamais un visage. CHINS : hauteur (m) de cette ligne pour L'un et L'autre.
export const CHINS = Object.freeze([1.5, 1.4]);
export const NEAR = Object.freeze({ from: 21.3, to: 43.3 });
const LOWERED = track([18.4, 0], [NEAR.from, 1], [NEAR.to, 1], [43.44, 0]);
const LOOSE = 1.5; const BEHIND = 0.2;                        // rad laissés au regard avant qu'ils soient proches ; m : à côté de lui, hors du champ

const hop = (f, t) => { const [a, b] = [f(t - 0.05), f(t + 0.05)]; return Math.hypot(b.x - a.x, b.z - a.z) / 0.1; };
const camAt = (t) => ({ x: at(CAM.x, t), z: at(CAM.z, t) });
const poseAt = (t, bent) => { const own = bent ? CAM : STANDING; return { ...camAt(t), y: at(own.y, t), yaw: at(CAM.yaw, t), pitch: at(own.pitch, t) }; };
const stepAt = (o) => (t) => ({ x: at(o.x, t), z: at(o.z, t) });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Tout ce qui se montre à la seconde t. still : animations réduites ; bent : le joueur s'est baissé ; replay : revue après le début de la partie.
export function sceneAt(t, { still = false, bent = true, replay = false } = {}) {
  const i = still ? SHOTS.findLastIndex((s) => t >= s.from) : -1; const shot = SHOTS[i]; const when = shot ? shot.pose : t; const pose = poseAt(when, bent); let veil = at(VEIL, t);
  if (shot) veil = Math.max(at(VEIL, when), i > 0 ? 1 - (t - shot.from) / CUT : at(VEIL, t), 1 - ((SHOTS[i + 1]?.from ?? Infinity) - t) / CUT);
  const pictured = !replay || t < REPLAY.dark; const speed = shot ? 0 : hop(camAt, t);
  return {
    t, pose, speed, gait: speed > RUNNING ? RUN : WALK, veil: pictured ? clamp(veil, 0, 1) : 1, pictured, tears: still ? 0 : at(TEARS, t), wipe: still ? 0 : at(WIPE, t), eyes: at(EYES, t), shutter: at(DOWN, t), push: at(PUSH, t), lowered: at(LOWERED, when), grip: t > GRIP.from && t < GRIP.to, inside: pose.z > -0.1,
    two: TWO.map((p) => ({ x: at(p.x, t), z: at(p.z, t), yaw: at(p.yaw, t), speed: hop(stepAt(p), t) })), foot: Object.fromEntries(Object.entries(FOOT).map(([k, v]) => [k, at(v, t)])),
    cap: { ...Object.fromEntries(Object.entries(CAP).map(([k, v]) => [k, at(v, t)])), shown: t > 31.32 && at(CAP.z, t) > UNDER_CAR },
  };
}
// Cap et regard à donner à la caméra : la pose, plus la tête du joueur, sans jamais montrer un visage de près. fov : champ vertical (degrés).
export function viewOf({ pose, two, lowered }, { fov, head = { yaw: 0, pitch: 0 } }) {
  const yaw = pose.yaw + head.yaw; let pitch = pose.pitch + head.pitch; if (lowered <= 0) return { yaw, pitch };
  two.forEach((p, i) => { const ahead = (p.x - pose.x) * Math.sin(yaw) + (p.z - pose.z) * Math.cos(yaw); if (ahead > BEHIND) pitch = Math.min(pitch, Math.atan2(CHINS[i] - pose.y, ahead) - (fov / 2) * DEG + (1 - lowered) * LOOSE); });
  return { yaw, pitch };
}
export const headTurn = (h, dx, dy) => ({ yaw: clamp(h.yaw + dx, -HEAD.yaw, HEAD.yaw), pitch: clamp(h.pitch + dy, -HEAD.pitch, HEAD.pitch) });
export const headBack = (h, dt) => { const k = Math.exp(-dt * HEAD.back); return { yaw: h.yaw * k, pitch: h.pitch * k }; };

// Horloge. Elle avance, sauf devant une attente tant que le joueur ne fait pas le geste, et pas plus longtemps que wait ; ni au-delà de until (une voix
// parle encore : le texte suivant l'attend). bent : il a répondu au bonnet.
export const START = Object.freeze({ t: 0, waited: Object.freeze({}), asking: null, bent: false });
export function tick(clock, dt, { held = false, replay = false, until = Infinity } = {}) {
  const d = clamp(dt, 0, 0.1); const gate = GATES.find((g) => clock.t >= g.at && clock.t < g.end && !(replay && g.at > REPLAY.dark)); const waited = clock.waited[gate?.id] ?? 0;
  const bent = clock.bent || (gate?.id === 'bonnet' && held); const go = held || (gate?.id === 'bonnet' && bent);      // le bonnet : un seul appui, même bref
  if (gate && !go && waited < gate.wait) return { ...clock, waited: { ...clock.waited, [gate.id]: waited + d }, asking: gate.id };
  return { ...clock, t: Math.min(END, clock.t + d, Math.max(clock.t, until)), asking: gate && held && gate.id !== 'bonnet' ? gate.id : null, bent };
}
// Part faite du geste en cours, de 0 à 1.
export const gateShare = (clock) => { const g = GATES.find((x) => x.id === clock.asking); return g ? clamp((clock.t - g.at) / (g.end - g.at), 0, 1) : 0; };
export const nextLine = (t) => LINES.find((l) => l.t > t)?.t ?? Infinity;
export const lineAt = (t) => LINES.find((l) => t >= l.t && t < l.t + l.d) ?? null;

// --- Sons ------------------------------------------------------------------------------
// t : seconde ; who : 0 « L'un », 1 « L'autre » ; at : 'cap' ou 'door' ; note : nombre de notes sifflées ; gain : force ; take : le vrai bruit qui le
// remplace (fp/samples.js) ; under : déjà dans ce vrai bruit, joué seulement s'il manque.
export const CUES = Object.freeze([
  { t: 17.1, sound: 'whistle', note: 3, who: 0 }, { t: 31.18, sound: 'thud', take: 'shove' }, { t: 31.24, sound: 'cloth', under: 'shove' }, { t: 31.85, sound: 'cloth', at: 'cap' }, { t: 35.45, sound: 'sole', at: 'cap', take: 'tread' }, { t: 35.52, sound: 'cloth', at: 'cap', under: 'tread' },
  { t: 40.92, sound: 'sole', at: 'cap', take: 'tread' }, { t: 41, sound: 'cloth', at: 'cap', under: 'tread' }, { t: 56.68, sound: 'shutter_down' }, { t: 58.2, sound: 'thud', at: 'door', gain: 0.5 }, { t: 59.8, sound: 'whistle', note: 3, who: 0 }, { t: 62.6, sound: 'whistle', note: 2, who: 0 }, { t: 71.55, sound: 'cloth' },
].map(Object.freeze));
// Souffle : on entend la peur, jamais la marche. { every (s entre deux), effort (0 à 1) }, ou null.
const BREATH = Object.freeze({ from: 31.4, to: 75.2, every: track([31.4, 1.5], [34, 2.1], [41, 1.9], [43.6, 1.2], [52, 1.2], [58, 1.5], [66, 2.5], [71, 3.1], [75.2, 4.6]), effort: track([31.4, 0.8], [34, 0.45], [42, 0.55], [45, 1], [52, 1], [58, 0.75], [62, 0.35], [71, 0.3], [75.2, 0.1]) });
export const breathAt = (t) => (t >= BREATH.from && t < BREATH.to ? { every: at(BREATH.every, t), effort: at(BREATH.effort, t) } : null);
// Il retient son souffle : le rideau vient de toucher le sol ; puis le sifflement s'est arrêté devant la vitre. Deux vrais silences.
const HELD_BREATH = Object.freeze([[57.4, 59.6], [62, 65.5]].map(Object.freeze)); export const holdsBreath = (t) => HELD_BREATH.some(([a, b]) => t >= a && t < b);
// Le vrai rideau s'entend le temps de sa chute, et finit avec elle : départ dans l'enregistrement (s) à l'instant t, ou null.
const FALL = Object.freeze({ from: 56.68, to: 58.3, last: 2.7 }); export const fallAt = (t) => (t >= FALL.from && t < FALL.to ? FALL.last - (FALL.to - t) : null);
// Fonds enregistrés, de 0 à 1. night : la rue ; elle recule quand ils s'approchent, tombe d'un coup à la bousculade, revient pendant la fuite.
// hushed : la même rue derrière la vitre, puis derrière le rideau ; still : le silence de la salle, seul à la fin.
const BEDS = Object.freeze({
  night: track([0, 0], [1.2, 0.7], [5, 1], [16, 1], [21, 0.55], [31.1, 0.5], [31.35, 0.16], [33, 0.3], [43.4, 0.45], [44.6, 0.9], [50.4, 0.9], [52.5, 0.55], [56.6, 0.3], [58.25, 0], [END, 0]),
  hushed: track([0, 0], [50.6, 0], [54, 0.55], [57.4, 0.75], [58.35, 0.14], [59.3, 0.14], [61, 0.34], [69, 0.34], [75.4, 0.12], [END, 0.08]),
  still: track([0, 0], [51, 0], [58.3, 0.25], [61, 0.5], [70, 0.5], [76, 0.8], [END, 0.9]),
});
export const bedsAt = (t) => ({ night: at(BEDS.night, t), hushed: at(BEDS.hushed, t), still: at(BEDS.still, t) });
// Le bruit de la rue s'étouffe quand il passe dedans, puis quand le rideau descend (Hz, courbe en octaves).
const MUFFLE = track([51, Math.log2(8000)], [54, Math.log2(3200)], [56.6, Math.log2(2200)], [58.3, Math.log2(500)]);
export const muffleAt = (t) => 2 ** at(MUFFLE, t);

// Une partie neuve et rien d'autre : jour 1, 17 h 30, ménage entier à faire, aucune action. Les parties d'avant (renov null) n'y passent jamais.
export const wantsIntro = (state) => state.day === 1 && state.t === CFG.open.preopenStart && Boolean(state.renov) && Object.values(state.renov.zones).every((v) => v === 0) && !Object.keys(state.quests.done).length && !Object.keys(state.quests.flags).length;
