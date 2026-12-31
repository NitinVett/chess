export type ChessSoundKind =
  | 'move'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'gameOver'
  | 'illegal';

class ChessAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playWoodTap(
    ctx: AudioContext,
    startTime: number,
    baseFreq: number,
    gainPeak: number,
    duration: number,
    noiseLevel: number
  ) {
    // Low-mid resonant wooden body
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.48, startTime + duration);

    oscGain.gain.setValueAtTime(0.0001, startTime);
    oscGain.gain.linearRampToValueAtTime(gainPeak, startTime + 0.004);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.01);

    // Filtered noise transient for crisp piece-on-board click
    if (noiseLevel > 0) {
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * 0.03));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.22));
      }

      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(baseFreq * 4.5, startTime);
      filter.Q.setValueAtTime(1.4, startTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(noiseLevel, startTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.0001, startTime + 0.03);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noise.start(startTime);
    }
  }

  play(kind: ChessSoundKind) {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (kind) {
      case 'move': {
        this.playWoodTap(ctx, now, 215, 0.26, 0.065, 0.14);
        break;
      }
      case 'capture': {
        this.playWoodTap(ctx, now, 165, 0.34, 0.085, 0.28);
        this.playWoodTap(ctx, now + 0.018, 310, 0.18, 0.05, 0.16);
        break;
      }
      case 'castle': {
        this.playWoodTap(ctx, now, 205, 0.24, 0.065, 0.14);
        this.playWoodTap(ctx, now + 0.075, 250, 0.22, 0.065, 0.14);
        break;
      }
      case 'promote': {
        this.playWoodTap(ctx, now, 230, 0.25, 0.06, 0.15);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(523.25, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.16);
        gain.gain.setValueAtTime(0.0001, now + 0.03);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.05);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + 0.03);
        osc.stop(now + 0.24);
        break;
      }
      case 'check': {
        this.playWoodTap(ctx, now, 210, 0.26, 0.065, 0.18);
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(640, now + 0.015);
        osc.frequency.exponentialRampToValueAtTime(480, now + 0.16);
        gain.gain.setValueAtTime(0.0001, now + 0.015);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + 0.015);
        osc.stop(now + 0.2);
        break;
      }
      case 'gameOver': {
        const notes = [392.0, 329.63, 261.63];
        notes.forEach((freq, i) => {
          const t = now + i * 0.095;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(0.15, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t);
          osc.stop(t + 0.36);
        });
        break;
      }
      case 'illegal': {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.linearRampToValueAtTime(115, now + 0.08);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.12, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.1);
        break;
      }
    }
  }
}

export const chessAudio = new ChessAudioEngine();
