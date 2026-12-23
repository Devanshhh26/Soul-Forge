export type MusicTrack = 'none' | 'lobby' | 'combat' | 'boss';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private sfxVolume = 0.75;
  private musicVolume = 0.4;
  private platformEnabled = true;
  private paused = false;

  private currentTrack: MusicTrack = 'none';
  private musicTimer: number | null = null;
  private musicStep = 0;

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();

        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        this.createNoiseBuffer();
        this.applyVolumes();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended' && !this.paused && this.platformEnabled) {
      void this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.5);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  setVolumes(sfx: number, music: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this.musicVolume = Math.max(0, Math.min(1, music));
    this.applyVolumes();
  }

  setPlatformEnabled(enabled: boolean): void {
    this.platformEnabled = enabled;
    this.applyVolumes();
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyVolumes();
    if (this.ctx) {
      if (paused && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      } else if (!paused && this.ctx.state === 'suspended' && this.platformEnabled) {
        void this.ctx.resume().catch(() => {});
      }
    }
  }

  private applyVolumes(): void {
    if (!this.masterGain || !this.sfxGain || !this.musicGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    const active = this.platformEnabled && !this.paused ? 1 : 0;
    this.masterGain.gain.setTargetAtTime(active, now, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.34, now, 0.05);
  }

  setMusicTrack(track: MusicTrack): void {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.musicStep = 0;
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (track === 'none') return;

    const intervalMs = track === 'lobby' ? 420 : track === 'combat' ? 235 : 205;
    this.musicTimer = window.setInterval(() => {
      if (this.paused || !this.platformEnabled || !this.ctx || this.ctx.state !== 'running') return;
      this.playMusicStep(track, this.musicStep++);
    }, intervalMs);
  }

  private playMusicStep(track: MusicTrack, step: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;

    if (track === 'lobby') {
      // Gentle bright fantasy village pentatonic arpeggio
      const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63];
      const bass = [130.81, 130.81, 174.61, 174.61, 196.0, 196.0, 146.83, 196.0];
      const note = scale[step % scale.length];
      this.tone(note, 'triangle', 0.36, 0.08, this.musicGain, now);
      if (step % 2 === 0) {
        this.tone(bass[Math.floor(step / 2) % bass.length], 'sine', 0.65, 0.09, this.musicGain, now);
      }
      return;
    }

    if (track === 'combat') {
      const riff = [146.83, 146.83, 174.61, 146.83, 220.0, 196.0, 174.61, 164.81];
      const lead = [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66, 261.63];
      const r = riff[step % riff.length];
      this.tone(r, 'sawtooth', 0.16, 0.055, this.musicGain, now, 650);
      if (step % 2 === 0) {
        this.tone(lead[(step / 2) % lead.length], 'square', 0.18, 0.032, this.musicGain, now, 1100);
      }
      if (step % 4 === 0) {
        this.tone(72, 'sine', 0.14, 0.16, this.musicGain, now, 220, 38);
      }
      return;
    }

    // Boss theme
    const bossBass = [110.0, 110.0, 130.81, 110.0, 146.83, 110.0, 164.81, 155.56];
    const bossLead = [440, 493.88, 523.25, 493.88, 440, 392, 349.23, 329.63];
    this.tone(bossBass[step % bossBass.length], 'sawtooth', 0.17, 0.08, this.musicGain, now, 520);
    if (step % 2 === 1) {
      this.tone(bossLead[Math.floor(step / 2) % bossLead.length], 'square', 0.16, 0.04, this.musicGain, now, 1400);
    }
    if (step % 2 === 0) {
      this.tone(68, 'sine', 0.12, 0.18, this.musicGain, now, 180, 34);
    }
  }

  private tone(
    freq: number,
    type: OscillatorType,
    duration: number,
    peak: number,
    dest: AudioNode,
    startTime: number,
    filterFreq?: number,
    slideTo?: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(peak, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    if (filterFreq) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(filterFreq, startTime);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private noise(duration: number, peak: number, filterFreq: number, q = 1.2): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  playSwing(comboStep: number, heavy = false): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const pitch = heavy ? 420 : 780 + comboStep * 140;
    this.noise(heavy ? 0.22 : 0.12, heavy ? 0.24 : 0.16, pitch, 1.5);
    this.tone(heavy ? 180 : 280 + comboStep * 45, 'triangle', heavy ? 0.18 : 0.09, 0.1, this.sfxGain, this.ctx.currentTime, undefined, 80);
  }

  playHit(isCrit = false, heavy = false): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.noise(0.08, isCrit ? 0.28 : 0.18, isCrit ? 1900 : 1200, 1.0);
    this.tone(isCrit ? 240 : heavy ? 150 : 185, 'square', 0.09, isCrit ? 0.16 : 0.11, this.sfxGain, now, 900, 62);
    if (isCrit) {
      this.tone(880, 'triangle', 0.14, 0.12, this.sfxGain, now, undefined, 1320);
    }
  }

  playPlayerHurt(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.tone(160, 'sawtooth', 0.18, 0.18, this.sfxGain, now, 600, 58);
    this.noise(0.12, 0.16, 480, 1.0);
  }

  playDodge(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    this.noise(0.14, 0.14, 1400, 1.9);
  }

  playJump(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    this.tone(240, 'sine', 0.13, 0.09, this.sfxGain, this.ctx.currentTime, undefined, 460);
  }

  playEnemyDeath(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.tone(320, 'triangle', 0.22, 0.12, this.sfxGain, now, undefined, 75);
    this.noise(0.15, 0.12, 700, 1.0);
  }

  playMagic(element: string): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    if (element === 'fire') {
      this.noise(0.32, 0.26, 600, 0.9);
      this.tone(220, 'sawtooth', 0.28, 0.15, this.sfxGain, now, 900, 75);
    } else if (element === 'ice') {
      this.tone(920, 'triangle', 0.16, 0.12, this.sfxGain, now, undefined, 1620);
      this.tone(1280, 'sine', 0.22, 0.1, this.sfxGain, now + 0.04, undefined, 780);
    } else if (element === 'lightning') {
      this.noise(0.28, 0.3, 2400, 0.7);
      this.tone(680, 'sawtooth', 0.25, 0.14, this.sfxGain, now, 2200, 95);
    } else if (element === 'wind') {
      this.noise(0.28, 0.22, 1650, 2.2);
      this.tone(380, 'sine', 0.22, 0.08, this.sfxGain, now, undefined, 980);
    } else {
      // earthquake
      this.tone(110, 'sawtooth', 0.45, 0.24, this.sfxGain, now, 260, 32);
      this.noise(0.42, 0.28, 220, 0.8);
    }
  }

  playPickup(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.tone(620, 'sine', 0.09, 0.08, this.sfxGain, now, undefined, 880);
    this.tone(940, 'triangle', 0.12, 0.07, this.sfxGain, now + 0.04, undefined, 1180);
  }

  playForge(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    // Metallic anvil ring
    this.tone(1240, 'triangle', 0.38, 0.16, this.sfxGain, now);
    this.tone(1890, 'sine', 0.32, 0.09, this.sfxGain, now);
    this.noise(0.06, 0.22, 2600, 1.5);
  }

  playCoin(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.tone(988, 'sine', 0.09, 0.1, this.sfxGain, now);
    this.tone(1319, 'sine', 0.18, 0.1, this.sfxGain, now + 0.06);
  }

  playBossIntro(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    this.tone(98, 'sawtooth', 0.75, 0.2, this.sfxGain, now, 340, 62);
    this.tone(146.83, 'sawtooth', 0.65, 0.14, this.sfxGain, now + 0.12, 420, 82);
  }

  playVictory(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      this.tone(n, 'triangle', 0.28, 0.12, this.sfxGain!, now + i * 0.11);
    });
  }

  playDefeat(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    const now = this.ctx.currentTime;
    const notes = [329.63, 293.66, 246.94, 196.0];
    notes.forEach((n, i) => {
      this.tone(n, 'triangle', 0.34, 0.12, this.sfxGain!, now + i * 0.15);
    });
  }

  playUI(): void {
    if (!this.ctx || !this.sfxGain || !this.platformEnabled || this.paused) return;
    this.tone(540, 'triangle', 0.06, 0.06, this.sfxGain, this.ctx.currentTime, undefined, 680);
  }

  dispose(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
