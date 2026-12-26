// Original Procedural Web Audio Engine (Zero copyrighted audio, iOS Safari safe)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterVol = 0.8;
    this.sfxVol = 0.85;
    this.musicVol = 0.45;
    this.musicTimer = null;
    this.rainNode = null;
    this.rainGain = null;
  }

  unlock() {
    if (!this.ctx && (window.AudioContext || window.webkitAudioContext)) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.musicTimer) this._startAmbientMusic();
  }

  _effSfx() {
    return this.masterVol * this.sfxVol;
  }

  _effMusic() {
    return this.masterVol * this.musicVol;
  }

  _noiseBurst({ dur = 0.09, freq = 600, type = 'bandpass', gain = 0.18, pitchRand = 0.15 }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const vol = gain * this._effSfx();
    if (vol <= 0.002) return;
    const now = this.ctx.currentTime;
    const len = Math.max(64, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.7);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq * (1 + (Math.random() - 0.5) * pitchRand);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.ctx.destination);
    src.start(now);
  }

  _tone({ freq = 440, endFreq = null, dur = 0.12, wave = 'triangle', gain = 0.14 }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const vol = gain * this._effSfx();
    if (vol <= 0.002) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  playBlock(material, isBreak) {
    if (material === 'glass') {
      this._noiseBurst({ dur: 0.13, freq: isBreak ? 2800 : 1700, type: 'highpass', gain: 0.22 });
      this._tone({ freq: 1400 + Math.random() * 500, endFreq: 600, dur: 0.09, wave: 'triangle', gain: 0.08 });
    } else if (material === 'wood') {
      this._noiseBurst({ dur: 0.08, freq: isBreak ? 360 : 480, type: 'bandpass', gain: 0.22 });
      this._tone({ freq: isBreak ? 190 : 240, endFreq: 110, dur: 0.07, wave: 'square', gain: 0.06 });
    } else if (material === 'grass' || material === 'sand') {
      this._noiseBurst({ dur: 0.09, freq: isBreak ? 680 : 900, type: 'lowpass', gain: 0.20 });
    } else if (material === 'water') {
      this._noiseBurst({ dur: 0.18, freq: 520, type: 'bandpass', gain: 0.16 });
    } else {
      this._noiseBurst({ dur: 0.085, freq: isBreak ? 540 : 760, type: 'bandpass', gain: 0.22 });
      this._tone({ freq: isBreak ? 150 : 210, endFreq: 85, dur: 0.06, wave: 'triangle', gain: 0.07 });
    }
  }

  playStep(material) {
    const freq = material === 'grass' ? 520 : material === 'sand' ? 780 : material === 'wood' ? 320 : 640;
    this._noiseBurst({ dur: 0.055, freq, type: 'lowpass', gain: 0.075, pitchRand: 0.25 });
  }

  playMineTick(material) {
    const freq = material === 'wood' ? 380 : material === 'grass' ? 580 : 720;
    this._noiseBurst({ dur: 0.045, freq, type: 'bandpass', gain: 0.09, pitchRand: 0.25 });
  }

  playLand() {
    this._noiseBurst({ dur: 0.11, freq: 240, type: 'lowpass', gain: 0.16 });
  }

  playClick() {
    this._tone({ freq: 620, endFreq: 420, dur: 0.045, wave: 'square', gain: 0.07 });
  }

  playPickup() {
    this._tone({ freq: 520, endFreq: 980, dur: 0.08, wave: 'sine', gain: 0.12 });
  }

  playEat() {
    this._noiseBurst({ dur: 0.08, freq: 950, type: 'bandpass', gain: 0.15 });
    setTimeout(() => this._noiseBurst({ dur: 0.07, freq: 820, type: 'bandpass', gain: 0.13 }), 90);
  }

  playHurt() {
    this._tone({ freq: 220, endFreq: 95, dur: 0.14, wave: 'sawtooth', gain: 0.16 });
    this._noiseBurst({ dur: 0.09, freq: 400, type: 'lowpass', gain: 0.16 });
  }

  playSplash() {
    this._noiseBurst({ dur: 0.24, freq: 650, type: 'bandpass', gain: 0.18 });
  }

  playMob(kind) {
    if (kind === 'cow') this._tone({ freq: 145, endFreq: 112, dur: 0.34, wave: 'sawtooth', gain: 0.08 });
    else if (kind === 'pig') this._tone({ freq: 290, endFreq: 210, dur: 0.14, wave: 'sawtooth', gain: 0.07 });
    else if (kind === 'sheep') this._tone({ freq: 340, endFreq: 280, dur: 0.26, wave: 'triangle', gain: 0.08 });
    else if (kind === 'chicken') this._tone({ freq: 680, endFreq: 520, dur: 0.08, wave: 'triangle', gain: 0.07 });
    else if (kind === 'villager') this._tone({ freq: 240, endFreq: 210, dur: 0.18, wave: 'triangle', gain: 0.08 });
    else if (kind === 'zombie') this._tone({ freq: 120, endFreq: 86, dur: 0.36, wave: 'sawtooth', gain: 0.10 });
    else if (kind === 'skeleton') this._noiseBurst({ dur: 0.07, freq: 1600, type: 'highpass', gain: 0.12 });
    else if (kind === 'creeper_hiss') this._noiseBurst({ dur: 0.55, freq: 2400, type: 'highpass', gain: 0.22 });
    else if (kind === 'explode') {
      this._noiseBurst({ dur: 0.65, freq: 180, type: 'lowpass', gain: 0.36 });
      this._tone({ freq: 90, endFreq: 28, dur: 0.48, wave: 'sawtooth', gain: 0.24 });
    }
  }

  playThunder() {
    this._noiseBurst({ dur: 1.4, freq: 120, type: 'lowpass', gain: 0.26 });
  }

  // Calm original pentatonic ambient piano music
  _startAmbientMusic() {
    const scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
    const playPhrase = () => {
      if (!this.ctx || this.ctx.state !== 'running' || this._effMusic() <= 0.005) return;
      const notes = 3 + Math.floor(Math.random() * 4);
      let offset = 0;
      for (let i = 0; i < notes; i++) {
        const freq = scale[Math.floor(Math.random() * scale.length)] * (Math.random() < 0.25 ? 0.5 : 1);
        const start = this.ctx.currentTime + offset;
        const dur = 2.4 + Math.random() * 1.8;
        const osc = this.ctx.createOscillator();
        const osc2 = this.ctx.createOscillator();
        osc.type = 'sine';
        osc2.type = 'triangle';
        osc.frequency.value = freq;
        osc2.frequency.value = freq * 2;

        const g = this.ctx.createGain();
        const peak = 0.055 * this._effMusic();
        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(peak, start + 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        const g2 = this.ctx.createGain();
        g2.gain.value = 0.14;
        osc.connect(g);
        osc2.connect(g2); g2.connect(g);
        g.connect(this.ctx.destination);

        osc.start(start); osc.stop(start + dur + 0.05);
        osc2.start(start); osc2.stop(start + dur + 0.05);
        offset += 1.1 + Math.random() * 1.4;
      }
    };
    this.musicTimer = setInterval(() => {
      if (Math.random() < 0.55) playPhrase();
    }, 9500);
  }
}

export const sound = new SoundEngine();
