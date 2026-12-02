/**
 * Procedural audio (Web Audio API) — no audio files, so nothing can 404 and there are no licensing issues.
 *  - sfx(name): short synthesised effects
 *  - startMusic(theme): generative dark-ambient loop (drone + slow arpeggio + echo), different per level
 * Volumes: master / music / sfx + mute, all persisted by the SaveManager.
 */
import { THEMES } from '../config.js';

export class AudioEngine {
  constructor(settings) {
    this.settings = settings;
    this.ctx = null; this.timer = null; this.drone = null; this.last = {};
  }

  /** Browsers only allow audio after a user gesture — call this from a click / key handler. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const c = this.ctx;
    this.master = c.createGain(); this.musicG = c.createGain(); this.sfxG = c.createGain();
    this.musicG.connect(this.master); this.sfxG.connect(this.master); this.master.connect(c.destination);
    // echo bus for music
    this.delay = c.createDelay(1.5); this.delay.delayTime.value = 0.42;
    const fb = c.createGain(); fb.gain.value = 0.42; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    this.delay.connect(lp); lp.connect(fb); fb.connect(this.delay); lp.connect(this.musicG);
    // shared noise buffer
    const len = c.sampleRate * 1.5; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applySettings();
    if (this.pendingTheme) this.startMusic(this.pendingTheme);
  }

  applySettings() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : s.master, t, 0.03);
    this.musicG.gain.setTargetAtTime(s.music * 0.5, t, 0.05);
    this.sfxG.gain.setTargetAtTime(s.sfx, t, 0.03);
  }

  // ------------------------------------------------------------ primitives
  tone(freq, dur, { type = 'sine', vol = 0.3, slide = null, delay = 0, attack = 0.005, to = this.sfxG } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(to); o.start(t); o.stop(t + dur + 0.05);
  }
  noise(dur, { vol = 0.3, freq = 1500, q = 0.8, type = 'bandpass', slide = null, delay = 0 } = {}) {
    const c = this.ctx; if (!c) return;
    const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noiseBuf; f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (slide) f.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxG); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  // ------------------------------------------------------------ effects
  sfx(name) {
    if (!this.ctx || this.settings.muted) return;
    const now = performance.now(), gap = { detect: 400, burn: 300, hit: 40, growl: 800, warn: 250 }[name] || 0;
    if (gap && now - (this.last[name] || 0) < gap) return; this.last[name] = now;
    const T = this;
    switch (name) {
      case 'swing': T.noise(0.16, { vol: 0.28, freq: 900, slide: 3200, q: 1.2 }); break;
      case 'swing_heavy': T.noise(0.26, { vol: 0.4, freq: 500, slide: 2600, q: 1 }); T.tone(110, 0.2, { type: 'sawtooth', vol: 0.12, slide: 50 }); break;
      case 'hit': T.noise(0.09, { vol: 0.45, freq: 2200, q: 0.6 }); T.tone(180, 0.1, { type: 'square', vol: 0.18, slide: 70 }); break;
      case 'hurt': T.tone(220, 0.22, { type: 'sawtooth', vol: 0.3, slide: 90 }); T.noise(0.12, { vol: 0.25, freq: 600, type: 'lowpass' }); break;
      case 'enemy_die': T.tone(300, 0.35, { type: 'square', vol: 0.2, slide: 60 }); T.noise(0.3, { vol: 0.2, freq: 900, slide: 200 }); break;
      case 'boss_die': T.tone(90, 1.4, { type: 'sawtooth', vol: 0.4, slide: 30 }); T.noise(1.2, { vol: 0.4, freq: 800, slide: 80, type: 'lowpass' }); break;
      case 'death': [330, 247, 196, 147].forEach((f, i) => T.tone(f, 0.6, { type: 'triangle', vol: 0.3, delay: i * 0.22 })); break;
      case 'pickup': T.tone(660, 0.12, { type: 'triangle', vol: 0.3 }); T.tone(990, 0.16, { type: 'triangle', vol: 0.25, delay: 0.07 }); break;
      case 'coin': T.tone(1320, 0.09, { type: 'square', vol: 0.12 }); T.tone(1760, 0.18, { type: 'square', vol: 0.12, delay: 0.07 }); break;
      case 'key': [880, 1175, 1568].forEach((f, i) => T.tone(f, 0.18, { type: 'triangle', vol: 0.28, delay: i * 0.07 })); break;
      case 'potion': T.tone(300, 0.4, { type: 'sine', vol: 0.3, slide: 900 }); T.tone(600, 0.4, { type: 'sine', vol: 0.18, slide: 1500, delay: 0.1 }); break;
      case 'powerup': [392, 523, 659, 784].forEach((f, i) => T.tone(f, 0.22, { type: 'square', vol: 0.14, delay: i * 0.08 })); break;
      case 'gate': T.noise(0.7, { vol: 0.35, freq: 200, q: 0.5, type: 'lowpass' }); T.tone(70, 0.7, { type: 'sawtooth', vol: 0.18, slide: 45 }); T.tone(1200, 0.12, { type: 'triangle', vol: 0.15, delay: 0.5 }); break;
      case 'crumble': T.noise(0.8, { vol: 0.5, freq: 400, slide: 90, type: 'lowpass' }); break;
      case 'chest': T.tone(200, 0.3, { type: 'sawtooth', vol: 0.15, slide: 400 }); [784, 988, 1175, 1568].forEach((f, i) => T.tone(f, 0.25, { type: 'triangle', vol: 0.2, delay: 0.12 + i * 0.07 })); break;
      case 'deny': T.tone(150, 0.16, { type: 'square', vol: 0.18 }); T.tone(120, 0.2, { type: 'square', vol: 0.18, delay: 0.1 }); break;
      case 'detect': T.tone(1500, 0.06, { type: 'sine', vol: 0.08 }); break;
      case 'trap': T.noise(0.15, { vol: 0.5, freq: 3000, q: 0.5, type: 'highpass' }); T.tone(90, 0.25, { type: 'square', vol: 0.25, slide: 50 }); break;
      case 'undo': T.tone(900, 0.25, { type: 'sine', vol: 0.2, slide: 300 }); break;
      case 'burn': T.noise(0.2, { vol: 0.2, freq: 1200, type: 'bandpass' }); break;
      case 'growl': T.tone(80, 0.45, { type: 'sawtooth', vol: 0.2, slide: 55 }); break;
      case 'warn': T.tone(520, 0.08, { type: 'square', vol: 0.09 }); break;
      case 'fireball': T.noise(0.4, { vol: 0.3, freq: 400, slide: 1800, q: 0.7 }); break;
      case 'slam': T.tone(60, 0.5, { type: 'sine', vol: 0.5, slide: 28 }); T.noise(0.4, { vol: 0.45, freq: 300, type: 'lowpass' }); break;
      case 'victory': [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => T.tone(f, 0.35, { type: 'triangle', vol: 0.28, delay: i * 0.13 })); break;
      case 'click': T.tone(420, 0.06, { type: 'triangle', vol: 0.2 }); break;
      case 'hover': T.tone(700, 0.03, { type: 'sine', vol: 0.05 }); break;
    }
  }

  // ------------------------------------------------------------ music
  startMusic(themeKey) {
    this.pendingTheme = themeKey;
    if (!this.ctx) return;
    this.stopMusic(true);
    const th = THEMES[themeKey].music, c = this.ctx;
    this.theme = th; this.step = 0; this.next = c.currentTime + 0.2;
    // drone: two detuned saws through a slowly-moving low-pass
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.Q.value = 3;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 120; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
    const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.5, c.currentTime + 3);
    const oscs = [th.root / 2, th.root / 2 * 1.005, th.root * 0.75].map((f, i) => { const o = c.createOscillator(); o.type = i === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f; o.connect(lp); o.start(); return o; });
    lp.connect(g); g.connect(this.musicG);
    this.drone = { oscs, lfo, g };
    this.timer = setInterval(() => this._schedule(), 120);
  }
  _schedule() {
    const c = this.ctx; if (!c || !this.theme) return;
    const th = this.theme, beat = 60 / th.tempo;
    while (this.next < c.currentTime + 0.5) {
      const i = this.step++;
      // slow arpeggio: random walk through the scale, with rests
      if (Math.random() < 0.62) {
        const deg = th.scale[Math.floor(Math.random() * th.scale.length)], oct = Math.random() < 0.3 ? 4 : 2;
        const f = th.root * oct * Math.pow(2, deg / 12);
        const t = this.next - c.currentTime;
        this.tone(f, beat * 2.6, { type: 'triangle', vol: 0.22, delay: t, attack: 0.04, to: this.musicG });
        this.tone(f, beat * 2.6, { type: 'sine', vol: 0.18, delay: t, attack: 0.04, to: this.delay });
      }
      if (i % 8 === 0) { const t = this.next - c.currentTime; this.tone(th.root / 2, beat * 6, { type: 'sine', vol: 0.35, delay: t, attack: 0.5, to: this.musicG }); }
      this.next += beat;
    }
  }
  stopMusic(quick = false) {
    clearInterval(this.timer); this.timer = null;
    if (this.drone && this.ctx) {
      const { oscs, lfo, g } = this.drone, t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, quick ? 0.05 : 0.4);
      setTimeout(() => { oscs.forEach(o => { try { o.stop(); } catch { /* already stopped */ } }); try { lfo.stop(); } catch { /* ok */ } }, quick ? 200 : 2000);
    }
    this.drone = null;
  }
}
