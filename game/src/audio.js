// Lantern Duel — every sound is synthesized with WebAudio, no audio files.
// One job: punch thuds, block pings, bells and a quiet koto-ish loop.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.musicOn = true;
    this.musicStep = 0;
    this.nextNoteAt = 0;
    // A sparse pentatonic line that wanders over a low drone.
    this.melody = [0, 2, 4, 7, 9, 12, 9, 7, 4, 2, 0, -2];
    this.base = 196.0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      this.nextNoteAt = this.ctx.currentTime + 0.1;
      return true;
    } catch {
      return false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freqA, freqB, dur, type, vol, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqA), t0);
    if (freqB !== freqA) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqB), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, freq, when = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.8;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  swing() { this.noise(0.09, 0.16, 1400); }
  hit(light) {
    if (light) { this.tone(190, 70, 0.1, 'sine', 0.5); this.noise(0.07, 0.3, 900); }
    else { this.tone(150, 45, 0.18, 'sine', 0.7); this.noise(0.12, 0.45, 500); }
  }
  block() { this.tone(880, 660, 0.07, 'square', 0.14); this.tone(1320, 1320, 0.05, 'triangle', 0.1, 0.01); }
  jump() { this.noise(0.12, 0.1, 2400); }
  dash() { this.noise(0.08, 0.12, 3000); }
  special() {
    this.tone(220, 880, 0.25, 'sawtooth', 0.12);
    this.noise(0.25, 0.2, 1800, 0.05);
  }
  explode() { this.tone(120, 30, 0.35, 'sine', 0.8); this.noise(0.3, 0.5, 350); }
  ko() {
    this.tone(90, 28, 0.6, 'sine', 0.9);
    this.noise(0.5, 0.5, 220);
    this.tone(660, 660, 0.4, 'triangle', 0.15, 0.05);
  }
  bell() {
    this.tone(1046, 1046, 0.5, 'triangle', 0.25);
    this.tone(1568, 1568, 0.6, 'sine', 0.12, 0.02);
  }
  roundWin() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'triangle', 0.18, i * 0.09));
  }

  // Called once per frame from the game loop; schedules the next pluck
  // only when its time has come, so the loop costs nothing when quiet.
  musicTick() {
    if (!this.ctx || this.muted || !this.musicOn) return;
    const now = this.ctx.currentTime;
    if (now < this.nextNoteAt) return;
    const step = this.melody[this.musicStep % this.melody.length];
    const freq = this.base * Math.pow(2, step / 12);
    this.tone(freq, freq * 0.995, 0.9, 'triangle', 0.055);
    if (this.musicStep % 4 === 0) this.tone(this.base / 2, this.base / 2, 1.4, 'sine', 0.06);
    this.musicStep += 1;
    this.nextNoteAt = now + 0.42;
  }
}
