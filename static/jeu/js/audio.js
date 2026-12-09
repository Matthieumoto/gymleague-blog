// Son « huss » : Web Audio API, décodé une seule fois au premier geste, 3 voix maximum.
// Sans fichier (absent ou illisible), un huss de synthèse prend le relais : souffle filtré « h » puis sifflante « ss ».
import { MAX_AUDIO_VOICES, RATE_MIN, RATE_MAX } from './config.js';

export const randomRate = (rng = Math.random) => RATE_MIN + rng() * (RATE_MAX - RATE_MIN);
const HUSS_SECONDS = 0.26;

// Le contexte et le chargement sont injectés : le moteur se teste sans navigateur.
export function createAudioEngine({ createContext, load, rng = Math.random, maxVoices = MAX_AUDIO_VOICES }) {
  let ctx = null;
  let buffer = null;
  let decoding = null;
  let muted = false;
  let wantPlay = false;
  let wantPitch = 1;
  let failed = false; // fichier introuvable : on ne retente pas à chaque geste
  let noise = null;
  const voices = [];

  function track(source) {
    if (voices.length >= maxVoices) voices.shift().stop();
    const voice = { stop() { try { source.stop(); } catch { /* déjà arrêtée */ } } };
    source.onended = () => {
      const i = voices.indexOf(voice);
      if (i >= 0) voices.splice(i, 1);
    };
    voices.push(voice);
  }

  function noiseBuffer() {
    if (noise) return noise;
    const length = Math.floor(ctx.sampleRate * HUSS_SECONDS);
    noise = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = rng() * 2 - 1;
    return noise;
  }

  // Bruit blanc → passe-bande qui monte (souffle « h » vers « ss ») → passe-bande aigu → enveloppe courte.
  function synthVoice(volume, pitch = 1) {
    try {
      const p = (pitch > 0 ? pitch : 1) * randomRate(rng);
      const t = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = noiseBuffer();
      const breath = ctx.createBiquadFilter();
      breath.type = 'bandpass';
      breath.Q.value = 0.9;
      breath.frequency.setValueAtTime(900 * p, t);
      breath.frequency.exponentialRampToValueAtTime(4800 * p, t + 0.12);
      const hiss = ctx.createBiquadFilter();
      hiss.type = 'bandpass';
      hiss.Q.value = 1.4;
      hiss.frequency.setValueAtTime(5200 * p, t);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.9 * volume, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.35 * volume, t + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + HUSS_SECONDS);
      source.connect(breath);
      breath.connect(hiss);
      hiss.connect(gain);
      gain.connect(ctx.destination);
      track(source);
      source.start(0);
    } catch { /* pas de son, le jeu continue */ }
  }

  function startVoice(volume, pitch = 1) {
    if (voices.length >= maxVoices) voices.shift().stop();
    const source = ctx.createBufferSource();
    const gain = ctx.createGain();
    source.buffer = buffer;
    source.playbackRate.value = randomRate(rng) * (pitch > 0 ? pitch : 1);
    gain.gain.value = volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    const voice = {
      stop() { try { source.stop(); } catch { /* déjà arrêtée */ } },
    };
    source.onended = () => {
      const i = voices.indexOf(voice);
      if (i >= 0) voices.splice(i, 1);
    };
    voices.push(voice);
    source.start(0);
  }

  async function decodeOnce() {
    try {
      const data = await load();
      buffer = await ctx.decodeAudioData(data);
      if (wantPlay && !muted) startVoice(1, wantPitch);
    } catch {
      failed = true; // le jeu reste jouable : huss de synthèse
      if (wantPlay && !muted && ctx) synthVoice(1, wantPitch);
    } finally {
      wantPlay = false;
    }
  }

  return {
    // À appeler depuis un geste utilisateur (pointerdown / keydown).
    unlock() {
      if (!ctx) {
        try { ctx = createContext(); } catch { ctx = null; return; }
      }
      if (ctx.state === 'suspended') ctx.resume?.();
      if (!buffer && !decoding && !failed) decoding = decodeOnce();
    },
    // pitch : 1 = normal, ~1,25 pour un critique (plus aigu).
    play(volume = 1, pitch = 1) {
      if (muted) return;
      if (failed && ctx) {
        if (ctx.state === 'suspended') ctx.resume?.();
        synthVoice(volume, pitch);
        return;
      }
      if (!ctx || !buffer) {
        this.unlock();
        wantPlay = true; // le premier huss part dès que le décodage est fini
        wantPitch = pitch;
        return;
      }
      if (ctx.state === 'suspended') ctx.resume?.();
      startVoice(volume, pitch);
    },
    setMuted(value) {
      muted = Boolean(value);
      if (muted) voices.splice(0).forEach((v) => v.stop());
    },
    get activeVoices() { return voices.length; },
    // Contexte audio partagé (null avant le premier geste) : les sons de synthèse s'y branchent.
    get context() { return ctx; },
    get muted() { return muted; },
    get ready() { return buffer !== null; },
  };
}

// `loadBytes` rend les octets du MP3 (par défaut : le huss embarqué dans huss-data.js, aucun réseau).
export function createBrowserAudio(loadBytes) {
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  return createAudioEngine({
    createContext: () => new Ctor(),
    load: async () => loadBytes(),
  });
}
