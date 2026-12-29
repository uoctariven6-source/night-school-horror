// 「어둠의 학교」 — procedural Web Audio horror soundscape (no audio files).
export class HorrorAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.started = false;
    this.heartTimer = 0;
    this.fear = 0;
    this.nextAmbient = 4;
    this.nodes = {};
  }

  ensure() {
    if (this.ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(this.ctx.destination);
      // shared noise buffer
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
      return true;
    } catch (_) { return false; }
  }

  resume() {
    if (!this.ensure()) return;
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  // ---- ambient drone + wind (looping)
  startAmbient() {
    if (!this.ensure() || this.started) return;
    this.started = true;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.value = 0; g.connect(this.master);
    g.gain.linearRampToValueAtTime(0.22, t + 3.0);
    this.nodes.ambGain = g;
    // low detuned drones
    for (const [f, vol, type] of [[43, 0.35, 'sine'], [47.5, 0.22, 'triangle'], [86, 0.08, 'sine']]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f;
      const og = c.createGain(); og.gain.value = vol;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.06;
      const lg = c.createGain(); lg.gain.value = vol * 0.4;
      lfo.connect(lg); lg.connect(og.gain);
      o.connect(og); og.connect(g); o.start(); lfo.start();
      (this.nodes.drones = this.nodes.drones || []).push(o, lfo);
    }
    // wind: looping noise through bandpass with slow LFO
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 280; bp.Q.value = 0.9;
    const wg = c.createGain(); wg.gain.value = 0.11;
    const wl = c.createOscillator(); wl.frequency.value = 0.09; const wlg = c.createGain(); wlg.gain.value = 0.06;
    wl.connect(wlg); wlg.connect(wg.gain);
    const wl2 = c.createOscillator(); wl2.frequency.value = 0.05; const wl2g = c.createGain(); wl2g.gain.value = 140;
    wl2.connect(wl2g); wl2g.connect(bp.frequency);
    src.connect(bp); bp.connect(wg); wg.connect(g);
    src.start(); wl.start(); wl2.start();
    this.nodes.wind = { src, wl, wl2 };
  }

  stopAmbient() {
    if (this.nodes.ambGain) { try { this.nodes.ambGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4); } catch (_) {} }
    this.started = false;
  }

  // ---- one-shot helpers
  noiseBurst({ dur = 0.15, type = 'bandpass', freq = 500, q = 1, vol = 0.3, freqEnd = null, delay = 0 }) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.02, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }
  tone({ type = 'sine', f0 = 220, f1 = null, dur = 0.3, vol = 0.2, delay = 0, attack = 0.005, curve = 0.2 }) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - curve) + 0.01);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  footstep(sprint = false) {
    this.noiseBurst({ dur: 0.09, type: 'bandpass', freq: sprint ? 520 : 380, q: 1.2, vol: sprint ? 0.22 : 0.15 });
    this.tone({ type: 'sine', f0: 95, f1: 55, dur: 0.09, vol: sprint ? 0.2 : 0.13 });
    if (Math.random() < 0.25) this.noiseBurst({ dur: 0.12, type: 'highpass', freq: 2400, vol: 0.04, delay: 0.04 }); // wet squelch
  }
  doorCreak() {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(160 + Math.random() * 40, t);
    o.frequency.linearRampToValueAtTime(95, t + 0.7);
    o.frequency.exponentialRampToValueAtTime(210, t + 1.1);
    const vib = c.createOscillator(); vib.frequency.value = 11; const vg = c.createGain(); vg.gain.value = 14; vib.connect(vg); vg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 3.5;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
    o.connect(f); f.connect(g); g.connect(this.master);
    o.start(t); vib.start(t); o.stop(t + 1.2); vib.stop(t + 1.2);
  }
  lockRattle() {
    for (let i = 0; i < 4; i++) this.noiseBurst({ dur: 0.06, type: 'bandpass', freq: 1800 + Math.random() * 900, q: 3, vol: 0.16, delay: i * 0.075 });
    this.tone({ type: 'square', f0: 140, f1: 90, dur: 0.1, vol: 0.07 });
  }
  pickup() {
    this.tone({ type: 'sine', f0: 880, f1: 880, dur: 0.5, vol: 0.13 });
    this.tone({ type: 'sine', f0: 1318, f1: 1318, dur: 0.7, vol: 0.08, delay: 0.07 });
    this.tone({ type: 'triangle', f0: 440, f1: 660, dur: 0.25, vol: 0.07 });
  }
  whisper(dur = 1.4, vol = 0.16) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource(); src.buffer = this.noiseBuf; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1100 + Math.random() * 600; bp.Q.value = 6;
    const mod = c.createOscillator(); mod.frequency.value = 5 + Math.random() * 4; const mg = c.createGain(); mg.gain.value = 420;
    mod.connect(mg); mg.connect(bp.frequency);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.25); g.gain.linearRampToValueAtTime(vol * 0.6, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    const pan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (pan) { pan.pan.value = Math.random() * 2 - 1; src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(this.master); }
    else { src.connect(bp); bp.connect(g); g.connect(this.master); }
    src.start(t, Math.random()); mod.start(t); src.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
  }
  jumpscare() {
    if (!this.ensure()) return;
    this.noiseBurst({ dur: 0.9, type: 'highpass', freq: 300, vol: 0.55 });
    this.noiseBurst({ dur: 0.5, type: 'bandpass', freq: 2500, q: 0.6, vol: 0.45 });
    this.tone({ type: 'sawtooth', f0: 900, f1: 55, dur: 1.1, vol: 0.34 });
    this.tone({ type: 'square', f0: 180, f1: 40, dur: 0.8, vol: 0.22 });
    this.tone({ type: 'sine', f0: 70, f1: 28, dur: 1.4, vol: 0.5 });
  }
  stinger() {
    this.tone({ type: 'sine', f0: 60, f1: 30, dur: 1.6, vol: 0.4 });
    this.noiseBurst({ dur: 0.7, type: 'lowpass', freq: 400, vol: 0.25 });
  }
  thud() { this.tone({ type: 'sine', f0: 80, f1: 35, dur: 0.35, vol: 0.35 }); this.noiseBurst({ dur: 0.18, type: 'lowpass', freq: 250, vol: 0.22 }); }
  heartbeatBeat(intensity = 1) {
    const v = 0.16 + intensity * 0.22;
    this.tone({ type: 'sine', f0: 58, f1: 38, dur: 0.16, vol: v });
    this.tone({ type: 'sine', f0: 50, f1: 34, dur: 0.14, vol: v * 0.75, delay: 0.19 });
  }
  crack() { // neck snap crack
    this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 3200, q: 5, vol: 0.5 });
    this.noiseBurst({ dur: 0.07, type: 'bandpass', freq: 1900, q: 4, vol: 0.4, delay: 0.05 });
    this.tone({ type: 'square', f0: 240, f1: 80, dur: 0.12, vol: 0.15 });
  }
  childWhisper() { this.whisper(2.2, 0.22); this.tone({ type: 'sine', f0: 620, f1: 540, dur: 1.2, vol: 0.05, delay: 0.3 }); }

  // called every frame: heartbeat driven by fear + random ambient creaks/whispers
  update(dt, fear, playing = true) {
    if (!this.ctx) return;
    this.fear = Math.max(0, Math.min(1, fear));
    if (!playing) return;
    this.heartTimer -= dt;
    if (this.heartTimer <= 0) {
      const bpm = 52 + this.fear * 95; // fear 0->1 : 52..147 bpm
      this.heartTimer = 60 / bpm;
      if (this.fear > 0.08) this.heartbeatBeat(this.fear);
    }
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      this.nextAmbient = 7 + Math.random() * 12;
      const r = Math.random();
      if (r < 0.4) this.whisper(1.2 + Math.random() * 1.2, 0.06 + this.fear * 0.1);
      else if (r < 0.75) { this.noiseBurst({ dur: 0.25, type: 'bandpass', freq: 240 + Math.random() * 200, q: 2, vol: 0.07 }); } // distant creak
      else this.tone({ type: 'sine', f0: 130, f1: 90, dur: 0.8, vol: 0.04 }); // distant metallic groan
    }
  }
}
