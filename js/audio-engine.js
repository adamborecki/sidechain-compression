// ========================================
// Sidechain — Audio Engine
//
// - Sets up AudioContext + AudioWorklet sidechain compressor.
// - Synthesizes all built-in source loops into AudioBuffers
//   (no external sample files needed).
// - Wires the graph:
//     keySource   → keyHPF → keyAnalyser → compressor input 1
//                                       └→ keyMonitorGain → master
//     targetSrc   → targetAnalyser → compressor input 0
//     compressor  → outputAnalyser → master → destination
//
// - Posts gain reduction back from the worklet via meter listeners.
// ========================================

const TEMPO = 120;
const LOOP_BARS = 4;
const LOOP_SEC = (60 / TEMPO) * 4 * LOOP_BARS; // = 8s at 120bpm

export const SOURCES = [
  { id: 'silence',   label: '— Silence —' },
  { id: 'kick',      label: '🥁 Kick (4-on-floor)' },
  { id: 'bass',      label: '🎸 Bass (sustained)' },
  { id: 'pad',       label: '🎹 Pad chord' },
  { id: 'narrator',  label: '🎙️ Voice (bursts)' },
  { id: 'musicbed',  label: '🎵 Music bed' },
  { id: 'vocal_sib', label: '🗣️ Vocal w/ sibilance' },
  { id: 'drumbus',   label: '🥁 Drum bus' },
  { id: 'mix',       label: '🎚️ Full mix (drums+bass+pad)' },
];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.compressor = null;
    this.buffers = {};

    this.keySrcName = 'kick';
    this.targetSrcName = 'bass';
    this.keyNode = null;
    this.targetNode = null;

    this.playing = false;
    this.loop = true;

    this.meterListeners = [];
  }

  async init(onProgress) {
    onProgress?.('Creating audio context...');
    this.ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 44100 });

    onProgress?.('Loading sidechain processor...');
    await this.ctx.audioWorklet.addModule('js/sidechain-processor.js');

    onProgress?.('Synthesizing demo audio...');
    this._buildBuffers();

    onProgress?.('Building signal graph...');
    this._buildGraph();

    onProgress?.('Ready');
  }

  _buildGraph() {
    const ctx = this.ctx;

    this.compressor = new AudioWorkletNode(ctx, 'sidechain-compressor', {
      numberOfInputs: 2,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    this.compressor.port.onmessage = (e) => {
      if (e.data?.type === 'meter') {
        for (const fn of this.meterListeners) fn(e.data);
      }
    };

    // High-pass filter on the sidechain (key) signal
    this.keyHpf = ctx.createBiquadFilter();
    this.keyHpf.type = 'highpass';
    this.keyHpf.frequency.value = 20;
    this.keyHpf.Q.value = 0.7;

    // Analyser taps
    this.keyAnalyser = ctx.createAnalyser();
    this.keyAnalyser.fftSize = 1024;
    this.targetAnalyser = ctx.createAnalyser();
    this.targetAnalyser.fftSize = 1024;
    this.outputAnalyser = ctx.createAnalyser();
    this.outputAnalyser.fftSize = 1024;

    // Key monitor gain — controls whether the user *hears* the key signal
    // (silent when key === target, e.g. de-ess / glue)
    this.keyMonitorGain = ctx.createGain();
    this.keyMonitorGain.gain.value = 1.0;

    // Master output
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;

    // Static wiring
    this.keyHpf.connect(this.keyAnalyser);
    this.keyAnalyser.connect(this.compressor, 0, 1); // worklet input 1
    this.keyHpf.connect(this.keyMonitorGain);
    this.keyMonitorGain.connect(this.master);

    // Compressor output → outputAnalyser → master
    this.compressor.connect(this.outputAnalyser);
    this.outputAnalyser.connect(this.master);

    this.master.connect(ctx.destination);
  }

  /* ============ SOURCE MANAGEMENT ============ */

  setSources(keyName, targetName) {
    this.keySrcName = keyName;
    this.targetSrcName = targetName;
    // When the same source is used for both (de-ess / glue), silence the key
    // monitor — the user will hear it via the target path anyway.
    const sameSrc = keyName === targetName && keyName !== 'silence';
    this.keyMonitorGain.gain.setTargetAtTime(sameSrc ? 0 : 1, this.ctx.currentTime, 0.02);

    if (this.playing) {
      this._stopSourceNodes();
      this._startSourceNodes(0);
    }
  }

  _startSourceNodes(when = 0) {
    const ctx = this.ctx;
    const startTime = when || ctx.currentTime;

    // Key
    if (this.keySrcName !== 'silence' && this.buffers[this.keySrcName]) {
      this.keyNode = ctx.createBufferSource();
      this.keyNode.buffer = this.buffers[this.keySrcName];
      this.keyNode.loop = this.loop;
      this.keyNode.connect(this.keyHpf);
      this.keyNode.start(startTime);
    }
    // Target
    if (this.targetSrcName !== 'silence' && this.buffers[this.targetSrcName]) {
      this.targetNode = ctx.createBufferSource();
      this.targetNode.buffer = this.buffers[this.targetSrcName];
      this.targetNode.loop = this.loop;
      this.targetNode.connect(this.targetAnalyser);
      this.targetAnalyser.connect(this.compressor, 0, 0); // worklet input 0
      this.targetNode.start(startTime);
    }
  }

  _stopSourceNodes() {
    try { this.keyNode?.stop(); } catch (_) {}
    try { this.targetNode?.stop(); } catch (_) {}
    try { this.keyNode?.disconnect(); } catch (_) {}
    try { this.targetNode?.disconnect(); } catch (_) {}
    this.keyNode = null;
    this.targetNode = null;
  }

  async play() {
    if (this.playing) return;
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    this._startSourceNodes(0);
    this.playing = true;
  }

  stop() {
    if (!this.playing) return;
    this._stopSourceNodes();
    this.playing = false;
  }

  setLoop(on) {
    this.loop = on;
    if (this.keyNode) this.keyNode.loop = on;
    if (this.targetNode) this.targetNode.loop = on;
  }

  setMasterVolume(v) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  /* ============ COMPRESSOR PARAMETERS ============ */

  setParam(name, value) {
    const p = this.compressor?.parameters.get(name);
    if (p) p.setTargetAtTime(value, this.ctx.currentTime, 0.005);
  }
  setBypass(on) {
    const p = this.compressor?.parameters.get('bypass');
    if (p) p.setValueAtTime(on ? 1 : 0, this.ctx.currentTime);
  }
  setKeyHpfHz(hz) {
    this.keyHpf.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.01);
  }

  /* ============ ANALYSER TAPS ============ */

  getTimeDomain(which) {
    const a = which === 'key' ? this.keyAnalyser
            : which === 'target' ? this.targetAnalyser
            : this.outputAnalyser;
    const buf = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(buf);
    return buf;
  }

  onMeter(fn) { this.meterListeners.push(fn); }

  /* ============ BUFFER SYNTHESIS ============ */

  _buildBuffers() {
    const sr = this.ctx.sampleRate;
    const len = Math.floor(LOOP_SEC * sr);

    this.buffers.silence = this._makeBuffer(2, len, () => {});

    this.buffers.kick = this._makeBuffer(2, len, (data) => {
      synthKick(data, sr, len, TEMPO);
    });
    this.buffers.bass = this._makeBuffer(2, len, (data) => {
      synthBass(data, sr, len, TEMPO);
    });
    this.buffers.pad = this._makeBuffer(2, len, (data, ch) => {
      synthPad(data, sr, len, ch);
    });
    this.buffers.narrator = this._makeBuffer(2, len, (data) => {
      synthNarrator(data, sr, len);
    });
    this.buffers.musicbed = this._makeBuffer(2, len, (data, ch) => {
      synthMusicBed(data, sr, len, ch);
    });
    this.buffers.vocal_sib = this._makeBuffer(2, len, (data) => {
      synthVocalSibilance(data, sr, len);
    });
    this.buffers.drumbus = this._makeBuffer(2, len, (data) => {
      synthDrumBus(data, sr, len, TEMPO);
    });
    this.buffers.mix = this._makeBuffer(2, len, (data, ch) => {
      synthDrumBus(data, sr, len, TEMPO);
      synthBass(data, sr, len, TEMPO, 0.5);
      synthPad(data, sr, len, ch, 0.4);
    });
  }

  _makeBuffer(channels, length, fillFn) {
    const buf = this.ctx.createBuffer(channels, length, this.ctx.sampleRate);
    for (let c = 0; c < channels; c++) {
      fillFn(buf.getChannelData(c), c, this.ctx.sampleRate, length);
    }
    return buf;
  }
}

/* ============ SYNTHESIS PRIMITIVES ============ */

function synthKick(data, sr, len, tempo, gain = 0.95) {
  const beatSec = 60 / tempo;
  const beatSamples = Math.floor(beatSec * sr);
  const numBeats = Math.floor(len / beatSamples);
  for (let beat = 0; beat < numBeats; beat++) {
    const start = beat * beatSamples;
    const decay = 0.45;
    const decayLen = Math.floor(decay * sr);
    let phase = 0;
    let prevFreq = 0;
    for (let i = 0; i < decayLen && start + i < len; i++) {
      const t = i / sr;
      const ampEnv = Math.exp(-t * 7);
      // Pitch envelope: 200 Hz → 50 Hz exponentially
      const freq = 50 + 150 * Math.exp(-t * 35);
      phase += freq / sr;
      const body = Math.sin(2 * Math.PI * phase) * ampEnv;
      // Click transient
      const click = i < 80 ? (Math.random() - 0.5) * Math.exp(-i / 25) : 0;
      data[start + i] += (body + click * 0.5) * gain;
    }
  }
}

function synthBass(data, sr, len, tempo, gain = 0.4) {
  // Sustained bass with note changes every bar
  const beatSec = 60 / tempo;
  const barSec = beatSec * 4;
  const notes = [55, 55, 73.42, 55]; // A1, A1, D2, A1 → simple groove
  // Per-sample lowpass state
  let lp = 0;
  const cutoff = 700;
  const rc = 1 / (2 * Math.PI * cutoff);
  const dt = 1 / sr;
  const alpha = dt / (rc + dt);

  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const bar = Math.floor(t / barSec) % notes.length;
    const f = notes[bar];
    // Saw + sub octave
    const phase = (f * t) % 1;
    const sub = ((f / 2) * t) % 1;
    const saw = (2 * phase - 1) * 0.7 + (2 * sub - 1) * 0.3;
    // Eighth-note re-trigger envelope (gentle)
    const tInBeat = (t / (beatSec / 2)) % 1;
    const env = 0.6 + 0.4 * Math.exp(-tInBeat * 3);
    const sample = saw * env * gain;
    lp = lp + alpha * (sample - lp);
    data[i] += lp;
  }
}

function synthPad(data, sr, len, ch, gain = 0.35) {
  // Detuned sine stack on a chord, with slow movement
  const chord = [220, 261.63, 329.63, 415.30]; // A min add9-ish
  const detune = ch === 0 ? 1.0 : 1.003; // slight stereo width
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let s = 0;
    for (const f of chord) {
      const ff = f * detune;
      s += Math.sin(2 * Math.PI * ff * t) * 0.18;
      s += Math.sin(2 * Math.PI * ff * 2 * t) * 0.04; // octave overtone
    }
    const lfo = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.15 * t);
    data[i] += s * lfo * gain;
  }
}

function synthNarrator(data, sr, len) {
  // Voice-like bursts: formant pair + breath noise + syllable amplitude
  const bursts = [
    { start: 0.20, dur: 0.85 },
    { start: 1.40, dur: 0.55 },
    { start: 2.30, dur: 1.20 },
    { start: 4.20, dur: 0.70 },
    { start: 5.30, dur: 0.50 },
    { start: 6.10, dur: 1.40 },
  ];
  for (const b of bursts) {
    const start = Math.floor(b.start * sr);
    const dur = Math.floor(b.dur * sr);
    let nLp = 0;
    for (let i = 0; i < dur && start + i < len; i++) {
      const t = i / sr;
      const attack = Math.min(1, t / 0.04);
      const release = Math.min(1, (b.dur - t) / 0.08);
      const syllable = 0.55 + 0.45 * Math.abs(Math.sin(2 * Math.PI * 3.0 * t));
      const env = attack * release * syllable;

      // Two formants with slight modulation (vowel-ish)
      const f1 = 600 + 40 * Math.sin(2 * Math.PI * 2 * t);
      const f2 = 1700 + 100 * Math.sin(2 * Math.PI * 1.3 * t);
      const tone = Math.sin(2 * Math.PI * f1 * t) * 0.45
                 + Math.sin(2 * Math.PI * f2 * t) * 0.20;
      const noise = (Math.random() - 0.5) * 0.25;
      // 1-pole lowpass on noise to make it breath-like
      nLp = nLp + 0.08 * (noise - nLp);
      data[start + i] += (tone + nLp * 0.6) * env * 0.55;
    }
  }
}

function synthMusicBed(data, sr, len, ch, gain = 0.9) {
  // Pad + light kick + closed hat
  synthPad(data, sr, len, ch, 0.35 * gain);
  // Light kick (quieter than the pumping demo's kick)
  const beatSec = 60 / 120;
  const beatSamples = Math.floor(beatSec * sr);
  const numBeats = Math.floor(len / beatSamples);
  for (let beat = 0; beat < numBeats; beat++) {
    const start = beat * beatSamples;
    const decay = 0.3;
    const dl = Math.floor(decay * sr);
    let phase = 0;
    for (let i = 0; i < dl && start + i < len; i++) {
      const t = i / sr;
      const a = Math.exp(-t * 8);
      const f = 50 + 100 * Math.exp(-t * 30);
      phase += f / sr;
      data[start + i] += Math.sin(2 * Math.PI * phase) * a * 0.35 * gain;
    }
  }
  // Hat on offbeats
  const halfBeat = Math.floor(beatSamples / 2);
  for (let beat = 0; beat < numBeats; beat++) {
    const start = beat * beatSamples + halfBeat;
    for (let i = 0; i < 1500 && start + i < len; i++) {
      const env = Math.exp(-i / (sr * 0.04));
      data[start + i] += (Math.random() - 0.5) * env * 0.12 * gain;
    }
  }
}

function synthVocalSibilance(data, sr, len) {
  // A vocal-like tone with periodic hot sibilant bursts at ~6-8 kHz.
  // Used for de-essing demo — HPF on the SC reveals the sibilance.
  const noteSec = 0.6;
  const notes = [220, 261.63, 220, 196.00, 174.61, 220];
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    const noteIdx = Math.floor((t / noteSec) % notes.length);
    const f = notes[noteIdx];
    // Vibrato
    const vib = 1 + 0.0025 * Math.sin(2 * Math.PI * 3.5 * t);
    const tone = Math.sin(2 * Math.PI * f * vib * t) * 0.35
               + Math.sin(2 * Math.PI * f * 2 * vib * t) * 0.12
               + Math.sin(2 * Math.PI * f * 3 * vib * t) * 0.05;
    data[i] += tone * 0.55;
  }
  // Sibilant bursts at consonants — ~6.5 kHz bandpass'd noise
  const sibTimes = [0.55, 1.20, 1.85, 2.50, 3.15, 3.80, 4.45, 5.10, 5.75, 6.40, 7.05];
  for (const tStart of sibTimes) {
    const start = Math.floor(tStart * sr);
    const dur = Math.floor(0.12 * sr);
    let bp1 = 0, bp2 = 0;
    for (let i = 0; i < dur && start + i < len; i++) {
      const env = Math.exp(-i / (sr * 0.05));
      let n = (Math.random() - 0.5);
      // crude bandpass: HPF then LPF with state vars
      bp1 = bp1 + 0.6 * (n - bp1);          // LPF
      const hp = n - bp1;                    // HPF (residual after LPF)
      bp2 = bp2 + 0.5 * (hp - bp2);          // smooth the HP a bit
      data[start + i] += bp2 * env * 0.85;
    }
  }
}

function synthDrumBus(data, sr, len, tempo, gain = 1.0) {
  // Kick on 1 & 3, snare on 2 & 4, hat on every 8th
  synthKick(data, sr, len, tempo, 0.85 * gain);
  const beatSec = 60 / tempo;
  const beatSamples = Math.floor(beatSec * sr);
  const numBeats = Math.floor(len / beatSamples);
  // Snare
  for (let beat = 0; beat < numBeats; beat++) {
    if (beat % 2 !== 1) continue; // beats 2, 4, 6, ...
    const start = beat * beatSamples;
    const dur = Math.floor(0.18 * sr);
    let phase = 0;
    for (let i = 0; i < dur && start + i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 14);
      // Tone (fundamental ~180 Hz) + noise
      phase += 180 / sr;
      const tone = Math.sin(2 * Math.PI * phase) * 0.4;
      const noise = (Math.random() - 0.5) * 0.7;
      data[start + i] += (tone + noise) * env * 0.55 * gain;
    }
  }
  // Hat on every 8th
  const halfBeat = Math.floor(beatSamples / 2);
  for (let i8 = 0; i8 < numBeats * 2; i8++) {
    const start = i8 * halfBeat;
    const dur = Math.floor(0.05 * sr);
    let lp = 0;
    for (let i = 0; i < dur && start + i < len; i++) {
      const env = Math.exp(-i / (sr * 0.015));
      let n = (Math.random() - 0.5);
      lp = lp + 0.7 * (n - lp);
      const hp = n - lp;
      data[start + i] += hp * env * 0.18 * gain;
    }
  }
}
