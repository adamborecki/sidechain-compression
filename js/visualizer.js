// ========================================
// Sidechain — Visualizations
//
// - Signals canvas:    Key (top half) + Target input/output overlaid (bottom half)
// - GR meter:          Vertical bar + dB readout, driven by worklet messages
// - Envelope canvas:   Rolling sidechain envelope (dB) with threshold line
// - Pump canvas:       Rolling output gain (linear, 0..1) — "the pump"
// ========================================

const HISTORY_SECONDS = 3.5; // rolling window for envelope + pump graphs
const METER_HZ = 30;         // worklet posts at ~30 Hz
const HISTORY_LEN = Math.ceil(HISTORY_SECONDS * METER_HZ);

const COLORS = {
  key:    '#00b4d8',
  target: '#ff9500',
  output: '#22c55e',
  env:    '#f59e0b',
  thresh: '#ef4444',
  pump:   '#a855f7',
  gridDim:'rgba(255,255,255,0.05)',
  gridMid:'rgba(255,255,255,0.10)',
  text:   'rgba(232,232,237,0.5)',
};

export class Visualizer {
  constructor(engine) {
    this.engine = engine;
    this.signalsCanvas  = document.getElementById('signals-canvas');
    this.envCanvas      = document.getElementById('envelope-canvas');
    this.pumpCanvas     = document.getElementById('pump-canvas');
    this.grFill         = document.getElementById('gr-meter-fill');
    this.grValue        = document.getElementById('gr-value');

    // Rolling history
    this.envHistory = new Array(HISTORY_LEN).fill(-60);
    this.threshHistory = new Array(HISTORY_LEN).fill(-20);
    this.gainHistory = new Array(HISTORY_LEN).fill(1);

    this.running = false;
    this.rafId = null;

    // Resize observer
    this._resize();
    window.addEventListener('resize', () => this._resize());

    // Hook the meter callback
    engine.onMeter((m) => this._onMeter(m));
  }

  _resize() {
    const dpr = window.devicePixelRatio || 1;
    for (const c of [this.signalsCanvas, this.envCanvas, this.pumpCanvas]) {
      if (!c) continue;
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.floor(r.width * dpr));
      c.height = Math.max(1, Math.floor(r.height * dpr));
      const ctx = c.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
      c._cssWidth = r.width;
      c._cssHeight = r.height;
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._resize();
    this._loop();
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
  }

  _onMeter(m) {
    this.envHistory.push(m.envDb);
    this.envHistory.shift();
    this.threshHistory.push(m.threshold);
    this.threshHistory.shift();
    this.gainHistory.push(m.gain);
    this.gainHistory.shift();

    // GR meter (DOM)
    const grAbs = Math.max(0, m.grDb);
    // Show 0..24 dB on the bar
    const pct = Math.min(100, (grAbs / 24) * 100);
    this.grFill.style.height = pct.toFixed(1) + '%';
    this.grValue.textContent = '-' + grAbs.toFixed(1);
  }

  _loop() {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(() => this._loop());
    this._drawSignals();
    this._drawEnvelope();
    this._drawPump();
  }

  _drawSignals() {
    const c = this.signalsCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c._cssWidth, h = c._cssHeight;
    ctx.clearRect(0, 0, w, h);

    // Background grid + center lines
    const halfH = h / 2;
    ctx.strokeStyle = COLORS.gridDim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    // Top (key) center
    ctx.moveTo(0, halfH * 0.5); ctx.lineTo(w, halfH * 0.5);
    // Bottom (target) center
    ctx.moveTo(0, halfH + halfH * 0.5); ctx.lineTo(w, halfH + halfH * 0.5);
    ctx.stroke();

    // Divider
    ctx.strokeStyle = COLORS.gridMid;
    ctx.beginPath();
    ctx.moveTo(0, halfH); ctx.lineTo(w, halfH);
    ctx.stroke();

    // Labels
    ctx.fillStyle = COLORS.text;
    ctx.font = '10px Inter, sans-serif';
    ctx.fillText('KEY (post-HPF)', 6, 12);
    ctx.fillText('TARGET — input vs output', 6, halfH + 12);

    const key = this.engine.getTimeDomain('key');
    const tgt = this.engine.getTimeDomain('target');
    const out = this.engine.getTimeDomain('output');

    this._drawWave(ctx, key, 0, halfH, w, COLORS.key, 1.0);
    this._drawWave(ctx, tgt, halfH, halfH, w, COLORS.target, 0.7);
    this._drawWave(ctx, out, halfH, halfH, w, COLORS.output, 1.0);
  }

  _drawWave(ctx, data, top, height, width, color, alpha) {
    if (!data || data.length === 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    const half = height / 2;
    const mid = top + half;
    const step = data.length / width;
    for (let x = 0; x < width; x++) {
      const idx = Math.floor(x * step);
      const v = Math.max(-1, Math.min(1, data[idx] || 0));
      const y = mid - v * half * 0.9;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  _drawEnvelope() {
    const c = this.envCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c._cssWidth, h = c._cssHeight;
    ctx.clearRect(0, 0, w, h);

    // dB scale: -60..0
    const dbMin = -60, dbMax = 0;
    const dbToY = (db) => {
      const t = (db - dbMin) / (dbMax - dbMin);
      return h - t * h;
    };

    // Grid lines at -12, -24, -36, -48
    ctx.strokeStyle = COLORS.gridDim;
    ctx.lineWidth = 1;
    ctx.fillStyle = COLORS.text;
    ctx.font = '9px Inter, sans-serif';
    for (const db of [-12, -24, -36, -48]) {
      const y = dbToY(db);
      ctx.beginPath();
      ctx.moveTo(28, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(String(db), 4, y + 3);
    }

    // Threshold line (use latest threshold)
    const thresh = this.threshHistory[this.threshHistory.length - 1] ?? -20;
    const ty = dbToY(thresh);
    ctx.strokeStyle = COLORS.thresh;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(28, ty); ctx.lineTo(w, ty); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.thresh;
    ctx.fillText('thresh', w - 36, ty - 3);

    // Envelope trace
    ctx.strokeStyle = COLORS.env;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const usableW = w - 28;
    const n = this.envHistory.length;
    for (let i = 0; i < n; i++) {
      const x = 28 + (i / (n - 1)) * usableW;
      const v = Math.max(dbMin, Math.min(dbMax, this.envHistory[i]));
      const y = dbToY(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Shade above threshold (where compression engages)
    ctx.fillStyle = 'rgba(239,68,68,0.08)';
    ctx.beginPath();
    ctx.moveTo(28, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, ty);
    ctx.lineTo(28, ty);
    ctx.closePath();
    ctx.fill();
  }

  _drawPump() {
    const c = this.pumpCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c._cssWidth, h = c._cssHeight;
    ctx.clearRect(0, 0, w, h);

    // Show 0..1.5 (allows makeup gain to be visible)
    const yMax = 1.5;
    const yToScreen = (g) => h - (g / yMax) * h;

    // Grid: 0.25, 0.5, 0.75, 1.0, 1.25
    ctx.strokeStyle = COLORS.gridDim;
    ctx.lineWidth = 1;
    ctx.fillStyle = COLORS.text;
    ctx.font = '9px Inter, sans-serif';
    for (const g of [0.25, 0.5, 0.75, 1.0, 1.25]) {
      const y = yToScreen(g);
      ctx.beginPath();
      ctx.moveTo(28, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.fillText(g.toFixed(2), 2, y + 3);
    }
    // Unity line emphasized
    ctx.strokeStyle = COLORS.gridMid;
    ctx.beginPath();
    const uy = yToScreen(1.0);
    ctx.moveTo(28, uy); ctx.lineTo(w, uy); ctx.stroke();

    // Pump trace — filled area from unity down (or up if makeup)
    ctx.strokeStyle = COLORS.pump;
    ctx.lineWidth = 1.5;
    ctx.fillStyle = 'rgba(168,85,247,0.18)';
    const usableW = w - 28;
    const n = this.gainHistory.length;
    ctx.beginPath();
    ctx.moveTo(28, uy);
    for (let i = 0; i < n; i++) {
      const x = 28 + (i / (n - 1)) * usableW;
      const v = Math.max(0, Math.min(yMax, this.gainHistory[i]));
      ctx.lineTo(x, yToScreen(v));
    }
    ctx.lineTo(28 + usableW, uy);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = 28 + (i / (n - 1)) * usableW;
      const v = Math.max(0, Math.min(yMax, this.gainHistory[i]));
      const y = yToScreen(v);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}
