// audio.js — synthesized sound effects with the WebAudio API.
//
// No audio files ship with the game: every sound is a short oscillator or
// noise burst shaped by an envelope. A landed hit is a low thud, a block is
// a bright tick, a whiff is a soft whoosh, the round bell rings twice and
// the K.O. is a falling sweep. The context is created lazily on the first
// user gesture, as browsers require.

export class SoundKit {
  constructor() {
    this.context = null;
    this.enabled = true;
  }

  /** Create the AudioContext on first use (must follow a user gesture). */
  ensureContext() {
    if (!this.context && typeof window !== 'undefined' && window.AudioContext) {
      this.context = new window.AudioContext();
    }
    if (this.context && this.context.state === 'suspended') this.context.resume();
    return this.context;
  }

  /** Mute or unmute every effect (the M key in main.js). */
  setEnabled(enabled) {
    this.enabled = enabled;
  }

  /** One enveloped oscillator tone. */
  tone(frequency, duration, type, volume, slideTo) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** One short burst of filtered noise (impacts and whooshes). */
  noise(duration, volume, filterFrequency) {
    const ctx = this.ensureContext();
    if (!ctx || !this.enabled) return;
    const length = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  playHit() {
    this.noise(0.09, 0.5, 900);
    this.tone(140, 0.1, 'sine', 0.5, 60);
  }

  playHeavyHit() {
    this.noise(0.14, 0.7, 650);
    this.tone(100, 0.16, 'sine', 0.7, 45);
  }

  playBlock() {
    this.tone(880, 0.06, 'square', 0.16, 660);
    this.noise(0.04, 0.18, 3200);
  }

  playWhiff() {
    this.noise(0.08, 0.12, 1800);
  }

  playSpecial() {
    this.tone(320, 0.22, 'sawtooth', 0.18, 920);
  }

  playBell() {
    this.tone(1244, 0.35, 'sine', 0.25);
    setTimeout(() => this.tone(1244, 0.35, 'sine', 0.25), 180);
  }

  playKo() {
    this.tone(520, 0.6, 'sawtooth', 0.3, 70);
    this.noise(0.3, 0.4, 500);
  }

  playSelect() {
    this.tone(660, 0.07, 'triangle', 0.2, 990);
  }
}
