// ========================================
// Sidechain Compressor — AudioWorkletProcessor
//
// True external-key sidechain compression. Web Audio's built-in
// DynamicsCompressorNode does not expose an external sidechain input,
// so we implement one here.
//
// Inputs:
//   inputs[0] = target signal (the thing being compressed)
//   inputs[1] = key signal   (the trigger / sidechain — already HPF'd in the graph)
//
// Outputs:
//   outputs[0] = target * gain  (post-compression, post-makeup)
//
// AudioParams (k-rate):
//   threshold: dB
//   ratio:     N:1 (>= 1)
//   attackMs:  ms (envelope attack time constant)
//   releaseMs: ms
//   makeupDb:  dB
//   bypass:    0 or 1
//
// Posts (~30 fps):
//   { type: 'meter', grDb, envDb, gain, keyPeak, targetPeak, outputPeak }
// ========================================

class SidechainCompressor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'threshold', defaultValue: -20, minValue: -60, maxValue: 0,   automationRate: 'k-rate' },
      { name: 'ratio',     defaultValue: 4,   minValue: 1,   maxValue: 20,  automationRate: 'k-rate' },
      { name: 'attackMs',  defaultValue: 5,   minValue: 0.1, maxValue: 200, automationRate: 'k-rate' },
      { name: 'releaseMs', defaultValue: 120, minValue: 5,   maxValue: 2000,automationRate: 'k-rate' },
      { name: 'makeupDb',  defaultValue: 0,   minValue: 0,   maxValue: 24,  automationRate: 'k-rate' },
      { name: 'bypass',    defaultValue: 0,   minValue: 0,   maxValue: 1,   automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.env = 1e-7;            // peak envelope follower (linear)
    this.framesSincePost = 0;
    this.postEveryFrames = Math.round(sampleRate / 30); // ~30 fps
    this.lastGainDb = 0;
    this.lastKeyPeak = 0;
    this.lastTargetPeak = 0;
    this.lastOutputPeak = 0;
  }

  process(inputs, outputs, params) {
    const target = inputs[0];
    const key = inputs[1];
    const out = outputs[0];

    if (!target || target.length === 0 || !out || out.length === 0) return true;

    const numChannels = out.length;
    const blockSize = out[0].length;

    const threshold = params.threshold[0];
    const ratio     = params.ratio[0];
    const attackMs  = params.attackMs[0];
    const releaseMs = params.releaseMs[0];
    const makeupDb  = params.makeupDb[0];
    const bypassed  = params.bypass[0] >= 0.5;

    // Time-constant coefficients. coeff = 1 - exp(-1 / (timeSeconds * sampleRate))
    const attackSamples  = Math.max(1, (attackMs  / 1000) * sampleRate);
    const releaseSamples = Math.max(1, (releaseMs / 1000) * sampleRate);
    const aCoeff = 1 - Math.exp(-1 / attackSamples);
    const rCoeff = 1 - Math.exp(-1 / releaseSamples);

    const slope = 1 - 1 / Math.max(1.0001, ratio);
    const makeupLin = Math.pow(10, makeupDb / 20);

    let env = this.env;
    let keyPeak = 0;
    let targetPeak = 0;
    let outputPeak = 0;

    for (let i = 0; i < blockSize; i++) {
      // Sum / max key channels for sidechain detector
      let keyAbs = 0;
      if (key && key.length > 0) {
        for (let c = 0; c < key.length; c++) {
          const v = key[c] ? Math.abs(key[c][i]) : 0;
          if (v > keyAbs) keyAbs = v;
        }
      }
      if (keyAbs > keyPeak) keyPeak = keyAbs;

      // Peak envelope follower with attack/release
      if (keyAbs > env) {
        env += (keyAbs - env) * aCoeff;
      } else {
        env += (keyAbs - env) * rCoeff;
      }

      // Compute gain reduction
      let gainLin = 1;
      if (!bypassed) {
        const envDb = 20 * Math.log10(env + 1e-10);
        const over = envDb - threshold;
        if (over > 0) {
          const grDb = over * slope;
          gainLin = Math.pow(10, -grDb / 20);
        }
      }
      gainLin *= makeupLin;

      // Apply to target
      for (let c = 0; c < numChannels; c++) {
        const inCh  = target[c] || target[0];
        const outCh = out[c];
        const sample = inCh ? inCh[i] : 0;
        const o = sample * gainLin;
        outCh[i] = o;
        const tAbs = Math.abs(sample);
        if (tAbs > targetPeak) targetPeak = tAbs;
        const oAbs = Math.abs(o);
        if (oAbs > outputPeak) outputPeak = oAbs;
      }
    }

    this.env = env;

    // Compute "current" gain reduction in dB for the meter (using final env)
    let lastGrDb = 0;
    if (!bypassed) {
      const envDb = 20 * Math.log10(env + 1e-10);
      const over = envDb - threshold;
      if (over > 0) lastGrDb = over * slope;
    }

    this.lastGainDb = lastGrDb;
    this.lastKeyPeak = keyPeak;
    this.lastTargetPeak = targetPeak;
    this.lastOutputPeak = outputPeak;

    this.framesSincePost += blockSize;
    if (this.framesSincePost >= this.postEveryFrames) {
      this.framesSincePost = 0;
      this.port.postMessage({
        type: 'meter',
        grDb: lastGrDb,
        envDb: 20 * Math.log10(env + 1e-10),
        gain: Math.pow(10, -lastGrDb / 20) * makeupLin,
        threshold,
        keyPeak,
        targetPeak,
        outputPeak,
      });
    }

    return true;
  }
}

registerProcessor('sidechain-compressor', SidechainCompressor);
