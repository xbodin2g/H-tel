export class AudioEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  public init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    } catch {
      this.ctx = null;
    }
  }

  private tone(
    freq: number,
    dur: number,
    type: OscillatorType = 'sine',
    vol = 0.2,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.008, t0 + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur);
  }

  public sweep(): void {
    if (this.muted || !this.ctx) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(90, t0);
    osc.frequency.exponentialRampToValueAtTime(420, t0 + 1.5);
    gain.gain.setValueAtTime(0.05, t0);
    gain.gain.exponentialRampToValueAtTime(0.004, t0 + 1.7);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + 1.8);
  }

  public dice(): void {
    for (let i = 0; i < 6; i++) {
      this.tone(190 + Math.random() * 380, 0.045, 'square', 0.09, i * 0.055);
    }
  }

  public cash(): void {
    this.tone(880, 0.09, 'sine', 0.18, 0);
    this.tone(1320, 0.15, 'sine', 0.18, 0.09);
  }

  public build(): void {
    [320, 440, 620, 780].forEach((f, i) => {
      this.tone(f, 0.11, 'triangle', 0.22, i * 0.09);
    });
  }

  public err(): void {
    this.tone(175, 0.16, 'sawtooth', 0.15, 0);
    this.tone(135, 0.28, 'sawtooth', 0.15, 0.14);
  }

  public horn(): void {
    this.tone(440, 0.08, 'triangle', 0.12, 0);
    this.tone(554, 0.14, 'triangle', 0.12, 0.08);
  }

  public win(): void {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.tone(f, 0.35, 'triangle', 0.2, i * 0.14);
    });
  }
}
