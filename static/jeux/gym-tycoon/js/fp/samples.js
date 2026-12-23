// Vrais bruits et voix (assets/sons, assets/voix), à la demande : rien ne part au chargement du jeu. Un fichier se lit à l'avance, juste avant de
// servir, et se décode dès que le moteur du son existe (premier geste du joueur). Fichier absent, réseau coupé, décodage raté : null, sans
// erreur. L'appelant garde alors le son synthétisé (fp/sounds*.js), ou le texte à l'écran.
export const AUDIO_BASE = new URL('../../assets/', import.meta.url).href;

const cuts = (length, ...starts) => Object.freeze(starts.map((from) => Object.freeze({ from, length })));
// Son du jeu → son enregistrement. gain : mis au niveau des sons synthétisés ; near : m, en deçà le son garde toute sa force (1 sinon) ;
// clear : passe au-dessus du reste, ni étouffé quand le temps file ni baissé sous une voix ; cuts : morceaux joués tour à tour (s).
export const TAKES = Object.freeze({
  bell: { file: 'sons/sonnette_hotel', gain: 1, near: 5, clear: true }, phone: { file: 'sons/sonnerie_telephone', gain: 0.8, near: 5, clear: true },
  phone_pickup: { file: 'sons/decrocher', gain: 0.8, clear: true }, phone_hangup: { file: 'sons/raccrocher', gain: 0.5, clear: true },
  power: { file: 'sons/neons_allumage', gain: 0.45, near: 3 }, shutter: { file: 'sons/rideau_monte', gain: 0.9, near: 2 }, shutter_down: { file: 'sons/rideau_descend', gain: 0.9, near: 2 },
  keys: { file: 'sons/trousseau', gain: 0.55 }, page: { file: 'sons/page_tourne', gain: 0.35 },
  jump: { file: 'sons/saut_appel', gain: 0.35 }, land: { file: 'sons/saut_reception', gain: 0.5 }, drawer: { file: 'sons/tiroir_caisse', gain: 0.8 },
  van: { file: 'sons/camionnette', gain: 0.9, near: 4 }, van_door: { file: 'sons/porte_camionnette', gain: 0.55, near: 4 }, parcel: { file: 'sons/carton_pose', gain: 0.55 },
  // Intro (ui/intro/sounds.js) : une foulée, un souffle à la fois. bousculade et semelle_bonnet portent leur propre bruit de tissu.
  pave: { file: 'sons/pas_trottoir', gain: 0.9, cuts: cuts(0.4, 0.62, 1.18, 1.7, 2.22, 2.78, 3.34, 3.9, 4.5) }, dash: { file: 'sons/course_trottoir', gain: 0.9, cuts: cuts(0.27, 0.07, 0.79, 1.39, 2.03, 2.3, 2.64, 2.95, 3.31, 3.67) },
  breath: { file: 'sons/souffle_peur', gain: 0.42, cuts: cuts(1.24, 1.06, 2.52) }, shove: { file: 'sons/bousculade', gain: 1.5 }, tread: { file: 'sons/semelle_bonnet', gain: 0.9, near: 1.6 },
});
// Fonds enregistrés, en boucle (audio.bed).
export const BEDS = Object.freeze({ NIGHT: 'sons/rue_nuit', HUSHED: 'sons/rue_etouffee', STILL: 'sons/silence_salle' });
// Sons de tous les jours : lus après le premier geste (200 Ko). Ceux de l'intro ne servent qu'à elle.
const STAGED = Object.freeze(['pave', 'dash', 'breath', 'shove', 'tread']);
export const DAILY = Object.freeze(Object.entries(TAKES).filter(([name]) => !STAGED.includes(name)).map(([, t]) => t.file));
export const INTRO_SOUNDS = Object.freeze([BEDS.NIGHT, ...STAGED.map((name) => TAKES[name].file), TAKES.shutter_down.file, BEDS.HUSHED, BEDS.STILL]);

const TRIES = 2;                     // lectures ratées d'un même fichier avant de ne plus le demander
const EDGE = 0.012;                  // s : entrée et sortie d'un morceau, sans clic

// fetchFile(adresse) → Response. → { connect(ctx), get(fichier), load(fichier), preload(liste), forget(liste) }
export function createSamples({ fetchFile = (url) => globalThis.fetch(url, { priority: 'low' }), base = AUDIO_BASE } = {}) {
  let ctx = null; const bytes = new Map(); const ready = new Map(); const asked = new Map(); const failed = new Map();
  const able = () => typeof ctx?.decodeAudioData === 'function';
  const giveUp = (file) => { failed.set(file, (failed.get(file) ?? 0) + 1); bytes.delete(file); return null; };
  function read(file) {
    if ((failed.get(file) ?? 0) >= TRIES) return Promise.resolve(null);
    if (!bytes.has(file)) bytes.set(file, Promise.resolve().then(() => fetchFile(`${base}${file}.mp3`)).then((r) => (r?.ok ? r.arrayBuffer() : giveUp(file))).catch(() => giveUp(file)));
    return bytes.get(file);
  }
  async function decode(file) {
    const data = await read(file); if (!data || !able()) return null;
    try { const buffer = await ctx.decodeAudioData(data.slice(0)); if (asked.has(file)) ready.set(file, buffer); return buffer; } catch { return giveUp(file); } finally { bytes.delete(file); }
  }
  // Le fichier, décodé ; avant le premier geste, il est seulement lu d'avance. Promesse d'un AudioBuffer, ou de null : jamais d'erreur.
  function load(file) {
    if (ready.has(file)) return Promise.resolve(ready.get(file)); if (!ctx) { asked.set(file, null); return read(file).then(() => null); } if (!able()) return Promise.resolve(null);
    if (!asked.get(file)) asked.set(file, decode(file).then((b) => { if (!b) asked.delete(file); return b; }));
    return asked.get(file);
  }
  return {
    connect(context) { ctx = context; for (const file of [...asked.keys()]) load(file); },
    get: (file) => ready.get(file) ?? null, load, preload: (files) => { for (const f of files) load(f); },
    // Rend la mémoire : une minute de voix décodée pèse une dizaine de mégaoctets. Le navigateur, lui, garde le fichier.
    forget: (files) => { for (const f of files) { ready.delete(f); asked.delete(f); bytes.delete(f); } },
  };
}

// Joue un enregistrement (ou un de ses morceaux) à partir de t. part : rang du morceau ; from : s, départ dans le fichier ; rate : vitesse.
// → { ends (s), stop(fondu en s) }
export function playTake(ctx, buffer, out, t, { gain = 1, pieces = null, part = 0, from = 0, rate = 1, onDone = () => {} } = {}) {
  const src = ctx.createBufferSource(); const env = ctx.createGain(); const piece = pieces?.[part % pieces.length] ?? { from, length: buffer.duration - from }; const length = Math.max(EDGE * 2, Math.min(piece.length, buffer.duration - piece.from) / rate);
  src.buffer = buffer; src.playbackRate.value = rate; env.gain.setValueAtTime(piece.from > 0 ? 0 : gain, t); if (piece.from > 0) env.gain.linearRampToValueAtTime(gain, t + EDGE);
  if (pieces) { env.gain.setValueAtTime(gain, t + length * 0.45); env.gain.linearRampToValueAtTime(0, t + length); }
  src.connect(env); env.connect(out); src.start(t, piece.from); src.stop(t + length + 0.02); let over = false;
  src.onended = () => { if (over) return; over = true; src.disconnect(); env.disconnect(); onDone(); };
  return { ends: t + length, stop(fade = 0.03) { if (over) return; const now = ctx.currentTime; env.gain.cancelScheduledValues(now); env.gain.setTargetAtTime(0, now, fade / 3); src.stop(now + fade + 0.01); } };
}
