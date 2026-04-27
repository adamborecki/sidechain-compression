// ========================================
// Sidechain — Main app controller
//
// Wires the AudioEngine + Visualizer to the DOM:
// welcome → loading → main app, tab switching, source selects,
// knob mappings, use-case presets, lessons, quiz, challenge.
// ========================================

import { AudioEngine, SOURCES } from './audio-engine.js';
import { Visualizer } from './visualizer.js';
import { LESSONS } from './lessons.js';
import { QUESTIONS } from './quiz.js';

/* ---------- Storage helpers ---------- */
const LS_KEY = 'sidechain.state.v1';
function loadState() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; }
  catch { return {}; }
}
function saveState(s) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(s)); } catch {}
}
const state = Object.assign({
  badges: [],
  score: 0,
  lessonProgress: {}, // {lessonId: stepIndex completed}
  bestQuizPct: 0,
  quizCorrectIds: [], // question texts answered correctly across runs
}, loadState());

/* ---------- Knob mappings (slider 0..1 ↔ engine value) ---------- */
const Knobs = {
  attack: {
    sliderToVal: (s) => 0.1 * Math.pow(2000, s),  // 0.1 ms → 200 ms
    valToSlider: (v) => Math.log(v / 0.1) / Math.log(2000),
    fmt: (v) => v < 1 ? v.toFixed(2) + ' ms' : v.toFixed(1) + ' ms',
  },
  release: {
    sliderToVal: (s) => 5 * Math.pow(400, s),     // 5 ms → 2000 ms
    valToSlider: (v) => Math.log(v / 5) / Math.log(400),
    fmt: (v) => v < 100 ? v.toFixed(0) + ' ms' : (v / 1000).toFixed(2) + ' s',
  },
  hpf: {
    sliderToVal: (s) => s < 0.001 ? 20 : 50 * Math.pow(40, s),  // off, then 50..2000 Hz
    valToSlider: (v) => v <= 20 ? 0 : Math.log(v / 50) / Math.log(40),
    fmt: (v) => v <= 20 ? 'Off' : v < 1000 ? v.toFixed(0) + ' Hz' : (v / 1000).toFixed(2) + ' kHz',
  },
};

/* ---------- Use case presets ---------- */
const USECASES = {
  pumping:  { key: 'kick',     target: 'bass',     threshold: -22, ratio: 6, attackMs: 2,   releaseMs: 140, makeupDb: 2, hpfHz: 20 },
  ducking:  { key: 'narrator', target: 'musicbed', threshold: -24, ratio: 3, attackMs: 40,  releaseMs: 600, makeupDb: 2, hpfHz: 20 },
  deess:    { key: 'vocal_sib',target: 'vocal_sib',threshold: -30, ratio: 4, attackMs: 0.5, releaseMs: 60,  makeupDb: 0, hpfHz: 5500 },
  glue:     { key: 'mix',      target: 'mix',      threshold: -18, ratio: 2, attackMs: 20,  releaseMs: 200, makeupDb: 2, hpfHz: 20 },
};

const PRESETS = {
  subtle:     { threshold: -15, ratio: 2,  attackMs: 20,  releaseMs: 200, makeupDb: 1, hpfHz: 20 },
  classic:    { threshold: -22, ratio: 6,  attackMs: 2,   releaseMs: 140, makeupDb: 2, hpfHz: 20 },
  aggressive: { threshold: -30, ratio: 10, attackMs: 1,   releaseMs: 80,  makeupDb: 4, hpfHz: 20 },
  broadcast:  { threshold: -24, ratio: 3,  attackMs: 40,  releaseMs: 600, makeupDb: 2, hpfHz: 20 },
  deess:      { threshold: -30, ratio: 4,  attackMs: 0.5, releaseMs: 60,  makeupDb: 0, hpfHz: 5500 },
  glue:       { threshold: -18, ratio: 2,  attackMs: 20,  releaseMs: 200, makeupDb: 2, hpfHz: 20 },
  reset:      { threshold: -20, ratio: 4,  attackMs: 5,   releaseMs: 120, makeupDb: 0, hpfHz: 20 },
};

/* ---------- App ---------- */
class App {
  constructor() {
    this.engine = new AudioEngine();
    this.viz = null;
    this.currentMode = 'guided';
    this.params = { threshold: -20, ratio: 4, attackMs: 5, releaseMs: 120, makeupDb: 0, hpfHz: 20 };
  }

  async start() {
    document.getElementById('start-btn').addEventListener('click', () => this._begin());
  }

  async _begin() {
    document.getElementById('welcome').classList.remove('active');
    document.getElementById('loading').classList.add('active');
    const lt = document.getElementById('loading-text');
    try {
      await this.engine.init((m) => { lt.textContent = m; });
    } catch (err) {
      lt.textContent = 'Audio init failed: ' + err.message;
      console.error(err);
      return;
    }
    document.getElementById('loading').classList.remove('active');
    document.getElementById('main-app').classList.add('active');
    this.viz = new Visualizer(this.engine);
    this.viz.start();
    this._wire();
    this._renderLessons();
    this._applyState();
    // Default: load pumping use case
    this._loadUseCase('pumping');
  }

  _applyState() {
    document.getElementById('badge-count').textContent = state.badges.length;
    document.getElementById('total-score').textContent = state.score;
  }

  /* ---------- Wiring ---------- */
  _wire() {
    // Tabs
    for (const tab of document.querySelectorAll('.mode-tab')) {
      tab.addEventListener('click', () => this._setMode(tab.dataset.mode));
    }

    // Source selects
    const keySel = document.getElementById('key-source');
    const tgtSel = document.getElementById('target-source');
    for (const sel of [keySel, tgtSel]) {
      sel.innerHTML = SOURCES.map(s => `<option value="${s.id}">${s.label}</option>`).join('');
    }
    keySel.value = 'kick';
    tgtSel.value = 'bass';
    keySel.addEventListener('change', () => {
      this.engine.setSources(keySel.value, tgtSel.value);
    });
    tgtSel.addEventListener('change', () => {
      this.engine.setSources(keySel.value, tgtSel.value);
    });

    // Transport
    const playBtn = document.getElementById('play-btn');
    const stopBtn = document.getElementById('stop-btn');
    const loopT = document.getElementById('loop-toggle');
    const bypassT = document.getElementById('bypass-toggle');
    const masterVol = document.getElementById('master-volume');
    const volLabel = document.getElementById('volume-label');

    playBtn.addEventListener('click', () => this._togglePlay());
    stopBtn.addEventListener('click', () => this._stop());
    loopT.addEventListener('change', () => this.engine.setLoop(loopT.checked));
    bypassT.addEventListener('change', () => this.engine.setBypass(bypassT.checked));
    masterVol.addEventListener('input', () => {
      const v = parseFloat(masterVol.value);
      this.engine.setMasterVolume(v);
      volLabel.textContent = Math.round(v * 100) + '%';
    });

    // Knobs
    this._wireKnob('threshold', 'k-threshold', 'k-threshold-val', (v) => v.toFixed(1), 'threshold');
    this._wireKnob('ratio',     'k-ratio',     'k-ratio-val',     (v) => v.toFixed(1), 'ratio');
    this._wireKnobMapped('attackMs',  'k-attack',  'k-attack-val',  Knobs.attack,  'attackMs');
    this._wireKnobMapped('releaseMs', 'k-release', 'k-release-val', Knobs.release, 'releaseMs');
    this._wireKnob('makeupDb',  'k-makeup',  'k-makeup-val',  (v) => v.toFixed(1), 'makeupDb');
    this._wireKnobMapped('hpfHz', 'k-hpf', 'k-hpf-val', Knobs.hpf, 'hpfHz');

    // Use-case buttons
    for (const btn of document.querySelectorAll('.usecase-btn')) {
      btn.addEventListener('click', () => this._loadUseCase(btn.dataset.usecase));
    }

    // Presets
    for (const btn of document.querySelectorAll('.preset-btn')) {
      btn.addEventListener('click', () => {
        const p = PRESETS[btn.dataset.preset];
        if (p) this._applyParams(p);
      });
    }

    // Lessons UI
    document.getElementById('prev-step-btn').addEventListener('click', () => this._stepDelta(-1));
    document.getElementById('next-step-btn').addEventListener('click', () => this._stepDelta(1));

    // Quiz
    document.getElementById('quiz-start-btn').addEventListener('click', () => this._quizStart());
    document.getElementById('quiz-next-btn').addEventListener('click', () => this._quizNext());
    document.getElementById('quiz-retry-btn').addEventListener('click', () => this._quizReset());

    // Challenge
    document.getElementById('challenge-generate').addEventListener('click', () => this._chGenerate());
    document.getElementById('challenge-copy').addEventListener('click', () => this._chCopy());

    // Badge modal
    document.getElementById('badge-modal-close').addEventListener('click', () => {
      document.getElementById('badge-modal').classList.add('hidden');
    });

    // Best score
    if (state.bestQuizPct > 0) {
      document.getElementById('quiz-best-score').classList.remove('hidden');
      document.getElementById('best-score-val').textContent = Math.round(state.bestQuizPct);
    }
  }

  _wireKnob(paramName, sliderId, labelId, fmt, engineParam) {
    const slider = document.getElementById(sliderId);
    const label = document.getElementById(labelId);
    slider.addEventListener('input', () => {
      const v = parseFloat(slider.value);
      this.params[paramName] = v;
      label.textContent = fmt(v);
      if (engineParam === 'hpfHz') this.engine.setKeyHpfHz(v);
      else this.engine.setParam(engineParam, v);
    });
    // Initialize
    label.textContent = fmt(parseFloat(slider.value));
  }

  _wireKnobMapped(paramName, sliderId, labelId, mapping, engineParam) {
    const slider = document.getElementById(sliderId);
    const label = document.getElementById(labelId);
    slider.addEventListener('input', () => {
      const s = parseFloat(slider.value);
      const v = mapping.sliderToVal(s);
      this.params[paramName] = v;
      label.textContent = mapping.fmt(v);
      if (engineParam === 'hpfHz') this.engine.setKeyHpfHz(v);
      else this.engine.setParam(engineParam, v);
    });
    // Initialize value from default slider position
    const v = mapping.sliderToVal(parseFloat(slider.value));
    this.params[paramName] = v;
    label.textContent = mapping.fmt(v);
  }

  _applyParams(p) {
    // Update sliders + engine + labels
    this._setSlider('k-threshold', p.threshold, 'threshold', (v) => v.toFixed(1));
    this._setSlider('k-ratio', p.ratio, 'ratio', (v) => v.toFixed(1));
    this._setSliderMapped('k-attack', p.attackMs, Knobs.attack, 'attackMs');
    this._setSliderMapped('k-release', p.releaseMs, Knobs.release, 'releaseMs');
    this._setSlider('k-makeup', p.makeupDb, 'makeupDb', (v) => v.toFixed(1));
    this._setSliderMapped('k-hpf', p.hpfHz, Knobs.hpf, 'hpfHz');
  }

  _setSlider(sliderId, value, engineParam, fmt) {
    const slider = document.getElementById(sliderId);
    slider.value = String(value);
    document.getElementById(sliderId + '-val').textContent = fmt(value);
    this.params[engineParam] = value;
    if (engineParam === 'hpfHz') this.engine.setKeyHpfHz(value);
    else this.engine.setParam(engineParam, value);
  }

  _setSliderMapped(sliderId, value, mapping, engineParam) {
    const slider = document.getElementById(sliderId);
    slider.value = String(mapping.valToSlider(value));
    document.getElementById(sliderId + '-val').textContent = mapping.fmt(value);
    this.params[engineParam] = value;
    if (engineParam === 'hpfHz') this.engine.setKeyHpfHz(value);
    else this.engine.setParam(engineParam, value);
  }

  _loadUseCase(name) {
    const u = USECASES[name];
    if (!u) return;
    document.getElementById('key-source').value = u.key;
    document.getElementById('target-source').value = u.target;
    this.engine.setSources(u.key, u.target);
    this._applyParams(u);
    // Highlight active button
    for (const btn of document.querySelectorAll('.usecase-btn')) {
      btn.classList.toggle('active', btn.dataset.usecase === name);
    }
  }

  /* ---------- Transport ---------- */
  async _togglePlay() {
    const btn = document.getElementById('play-btn');
    if (this.engine.playing) {
      this.engine.stop();
      btn.classList.remove('playing');
      btn.querySelector('.play-icon').classList.remove('hidden');
      btn.querySelector('.pause-icon').classList.add('hidden');
    } else {
      await this.engine.play();
      btn.classList.add('playing');
      btn.querySelector('.play-icon').classList.add('hidden');
      btn.querySelector('.pause-icon').classList.remove('hidden');
    }
  }
  _stop() {
    this.engine.stop();
    const btn = document.getElementById('play-btn');
    btn.classList.remove('playing');
    btn.querySelector('.play-icon').classList.remove('hidden');
    btn.querySelector('.pause-icon').classList.add('hidden');
  }

  /* ---------- Mode switching ---------- */
  _setMode(mode) {
    this.currentMode = mode;
    for (const tab of document.querySelectorAll('.mode-tab')) {
      tab.classList.toggle('active', tab.dataset.mode === mode);
    }
    for (const panel of document.querySelectorAll('.content-panel')) {
      panel.classList.toggle('active', panel.id.startsWith(mode));
    }
    // Force panel ID match
    document.getElementById('guided-panel').classList.toggle('active', mode === 'guided');
    document.getElementById('playground-panel').classList.toggle('active', mode === 'playground');
    document.getElementById('quiz-panel').classList.toggle('active', mode === 'quiz');
    document.getElementById('challenge-panel').classList.toggle('active', mode === 'challenge');
  }

  /* ---------- Lessons ---------- */
  _renderLessons() {
    this.lessonIdx = 0;
    this.stepIdx = 0;
    const list = document.getElementById('lesson-list');
    list.innerHTML = '';
    LESSONS.forEach((lesson, i) => {
      const li = document.createElement('li');
      li.textContent = lesson.title;
      li.dataset.idx = i;
      li.addEventListener('click', () => { this.lessonIdx = i; this.stepIdx = 0; this._renderStep(); });
      list.appendChild(li);
    });
    this._renderStep();
  }

  _renderStep() {
    const lesson = LESSONS[this.lessonIdx];
    const step = lesson.steps[this.stepIdx];
    document.getElementById('lesson-title').textContent = lesson.title;
    document.getElementById('step-counter').textContent = `Step ${this.stepIdx + 1} of ${lesson.steps.length}`;
    document.getElementById('step-text').innerHTML = step.text || '';

    // Listen-for callout
    const lf = document.getElementById('step-listen-for');
    if (step.listenFor) {
      lf.classList.remove('hidden');
      document.getElementById('listen-for-text').textContent = step.listenFor;
    } else lf.classList.add('hidden');

    // Auto-load use case if specified
    if (step.usecase) this._loadUseCase(step.usecase);

    // Inline controls (slider clones)
    const ctrls = document.getElementById('step-controls');
    ctrls.innerHTML = '';
    if (step.controls?.length) {
      ctrls.classList.remove('hidden');
      for (const which of step.controls) this._renderInlineControl(ctrls, which);
    } else ctrls.classList.add('hidden');

    // Question
    const q = document.getElementById('step-question');
    if (step.question) {
      q.classList.remove('hidden');
      this._renderQuestion(step.question);
    } else q.classList.add('hidden');

    // Sidebar
    for (const li of document.querySelectorAll('#lesson-list li')) {
      const i = parseInt(li.dataset.idx, 10);
      li.classList.toggle('active', i === this.lessonIdx);
      li.classList.toggle('completed', state.lessonProgress[LESSONS[i].id] === LESSONS[i].steps.length);
    }

    // Step dots
    const dots = document.getElementById('step-dots');
    dots.innerHTML = '';
    for (let i = 0; i < lesson.steps.length; i++) {
      const d = document.createElement('div');
      d.className = 'step-dot' + (i === this.stepIdx ? ' active' : (i < this.stepIdx ? ' completed' : ''));
      dots.appendChild(d);
    }

    // Nav buttons
    document.getElementById('prev-step-btn').disabled =
      this.lessonIdx === 0 && this.stepIdx === 0;
    const isLast = this.lessonIdx === LESSONS.length - 1 && this.stepIdx === lesson.steps.length - 1;
    document.getElementById('next-step-btn').textContent = isLast ? 'Finish ✓' : 'Next →';

    // Progress
    const totalSteps = LESSONS.reduce((s, l) => s + l.steps.length, 0);
    let done = 0;
    for (let li = 0; li < this.lessonIdx; li++) done += LESSONS[li].steps.length;
    done += this.stepIdx;
    const pct = (done / totalSteps) * 100;
    document.getElementById('progress-fill').style.width = pct.toFixed(1) + '%';
    document.getElementById('progress-text').textContent =
      `${done} / ${totalSteps} steps`;
  }

  _renderInlineControl(container, which) {
    const map = {
      threshold: { label: 'Threshold', sliderId: 'k-threshold' },
      ratio:     { label: 'Ratio',     sliderId: 'k-ratio' },
      attack:    { label: 'Attack',    sliderId: 'k-attack' },
      release:   { label: 'Release',   sliderId: 'k-release' },
      makeup:    { label: 'Makeup',    sliderId: 'k-makeup' },
      hpf:       { label: 'SC HPF',    sliderId: 'k-hpf' },
    };
    const info = map[which];
    if (!info) return;
    const target = document.getElementById(info.sliderId);
    const valueLabel = document.getElementById(info.sliderId + '-val').textContent;
    const valueUnit = which === 'threshold' || which === 'makeup' ? ' dB'
                    : which === 'ratio' ? ' : 1' : '';

    const wrap = document.createElement('div');
    wrap.className = 'param-slider';
    wrap.innerHTML = `
      <span class="param-label">${info.label}</span>
      <input type="range" min="${target.min}" max="${target.max}" step="${target.step}" value="${target.value}">
      <span class="param-value">${valueLabel}${valueUnit}</span>
    `;
    const inline = wrap.querySelector('input');
    const valSpan = wrap.querySelector('.param-value');
    inline.addEventListener('input', () => {
      target.value = inline.value;
      target.dispatchEvent(new Event('input'));
      valSpan.textContent = document.getElementById(info.sliderId + '-val').textContent + valueUnit;
    });
    // Mirror: when main slider changes, update inline too
    target.addEventListener('input', () => {
      inline.value = target.value;
      valSpan.textContent = document.getElementById(info.sliderId + '-val').textContent + valueUnit;
    });
    container.appendChild(wrap);
  }

  _renderQuestion(q) {
    document.getElementById('question-text').textContent = q.q;
    const opts = document.getElementById('question-options');
    opts.innerHTML = '';
    const fb = document.getElementById('question-feedback');
    fb.classList.add('hidden');
    q.options.forEach((opt, i) => {
      const b = document.createElement('button');
      b.className = 'question-opt';
      b.textContent = opt;
      b.addEventListener('click', () => {
        if (b.classList.contains('answered')) return;
        const correct = i === q.correct;
        b.classList.add('answered', correct ? 'correct' : 'incorrect');
        for (const sib of opts.children) {
          sib.classList.add('answered');
          if (sib === b) continue;
          if (parseInt(sib.dataset.i, 10) === q.correct && !correct) sib.classList.add('correct');
        }
        fb.classList.remove('hidden');
        fb.className = correct ? 'correct' : 'incorrect';
        fb.textContent = (correct ? '✓ Correct. ' : '✗ Not quite. ') + q.explain;
        if (correct) {
          state.score += 5;
          saveState(state);
          this._applyState();
        }
      });
      b.dataset.i = String(i);
      opts.appendChild(b);
    });
  }

  _stepDelta(d) {
    const lesson = LESSONS[this.lessonIdx];
    if (d > 0) {
      // Mark step complete in progress
      const cur = state.lessonProgress[lesson.id] || 0;
      state.lessonProgress[lesson.id] = Math.max(cur, this.stepIdx + 1);
      saveState(state);

      if (this.stepIdx + 1 < lesson.steps.length) {
        this.stepIdx++;
      } else if (this.lessonIdx + 1 < LESSONS.length) {
        // Award a badge for finishing a lesson
        this._awardLessonBadge(lesson.id);
        this.lessonIdx++;
        this.stepIdx = 0;
      } else {
        // Finished all
        this._awardLessonBadge(lesson.id);
        this._awardBadge('completed-all', '🎓', 'Sidechain Scholar', 'You finished every lesson.');
      }
    } else if (d < 0) {
      if (this.stepIdx > 0) this.stepIdx--;
      else if (this.lessonIdx > 0) {
        this.lessonIdx--;
        this.stepIdx = LESSONS[this.lessonIdx].steps.length - 1;
      }
    }
    this._renderStep();
  }

  _awardLessonBadge(lessonId) {
    const map = {
      pumping: ['first-pump', '🪩', 'Pump It', 'You learned EDM pumping.'],
      ducking: ['first-duck', '🎙️', 'Duck Master', 'You learned broadcast ducking.'],
      deess:   ['first-deess', '💨', 'Sibilance Slayer', 'You learned de-essing.'],
      glue:    ['first-glue', '🔗', 'Glue Wizard', 'You learned mix glue.'],
    };
    const b = map[lessonId];
    if (b) this._awardBadge(...b);
  }

  _awardBadge(id, icon, title, desc) {
    if (state.badges.includes(id)) return;
    state.badges.push(id);
    state.score += 25;
    saveState(state);
    this._applyState();

    document.getElementById('badge-modal-icon').textContent = icon;
    document.getElementById('badge-modal-title').textContent = title;
    document.getElementById('badge-modal-desc').textContent = desc;
    document.getElementById('badge-modal').classList.remove('hidden');
  }

  /* ---------- Quiz ---------- */
  _quizStart() {
    const n = parseInt(document.getElementById('quiz-count').value, 10);
    // Shuffle and take N
    const pool = [...QUESTIONS];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    this.quiz = {
      questions: pool.slice(0, n),
      idx: 0,
      correct: 0,
      results: [],
    };
    document.getElementById('quiz-start').classList.add('hidden');
    document.getElementById('quiz-results').classList.add('hidden');
    document.getElementById('quiz-active').classList.remove('hidden');
    this._quizRender();
  }

  _quizRender() {
    const { questions, idx, correct } = this.quiz;
    document.getElementById('quiz-question-num').textContent = `Q ${idx + 1} / ${questions.length}`;
    document.getElementById('quiz-progress-fill').style.width = ((idx) / questions.length * 100) + '%';
    document.getElementById('quiz-current-score').textContent = correct;

    const q = questions[idx];
    document.getElementById('quiz-question-text').textContent = q.q;

    const ans = document.getElementById('quiz-answers');
    ans.innerHTML = '';
    q.options.forEach((opt, i) => {
      const b = document.createElement('button');
      b.className = 'quiz-answer-btn';
      b.textContent = opt;
      b.addEventListener('click', () => this._quizAnswer(i, b));
      ans.appendChild(b);
    });
    document.getElementById('quiz-feedback').classList.add('hidden');
  }

  _quizAnswer(i, btn) {
    const q = this.quiz.questions[this.quiz.idx];
    const correct = i === q.correct;
    this.quiz.results.push({ q: q.q, correct });
    if (correct) this.quiz.correct++;

    const ans = document.getElementById('quiz-answers');
    for (const c of ans.children) c.classList.add('answered');
    btn.classList.add(correct ? 'correct' : 'incorrect');
    if (!correct) ans.children[q.correct].classList.add('correct');

    const fb = document.getElementById('quiz-feedback');
    fb.classList.remove('hidden');
    fb.className = correct ? 'correct' : 'incorrect';
    document.getElementById('quiz-feedback-text').textContent =
      (correct ? '✓ ' : '✗ ') + q.explain;

    document.getElementById('quiz-current-score').textContent = this.quiz.correct;
  }

  _quizNext() {
    this.quiz.idx++;
    if (this.quiz.idx >= this.quiz.questions.length) this._quizFinish();
    else this._quizRender();
  }

  _quizFinish() {
    document.getElementById('quiz-active').classList.add('hidden');
    document.getElementById('quiz-results').classList.remove('hidden');

    const pct = (this.quiz.correct / this.quiz.questions.length) * 100;
    document.getElementById('quiz-final-score').textContent = `${Math.round(pct)}%`;

    if (pct > state.bestQuizPct) {
      state.bestQuizPct = pct;
      saveState(state);
    }

    state.score += this.quiz.correct * 3;
    saveState(state);
    this._applyState();

    if (pct === 100) {
      this._awardBadge('quiz-perfect', '💯', 'Perfect Quiz', 'A flawless run.');
    } else if (pct >= 70) {
      this._awardBadge('quiz-passed', '⭐', 'Quiz Passed', 'You scored 70% or higher.');
    }

    const breakdown = document.getElementById('quiz-breakdown');
    breakdown.innerHTML = '';
    this.quiz.results.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'quiz-review-item ' + (r.correct ? 'correct' : 'incorrect');
      row.textContent = `${i + 1}. ${r.correct ? '✓' : '✗'} ${r.q}`;
      breakdown.appendChild(row);
    });
  }

  _quizReset() {
    document.getElementById('quiz-results').classList.add('hidden');
    document.getElementById('quiz-start').classList.remove('hidden');
  }

  /* ---------- Challenge ---------- */
  _chGenerate() {
    const get = (id) => document.getElementById(id).value.trim();
    const scenarios = {};
    for (const sel of document.querySelectorAll('.ch-scenario')) {
      scenarios[sel.dataset.scenario] = sel.value || '(unanswered)';
    }
    const summary = `==============================
SIDECHAIN COMPRESSION — CLASS CHALLENGE
==============================
Name: ${get('ch-name') || '(unnamed)'}
Date: ${new Date().toISOString().slice(0, 10)}

EDM PUMPING
${get('ch-pump') || '(blank)'}

BROADCAST DUCKING
${get('ch-duck') || '(blank)'}

DE-ESSING
${get('ch-deess') || '(blank)'}

MIX GLUE
${get('ch-glue') || '(blank)'}

SCENARIO MATCHING
- Podcast intro music under host: ${scenarios.podcast}
- House track, bass needs space for kick: ${scenarios.house}
- Vocal with harsh sss at 6kHz: ${scenarios.harsh}
- Drum bus that feels like separate hits: ${scenarios.drumbus}

MOST IMPACTFUL CONTROL
${get('ch-param') || '(blank)'}

WARNING TO A BEGINNER
${get('ch-mistake') || '(blank)'}

==============================
QUIZ BEST: ${Math.round(state.bestQuizPct)}%
LESSONS COMPLETED: ${Object.keys(state.lessonProgress).length} / ${LESSONS.length}
BADGES: ${state.badges.join(', ') || '(none)'}
==============================`;
    document.getElementById('challenge-summary').textContent = summary;
    document.getElementById('challenge-output').classList.remove('hidden');
    document.getElementById('challenge-copy').classList.remove('hidden');
    this._awardBadge('challenge-done', '🎯', 'Challenge Complete', 'You generated your written summary.');
  }

  async _chCopy() {
    const text = document.getElementById('challenge-summary').textContent;
    try {
      await navigator.clipboard.writeText(text);
      const btn = document.getElementById('challenge-copy');
      const orig = btn.textContent;
      btn.textContent = '✓ Copied!';
      setTimeout(() => { btn.textContent = orig; }, 1500);
    } catch (err) {
      alert('Could not copy: ' + err.message);
    }
  }
}

const app = new App();
app.start();
window.__sidechain = app; // debug handle
