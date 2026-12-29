// 《없는 아이》 — procedural Web Audio horror soundscape (no audio files).
// Drone BGM + child's music-box lullaby, door slam/creak, multi footsteps, whispers, giggles, groans,
// piano / bell / music-box notes, keypad clicks, paper flips, drawer, jumpscare. Auto-resumes on first gesture.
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
    this._motifT = 2.5;
    this._motifStep = 0;
    this._lullaby = [523.25, 622.25, 783.99, 622.25, 523.25, 466.16, 392.0, 466.16, 523.25, 622.25, 783.99, 932.33, 783.99, 622.25, 523.25, 392.0];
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
      // simple feedback delay for eerie space
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.36;
      const fb = this.ctx.createGain(); fb.gain.value = 0.28;
      const wet = this.ctx.createGain(); wet.gain.value = 0.22;
      delay.connect(fb); fb.connect(delay); delay.connect(wet); wet.connect(this.master);
      this.delay = delay; this.wet = wet;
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

  // ---- ambient BGM: detuned drones + wind + slow child's music-box lullaby
  startAmbient() {
    if (!this.ensure() || this.started) return;
    this.started = true;
    const c = this.ctx, t = c.currentTime;
    const g = c.createGain(); g.gain.value = 0; g.connect(this.master);
    g.gain.linearRampToValueAtTime(0.22, t + 3.0);
    this.nodes.ambGain = g;
    const droneGain = c.createGain(); droneGain.gain.value = 1; droneGain.connect(g);
    this.nodes.droneGain = droneGain;
    for (const [f, vol, type] of [[43, 0.35, 'sine'], [47.5, 0.22, 'triangle'], [86, 0.08, 'sine'], [64.5, 0.10, 'sine']]) {
      const o = c.createOscillator(); o.type = type; o.frequency.value = f;
      const og = c.createGain(); og.gain.value = vol;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.07 + Math.random() * 0.06;
      const lg = c.createGain(); lg.gain.value = vol * 0.4;
      lfo.connect(lg); lg.connect(og.gain);
      o.connect(og); og.connect(droneGain); o.start(); lfo.start();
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
    this.nodes.ambGain = null;
  }

  // ---- one-shot helpers
  noiseBurst({ dur = 0.15, type = 'bandpass', freq = 500, q = 1, vol = 0.3, freqEnd = null, delay = 0, toDelay = false }) {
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
    if (toDelay && this.delay) g.connect(this.delay);
    src.start(t, Math.random() * 1.5, dur + 0.05);
  }
  tone({ type = 'sine', f0 = 220, f1 = null, dur = 0.3, vol = 0.2, delay = 0, attack = 0.005, curve = 0.2, toDelay = false }) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - curve) + 0.01);
    o.connect(g); g.connect(this.master);
    if (toDelay && this.delay) g.connect(this.delay);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // ---- footsteps
  footstep(sprint = false) {
    this.noiseBurst({ dur: 0.09, type: 'bandpass', freq: sprint ? 520 : 380, q: 1.2, vol: sprint ? 0.22 : 0.15 });
    this.tone({ type: 'sine', f0: 95, f1: 55, dur: 0.09, vol: sprint ? 0.2 : 0.13 });
    if (Math.random() < 0.25) this.noiseBurst({ dur: 0.12, type: 'highpass', freq: 2400, vol: 0.04, delay: 0.04 });
  }
  // heavy wet footstep of a pursuing ghost
  ghostStep(vol = 0.2) {
    this.tone({ type: 'sine', f0: 70, f1: 34, dur: 0.16, vol });
    this.noiseBurst({ dur: 0.14, type: 'lowpass', freq: 420, vol: vol * 0.8 });
    this.noiseBurst({ dur: 0.08, type: 'highpass', freq: 2000, vol: vol * 0.15, delay: 0.06 });
  }
  // layered, overlapping footsteps closing in from behind (3F stairs)
  multiFootsteps(count = 5, interval = 0.32, vol = 0.26) {
    for (let i = 0; i < count; i++) {
      const d = i * interval;
      this.tone({ type: 'sine', f0: 82 + i * 3, f1: 40, dur: 0.12, vol: vol * (0.55 + i * 0.09), delay: d });
      this.noiseBurst({ dur: 0.08, type: 'bandpass', freq: 360 + i * 30, q: 1.2, vol: vol * (0.5 + i * 0.08), delay: d });
      // soft ghost layer slightly off-beat
      this.noiseBurst({ dur: 0.1, type: 'lowpass', freq: 300, vol: vol * 0.35, delay: d + interval * 0.42 });
    }
  }

  // ---- doors & locks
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
  // heavy door slamming shut (opening scene / entrance / lockdown)
  doorSlam(vol = 0.6) {
    this.tone({ type: 'sine', f0: 120, f1: 28, dur: 0.7, vol, attack: 0.002 });
    this.tone({ type: 'triangle', f0: 64, f1: 30, dur: 0.9, vol: vol * 0.7, delay: 0.015 });
    this.noiseBurst({ dur: 0.4, type: 'lowpass', freq: 900, freqEnd: 120, vol: vol * 0.9 });
    this.noiseBurst({ dur: 0.18, type: 'bandpass', freq: 2100, q: 1.4, vol: vol * 0.35, delay: 0.02 });
    // metal rattle after
    for (let i = 0; i < 3; i++) this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 1600 + i * 220, q: 5, vol: vol * 0.12, delay: 0.18 + i * 0.07 });
  }
  lockRattle() {
    for (let i = 0; i < 4; i++) this.noiseBurst({ dur: 0.06, type: 'bandpass', freq: 1800 + Math.random() * 900, q: 3, vol: 0.16, delay: i * 0.075 });
    this.tone({ type: 'square', f0: 140, f1: 90, dur: 0.1, vol: 0.07 });
  }
  unlock() {
    this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 2400, q: 6, vol: 0.22 });
    this.noiseBurst({ dur: 0.07, type: 'bandpass', freq: 1500, q: 4, vol: 0.18, delay: 0.09 });
    this.tone({ type: 'sine', f0: 420, f1: 300, dur: 0.12, vol: 0.1, delay: 0.09 });
  }
  keyPickup() {
    this.tone({ type: 'sine', f0: 1760, f1: 1760, dur: 0.18, vol: 0.12 });
    this.tone({ type: 'sine', f0: 2637, f1: 2637, dur: 0.3, vol: 0.09, delay: 0.05, toDelay: true });
    this.noiseBurst({ dur: 0.05, type: 'highpass', freq: 5000, vol: 0.06, delay: 0.02 });
  }
  pickup() {
    this.tone({ type: 'sine', f0: 880, f1: 880, dur: 0.5, vol: 0.13, toDelay: true });
    this.tone({ type: 'sine', f0: 1318, f1: 1318, dur: 0.7, vol: 0.08, delay: 0.07, toDelay: true });
    this.tone({ type: 'triangle', f0: 440, f1: 660, dur: 0.25, vol: 0.07 });
  }
  paperFlip() {
    this.noiseBurst({ dur: 0.12, type: 'highpass', freq: 2600, vol: 0.14 });
    this.noiseBurst({ dur: 0.1, type: 'bandpass', freq: 1300, q: 1.2, vol: 0.1, delay: 0.09 });
  }
  drawer() {
    this.noiseBurst({ dur: 0.32, type: 'bandpass', freq: 420, q: 2.5, vol: 0.2 });
    this.tone({ type: 'sawtooth', f0: 140, f1: 110, dur: 0.3, vol: 0.05 });
    this.noiseBurst({ dur: 0.08, type: 'lowpass', freq: 300, vol: 0.2, delay: 0.3 });
  }

  // ---- whispers & ghost voices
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
    if (pan) { pan.pan.value = Math.random() * 2 - 1; src.connect(bp); bp.connect(g); g.connect(pan); pan.connect(this.master); if (this.delay) pan.connect(this.delay); }
    else { src.connect(bp); bp.connect(g); g.connect(this.master); }
    src.start(t, Math.random()); mod.start(t); src.stop(t + dur + 0.1); mod.stop(t + dur + 0.1);
  }
  childWhisper() { this.whisper(2.2, 0.22); this.tone({ type: 'sine', f0: 620, f1: 540, dur: 1.2, vol: 0.05, delay: 0.3, toDelay: true }); }
  // eerie child giggle: quick descending sine chirps through a bandpass
  childGiggle(vol = 0.12) {
    if (!this.ensure()) return;
    const c = this.ctx, t0 = c.currentTime;
    const n = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = t0 + i * 0.115;
      const o = c.createOscillator(); o.type = 'sine';
      const base = 780 - i * 28 + (Math.random() - 0.5) * 60;
      o.frequency.setValueAtTime(base, t);
      o.frequency.exponentialRampToValueAtTime(base * 0.68, t + 0.1);
      const vib = c.createOscillator(); vib.frequency.value = 26; const vg = c.createGain(); vg.gain.value = 40; vib.connect(vg); vg.connect(o.frequency);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * (0.7 + Math.random() * 0.4), t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 3;
      o.connect(f); f.connect(g); g.connect(this.master); if (this.delay) g.connect(this.delay);
      o.start(t); vib.start(t); o.stop(t + 0.14); vib.stop(t + 0.14);
    }
  }
  // grotesque groan: low sawtooth cluster through a wobbly lowpass
  groan(vol = 0.16, dur = 1.6) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(160, t + dur); f.Q.value = 6;
    const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.3); g.gain.linearRampToValueAtTime(vol * 0.6, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    f.connect(g); g.connect(this.master); if (this.delay) g.connect(this.delay);
    for (const [f0, f1, ty] of [[92, 61, 'sawtooth'], [138, 96, 'triangle'], [47, 38, 'sine']]) {
      const o = c.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f1, t + dur);
      const wob = c.createOscillator(); wob.frequency.value = 5.2 + Math.random() * 2; const wg = c.createGain(); wg.gain.value = 7; wob.connect(wg); wg.connect(o.frequency);
      o.connect(f); o.start(t); wob.start(t); o.stop(t + dur + 0.05); wob.stop(t + dur + 0.05);
    }
  }
  laughChorus() {
    this.childGiggle(0.13);
    this.childGiggle(0.09);
    this.tone({ type: 'sine', f0: 466, f1: 392, dur: 1.4, vol: 0.06, delay: 0.4, toDelay: true });
  }
  jumpscare() {
    if (!this.ensure()) return;
    this.noiseBurst({ dur: 0.9, type: 'highpass', freq: 300, vol: 0.55 });
    this.noiseBurst({ dur: 0.5, type: 'bandpass', freq: 2500, q: 0.6, vol: 0.45 });
    this.tone({ type: 'sawtooth', f0: 900, f1: 55, dur: 1.1, vol: 0.34 });
    this.tone({ type: 'square', f0: 180, f1: 40, dur: 0.8, vol: 0.22 });
    this.tone({ type: 'sine', f0: 70, f1: 28, dur: 1.4, vol: 0.5 });
  }
  // v2.1.0 — piercing layered jump-scare shriek + sub-bass impact (used for every cheap scare and chase catch)
  scream(vol = 1) {
    if (!this.ensure()) return;
    this.jumpscare();
    for (const [f0, f1, d, v, ty, dl] of [[1680, 1020, 0.75, 0.2, 'sawtooth', 0], [1320, 760, 0.85, 0.16, 'square', 0.02], [2260, 1540, 0.5, 0.09, 'sawtooth', 0.04], [96, 30, 0.95, 0.36, 'sine', 0]]) {
      this.tone({ type: ty, f0, f1, dur: d, vol: v * vol, delay: dl, attack: 0.003, toDelay: true });
    }
    this.noiseBurst({ dur: 0.5, type: 'bandpass', freq: 3200, q: 1.1, vol: 0.3 * vol });
    this.noiseBurst({ dur: 0.16, type: 'lowpass', freq: 240, vol: 0.34 * vol, delay: 0.02 });
  }
  thunder(delay = 0) {
    this.noiseBurst({ dur: 2.6, type: 'lowpass', freq: 200, freqEnd: 45, vol: 0.5, delay });
    this.tone({ type: 'sine', f0: 46, f1: 24, dur: 2.4, vol: 0.4, delay, attack: 0.05 });
    this.noiseBurst({ dur: 0.22, type: 'highpass', freq: 1800, vol: 0.16, delay });
    this.noiseBurst({ dur: 1.2, type: 'bandpass', freq: 120, q: 0.8, vol: 0.22, delay: delay + 0.25 });
  }
  gateCreak() {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime;
    for (const [f0, f1, dl] of [[90, 160, 0], [210, 140, 0.35], [120, 190, 0.9]]) {
      const o = c.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(f0, t + dl); o.frequency.linearRampToValueAtTime(f1, t + dl + 0.8);
      const vib = c.createOscillator(); vib.frequency.value = 8 + Math.random() * 5; const vg = c.createGain(); vg.gain.value = 18; vib.connect(vg); vg.connect(o.frequency);
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 6;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t + dl); g.gain.linearRampToValueAtTime(0.12, t + dl + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + dl + 1.15);
      o.connect(f); f.connect(g); g.connect(this.master);
      o.start(t + dl); vib.start(t + dl); o.stop(t + dl + 1.2); vib.stop(t + dl + 1.2);
    }
    this.noiseBurst({ dur: 0.5, type: 'bandpass', freq: 300, q: 2, vol: 0.08, delay: 0.1 });
  }
  flickerBuzz() {
    for (let i = 0; i < 6; i++) this.noiseBurst({ dur: 0.06, type: 'bandpass', freq: 1700 + Math.random() * 600, q: 4, vol: 0.06, delay: i * 0.2 });
    this.tone({ type: 'square', f0: 118, f1: 112, dur: 0.9, vol: 0.035 });
  }
  stinger() {
    this.tone({ type: 'sine', f0: 60, f1: 30, dur: 1.6, vol: 0.4 });
    this.noiseBurst({ dur: 0.7, type: 'lowpass', freq: 400, vol: 0.25 });
    this.tone({ type: 'sawtooth', f0: 233, f1: 110, dur: 1.2, vol: 0.06, toDelay: true });
  }
  thud() { this.tone({ type: 'sine', f0: 80, f1: 35, dur: 0.35, vol: 0.35 }); this.noiseBurst({ dur: 0.18, type: 'lowpass', freq: 250, vol: 0.22 }); }
  heartbeatBeat(intensity = 1) {
    const v = 0.16 + intensity * 0.22;
    this.tone({ type: 'sine', f0: 58, f1: 38, dur: 0.16, vol: v });
    this.tone({ type: 'sine', f0: 50, f1: 34, dur: 0.14, vol: v * 0.75, delay: 0.19 });
  }
  crack() {
    this.noiseBurst({ dur: 0.05, type: 'bandpass', freq: 3200, q: 5, vol: 0.5 });
    this.noiseBurst({ dur: 0.07, type: 'bandpass', freq: 1900, q: 4, vol: 0.4, delay: 0.05 });
    this.tone({ type: 'square', f0: 240, f1: 80, dur: 0.12, vol: 0.15 });
  }

  // ---- puzzle / instrument sounds
  pianoNote(semitone = 0, vol = 0.2, dur = 1.4, delay = 0) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime + delay;
    const f = 261.63 * Math.pow(2, semitone / 12);
    for (const [mult, gv, ty] of [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3, 0.14, 'sine'], [4.02, 0.06, 'sine']]) {
      const o = c.createOscillator(); o.type = ty; o.frequency.setValueAtTime(f * mult, t);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * gv, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (mult === 1 ? 1 : 0.45));
      o.connect(g); g.connect(this.master); if (this.delay) g.connect(this.delay);
      o.start(t); o.stop(t + dur + 0.05);
    }
    // hammer thunk
    this.noiseBurst({ dur: 0.04, type: 'lowpass', freq: 600, vol: vol * 0.25, delay });
  }
  bellChime(vol = 0.2, delay = 0) {
    if (!this.ensure()) return;
    const c = this.ctx, t = c.currentTime + delay;
    for (const [f, gv, d] of [[659.25, 1, 2.2], [1318.5, 0.5, 1.4], [1975.5, 0.3, 1.0], [2637, 0.16, 0.7], [989.0, 0.2, 1.8]]) {
      const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(f, t);
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * gv * 0.5, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g); g.connect(this.master); if (this.delay) g.connect(this.delay);
      o.start(t); o.stop(t + d + 0.05);
    }
  }
  // a short phrase of the child's music box
  musicBox(vol = 0.16, delay = 0) {
    const notes = [0, 4, 7, 12, 7, 4, 0, -5];
    for (let i = 0; i < notes.length; i++) {
      const f = 523.25 * Math.pow(2, notes[i] / 12);
      const t = delay + i * 0.16;
      this.tone({ type: 'sine', f0: f, dur: 0.5, vol: vol * 0.5, delay: t, attack: 0.004, toDelay: true });
      this.tone({ type: 'triangle', f0: f * 2, dur: 0.22, vol: vol * 0.12, delay: t, attack: 0.004, toDelay: true });
      this.noiseBurst({ dur: 0.015, type: 'highpass', freq: 5000, vol: vol * 0.12, delay: t });
    }
  }
  instrumentWrong() {
    this.tone({ type: 'sawtooth', f0: 196, f1: 92, dur: 0.5, vol: 0.16 });
    this.tone({ type: 'square', f0: 110, f1: 70, dur: 0.4, vol: 0.08, delay: 0.08 });
    this.noiseBurst({ dur: 0.3, type: 'bandpass', freq: 300, q: 2, vol: 0.12 });
  }
  puzzleSolved() {
    [0, 4, 7, 11, 12].forEach((n, i) => this.pianoNote(n + 12, 0.16, 1.6, i * 0.11));
    this.tone({ type: 'sine', f0: 523.25, f1: 783.99, dur: 1.6, vol: 0.07, delay: 0.2, toDelay: true });
  }
  chimeHint() {
    this.tone({ type: 'sine', f0: 880, f1: 880, dur: 0.35, vol: 0.09, toDelay: true });
    this.tone({ type: 'sine', f0: 1320, f1: 1320, dur: 0.5, vol: 0.06, delay: 0.09, toDelay: true });
  }
  keypadBeep(ok = true) {
    this.tone({ type: 'square', f0: ok ? 880 : 220, f1: ok ? 990 : 160, dur: 0.09, vol: 0.08 });
  }
  keypadError() {
    this.tone({ type: 'square', f0: 160, f1: 90, dur: 0.28, vol: 0.12 });
    this.tone({ type: 'square', f0: 140, f1: 80, dur: 0.28, vol: 0.1, delay: 0.14 });
  }
  // broadcast speaker: chime + static crackle
  broadcastChime() {
    this.bellChime(0.12);
    this.noiseBurst({ dur: 1.4, type: 'bandpass', freq: 1400, q: 0.8, vol: 0.07, delay: 0.2 });
  }
  speakerStatic(dur = 1.2, vol = 0.08) {
    this.noiseBurst({ dur, type: 'bandpass', freq: 2200 + Math.random() * 600, q: 0.7, vol });
  }
  lightsOut() {
    this.tone({ type: 'sine', f0: 120, f1: 30, dur: 1.1, vol: 0.3 });
    this.noiseBurst({ dur: 0.5, type: 'lowpass', freq: 800, freqEnd: 80, vol: 0.3 });
  }
  // hold-progress tick during 0.5s press
  holdTick() { this.tone({ type: 'sine', f0: 620, f1: 700, dur: 0.07, vol: 0.05 }); }
  holdDone() { this.tone({ type: 'sine', f0: 440, f1: 660, dur: 0.22, vol: 0.12 }); this.noiseBurst({ dur: 0.16, type: 'bandpass', freq: 500, q: 2, vol: 0.12 }); }
  holdCancel() { this.tone({ type: 'sine', f0: 320, f1: 220, dur: 0.12, vol: 0.07 }); }

  // called every frame: heartbeat driven by fear + random ambient creaks/whispers + slow music-box motif
  update(dt, fear, playing = true) {
    if (!this.ctx) return;
    this.fear = Math.max(0, Math.min(1, fear));
    if (!playing) return;
    this.heartTimer -= dt;
    if (this.heartTimer <= 0) {
      const bpm = 52 + this.fear * 110; // fear 0->1 : 52..162 bpm
      this.heartTimer = 60 / bpm;
      if (this.fear > 0.08) this.heartbeatBeat(this.fear);
    }
    // child's music-box lullaby, sparser when calm, warped/faster when stressed
    if (this.started && this.nodes.ambGain) {
      this._motifT -= dt;
      if (this._motifT <= 0) {
        this._motifT = 9 + Math.random() * 8 - this.fear * 4;
        const n = this._lullaby[this._motifStep % this._lullaby.length];
        this._motifStep += 1 + (Math.random() < 0.3 ? 1 : 0);
        const detune = this.fear > 0.5 ? (Math.random() < 0.35 ? 0.94 : 1.0) : 1.0;
        this.tone({ type: 'sine', f0: n * detune, dur: 1.6, vol: 0.035 + this.fear * 0.02, toDelay: true });
        this.tone({ type: 'triangle', f0: n * 2 * detune, dur: 0.7, vol: 0.012, delay: 0.02, toDelay: true });
      }
    }
    this.nextAmbient -= dt;
    if (this.nextAmbient <= 0) {
      this.nextAmbient = 6 + Math.random() * 10;
      const r = Math.random();
      if (r < 0.28) this.whisper(1.2 + Math.random() * 1.2, 0.06 + this.fear * 0.1);
      else if (r < 0.5) this.noiseBurst({ dur: 0.25, type: 'bandpass', freq: 240 + Math.random() * 200, q: 2, vol: 0.07 });
      else if (r < 0.68) this.tone({ type: 'sine', f0: 130, f1: 90, dur: 0.8, vol: 0.04 });
      else if (r < 0.82) this.groan(0.05 + this.fear * 0.05, 1.4);
      else if (r < 0.92) this.childGiggle(0.035 + this.fear * 0.04);
      else this.pianoNote(-12 + Math.floor(Math.random() * 12), 0.05, 2.2);
    }
  }
}
