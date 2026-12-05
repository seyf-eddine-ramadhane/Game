import { AUDIO } from './config.js';

const THEME_SCALES = {
  volcano: {
    root: 73.42, // D2
    notes: [146.83, 155.56, 174.61, 220.0, 233.08, 293.66], // D Phrygian
    wave: 'sawtooth',
    filterBase: 420,
  },
  forest: {
    root: 110.0, // A2
    notes: [220.0, 246.94, 277.18, 329.63, 369.99, 440.0], // A Major Pentatonic
    wave: 'triangle',
    filterBase: 760,
  },
  space: {
    root: 65.41, // C2
    notes: [130.81, 155.56, 196.0, 233.08, 261.63, 311.13], // C Minor
    wave: 'sawtooth',
    filterBase: 540,
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.unlocked = false;

    this.masterGain = null;
    this.compressor = null;
    this.sfxGain = null;
    this.crowdGain = null;
    this.musicGain = null;
    this.musicDuckGain = null;

    this.noiseBuffer = null;
    this.crowdSource = null;
    this.crowdFilter = null;
    this.crowdEnvGain = null;

    // Persistent music drone & scheduler
    this.musicStarted = false;
    this.musicTheme = 'volcano';
    this.musicIntensity = 0; // 0..1
    this.musicStep = 0;
    this.musicTimer = null;
    this.droneOsc = null;
    this.droneFilter = null;
    this.droneGain = null;

    // Listener state (no allocations per frame)
    this.listenerPos = { x: 0, y: 2, z: 10 };
    this.listenerRight = { x: 1, z: 0 };

    this.settings = this._loadSettings();
    this._bindUnlockGesture();
  }

  _loadSettings() {
    const defaults = {
      muted: false,
      master: AUDIO.defaultMaster,
      sfx: AUDIO.defaultSfx,
      crowd: AUDIO.defaultCrowd,
      music: AUDIO.defaultMusic,
    };
    try {
      const raw = localStorage.getItem(AUDIO.storageKey);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch {
      return defaults;
    }
  }

  _saveSettings() {
    try {
      localStorage.setItem(AUDIO.storageKey, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
  }

  getSettings() {
    return { ...this.settings };
  }

  setSettings(partial) {
    this.settings = { ...this.settings, ...partial };
    this._saveSettings();
    this._applyGains();
  }

  _applyGains() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const masterVal = this.settings.muted ? 0 : this.settings.master;
    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfx, now, 0.02);
    this.crowdGain.gain.setTargetAtTime(this.settings.crowd, now, 0.05);
    this.musicGain.gain.setTargetAtTime(this.settings.music, now, 0.05);
  }

  _bindUnlockGesture() {
    this._unlockHandler = () => {
      this._ensureCtx();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
      this.unlocked = true;
    };
    window.addEventListener('pointerdown', this._unlockHandler, { once: true });
    window.addEventListener('keydown', this._unlockHandler, { once: true });
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this._initGraph();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  _initGraph() {
    const ctx = this.ctx;

    // Master compressor / limiter -> destination
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 6;
    this.compressor.ratio.value = 12;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.sfxGain = ctx.createGain();
    this.crowdGain = ctx.createGain();
    this.musicGain = ctx.createGain();
    this.musicDuckGain = ctx.createGain();
    this.musicDuckGain.gain.value = 1.0;

    this.sfxGain.connect(this.masterGain);
    this.crowdGain.connect(this.masterGain);
    this.musicDuckGain.connect(this.musicGain);
    this.musicGain.connect(this.masterGain);
    this.masterGain.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    // Pre-allocate shared 2.5s noise buffer
    const length = Math.floor(ctx.sampleRate * 2.5);
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = clamp((b0 + b1 + b2 + white * 0.18) * 1.4, -1, 1);
    }

    // Persistent crowd ambience loop
    this.crowdSource = ctx.createBufferSource();
    this.crowdSource.buffer = this.noiseBuffer;
    this.crowdSource.loop = true;

    this.crowdFilter = ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 420;
    this.crowdFilter.Q.value = 0.85;

    this.crowdEnvGain = ctx.createGain();
    this.crowdEnvGain.gain.value = 0.14;

    this.crowdSource.connect(this.crowdFilter).connect(this.crowdEnvGain).connect(this.crowdGain);
    this.crowdSource.start();

    // Persistent adaptive music drone + scheduler
    this._initMusic();
    this._applyGains();
  }

  _initMusic() {
    const ctx = this.ctx;
    if (this.musicStarted) return;
    this.musicStarted = true;

    this.droneOsc = ctx.createOscillator();
    this.droneFilter = ctx.createBiquadFilter();
    this.droneGain = ctx.createGain();

    const cfg = THEME_SCALES[this.musicTheme] || THEME_SCALES.volcano;
    this.droneOsc.type = cfg.wave;
    this.droneOsc.frequency.value = cfg.root;
    this.droneFilter.type = 'lowpass';
    this.droneFilter.frequency.value = cfg.filterBase;
    this.droneGain.gain.value = 0.14;

    this.droneOsc.connect(this.droneFilter).connect(this.droneGain).connect(this.musicDuckGain);
    this.droneOsc.start();

    const stepMs = (60 / AUDIO.musicBpm / 2) * 1000; // 8th-note steps
    this.musicTimer = setInterval(() => this._tickMusicStep(), stepMs);
  }

  _tickMusicStep() {
    if (!this.ctx || this.ctx.state !== 'running' || this.settings.muted || this.settings.music <= 0.01) {
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const cfg = THEME_SCALES[this.musicTheme] || THEME_SCALES.volcano;
    const step = this.musicStep++ % 16;

    // Layer 2: rhythmic bass pulse when intensity >= 0.35
    if (this.musicIntensity >= 0.35 && step % 2 === 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(cfg.root * (step % 8 === 0 ? 1 : 1.5), now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11 * this.musicIntensity, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(this.musicDuckGain);
      osc.start(now);
      osc.stop(now + 0.18);
    }

    // Layer 3: high-energy urgency arp when intensity >= 0.7 (last 15s or near win)
    if (this.musicIntensity >= 0.7) {
      const note = cfg.notes[step % cfg.notes.length];
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.075, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain).connect(this.musicDuckGain);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  setMusicTheme(themeName) {
    this.musicTheme = THEME_SCALES[themeName] ? themeName : 'volcano';
    if (!this.ctx || !this.droneOsc) return;
    const now = this.ctx.currentTime;
    const cfg = THEME_SCALES[this.musicTheme];
    this.droneOsc.type = cfg.wave;
    this.droneOsc.frequency.setTargetAtTime(cfg.root, now, 0.2);
    this.droneFilter.frequency.setTargetAtTime(cfg.filterBase, now, 0.2);
  }

  setListener(pos, right) {
    this.listenerPos.x = pos.x;
    this.listenerPos.y = pos.y;
    this.listenerPos.z = pos.z;
    this.listenerRight.x = right.x;
    this.listenerRight.z = right.z;
  }

  updateState({ tension = 0, goals = 0, goalsToWin = 5, timeLeft = 90, isPlaying = false } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // Crowd tension swell
    const targetCrowdGain = 0.12 + clamp(tension, 0, 1) * 0.24;
    const targetCrowdFreq = 380 + clamp(tension, 0, 1) * 620;
    this.crowdEnvGain.gain.setTargetAtTime(targetCrowdGain, now, 0.18);
    this.crowdFilter.frequency.setTargetAtTime(targetCrowdFreq, now, 0.18);

    // Adaptive music intensity
    const scoreProgress = clamp(goals / Math.max(1, goalsToWin), 0, 1);
    const urgency = isPlaying && timeLeft <= AUDIO.lastSecondsUrgency ? 1 : 0;
    this.musicIntensity = isPlaying ? Math.max(scoreProgress, urgency) : 0.15;

    const cfg = THEME_SCALES[this.musicTheme] || THEME_SCALES.volcano;
    this.droneFilter.frequency.setTargetAtTime(cfg.filterBase + this.musicIntensity * 450, now, 0.25);
  }

  _spatialConnect(node, pos) {
    if (!pos) {
      node.connect(this.sfxGain);
      return;
    }
    const dx = pos.x - this.listenerPos.x;
    const dz = pos.z - this.listenerPos.z;
    const dist = Math.hypot(dx, pos.y - this.listenerPos.y, dz);
    const atten = clamp(1 / (1 + dist * AUDIO.spatialDistFactor), AUDIO.minSpatialGain, 1.0);
    const panVal =
      dist > 0.2
        ? clamp((dx * this.listenerRight.x + dz * this.listenerRight.z) / dist, -1, 1)
        : 0;

    const panner = this.ctx.createStereoPanner();
    panner.pan.value = panVal;
    const attenGain = this.ctx.createGain();
    attenGain.gain.value = atten;

    node.connect(attenGain).connect(panner).connect(this.sfxGain);
  }

  _duckMusic() {
    if (!this.ctx || !this.musicDuckGain) return;
    const now = this.ctx.currentTime;
    this.musicDuckGain.gain.cancelScheduledValues(now);
    this.musicDuckGain.gain.setTargetAtTime(AUDIO.duckLevel, now, 0.06);
    this.musicDuckGain.gain.setTargetAtTime(1.0, now + AUDIO.duckDuration, 0.45);
  }

  playKick(power = 0.5, kickType = 'driven', pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    // 1) Low thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = kickType === 'lob' ? 'sine' : 'triangle';
    const baseFreq = kickType === 'ground' ? 115 : kickType === 'lob' ? 145 : 135 + power * 65;
    thud.frequency.setValueAtTime(baseFreq * jitter, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + (kickType === 'lob' ? 0.18 : 0.13));

    const thudVol = (kickType === 'ground' ? 0.24 : 0.34 + power * 0.22);
    thudGain.gain.setValueAtTime(0.001, now);
    thudGain.gain.linearRampToValueAtTime(thudVol, now + 0.006);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    thud.connect(thudGain);
    this._spatialConnect(thudGain, pos);
    thud.start(now);
    thud.stop(now + 0.18);

    // 2) Leather snap + noise burst
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = (kickType === 'lob' ? 1100 : 1850 + power * 700) * jitter;
    filter.Q.value = kickType === 'ground' ? 2.2 : 1.4;

    const nGain = ctx.createGain();
    const nDur = kickType === 'lob' ? 0.12 : 0.075;
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(0.18 + power * 0.2, now + 0.004);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + nDur);

    noise.connect(filter).connect(nGain);
    this._spatialConnect(nGain, pos);
    noise.start(now, Math.random() * 0.5, nDur + 0.02);
  }

  playPost(pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.97 + Math.random() * 0.06;

    [490, 772, 1185, 1690].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * jitter, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22 / (idx + 1), now + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      osc.connect(gain);
      this._spatialConnect(gain, pos);
      osc.start(now);
      osc.stop(now + 0.54);
    });
  }

  playGlass(pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const thud = ctx.createOscillator();
    const tGain = ctx.createGain();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(110, now);
    thud.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    tGain.gain.setValueAtTime(0.001, now);
    tGain.gain.linearRampToValueAtTime(0.2, now + 0.005);
    tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    thud.connect(tGain);
    this._spatialConnect(tGain, pos);
    thud.start(now);
    thud.stop(now + 0.13);

    const ping = ctx.createOscillator();
    const pGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(1950 + Math.random() * 250, now);
    pGain.gain.setValueAtTime(0.001, now);
    pGain.gain.linearRampToValueAtTime(0.07, now + 0.003);
    pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    ping.connect(pGain);
    this._spatialConnect(pGain, pos);
    ping.start(now);
    ping.stop(now + 0.1);
  }

  playTurf(speed = 4, pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = clamp(speed / 14, 0.15, 0.9);

    const thump = ctx.createOscillator();
    const gain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(95, now);
    thump.frequency.exponentialRampToValueAtTime(42, now + 0.07);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14 * vol, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    thump.connect(gain);
    this._spatialConnect(gain, pos);
    thump.start(now);
    thump.stop(now + 0.09);
  }

  playSave(isCatch = false, pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isCatch ? 180 : 250, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isCatch ? 0.25 : 0.34, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    this._spatialConnect(gain, pos);
    osc.start(now);
    osc.stop(now + 0.15);

    this.groanCrowd();
  }

  playGoal(pos = null) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Net swish
    const swish = ctx.createBufferSource();
    swish.buffer = this.noiseBuffer;
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = 'bandpass';
    sFilter.frequency.setValueAtTime(2200, now);
    sFilter.frequency.exponentialRampToValueAtTime(700, now + 0.28);
    const sGain = ctx.createGain();
    sGain.gain.setValueAtTime(0.001, now);
    sGain.gain.linearRampToValueAtTime(0.28, now + 0.02);
    sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    swish.connect(sFilter).connect(sGain);
    this._spatialConnect(sGain, pos);
    swish.start(now, 0, 0.32);

    // Goal fanfare chord
    [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.04);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1500, now);

      gain.gain.setValueAtTime(0.001, now + i * 0.04);
      gain.gain.linearRampToValueAtTime(0.11, now + i * 0.04 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.0);
      osc.connect(filter).connect(gain).connect(this.sfxGain);
      osc.start(now + i * 0.04);
      osc.stop(now + 1.02);
    });

    this.eruptCrowd();
    this._duckMusic();
  }

  eruptCrowd() {
    if (!this.ctx || !this.crowdEnvGain) return;
    const now = this.ctx.currentTime;
    this.crowdFilter.frequency.cancelScheduledValues(now);
    this.crowdFilter.frequency.setTargetAtTime(1450, now, 0.08);
    this.crowdFilter.frequency.setTargetAtTime(480, now + 1.4, 0.6);

    this.crowdEnvGain.gain.cancelScheduledValues(now);
    this.crowdEnvGain.gain.setTargetAtTime(0.65, now, 0.08);
    this.crowdEnvGain.gain.setTargetAtTime(0.16, now + 1.5, 0.6);
  }

  groanCrowd() {
    if (!this.ctx || !this.crowdEnvGain) return;
    const now = this.ctx.currentTime;
    this.crowdFilter.frequency.cancelScheduledValues(now);
    this.crowdFilter.frequency.setTargetAtTime(520, now, 0.05);
    this.crowdFilter.frequency.setTargetAtTime(220, now + 0.25, 0.35);

    this.crowdEnvGain.gain.cancelScheduledValues(now);
    this.crowdEnvGain.gain.setTargetAtTime(0.42, now, 0.06);
    this.crowdEnvGain.gain.setTargetAtTime(0.14, now + 0.7, 0.4);
  }

  playCountdown(isGo = false) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) osc.frequency.exponentialRampToValueAtTime(1174, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.22 : 0.15, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.28 : 0.14));
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.3 : 0.15));
  }

  playPass(chainCount = 1) {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const semitones = Math.min(12, Math.max(0, chainCount - 1) * 2);
    const freq = 523.25 * Math.pow(2, semitones / 12);

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playNoGoal() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(98, now + 0.32);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.36);
  }

  playChat() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(640, now);
    osc.frequency.setValueAtTime(860, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playHover() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(720, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playClick() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(480, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.05);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  playDive() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const nowMs = performance.now();
    if (this._lastDiveMs && nowMs - this._lastDiveMs < 240) return;
    this._lastDiveMs = nowMs;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(190, now + 0.22);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    src.connect(filter).connect(gain).connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.25);
  }

  playLanding() {
    const ctx = this._ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(105, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(gain).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    if (this._unlockHandler) {
      window.removeEventListener('pointerdown', this._unlockHandler);
      window.removeEventListener('keydown', this._unlockHandler);
      this._unlockHandler = null;
    }
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    try {
      this.crowdSource?.stop?.();
    } catch {
      // Ignore
    }
    try {
      this.droneOsc?.stop?.();
    } catch {
      // Ignore
    }
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      ctx.close().catch(() => {});
    }
    this.musicStarted = false;
    this.unlocked = false;
  }
}

export const soundFX = new AudioEngine();
