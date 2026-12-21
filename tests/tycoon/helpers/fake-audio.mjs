// Faux AudioContext : enregistre les nœuds créés, leurs connexions et les valeurs posées, sans produire de son.
class FakeParam {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(v, t) { this.events.push(['set', v, t]); this.value = v; return this; }
  linearRampToValueAtTime(v, t) { this.events.push(['linear', v, t]); this.value = v; return this; }
  exponentialRampToValueAtTime(v, t) {
    if (!(v > 0)) throw new RangeError('exponentialRamp vers une valeur nulle ou négative');
    this.events.push(['exp', v, t]); this.value = v; return this;
  }
  setTargetAtTime(v, t, c) { this.events.push(['target', v, t, c]); this.value = v; return this; }
  cancelScheduledValues(t) { this.events.push(['cancel', t]); return this; }
}

class FakeNode {
  constructor(ctx, kind) { this.ctx = ctx; this.kind = kind; this.outputs = []; this.disconnected = false; ctx.nodes.push(this); }
  connect(dest) { this.outputs.push(dest); return dest; }
  disconnect() { this.outputs = []; this.disconnected = true; }
}

class FakeSource extends FakeNode {
  constructor(ctx, kind) { super(ctx, kind); this.started = null; this.stopped = null; this.onended = null; }
  start(t = 0) { if (this.started !== null) throw new Error('start appelé deux fois'); this.started = t; }
  stop(t = 0) { this.stopped = t; }
  end() { this.onended?.(); }
}

export class FakeAudioContext {
  constructor({ state = 'suspended' } = {}) {
    this.nodes = []; this.state = state; this.currentTime = 0; this.sampleRate = 48000; this.resumed = 0; this.closed = false;
    this.destination = new FakeNode(this, 'destination');
    this.listener = { positionX: new FakeParam(), positionY: new FakeParam(), positionZ: new FakeParam(), forwardX: new FakeParam(), forwardY: new FakeParam(), forwardZ: new FakeParam(-1), upX: new FakeParam(), upY: new FakeParam(1), upZ: new FakeParam() };
  }
  resume() { this.resumed += 1; this.state = 'running'; return Promise.resolve(); }
  close() { this.closed = true; this.state = 'closed'; return Promise.resolve(); }
  createGain() { const n = new FakeNode(this, 'gain'); n.gain = new FakeParam(1); return n; }
  createBiquadFilter() { const n = new FakeNode(this, 'filter'); n.type = 'lowpass'; n.frequency = new FakeParam(350); n.Q = new FakeParam(1); n.gain = new FakeParam(0); return n; }
  createDynamicsCompressor() { const n = new FakeNode(this, 'compressor'); ['threshold', 'knee', 'ratio', 'attack', 'release'].forEach((k) => { n[k] = new FakeParam(0); }); return n; }
  createPanner() {
    const n = new FakeNode(this, 'panner');
    ['positionX', 'positionY', 'positionZ'].forEach((k) => { n[k] = new FakeParam(0); });
    return n;
  }
  createOscillator() { const n = new FakeSource(this, 'oscillator'); n.type = 'sine'; n.frequency = new FakeParam(440); n.detune = new FakeParam(0); return n; }
  createBufferSource() { const n = new FakeSource(this, 'buffer'); n.buffer = null; n.playbackRate = new FakeParam(1); n.loop = false; return n; }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { numberOfChannels: channels, length, sampleRate: rate, duration: length / rate, getChannelData: (i) => data[i] };
  }
  count(kind) { return this.nodes.filter((n) => n.kind === kind).length; }
  // Vrai si un chemin de connexions mène du nœud à la sortie.
  reaches(node, dest = this.destination, seen = new Set()) {
    if (node === dest) return true;
    if (seen.has(node)) return false;
    seen.add(node);
    return (node.outputs ?? []).some((o) => this.reaches(o, dest, seen));
  }
}
